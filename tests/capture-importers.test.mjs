import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { root } from '../scripts/site-files.mjs';
import { replaceMonitorRecord, monitorCapture, validateMonitorPackage } from '../scripts/import-spectra-monitor.mjs';

// Provenance must fail before Git/image tools or any public files are changed.
// These fixtures contain no private captures and require no image dependencies.
test('capture importers reject missing or contradictory identity before publication', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'arc-signal-capture-input-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const phone = join(directory, 'docs/release/app-store-assets/en-US');
  const watch = join(directory, 'docs/release/watch-assets/en-US');
  await mkdir(phone, { recursive: true });
  await mkdir(watch, { recursive: true });
  const before = await readFile(join(root, 'spectra.html'));
  const sha = 'a'.repeat(40);
  await writeFile(join(phone, 'manifest.json'), JSON.stringify({ appSourceCommit: sha, exampleData: true }));
  const validPhone = { appSourceCommit: sha, appVersion: '1.0.0', bundleBuild: '1020', buildIdentifier: '1A1020',
    bundleIdentifier: 'com.arcsignal.Spectra', minimumOSVersion: '27.0', bundleInfoPlistSHA256: 'b'.repeat(64) };
  for (const patch of [{ appSourceCommit: 'c'.repeat(40) }, { buildIdentifier: '1A1019' },
    { minimumOSVersion: '26.0' }, { bundleInfoPlistSHA256: undefined }]) {
    await writeFile(join(phone, 'capture-build.json'), JSON.stringify({ ...validPhone, ...patch }));
    const result = spawnSync(process.execPath, [join(root, 'scripts/import-spectra-captures.mjs'), directory]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr.toString(), /Invalid captured build provenance/);
  }
  const validWatch = { schemaVersion: 1, exampleData: true, appSourceCommit: sha, appVersion: '1.0.0',
    bundleBuild: '1020', buildIdentifier: '1A1020', captureDevice: 'Apple Watch SE 3',
    captureRuntime: 'watchOS 27.0 Simulator', items: [] };
  for (const patch of [{ exampleData: false }, { buildIdentifier: '1A1019' },
    { captureDevice: undefined }, { captureRuntime: 'watchOS 26.0' }]) {
    await writeFile(join(watch, 'manifest.json'), JSON.stringify({ ...validWatch, ...patch }));
    const result = spawnSync(process.execPath, [join(root, 'scripts/import-spectra-watch-captures.mjs'), directory]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr.toString(), /Invalid Watch capture provenance/);
  }
  assert.deepEqual(await readFile(join(root, 'spectra.html')), before);
});

test('explicit Watch packages require complete per-screen producers before processing native pixels', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'arc-signal-watch-input-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(root, 'assets/data/spectra-watch-screenshots.json');
  const before = await readFile(path);
  const gallery = JSON.parse(before);
  const manifest = { ...gallery, schemaVersion: 1, items: gallery.items.map(shot => ({
    id: shot.id, capture: `captures/${shot.id}.png`, captureSHA256: shot.sourceSHA256,
    width: shot.width, height: shot.height, appearance: shot.appearance, captureProducer: shot.captureProducer,
  })) };
  const stage = async data => {
    await writeFile(join(directory, 'manifest.json'), JSON.stringify(data));
    const result = spawnSync(process.execPath, [join(root, 'scripts/import-spectra-watch-captures.mjs'), directory, directory],
      { env: { ...process.env, GIT_CEILING_DIRECTORIES: tmpdir() } });
    assert.notEqual(result.status, 0);
    return result.stderr.toString();
  };
  assert.match(await stage(manifest), /git failed/);
  for (const patch of [{ launchArguments: [] }, { captureTimestamp: 0 }, { bundleBuild: '1' },
    { runtimeInputManifestSHA256: '0'.repeat(64) }, { extraMetadata: 'private' }, { fixtureDisclosure: 'other' }]) {
    const altered = structuredClone(manifest);
    Object.assign(altered.items.at(-1).captureProducer, patch);
    assert.match(await stage(altered), /Invalid Watch capture producer/);
  }
  assert.deepEqual(await readFile(path), before);
});

