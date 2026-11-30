import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { root } from './site-files.mjs';

// The reviewed 1.1.0 package replaces only the changed Monitor screen. Keep
// this explicit path separate from the historical four-screen importer.
if (process.argv[2] === '--monitor-only') {
  if (process.argv.length !== 4) throw new Error('Pass --monitor-only and the Spectra repository path.');
  const { importMonitorCapture } = await import('./import-spectra-monitor.mjs');
  await importMonitorCapture(process.argv[3]);
  process.exit(0);
}

// Native captures only. Compression changes neither pixels nor UI content.
// Run after the app capture suite and its manifest/OCR checks succeed.
const appRoot = process.argv[2];
const candidatePackage = process.argv[3];
const hasCandidatePackage = process.argv.length === 4;
if (!appRoot || ![3, 4].includes(process.argv.length)
    || (hasCandidatePackage && !candidatePackage.trim())) {
  throw new Error('Pass the Spectra repository path and, optionally, a candidate capture-package path.');
}
// Keep the original package's identity contract. Explicit current packages use
// the organization bundle and leave historical source captures untouched.
const sourceRoot = hasCandidatePackage ? resolve(candidatePackage)
  : join(resolve(appRoot), 'docs/release/app-store-assets/en-US');
const expectedBundleIdentifier = hasCandidatePackage ? 'dev.arcsignal.Spectra' : 'com.arcsignal.Spectra';
const manifest = JSON.parse(await readFile(join(sourceRoot, 'manifest.json'), 'utf8'));
const build = JSON.parse(await readFile(join(sourceRoot, 'capture-build.json'), 'utf8'));
if (typeof manifest.appSourceCommit !== 'string' || !/^[a-f0-9]{40}$/.test(manifest.appSourceCommit)
  || manifest.exampleData !== true) throw new Error('Invalid capture provenance');
if (hasCandidatePackage && ['appSourceCommit', 'appVersion', 'bundleBuild', 'buildIdentifier',
  'bundleIdentifier', 'minimumOSVersion', 'bundleInfoPlistSHA256', 'bundleExecutableSHA256',
  'bundleDebugRuntimeSHA256', 'runtimeInputManifestSHA256'].some(key => typeof build[key] !== 'string')) {
  throw new Error('Invalid captured build provenance');
}
if (build.appSourceCommit !== manifest.appSourceCommit || !/^\d+\.\d+\.\d+$/.test(build.appVersion)
    || !/^\d{4,}$/.test(build.bundleBuild) || !/^\d+[A-Z]+\d{4,}$/.test(build.buildIdentifier)
    || !build.buildIdentifier.endsWith(build.bundleBuild) || build.bundleIdentifier !== expectedBundleIdentifier
    || build.minimumOSVersion !== '27.0' || !/^[a-f0-9]{64}$/.test(build.bundleInfoPlistSHA256)) {
  throw new Error('Invalid captured build provenance');
}
if (hasCandidatePackage && ['bundleExecutableSHA256', 'bundleDebugRuntimeSHA256', 'runtimeInputManifestSHA256']
  .some(key => !/^[a-f0-9]{64}$/.test(build[key]))) throw new Error('Invalid captured build provenance');
