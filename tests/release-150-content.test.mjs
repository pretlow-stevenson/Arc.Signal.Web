import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {root} from '../scripts/site-files.mjs';
import {guidePlainText} from '../scripts/guide-inline.mjs';

const text = path => readFileSync(join(root, path), 'utf8');
const plain = path => text(path).replace(/<[^>]+>/g, '').replaceAll('&amp;', '&').replace(/\s+/g, ' ');
const guide = JSON.parse(text('assets/data/spectra-guide.json'));
const topic = (article, id) => guidePlainText(guide.articles.find(a => a.content.id === article)
  .content.sections.find(section => section.id === id).body);
const contains = (body, phrases) => {
  for (const phrase of phrases) assert.ok(body.includes(phrase), phrase);
};

test('first check keeps location off and allows a deliberate access review', () => {
  const start = plain('help/getting-started.html');
  for (const copy of [start, topic('setup', 'welcome')]) {
    contains(copy, ['Start with Bluetooth', '30-second Quick Check', 'Choose measurements']);
    assert.match(copy, /location (?:stays )?off/i);
    assert.doesNotMatch(copy, /choose Get Started/);
  }
  contains(start, ['55 designs', '16 seasonal icons', 'privacy cover', 'Larger Text']);
});

test('repeat collects a fresh reading and withholds incompatible comparisons', () => {
  for (const copy of [plain('help/sessions.html'), topic('sessions','repeat-check')]) {
    contains(copy, ['Bluetooth-only iPhone Quick Check', 'Repeat this check', 'Location stays off',
      '30 seconds', 'same iPhone model', 'comparable coverage', 'recognition rules']);
    assert.match(copy, /comparison[^.]*not saved/i);
  }
  contains(plain('spectra.html'), ['Repeat this check', 'signal counts', 'which devices came or went']);
});

test('reviewing recorded matches and starting a focused check are distinct', () => {
  for (const copy of [plain('spectra.html'), plain('help/findings.html'), topic('detection','bluetooth-matches')]) {
    contains(copy, ['Review Bluetooth matches', 'Why this matched', 'Quick Check', 'Area Sweep']);
  }
  contains(plain('help/findings.html'), ['One signal can appear in both groups', 'All Bluetooth activity',
    'unclassified broadcasts', 'without changing the recorded counts', 'Mark This Spot', 'stable reception']);
  contains(plain('help/troubleshooting.html'), ['View observed activity']);
});

test('magnetic history distinguishes gaps from quiet readings', () => {
  for (const copy of [topic('magnetic','replay'), plain('help/magnetic-meter.html')]) {
    contains(copy, ['Inspect retained readings', 'slider or VoiceOver', 'Magnetic graph', 'Gaps', 'unknown']);
  }
});

test('the default Satin icon and existing company logo mask use separate assets', () => {
  const page = text('spectra.html');
  const file = 'assets/images/spectra-satin.webp';
  const digest = createHash('sha256').update(readFileSync(join(root, file))).digest('hex');
  assert.equal(digest, 'ec722a3affe4a5fb80b4957f0a4ece91405eaecf7550004f7511456fa40355ad');
  assert.ok(page.includes('<img src="' + file + '?v=' + digest.slice(0, 12) + '" width="1024" height="1024"'));
  assert.match(page, /<image href="assets\/images\/spectra-icon\.png"/);
  assert.match(page, /Satin Monochrome icon/);
});