test('explicit candidate capture packages keep the organization identity separate from the historical default', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'arc-signal-candidate-input-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const legacy = join(directory, 'docs/release/app-store-assets/en-US');
  const candidate = join(directory, 'candidate-gallery');
  await mkdir(legacy, { recursive: true });
  await mkdir(candidate);
  const before = await readFile(join(root, 'assets/data/spectra-screenshots.json'));
  const sha = 'a'.repeat(40);
  const legacyBuild = { appSourceCommit: sha, appVersion: '1.0.0', bundleBuild: '1020', buildIdentifier: '1A1020',
    bundleIdentifier: 'com.arcsignal.Spectra', minimumOSVersion: '27.0', bundleInfoPlistSHA256: 'b'.repeat(64) };
  for (const path of [legacy, candidate]) {
    await writeFile(join(path, 'manifest.json'), JSON.stringify({ appSourceCommit: sha, exampleData: true }));
    await writeFile(join(path, 'capture-build.json'), JSON.stringify(legacyBuild));
  }
  const invoke = (...args) => spawnSync(process.execPath, [join(root, 'scripts/import-spectra-captures.mjs'), directory, ...args]);
  for (const empty of ['', '   ', '\t']) {
    const result = invoke(empty);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr.toString(), /Pass the Spectra repository path/);
    assert.doesNotMatch(result.stderr.toString(), /git failed/);
  }
  // A valid historical identity passes provenance and then stops at the absent
  // Git object, before image tools or website mutations can run.
  assert.match(invoke().stderr.toString(), /git failed/);
  assert.match(invoke(candidate).stderr.toString(), /Invalid captured build provenance/);
  const candidateBuild = { ...legacyBuild, appVersion: '1.4.2', bundleBuild: '1107', buildIdentifier: '1E1107',
    bundleIdentifier: 'dev.arcsignal.Spectra', bundleExecutableSHA256: 'c'.repeat(64),
    bundleDebugRuntimeSHA256: 'd'.repeat(64), runtimeInputManifestSHA256: 'e'.repeat(64) };
  const candidateManifest = { appSourceCommit: sha, exampleData: true,
    items: ['01-quick-check', '02-smart-glasses', '03-magnetic-sweep', '05-monitor'].map(id => ({
      id, capture: `captures/${id}.png`, captureSHA256: 'f'.repeat(64), appearance: 'light',
      captureTestIdentifier: 'ExampleCaptureTests/testCapture()', captureTimestamp: 1796000000 })) };
  await writeFile(join(candidate, 'manifest.json'), JSON.stringify(candidateManifest));
  await writeFile(join(candidate, 'capture-build.json'), JSON.stringify(candidateBuild));
  assert.match(invoke(candidate).stderr.toString(), /git failed/);
  for (const patch of [{ appSourceCommit: 'c'.repeat(40) }, { bundleIdentifier: 'other.example.App' },
    { buildIdentifier: '1E1106' }, { minimumOSVersion: '26.0' }, { bundleInfoPlistSHA256: undefined },
    { bundleExecutableSHA256: undefined }, { bundleDebugRuntimeSHA256: 'invalid' }, { runtimeInputManifestSHA256: '' },
    ...['bundleExecutableSHA256', 'bundleDebugRuntimeSHA256', 'runtimeInputManifestSHA256']
      .map(key => ({ [key]: ['c'.repeat(64)] }))]) {
    await writeFile(join(candidate, 'capture-build.json'), JSON.stringify({ ...candidateBuild, ...patch }));
    assert.match(invoke(candidate).stderr.toString(), /Invalid captured build provenance/);
  }
  await writeFile(join(candidate, 'capture-build.json'), JSON.stringify(candidateBuild));
  for (const patch of [{ captureTestIdentifier: ['ExampleCaptureTests/testCapture()'] },
    { captureSHA256: ['f'.repeat(64)] }, { captureTimestamp: '1796000000' }, { appearance: ['light'] }]) {
    const altered = structuredClone(candidateManifest);
    Object.assign(altered.items.at(-1), patch);
    await writeFile(join(candidate, 'manifest.json'), JSON.stringify(altered));
    const result = invoke(candidate);
    assert.match(result.stderr.toString(), /Invalid candidate capture metadata: 05-monitor/);
    assert.doesNotMatch(result.stderr.toString(), /git failed/);
  }
  await writeFile(join(legacy, 'capture-build.json'), JSON.stringify(candidateBuild));
  assert.match(invoke().stderr.toString(), /Invalid captured build provenance/);
  assert.deepEqual(await readFile(join(root, 'assets/data/spectra-screenshots.json')), before);
});