const mappings = [
  ['01-quick-check', 'spectra-overview'],
  ['02-smart-glasses', 'spectra-smart-glasses'],
  ['03-magnetic-sweep', 'spectra-area-sweep'],
  ['05-monitor', 'spectra-monitor'],
];
// Validate every new provenance record before Git, image tools or public writes.
if (hasCandidatePackage) {
  if (!Array.isArray(manifest.items) || manifest.items.length !== mappings.length) {
    throw new Error('Invalid candidate capture metadata');
  }
  for (const [id] of mappings) {
    const records = manifest.items.filter(item => item?.id === id);
    const record = records[0];
    if (records.length !== 1 || record.capture !== `captures/${id}.png`
      || typeof record.captureSHA256 !== 'string' || !/^[a-f0-9]{64}$/.test(record.captureSHA256)
      || !['light', 'dark'].includes(record.appearance)
      || !Number.isFinite(record.captureTimestamp) || record.captureTimestamp <= 0
      || typeof record.captureTestIdentifier !== 'string'
      || !/^[A-Za-z0-9_]+\/[A-Za-z0-9_]+\(\)$/.test(record.captureTestIdentifier)) {
      throw new Error(`Invalid candidate capture metadata: ${id}`);
    }
  }
}
const run = (command, args) => {
  const result = spawnSync(command, args, { maxBuffer: 32 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`${command} failed: ${result.error?.message ?? result.stderr.toString()}`);
  return result.stdout;
};
run('git', ['-C', resolve(appRoot), 'cat-file', '-e', `${manifest.appSourceCommit}^{commit}`]);
const hash = value => createHash('sha256').update(value).digest('hex');
const items = [];
for (const [id, name] of mappings) {
  const record = manifest.items.find(item => item.id === id);
  const relativeSource = `captures/${id}.png`;
  if (record?.capture !== relativeSource) throw new Error(`Unexpected capture: ${id}`);
  const source = join(sourceRoot, relativeSource);
  const bytes = await readFile(source);
  if (hash(bytes) !== record.captureSHA256) throw new Error(`Source hash mismatch: ${id}`);
  if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error(`Not PNG: ${id}`);
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (width !== 1320 || height !== 2868) throw new Error(`Unexpected native size: ${id}`);
  const output = `assets/images/${name}.webp`;
  const destination = join(root, output);
  // In lossless mode, q=100 spends more offline encoding effort, not image
  // fidelity. Preserve every pixel and the color profile within the site budget.
  run('cwebp', ['-quiet', '-lossless', '-exact', '-q', '100', '-m', '6', '-metadata', 'icc', source, '-o', destination]);
  const pixels = path => run('magick', [path, '-alpha', 'off', '-depth', '8', 'rgba:-']);
  const pixelSHA256 = hash(pixels(source));
  if (hash(pixels(destination)) !== pixelSHA256) throw new Error(`Compression changed pixels: ${id}`);
  items.push({ id, source: relativeSource, sourceSHA256: record.captureSHA256,
    output, outputSHA256: hash(await readFile(destination)), pixelSHA256,
    width, height, appearance: record.appearance,
    ...(hasCandidatePackage ? { captureTimestamp: record.captureTimestamp,
      captureTestIdentifier: record.captureTestIdentifier } : {}) });
}
const provenance = { schemaVersion: 1, platform: 'iOS', appSourceCommit: manifest.appSourceCommit,
  appVersion: build.appVersion, bundleBuild: build.bundleBuild, buildIdentifier: build.buildIdentifier,
  minimumOSVersion: build.minimumOSVersion, bundleInfoPlistSHA256: build.bundleInfoPlistSHA256,
  ...(hasCandidatePackage ? { bundleIdentifier: build.bundleIdentifier,
    bundleExecutableSHA256: build.bundleExecutableSHA256, bundleDebugRuntimeSHA256: build.bundleDebugRuntimeSHA256,
    runtimeInputManifestSHA256: build.runtimeInputManifestSHA256 } : {}),
  captureDevice: manifest.captureDevice, captureRuntime: manifest.captureRuntime,
  exampleData: true, transformation: 'Lossless WebP; original dimensions and decoded pixels preserved.', items };
// Updated HTML must not reuse stale image responses. Keep filesystem paths in
// provenance query-free and version both the preview and full-size link from
// the final encoded bytes. This does not purge already-cached HTML documents.
const pages = [];
for (const page of ['index.html', 'spectra.html', ...(hasCandidatePackage ? ['content/support/magnetic-meter.html'] : [])]) {
  let html = await readFile(join(root, page), 'utf8');
  for (const item of items) {
    let references = 0;
    html = html.replace(/\b(href|src)="([^"]+)"/g, (tag, attribute, value) => {
      const origin = hasCandidatePackage && value.startsWith('https://arcsignal.app/') ? 'https://arcsignal.app/' : '';
      const local = value.slice(origin.length);
      if (local.split('?')[0] !== item.output) return tag;
      if (local !== item.output && !/^v=[a-f0-9]{12}$/.test(local.split('?').slice(1).join('?'))) {
        throw new Error(`Unexpected screenshot URL in ${page}: ${value}`);
      }
      references += 1;
      return `${attribute}="${origin}${item.output}?v=${item.outputSHA256.slice(0, 12)}"`;
    });
    const expected = page === 'spectra.html' ? 2 : page === 'index.html'
      ? (item.id === '01-quick-check' ? 1 : 0) : (item.id === '03-magnetic-sweep' ? 2 : 0);
    if (references !== expected) throw new Error(`Unexpected screenshot reference count in ${page}: ${item.id}`);
  }
  pages.push([page, html]);
}
for (const [page, html] of pages) await writeFile(join(root, page), html);
await writeFile(join(root, 'assets/data/spectra-screenshots.json'), JSON.stringify(provenance, null, 2) + '\n');
console.log(`Imported ${items.length} pixel-verified native captures from ${manifest.appSourceCommit}.`);
