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
  assert.match(support, /Opening a second file during an import preview keeps the current preview available/);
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

test('public pages and support match the released 1.4.2 vocabulary', async () => {
  const product = await text('spectra.html');
  const policy = await text('spectra-privacy.html');
  const support = await text('help/findings.html');
  assert.match(product, /<title>Spectra: Device Scanner — Privacy &amp; Nearby Signals \| Arc Signal<\/title>/);
  assert.match(product, /alt="Acme Smart Glasses example showing a Signature match and moderate Bluetooth reception"/);
  for (const page of [product, support]) {
    assert.match(page, /Signature match/);
    assert.match(page, /device’s identity remains unverified/);
  }
  for (const page of [product, policy, support, await text('help/getting-started.html'),
    await text('help/monitoring.html'), await text('help/apple-watch.html'), await text('help/sessions.html')]) {
    assert.doesNotMatch(page, /1\.4\.2 (?:preview build|candidate|release candidate)|Review Bluetooth Matches|Finding insights/i);
  }
});

test('support and privacy distinguish copied diagnostics, session notes and private finding notes', async () => {
  for (const file of ['help/contact.html', 'help/troubleshooting.html']) {
    const page = await text(file);
    assert.match(page, /Help &amp; about/);
    assert.match(page, /Copy support information/);
    assert.match(page, /within ten minutes/);
  }
  const policy = await text('spectra-privacy.html');
  assert.match(policy, /scan coverage, session notes/);
  assert.match(policy, /All formats exclude finding pins, personal finding notes/);
  for (const page of [policy, await text('help/sessions.html')]) {
    assert.match(page, /Include names and technical payloads/);
    assert.match(page, /Preview prompt and data/);
  }
});
