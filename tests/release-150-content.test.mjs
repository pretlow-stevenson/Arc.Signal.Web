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
  contains(start, ['61 designs', 'Rolled Paint', '16 seasonal icons', 'privacy cover', 'Larger Text']);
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
    contains(copy, ['Magnetic Field Studio', 'Freeze Display', 'Follow Live', 'slider or VoiceOver', 'Magnetic graph', 'Gaps', 'unknown']);
  }
});

test('company and product pages use the App Store name and subtitle', () => {
  const page = text('spectra.html');
  const title = 'Spectra: Device Scanner — Privacy &amp; Nearby Signals | Arc Signal';
  assert.ok(page.includes(`<title>${title}</title>`));
  assert.ok(page.includes(`<meta property="og:title" content="${title}">`));
  const home = text('index.html');
  assert.ok(home.includes('<p class="eyebrow">Privacy &amp; Nearby Signals</p>'));
  assert.ok(home.includes('aria-label="Explore Spectra: Device Scanner"'));
  assert.match(page, /alt="[^"]*Acme Smart Glasses[^"]*Signature match/);
  for (const body of [home, page]) {
    assert.match(body, /<meta name="description" content="[^"]*Spectra: Device Scanner/);
    assert.match(body, /<meta property="og:description" content="[^"]*Spectra: Device Scanner/);
  }
  assert.match(plain('spectra-privacy.html'), /applies to Spectra: Device Scanner for iPhone/);
});

test('the default Classic icon and existing company logo mask use separate assets', () => {
  const page = text('spectra.html');
  const file = 'assets/images/spectra-classic.webp';
  const digest = createHash('sha256').update(readFileSync(join(root, file))).digest('hex');
  assert.equal(digest, 'b2189a15c1f3f1a566316ccce1e239ecdf1d7e5747e42b4ab1061af3e1e76e8b');
  assert.ok(page.includes('<img src="' + file + '?v=' + digest.slice(0, 12) + '" width="1024" height="1024"'));
  assert.match(page, /<image href="assets\/images\/spectra-icon\.png"/);
  assert.match(page, /Classic icon/);
});

test('Watch guidance distinguishes a short capture, receipt and addition to Sessions', () => {
  const guideText = topic('watch','handoff');
  const watch = plain('help/apple-watch.html');
  for (const source of [guideText, watch]) {
    contains(source, ['Saved sweeps', 'Queued for iPhone', 'Awaiting receipt', 'Received on iPhone',
      'Processed on iPhone', 'Added to Sessions', 'Settings → Preferences → Experimental Watch',
      'Remove Watch Copy', 'Retry Transfer']);
  }
  for (const copy of [watch, plain('spectra.html'), topic('watch', 'partial')]) {
    contains(copy, ['Finish Early', 'Saved on Watch', 'Retry Save', 'before leaving the result']);
    assert.doesNotMatch(copy, /saves a partial capture|keeps a partial capture/i);
  }
  contains(watch, ['Partial capture', 'Set up a Watch sweep', 'Retry Processing', 'Classic']);
  contains(plain('help/getting-started.html'), ['Apple Watch keeps Classic', 'privacy cover']);
  contains(plain('spectra.html'), ['Finish Early', 'Processed on iPhone', 'Added to Sessions',
    'Remove Watch Copy', 'Removing an unsent sweep can erase your only copy', 'The Watch keeps the Classic icon']);
});

test('the product page, Guide and findings help distinguish sightings from strength readings', () => {
  const findings = plain('help/findings.html');
  for (const body of [findings, plain('spectra.html'), topic('grouping', 'filters')]) {
    contains(body, ['Quick Check', 'Area Sweep', 'Repeatedly observed', 'at least three times',
      'Bluetooth', 'Apply', 'Clear filters', 'name search']);
  }
  for (const body of [findings, topic('bluetooth', 'persistence')]) {
    contains(body, ['Seen', 'Recent readings', 'starts over', 'signal-strength samples']);
  }
  contains(findings, ['Nearby broadcasts', 'different devices', 'replaces the measurement selections',
    'saved report and export scope stay the same']);
  contains(topic('grouping', 'unknown'), ['Nearby broadcasts', 'does not imply a shared device']);
  assert.ok(text('spectra.html').includes('help/findings.html#repeated-sightings'));
  assert.ok(text('help/findings.html').includes('id="repeated-sightings"'));
});

test('setup, saved results and troubleshooting describe recovery without implying data loss', () => {
  const setup = plain('help/getting-started.html');
  for (const body of [setup, topic('setup', 'welcome')]) {
    contains(body, ['Completed checks save to Sessions on this iPhone by default']);
  }
  for (const body of [setup, topic('setup', 'sources')]) contains(body, ['Review Bluetooth access']);
  contains(plain('help/sessions.html'), ['Imported · Synthetic example', 'Imported · Recorded results',
    'Expected label from an earlier check is read-only']);
  contains(plain('spectra.html'), ['same iPhone model', 'comparable coverage', 'matching recognition rules']);
  contains(plain('help/troubleshooting.html'), ['Review Coverage', 'Retry cleanup', 'temporary file only',
    'Saved sessions and copies you already shared stay intact', 'dismiss the sheet']);
  for (const body of [plain('guide.html'), plain('help/troubleshooting.html'), plain('help/contact.html')]) {
    contains(body, ['Email support', 'Copy email address']);
  }
});

test('Watch help distinguishes processing, availability and the risk of discarding the only copy', () => {
  const watch = plain('help/apple-watch.html');
  contains(watch, ['Processed on iPhone', 'Processed · Session unavailable', 'Added to Sessions',
    'Removing an unsent sweep can erase your only copy', 'active transfer', 'Discard Pending Sweep',
    'unsaved samples', 'What was checked']);
  contains(topic('watch','sessions-origin'), ['What was checked']);
  const gallery = plain('spectra.html').split('Follow the handoff.')[1].split('View full-size screen')[0];
  contains(gallery, ['Processed on iPhone', 'Sessions']);
  assert.doesNotMatch(gallery, /Added to Sessions/);
});
