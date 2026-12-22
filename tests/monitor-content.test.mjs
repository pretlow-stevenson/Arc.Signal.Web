import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { root } from '../scripts/site-files.mjs';
import { renderSupport } from '../scripts/render-support.mjs';
import { guidePlainText } from '../scripts/guide-inline.mjs';
const text = file => readFile(join(root, file), 'utf8');
const plain = value => value.replace(/<[^>]+>/g, '').replaceAll('&amp;', '&').replace(/\s+/g, ' ');

test('public Monitor help follows the native recorded-count and fixed-snapshot contract', async () => {
  const guide = JSON.parse(await text('assets/data/spectra-guide.json'));
  const detection = guide.articles.find(article => article.content.id === 'detection').content;
  const overview = guidePlainText(detection.sections.find(section => section.id === 'monitor').body);
  for (const phrase of ['New identities recorded', 'excluding identities seen earlier in this Monitor session',
    'fixed activity snapshot while Monitor continues', 'Refresh activity to see later changes without resetting the baseline',
    'Stop Monitor opens the full retained inventory']) assert.ok(overview.includes(phrase), phrase);
  for (const file of ['content/support/findings.html', 'content/support/monitoring.html']) {
    const body = plain(await text(file));
    for (const phrase of ['New identities recorded', 'earlier in the same Monitor session',
      'View activity & help', 'snapshot', 'close and reopen',
      '40', 'physical devices', 'Stop Monitor', 'full retained inventory']) {
      assert.ok(body.toLowerCase().includes(phrase.toLowerCase()), `${file}: ${phrase}`);
    }
    assert.match(body, /(?:measurement|Monitor) continues/);
    assert.doesNotMatch(body, /three (?:dashboard )?counters|counts? can decrease as older events|must stop Monitor to (?:view|review)/i);
  }
  const monitor = plain(await text('content/support/monitoring.html'));
  for (const phrase of ['independent of the latest 40 retained events', 'fresh baseline, a quiet period, or inventory eviction',
    'fixed snapshot', 'Refresh activity', 'without changing your review status or baseline', 'Add 30 seconds to baseline', 'Unavailable, not zero', '45 seconds', 'Bonjour',
    'not required to read the activity snapshot']) {
    assert.ok(monitor.includes(phrase), phrase);
  }
  const activity = guide.articles.find(article => article.content.id === 'monitoring').content.sections
    .find(section => section.id === 'activity').body;
  for (const phrase of ['**Latest activity**', '**Mark latest activity reviewed**', '**What the labels mean**',
    'fixed snapshot', 'review status and the baseline unchanged']) assert.ok(activity.includes(phrase), phrase);
  assert.match(monitor, /The live Monitor screen shows the most recent change under Latest activity/);
  assert.match(monitor, /completed results include Change timeline after the check ends/);
  assert.match(monitor, /Mark latest activity reviewed/);
  assert.match(monitor, /Earlier builds call this Mark changes reviewed/);
  assert.match(monitor, /What the labels mean/);
  const generated = (await renderSupport()).get('help/monitoring.html');
  assert.deepEqual([...generated.matchAll(/<h2 id="(section-\d+)">([^<]+)<\/h2>/g)].map(match => [match[1], match[2]]), [
    ['section-1', 'Establish the starting comparison'], ['section-2', 'Read changes without overinterpreting them'],
    ['section-3', 'Acknowledge or restart intentionally'], ['section-4', 'Finish and review coverage'],
  ]);
});

test('Guide distinguishes the preview and public versions and names the current Monitor controls', async () => {
  const publication = JSON.parse(await text('content/guide-publication.json'));
  const guide = JSON.parse(await text('assets/data/spectra-guide.json'));
  assert.equal(publication.documentationVersion, guide.appVersion);
  assert.equal(publication.documentationBuild, guide.build);
  assert.ok(['released', 'release-candidate'].includes(publication.status));
  const preview = publication.status === 'release-candidate';
  assert.deepEqual(publication.holds, { manualRelease: preview, websitePublication: preview });
  assert.equal(publication.documentationVersion, '1.5.0');
  assert.equal(publication.documentationBuild, '1125');
  assert.equal(publication.nativeSourceCommit, '87144f818a8ed75532eb66cd004ac98c2ac3ca9f');
  if (preview) {
    assert.equal(publication.publicVersion, '1.4.2');
    assert.equal(publication.publicBuild, '1111');
    assert.match(await text('guide.html'), /This Guide covers the 1\.5\.0 release candidate\. The public App Store version is 1\.4\.2/);
  } else {
    assert.equal(publication.publicVersion, guide.appVersion);
    assert.equal(publication.publicBuild, guide.build);
    assert.doesNotMatch(await text('guide.html'), /release candidate|The public App Store version is/);
  }
  const product = plain(await text('spectra.html'));
  for (const phrase of ['New identities recorded', 'excludes identities seen earlier in this Monitor session',
    'fixed snapshot while measurement continues', 'full retained inventory']) {
    assert.ok(product.includes(phrase), phrase);
  }
});