test('historical single Monitor replacement preserves unrelated records and rejects producer/hash/order drift', async () => {
  // This importer accepts only the reviewed pre-1099 gallery. New Home captures
  // must not weaken its historical producer/hash guard or depend on live data.
  const current = JSON.parse(await readFile(join(root, 'tests/fixtures/spectra-gallery-before-home-1099.json'), 'utf8'));
  const replacement = { ...current.items.at(-1), source: 'en-US/captures/05-monitor.png',
    sourcePackage: 'submission-1.1.0-en-US', sourceSHA256: monitorCapture.sourceSHA256,
    captureProducer: { ...monitorCapture } };
  delete replacement.captureProducer.sourceSHA256;
  const original = structuredClone(current);
  const updated = replaceMonitorRecord(current, replacement);
  assert.deepEqual(current, original, 'Do not mutate the input manifest');
  assert.deepEqual(updated.items.slice(0, 3), current.items.slice(0, 3));
  for (const key of ['appVersion', 'bundleBuild', 'buildIdentifier', 'appSourceCommit']) {
    assert.equal(updated[key], current[key], `Preserve default ${key}`);
    assert.throws(() => replaceMonitorRecord({ ...current, [key]: 'wrong' }, replacement));
  }
  for (const index of [0, 1, 2]) {
    const changed = structuredClone(current);
    changed.items[index].outputSHA256 = 'a'.repeat(64);
    assert.throws(() => replaceMonitorRecord(changed, replacement));
    const relabeled = structuredClone(current);
    relabeled.items[index].captureProducer = replacement.captureProducer;
    assert.throws(() => replaceMonitorRecord(relabeled, replacement));
  }
  assert.throws(() => replaceMonitorRecord({ ...current, items: current.items.toReversed() }, replacement));
  for (const patch of [{ id: '01-quick-check' }, { sourceSHA256: 'a'.repeat(64) }, { width: 1206 },
    { sourcePackage: '../other' }, { captureProducer: { ...replacement.captureProducer, bundleBuild: '1086' } }]) {
    assert.throws(() => replaceMonitorRecord(current, { ...replacement, ...patch }));
  }
});

test('single Monitor import rejects absent/wrong source provenance before public writes', async t => {
  const before = await Promise.all(['spectra.html', 'assets/data/spectra-screenshots.json',
    'assets/images/spectra-overview.webp', 'assets/images/spectra-smart-glasses.webp',
    'assets/images/spectra-area-sweep.webp', 'assets/images/spectra-monitor.webp']
    .map(async file => [file, await readFile(join(root, file))]));
  const directory = await mkdtemp(join(tmpdir(), 'arc-signal-monitor-input-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const result = spawnSync(process.execPath, [join(root, 'scripts/import-spectra-captures.mjs'), '--monitor-only', directory]);
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stdout.toString(), /Imported/);
  for (const patch of [{ appVersion: '1.0.0' }, { bundleBuild: '1086' }, { buildIdentifier: '1B1086' },
    { runtimeSourceCommit: 'a'.repeat(40) }, { bundleIdentifier: 'com.arcsignal.Spectra' },
    { bundleInfoPlistSHA256: 'a'.repeat(64) }]) {
    assert.throws(() => validateMonitorPackage({ build: { ...monitorCapture, ...patch } }), /Invalid Monitor capture/);
  }
  for (const [file, bytes] of before) assert.deepEqual(await readFile(join(root, file)), bytes, file);
});
