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
    for (const phrase of ['Scan animation','Scan Frame','default','Reduce Motion']) {
      assert.ok(body.includes(phrase),phrase);
    }
  }
  for (const body of [help,product]) assert.match(body,/cannot measure signal strength/);
  assert.match(picker,/Use the readings for measurements/);
  assert.match(picker,/cannot tell you what is nearby/);
  for (const body of [help, picker]) {
    assert.match(body,/expand arrows/);
    assert.doesNotMatch(body,/movement is independent of|Contour Field/);
  }
  for (const phrase of ['Double Helix','Living Contour','Pixel Tide','Lissajous','changes from the magnetic reference','Tapered Ends']) {
    assert.ok(picker.includes(phrase) && help.includes(phrase),phrase);
  }
});

test('magnetic comparisons, bookmarks and icon colors follow the current Guide',async()=>{
  const magnetic=guide.articles.find(a=>a.content.id==='magnetic').content;
  const section=id=>magnetic.sections.find(s=>s.id===id).body;
  const start=await text('help/getting-started.html');
  for (const color of ['Cobalt','Black','Crimson','Burnt Orange','Teal','Violet']) {
    assert.ok(start.includes(color));
    assert.ok(setup.sections.find(x=>x.id==='app-icon').body.split('**Rolled Paint**')[1].includes('**'+color+'**'));
  }
  for (const body of [section('studio'),await text('help/magnetic-meter.html')]) {
    for (const phrase of ['Set A','more than two seconds','gap or reference change']) assert.ok(body.includes(phrase),phrase);
  }
  for (const body of [section('moments'),await text('help/sessions.html')]) assert.match(body,/24 moments, one per second/);
  for (const body of [start,setup.sections.find(s=>s.id==='action-feedback').body]) {
    assert.match(body,/Action haptics/);
    assert.match(body,/skips taps that could disturb magnetic readings/);
  }
  for (const body of [start,await text('spectra.html')]) assert.match(body,/Jump to Collection/);
  assert.match(await text('spectra-privacy.html'),/Marked moments save elapsed times/);
});

