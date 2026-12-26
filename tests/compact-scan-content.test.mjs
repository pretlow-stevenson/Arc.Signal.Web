import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {root} from '../scripts/site-files.mjs';
const text=file=>readFile(join(root,file),'utf8');
const guide=JSON.parse(await text('assets/data/spectra-guide.json'));
const setup=guide.articles.find(x=>x.content.id==='setup').content;

test('the Scan animation picker follows the native styles and respects Reduce Motion', async () => {
  const picker=setup.sections.find(x=>x.id==='scan-animation').body;
  const help=await text('help/getting-started.html');
  const product=await text('spectra.html');
  for (const body of [picker,help,product]) {
    for (const phrase of ['Scan animation','Scan Frame','default','Reduce Motion','signal strength']) {
      assert.ok(body.includes(phrase),phrase);
    }
  }
  for (const phrase of ['Double Helix','Contour Field','Pixel Tide','Lissajous','number of findings']) {
    assert.ok(picker.includes(phrase) && help.includes(phrase),phrase);
  }
});

test('candidate Guide describes the default Illustrated layout and keeps Compact available',async()=>{
  const compact=setup.sections.find(x=>x.id==='compact-scan').body;
  for(const phrase of ['**Settings** → **Preferences** → **Scan layout**','**Compact**','**Illustrated**',
    'Illustrated is the default','**General signal checks** groups Quick Check, Area Sweep and Monitor',
    '**Focused Bluetooth checks**','same checks, measurement choices and access requirements',
    'across launches','**Reset Spectra** restores Illustrated','**Which check should I use?**']){
    assert.ok(compact.includes(phrase),phrase);
  }
  const support=await text('help/getting-started.html');
  assert.match(support,/<strong>Settings → Preferences → Scan layout<\/strong>/);
  assert.match(support,/<strong>Illustrated<\/strong> is the default for fresh installs/);
  assert.match(support,/existing layout choices carry over/);
  assert.match(support,/when Wi-Fi is connected, choose <strong>Show Wi-Fi name<\/strong>/);
  assert.match(support,/The name replaces the button once available/);
  assert.match(support,/does not request coordinates for this action/);
  const publication=JSON.parse(await text('content/guide-publication.json'));
  assert.equal(publication.documentationVersion,guide.appVersion);
  assert.equal(publication.documentationBuild,guide.build);
  assert.match(publication.nativeSourceCommit,/^[a-f0-9]{40}$/);
});

test('Quick Check recap and saved pin help describe the candidate features accurately',async()=>{
  const product=await text('spectra.html');
  const findings=await text('help/findings.html');
  const sessions=await text('help/sessions.html');
  assert.match(product,/The recap shows the retained radio total/);
  assert.match(findings,/recap showing the retained radio total/);
  for(const body of [product,findings]){
    assert.match(body,/Signal breakdown/);
    assert.match(body,/individual findings[^.]*full results/);
    assert.doesNotMatch(body,/recap[^.]*highlight[^.]*finding/i);
  }
  assert.match(product,/Swipe right on an individual saved finding/);
  assert.match(sessions,/Swipe right on an individual finding in a saved session to reveal <strong>Pin<\/strong> or <strong>Unpin<\/strong>/);
  assert.match(sessions,/<strong>Pinned findings<\/strong> filter to find sessions that contain a pin/);
  assert.match(sessions,/Finding pins and personal finding notes stay on this iPhone and are excluded from exports/);
  assert.doesNotMatch(product,/iPhone Duo|unfolded|split panes/i);
});

test('the short mode comparison remains complete without empty reference blocks',async()=>{
  const comparison=guide.articles.find(x=>x.content.id==='choosingCheck').content;
  assert.deepEqual(comparison.sections.map(x=>x.id),['quick-check','area-sweep','monitor','focused-checks']);
  assert.equal(comparison.steps.length,0);assert.equal(comparison.technicalSections.length,0);
  const article=(await text('guide.html')).split('<article id="choosingCheck" class="guide-topic">')[1].split('</article>')[0];
  assert.match(article,/when Bluetooth is selected/);assert.match(article,/no background alerts/);
  assert.doesNotMatch(article,/What to try|Technical detail|<ol>/);
});

test('icon guidance and reset copy preserve confirmed-selection and default semantics',async()=>{
  const icons=setup.sections.find(x=>x.id==='app-icon').body;
  for(const phrase of ['**Classic** is the default on iPhone','Apple Watch always uses **Classic**','**Satin Monochrome**',
    '55 choices','checkmark identifies the icon confirmed by iOS',
    'confirmed icon also appears on Spectra’s privacy cover'])assert.ok(icons.includes(phrase),phrase);
  const policy=await text('spectra-privacy.html');
  assert.match(policy,/restore the default app icon/);
  assert.doesNotMatch(policy,/restore the <b class="ui-label">Classic<\/b> app icon/);
});
