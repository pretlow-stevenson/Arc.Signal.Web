import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { root } from '../scripts/site-files.mjs';
const text = file => readFile(join(root, file), 'utf8');

test('second archive handoff preserves the active preview with an explicit retry step', async () => {
  const guide = JSON.parse(await text('assets/data/spectra-guide.json'));
  const body = guide.articles.find(article => article.content.id === 'sessions').content.sections
    .find(section => section.id === 'import').body;
  assert.ok(body.includes('If an import preview is already open, Spectra keeps that preview.'));
  assert.ok(body.includes('Finish or close it, then reopen the other file.'));
  const support = await text('content/support/sessions.html');
  assert.match(support, /opening a second file during an import preview keeps the current preview available/);
  assert.match(support, /Finish or close it, then reopen the other file/);
});

test('Recheck support separates collection time, interpretation time and retained details', async () => {
  const support = await text('content/support/sessions.html');
  for (const label of ['What changed?', 'Captured', 'Rechecked', 'Recorded interpretation details']) {
    assert.ok(support.includes(`<strong>${label}</strong>`), label);
  }
  assert.match(support, /recorded identification-change total/);
  assert.match(support, /Up to 64 change details are retained/);
  assert.match(support, /Skipped records were not reassessed/);
  assert.match(support, /They do not show that a device arrived or left/);
});