test('Illustrated and Compact share the walkthrough and four checks below Quick Check',async()=>{
  const compact=setup.sections.find(x=>x.id==='compact-scan').body;
  for(const phrase of ['**Settings** → **Preferences** → **Scan layout**','**Compact**','**Illustrated**',
    'Illustrated is the default','**Guided Walkthrough** follows **Quick Check**',
    'same checks, measurement choices and access requirements',
    'across launches','**Reset Spectra** restores Illustrated','**Which check should I use?** in **Guide**']){
    assert.ok(compact.includes(phrase),phrase);
  }
  const support=await text('help/getting-started.html');
  for (const body of [compact,support.replaceAll('&amp;','&')]) {
    for (const label of ['Area Sweep','Monitor This Area','Smart Glasses','Watches & Wearables',
      'two columns','single column','larger text']) assert.ok(body.includes(label),label);
    assert.doesNotMatch(body,/General signal checks|Focused Bluetooth checks/);
  }
  assert.match(support,/<strong>Guided Walkthrough<\/strong> just below <strong>Quick Check<\/strong>/);
  assert.match(support,/Bluetooth for 30 seconds and shows possible matches first/);
  for (const page of ['index.html','spectra.html']) {
    const home=await text(page);
    assert.match(home,/aria-describedby="scan-preview"><img [^>]*alt="[^"]*Quick Check[^"]*Guided Walkthrough[^"]*grid[^"]*New in Spectra[^"]*Highlights[^"]*"[^>]*id="scan-preview"/);
  }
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

test('the Scan preview reserves a separate caption row below the entire screenshot on desktop and mobile',async()=>{
  const css=await text('assets/css/site.css');
  assert.match(css,/\.product-card-visual \{[^}]*grid-template-rows: 1fr auto;/);
  assert.doesNotMatch(css,/\.product-card-visual \{[^}]*\b(?:height|max-height):/);
  assert.doesNotMatch(css,/\.visual-caption \{[^}]*position: absolute/);
  assert.match(css,/@media \(max-width: 760px\)[^@]*\.product-card-visual img \{[^}]*width: min\(\d+px, \d+%\)/);
});

test('Highlights opens saved sessions on Scan and the check comparison stays in Guide',async()=>{
  const highlights=setup.sections.find(s=>s.id==='highlights').body;
  const layout=setup.sections.find(s=>s.id==='compact-scan').body;
  const gettingStarted=await text('help/getting-started.html');
  const sessions=await text('help/sessions.html');
  const product=await text('spectra.html');
  const privacy=await text('spectra-privacy.html');
  for (const body of [highlights,gettingStarted,product,privacy]) {
    assert.ok(body.includes('Show tips in Highlights'));
  }
  for (const body of [layout,gettingStarted,product]) {
    assert.doesNotMatch(body,/Which check should I use\?[^.]{0,40}below the (?:four checks|card)/i);
  }
  for (const body of [highlights,gettingStarted,sessions,product]) {
    assert.match(body,/up to five saved sessions/i);
    assert.match(body,/Touch and hold/i);
    if (body === highlights) {
      assert.match(body,/\*\*Pin to Highlights\*\*/);
      assert.match(body,/first among saved checks, after any tip/);
    } else {
      assert.match(body,/pin [^.]{1,32}to the front/i);
    }
  }
  for (const body of [gettingStarted,product]) assert.match(body,/guide\.html#choosingCheck">Which check should I use\?/);
  for (const name of ['All sessions','New in Spectra','Explore Highlights','Undo','Recheck saved signals']) {
    assert.ok(highlights.includes(`**${name}**`),name);
  }
  assert.match(highlights,/14 days/);
  for (const body of [highlights,gettingStarted]) assert.match(body,/VoiceOver[^.]*page indicator/);
  const findings=await text('help/findings.html');
  for (const name of ['Why this appeared','Explore the clues','Why this matched']) {
    assert.ok(findings.includes(`<strong>${name}</strong>`),name);
  }
  assert.ok(sessions.includes('<strong>All sessions</strong>'));
  for (const action of ['Pin to Highlights','Replace pinned session','Unpin from Highlights',
    'Repeat this check','Recheck saved signals']) {
    assert.ok(sessions.includes(`<strong>${action}</strong>`),action);
  }
  assert.ok(gettingStarted.includes('<strong>Explore Highlights</strong>'));
  assert.match(gettingStarted,/pin a session[^.]*<strong>Action haptics<\/strong>/);
  assert.match(gettingStarted,/14 days after it first appears[^<]*\. Tap [^.]*<strong>Undo<\/strong>/);
  assert.ok(product.includes('href="help/getting-started.html#highlights"'));
  assert.ok(product.includes('href="help/sessions.html#session-highlights"'));
  assert.ok(product.includes('href="help/sessions.html#repeat-or-recheck"'));
  assert.match(sessions,/<strong>Recheck saved signals<\/strong>, then <strong>Recheck session<\/strong>[^<]*No new measurements are taken/);
  assert.match(privacy,/reads saved evidence locally to prepare Highlights/);
  assert.match(privacy,/Custom session names, notes, locations and individual device names stay off the cards/);
  assert.match(privacy,/Update tips come with the app/);
});

test('Library, comparison eligibility and preset privacy are explicit',async()=>{
  const library=guide.articles.find(x=>x.content.id==='sessions').content;
  const section=id=>library.sections.find(x=>x.id===id).body;
  const help=await text('help/sessions.html');
  for (const body of [help,section('organize'),await text('spectra.html')]) {
    for (const phrase of ['Library','Space']) assert.ok(body.includes(phrase),phrase);
  }
  for (const body of [help,section('compare-sessions')]) {
    for (const phrase of ['Bluetooth','earlier checks','recognition rules']) assert.ok(body.includes(phrase),phrase);
  }
  for (const body of [help,section('review-library')]) {
    for (const phrase of ['name or category','Revisit','Reviewed','Review status starts fresh']) assert.ok(body.includes(phrase),phrase);
  }
  for (const body of [await text('help/getting-started.html'),setup.sections.find(x=>x.id==='presets').body]) {
    assert.match(body,/Presets/);
    assert.match(body,/cannot grant permissions or turn on location tagging/);
  }
  const policy=await text('spectra-privacy.html');
  assert.match(policy,/Group membership and review status stay out of exports and AI explanations/);
  assert.match(policy,/Deleting sessions keeps presets/);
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
  assert.deepEqual(comparison.sections.map(x=>x.id),['quick-check','walkthrough','area-sweep','monitor','focused-checks']);
  assert.equal(comparison.steps.length,0);assert.equal(comparison.technicalSections.length,0);
  const article=(await text('guide.html')).split('<article id="choosingCheck" class="guide-topic">')[1].split('</article>')[0];
  assert.match(article,/when Bluetooth is selected/);assert.match(article,/no background alerts/);
  assert.doesNotMatch(article,/What to try|Technical detail|<ol>/);
});

test('walkthrough, PDF handoff and iPhone lock stay scoped to their documented workflows',async()=>{
  const article=id=>guide.articles.find(x=>x.content.id===id).content;
  const section=(id,name)=>article(id).sections.find(s=>s.id===name).body;
  const privacy=await text('spectra-privacy.html');
  const start=await text('help/getting-started.html');
  const product=await text('spectra.html');
  const sessions=await text('help/sessions.html');
  const comparison=article('choosingCheck');
  assert.ok(start.includes(`href="/guide.html#${comparison.id}">${comparison.title}</a>`));
  assert.doesNotMatch(start,/Look for “Compare checks and walkthroughs/);
  assert.ok(product.includes('href="help/getting-started.html#guided-walkthrough"'));
  for (const action of ['Review Stops','Start 30-second check','Return to Walkthrough','Mark Reviewed',
    'Resume Walkthrough','View Walkthrough Recap','Recheck This Stop']) {
    assert.ok(start.includes(`<strong>${action}</strong>`),action);
    assert.ok(section('setup','walkthrough-steps').includes(`**${action}**`),action);
  }
  assert.ok(sessions.includes('href="/help/getting-started.html#guided-walkthrough"'));
  for (const body of [section('choosingCheck','walkthrough'),start,product]) {
    assert.match(body,/two to six stops/);
    assert.match(body,/30-second Bluetooth Quick Check/);
  }
  for (const body of [privacy,start,product,section('privacy','lock')]) {
    assert.match(body,/App Lock/);
    assert.match(body,/Face ID, Touch ID or/);
    assert.match(body,/background/);
  }
  assert.match(privacy,/never receives your passcode or biometric data/);
  assert.match(privacy,/stop names, plan and recaps in memory/);
  const exporting=article('exporting');
  assert.equal(exporting.title,'Analyze findings and share reports');
  assert.equal(exporting.navigationTitle,'Analysis & export');
  for (const body of [sessions,product,await text('guide.html')]) {
    assert.match(body,/guide.html#exporting|href="#exporting"/);
    assert.ok(body.includes(exporting.title));
  }
  for (const body of [section('exporting','selected-pdf'),privacy,product,sessions]) {
    for (const phrase of ['Create PDF report','up to 24','confidence labels','identifiers','exact times','locations']) {
      assert.ok(body.includes(phrase),phrase);
    }
  }
  assert.match(sessions,/Preview PDF/);
  assert.match(privacy,/Share PDF/);
});

test('icon guidance and reset copy preserve confirmed-selection and default semantics',async()=>{
  const icons=setup.sections.find(x=>x.id==='app-icon').body;
  for(const phrase of ['**Classic** is the default on iPhone','Apple Watch always uses **Classic**','**Satin Monochrome**',
    '61 choices','**Rolled Paint**','**Jump to Collection**','checkmark identifies the icon confirmed by iOS',
    'confirmed icon also appears on Spectra’s privacy cover'])assert.ok(icons.includes(phrase),phrase);
  const policy=await text('spectra-privacy.html');
  assert.match(policy,/restore the default app icon/);
  assert.doesNotMatch(policy,/restore the <b class="ui-label">Classic<\/b> app icon/);
});
