import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {root} from '../scripts/site-files.mjs';

const text = file => readFile(join(root, file), 'utf8');
const guide = JSON.parse(await text('assets/data/spectra-guide.json'));
const product = await text('spectra.html');
const policy = await text('spectra-privacy.html');
const support = await text('content/support/sessions.html');
const troubleshooting = await text('content/support/troubleshooting.html');
const section = (topic, id) => guide.articles.find(({content}) => content.id === topic)
  ?.content.sections.find(item => item.id === id)?.body;

test('finding guidance keeps the first check independent and a separate comparison optional', async () => {
  const findings = await text('help/findings.html');
  const analysis = section('exporting', 'analysis');
  for (const body of [analysis, findings, product]) {
    for (const phrase of ['Finding insights', 'What to check next', 'without access to the device', 'optional comparison']) {
      assert.ok(body.includes(phrase), phrase);
    }
    assert.ok(body.indexOf('without access to the device') < body.indexOf('optional comparison'));
    assert.doesNotMatch(body, /Summary used for analysis/);
  }
  for (const body of [findings, product]) {
    assert.match(body, /Signature match/);
    assert.match(body, /known pattern/);
    assert.match(body, /device’s identity remains unverified/);
  }
  for (const body of [findings, product, support, troubleshooting]) assert.match(body, /Recorded summary/);
  assert.match(section('exporting', 'copy-limits'), /second paragraph only if/);
  assert.match(support, /second paragraph only if/);
  assert.match(troubleshooting, /Choose another finding/);
});

test('the local model gets one retained peak at most while the reader and external prompt can see three', () => {
  const local = policy.split('<section id="apple-intelligence"')[1].split('</section>')[0];
  const sharing = policy.split('<section id="sharing"')[1].split('</section>')[0];
  assert.match(local, /event counts, the maximum change from baseline and details of the strongest retained event when available/);
  assert.match(local, /Recorded summary<\/b> can show up to three/);
  assert.match(local, /no recorded device names, raw packets, measurement histories, location tags, notes or other findings/);
  assert.match(sharing, /up to three of the strongest retained magnetic events/);
  assert.match(sharing, /Finding pins and personal finding notes stay on this iPhone/);
  for (const body of [sharing, support, section('exporting', 'copy-privacy')]) {
    assert.match(body, /Include names and technical payloads/);
    assert.match(body, /starts off/);
  }
});

test('session exports distinguish session notes from private notes on a finding', async () => {
  assert.match(policy, /scan coverage, session notes/);
  assert.match(policy, /All formats exclude finding pins, personal finding notes/);
  assert.match(support, /Analysis JSON includes retained evidence and session notes/);
  assert.match(support, /Every format excludes finding pins, personal finding notes/);
  for (const body of [policy, support]) {
    assert.match(body, /session names(?:, session| and) notes, finding pins, personal finding notes/);
  }
  const contact = await text('help/contact.html');
  assert.match(contact, /session notes\. Exports exclude finding pins and personal finding notes/);
});

test('one external finding entry consistently identifies prepared instructions and reviewed scope', () => {
  for (const body of [section('exporting', 'copy-finding'), section('privacy', 'external-copy'),
    product, policy, support]) {
    assert.ok(body);
    assert.match(body, /Use Another App/);
    assert.doesNotMatch(body, /Share for Analysis|Copy for Analysis|Copy for AI analysis|Copy prompt and finding/);
  }
  assert.match(section('exporting', 'copy-finding'), /analysis prompt before the selected finding’s evidence/);
  assert.match(support, /analysis prompt followed by one selected finding’s evidence/);
  assert.match(product, /ready-to-use prompt before the selected finding’s evidence/);
  assert.match(policy, /analysis prompt followed by evidence from one selected finding/);
  assert.match(section('exporting', 'copy-finding'), /choose \*\*Share\*\* or \*\*Copy\*\* on the same screen/);
  assert.match(support, /On that same review screen, choose/);
  assert.match(policy, /review the text before you choose/);
  assert.match(support, /<h2 id="h_01M479WCTMPHQSZM5A2BEE4DPC">Understand one finding<\/h2>/);
});

test('external sharing does not inherit dedicated clipboard lifetime or guarantee recipient behavior', () => {
  for (const body of [policy, support]) {
    assert.match(body, /ten-minute/);
    assert.match(body, /recipient copies|copies made by recipients/);
    assert.match(body, /cannot recall/);
    assert.match(body, /does not share it automatically/);
    assert.match(body, /depend on|depends on/);
    assert.doesNotMatch(body, /shared text expires|guaranteed analysis|all AI apps/);
  }
  assert.match(policy, /This limit applies to that clipboard item, not shared text/);
  assert.match(policy, /Some destinations may send it immediately/);
  assert.match(support, /Some share destinations may send it immediately/);
  assert.match(policy, /location tags, other findings, and generated AI text/);
  assert.match(support, /does not expire shared text or recipient copies/);
  assert.match(troubleshooting, /Sharing or copying for external analysis remains a separate deliberate choice, not an automatic fallback/);
  assert.doesNotMatch(troubleshooting, /External AI copying remains/);
});
