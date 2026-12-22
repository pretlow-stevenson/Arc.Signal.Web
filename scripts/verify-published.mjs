// Run after Pages deploys. Keep candidate builds and normal tests offline.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { listPublicFiles, root } from './site-files.mjs';

const read = path => readFile(join(root, path));
const published = JSON.parse(await read('content/guide-publication.json'));
const guide = JSON.parse(await read('assets/data/spectra-guide.json'));
assert.equal(published.status, 'released', 'Verify a released checkout, never a preview');
assert.deepEqual([published.publicVersion, published.publicBuild], [guide.appVersion, guide.build]);
assert.equal(String(await read('CNAME')).trim(), 'arcsignal.app');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
// GitHub Pages consumes CNAME as configuration. Check the root URL separately.
const files = (await listPublicFiles()).filter(path => path !== 'CNAME');
const failures = [];
for (const path of ['', ...files]) {
  const expected = sha(await read(path || 'index.html'));
  try {
    const response = await fetch('https://arcsignal.app/' + path, {
      redirect: 'error', signal: AbortSignal.timeout(20000), headers: { 'Cache-Control': 'no-cache' }
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('HTTP ' + response.status);
    }
    const actual = sha(Buffer.from(await response.arrayBuffer()));
    if (actual !== expected) throw new Error('deployed bytes differ');
  } catch (error) {
    failures.push('/' + path + ' — ' + error.message);
  }
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Verified the homepage and ' + files.length + ' public files for Spectra ' +
    guide.appVersion + ' build ' + guide.build + '.');
}
