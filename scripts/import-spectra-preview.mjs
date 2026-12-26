// Run after inspecting the six native screens and exported Guide. This command
// updates a private preview checkout only. It never edits release pins or tests.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { root } from './site-files.mjs';
import { reviewedGallery } from './render-guide.mjs';

const [app, packagePath, reviewedOn] = process.argv.slice(2);
if (process.argv.length !== 5 || !app?.trim() || !packagePath?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(reviewedOn)) {
  throw new Error('Pass the Spectra checkout, reviewed gallery folder and review date (YYYY-MM-DD).');
}
const branch = execFileSync('git', ['-C', root, 'branch', '--show-current'], { encoding: 'utf8' }).trim();
assert.ok(branch && !['main', 'master'].includes(branch), 'Use a separate preview branch');
const dir = resolve(packagePath);
const json = async (...parts) => JSON.parse(await readFile(join(...parts), 'utf8'));
const publication = await json(root, 'content/guide-publication.json');
assert.equal(publication.status, 'release-candidate');
assert.deepEqual(publication.holds, { manualRelease: true, websitePublication: true });
const guideBytes = await readFile(join(dir, 'spectra-guide.json'));
const guide = JSON.parse(guideBytes);
assert.equal(guide.appVersion, publication.documentationVersion);
assert.equal(guide.build, publication.documentationBuild);
assert.ok(Number(guide.build) > Number(publication.publicBuild));
assert.ok(guide.appVersion.localeCompare(publication.publicVersion, 'en', { numeric: true }) > 0);
const identity = {
  appVersion: guide.appVersion, bundleBuild: guide.build, buildIdentifier: guide.buildIdentifier,
  appSourceCommit: publication.nativeSourceCommit,
};
const input = await json(dir, 'web-review.json');
const digest = /^[a-f0-9]{64}$/;
const selected = (source, keys) => Object.fromEntries(keys.map(key => [key, source[key]]));
const hashes = ['bundleInfoPlistSHA256', 'bundleExecutableSHA256', 'bundleDebugRuntimeSHA256', 'runtimeInputManifestSHA256'];
const originals = {
  '01-quick-check': 'home-standard.png', '02-smart-glasses': 'glasses-results.png',
  '03-magnetic-sweep': '03-magnetic-sweep.png', '05-monitor': '05-monitor.png',
  'watch-start': 'home.png', 'watch-complete': 'complete.png',
};
for (const [id, name] of Object.entries(originals)) {
  const watch = id.startsWith('watch-');
  const record = (watch ? input.watchCaptureSources : input.iPhoneCaptureSources)[id];
  assert.equal(record.originalCapture, name);
  if (!watch) assert.match(record.captureRun, /^large(?:-[1-9]\d*)?$/);
}
const sources = {};
for (const [platform, build, evidence] of [
  ['iOS', await json(dir, 'web-phone/capture-build.json'), input.sourceEquivalence],
  ['watchOS', (await json(dir, 'web-watch/manifest.json')).items[0].captureProducer, input.watchCaptureEquivalence],
]) {
  assert.deepEqual(selected(build, Object.keys(identity)), identity, platform);
  const fields = platform === 'iOS' ? hashes : [...hashes, 'bundleAssetsSHA256'];
  for (const key of fields) assert.match(build[key], digest, key);
  assert.equal(evidence.candidateSourceCommit, identity.appSourceCommit, platform);
  assert.equal(evidence.runtimeInputManifestSHA256, build.runtimeInputManifestSHA256, platform);
  assert.ok(Number.isInteger(evidence.runtimeInputCount) && evidence.runtimeInputCount > 0);
  assert.equal(evidence.runtimeInputCount, evidence.unchangedRuntimeInputCount, platform);
  sources[platform] = { ...identity, ...selected(build, fields) };
}
assert.equal(sources.iOS.runtimeInputManifestSHA256, sources.watchOS.runtimeInputManifestSHA256);
for (const [script, folder] of [['import-spectra-captures.mjs', 'web-phone'], ['import-spectra-watch-captures.mjs', 'web-watch']]) {
  execFileSync(process.execPath, [join(root, 'scripts', script), resolve(app), join(dir, folder)], { stdio: 'inherit' });
}

const data = join(root, 'assets/data');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const reviewedSHA256 = { 'spectra-guide.json': sha(guideBytes) };
async function readGallery(file) {
  const bytes = await readFile(join(data, file));
  reviewedSHA256[file] = sha(bytes);
  return JSON.parse(bytes);
}
const phone = await readGallery('spectra-screenshots.json');
const watch = await readGallery('spectra-watch-screenshots.json');
function records(gallery, originals) {
  return Object.fromEntries(gallery.items.map(({ id, source, sourceSHA256, outputSHA256, pixelSHA256 }) => {
    const original = originals[id];
    if (gallery.platform === 'watchOS') assert.equal(source, original.originalCapture);
    return [id, { ...selected(original, ['captureRun', 'originalCapture']), sourceSHA256, outputSHA256, pixelSHA256 }];
  }));
}
const review = {
  schemaVersion: 2, appVersion: guide.appVersion, sources,
  itemSources: { watchOS: Object.fromEntries(watch.items.map(shot => [shot.id, shot.captureProducer])) },
  reviewedGuideBuild: guide.build, reviewedGuideBuildIdentifier: guide.buildIdentifier,
  reviewedGuideSourceCommit: identity.appSourceCommit, reviewedOn, reviewedSHA256,
  reason: 'All six screens come from the current candidate. Illustrated Scan and Start Sweep show no measurements. Smart Glasses, magnetic Area Sweep, Monitor and the Watch completion use disclosed examples. Magnetic meter help reuses the gallery capture. The Watch example shows Processed on iPhone. Confirm Added to Sessions on iPhone separately.',
  watchCaptureEquivalence: input.watchCaptureEquivalence, sourceEquivalence: input.sourceEquivalence,
  iPhoneCaptureSources: records(phone, input.iPhoneCaptureSources),
  watchCaptureSources: records(watch, input.watchCaptureSources),
};
for (const gallery of [phone, watch]) assert.ok(reviewedGallery(gallery, guide, publication, review), gallery.platform);
await writeFile(join(data, 'spectra-guide.json'), guideBytes);
await writeFile(join(root, 'docs/screenshot-content-review.json'), JSON.stringify(review, null, 2) + '\n');
console.log('Imported private preview. Regenerate the Guide and support pages, then validate the website.', reviewedSHA256);
