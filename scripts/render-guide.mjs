import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';
import { root } from './site-files.mjs';
import { escapeHTML as escape, renderGuideInline as inline } from './guide-inline.mjs';

// Input is generated from Spectra's native Guide, never visitor-supplied HTML.
// Escape every value anyway: native help and public HTML have different contexts.
// Keep each platform's actual producer. Reusing earlier captures requires
// a review tied to the exact native Guide and both original manifests.
export function reviewedGallery(gallery, document, publication, review) {
  const producer = review.sources?.[gallery.platform];
  const accepted = review.schemaVersion === 2 && review.appVersion === document.appVersion
    && review.reviewedGuideBuild === document.build && review.reviewedGuideBuildIdentifier === document.buildIdentifier
    && review.reviewedGuideSourceCommit === publication.nativeSourceCommit
    && /^[a-f0-9]{40}$/.test(publication.nativeSourceCommit)
    && typeof review.reason === 'string' && review.reason.length > 100
    && gallery.appVersion === document.appVersion && /^[1-9]\d{3}$/.test(gallery.bundleBuild)
    && Number(gallery.bundleBuild) <= Number(document.build)
    && gallery.buildIdentifier === document.buildIdentifier.replace(/\d+$/, gallery.bundleBuild)
    && /^[a-f0-9]{40}$/.test(gallery.appSourceCommit)
    && (gallery.bundleBuild !== document.build || gallery.appSourceCommit === publication.nativeSourceCommit)
    && ['appVersion', 'bundleBuild', 'buildIdentifier', 'appSourceCommit']
      .every(key => typeof gallery[key] === 'string' && producer?.[key] === gallery[key])
    && Array.isArray(gallery.items) && new Set(gallery.items.map(shot => shot.id)).size === gallery.items.length;
  if (!accepted) return false;
  const reviewedItems = gallery.platform === 'watchOS' ? review.watchCaptureSources : review.iPhoneCaptureSources;
  if (!gallery.items.every(shot => ['sourceSHA256', 'pixelSHA256', 'outputSHA256'].every(key =>
    typeof shot[key] === 'string' && /^[a-f0-9]{64}$/.test(shot[key]) && reviewedItems?.[shot.id]?.[key] === shot[key]))) {
    return false;
  }
  if (gallery.platform === 'watchOS') {
    return gallery.items.length === 2 && gallery.items.every(shot => {
      const capture = shot.captureProducer;
      return ['watch-start', 'watch-complete'].includes(shot.id)
        && capture?.bundleIdentifier === 'dev.arcsignal.Spectra.watchkitapp'
        && isDeepStrictEqual(capture, review.itemSources?.watchOS?.[shot.id])
        && Object.entries(producer).every(([key, value]) => capture[key] === value);
    });
  }
  return gallery.platform === 'iOS' && gallery.bundleIdentifier === 'dev.arcsignal.Spectra'
    && ['runtimeInputManifestSHA256', 'bundleInfoPlistSHA256', 'bundleExecutableSHA256', 'bundleDebugRuntimeSHA256']
      .every(key => /^[a-f0-9]{64}$/.test(gallery[key]) && producer[key] === gallery[key])
    && gallery.items.length === 4;
}

async function releaseContext() {
  const publication = JSON.parse(await readFile(join(root, 'content/guide-publication.json'), 'utf8'));
  const review = JSON.parse(await readFile(join(root, 'docs/screenshot-content-review.json'), 'utf8'));
  const reviewedJSON = async file => {
    const bytes = await readFile(join(root, 'assets/data', file));
    if (createHash('sha256').update(bytes).digest('hex') !== review.reviewedSHA256?.[file]) {
      throw new Error(`Review the changed Guide or screenshot manifest before rendering: ${file}`);
    }
    return JSON.parse(bytes.toString('utf8'));
  };
  const document = await reviewedJSON('spectra-guide.json');
  const gallery = await reviewedJSON('spectra-screenshots.json');
  const watch = await reviewedJSON('spectra-watch-screenshots.json');
  const preview = publication.status === 'release-candidate';
  if (publication.schemaVersion !== 1 || !['release-candidate', 'released'].includes(publication.status)
    || publication.holds?.manualRelease !== preview || publication.holds?.websitePublication !== preview
    || !/^\d+\.\d+\.\d+$/.test(document.appVersion) || !/^[1-9]\d{3,}$/.test(document.build)
    || !/^[1-9]\d*[A-Z]+\d{4,}$/.test(document.buildIdentifier) || document.buildIdentifier.match(/\d+$/)[0] !== document.build
    || gallery.platform !== 'iOS' || !reviewedGallery(gallery, document, publication, review)
    || watch.platform !== 'watchOS' || !reviewedGallery(watch, document, publication, review)
    || publication.documentationVersion !== document.appVersion || publication.documentationBuild !== document.build
    || !/^\d+\.\d+\.\d+$/.test(publication.publicVersion) || !/^[1-9]\d{3,}$/.test(publication.publicBuild)
    || (publication.status === 'released' && (publication.publicVersion !== document.appVersion || publication.publicBuild !== document.build))
    || (preview && (Number(publication.publicBuild) >= Number(document.build)
      || publication.publicVersion.localeCompare(document.appVersion, 'en', { numeric: true }) >= 0))) {
    throw new Error('Guide publication review is stale or inconsistent. Confirm the public release before updating it.');
  }
  return { document, publication, gallery, preview };
}

export async function renderGuide() {
  return guideHTML(await releaseContext());
}

async function guideHTML({ document, publication }) {
  const styleRevision = async file => createHash('sha256').update(await readFile(join(root, file))).digest('hex').slice(0, 12);
  const product = await readFile(join(root, 'spectra.html'), 'utf8');
  const header = product.match(/<header\b[\s\S]*?<\/header>/)?.[0];
  const footer = product.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
  if (!header || !footer || document.schemaVersion !== 1 || !Array.isArray(document.articles)) throw new Error('Invalid guide source or site shell');
  if (document.supportURL !== 'https://arcsignal.app/support.html'
    || document.supportEmail !== 'support@arcsignal.dev') throw new Error('Unexpected support destination');
  const articles = document.articles;
  const seen = new Set();
  for (const { content: article } of articles) {
    if (!/^[a-z][A-Za-z]*$/.test(article.id) || seen.has(article.id)) throw new Error('Invalid or duplicate topic');
    seen.add(article.id);
  }
  const sections = items => items.map(item => `<section><h3>${escape(item.title)}</h3><p>${inline(item.body)}</p></section>`).join('\n');
  const html = `<!doctype html>
<html lang="en"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Spectra Guide — Arc Signal</title>
  <meta name="description" content="Learn to use Spectra: permissions, Bluetooth, magnetic readings, Monitor baselines, saved sessions, JSON exports, privacy and troubleshooting.">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <link rel="canonical" href="https://arcsignal.app/guide.html">
  <link rel="stylesheet" href="assets/css/site.css?v=${await styleRevision('assets/css/site.css')}">
  <link rel="stylesheet" href="assets/css/guide.css?v=${await styleRevision('assets/css/guide.css')}">
  <link rel="icon" href="assets/images/spectra-icon.png" type="image/png">
</head><body>
  <a class="skip-link" href="#main">Skip to content</a>
  ${header.replace('href="spectra.html" aria-current="page"', 'href="spectra.html"').replace('href="guide.html"', 'href="guide.html" aria-current="page"')}
  <main id="main" tabindex="-1" class="shell guide-page">
    <div class="guide-intro"><p class="eyebrow">Spectra / Guide</p><h1>Understand what<br>you’re <em>seeing.</em></h1>
    <p class="lead">Choose a topic for practical steps, clear explanations, and the limits that matter.</p>
    <p class="caption">Guide for version ${escape(document.appVersion)} · Build ${escape(document.buildIdentifier)} · Also available offline in the app.</p>${publication.status === 'release-candidate' ? `
    <p class="caption">This Guide covers the ${escape(document.appVersion)} release candidate. The public App Store version is ${escape(publication.publicVersion)}. Some screens and options described here are not yet in that version.</p>` : ''}
    <p class="caption">${escape(document.supportedHardware)} · ${escape(document.minimumOS)}</p>
    <p class="caption">Optional Experimental Watch companion · ${escape(document.minimumWatchOS)} · Paired iPhone required</p></div>
    <div class="guide-layout"><nav class="guide-contents" aria-label="Guide topics">
      <h2>Find an answer</h2>
      ${[...new Set(articles.map(a => a.category))].map(category => {
        const matching = articles.filter(a => a.category === category);
        return `<div class="guide-group"><h3>${escape(matching[0].categoryTitle)}</h3><ul>${matching.map(({ content: a }) => `<li><a href="#${escape(a.id)}">${escape(a.title)}</a></li>`).join('')}</ul></div>`;
      }).join('\n')}
      <a class="text-link" href="#support">Contact support</a>
    </nav><div class="guide-articles">
      ${articles.map(({ content: article }) => `<article id="${escape(article.id)}" class="guide-topic">
        <h2>${escape(article.title)}</h2><p class="guide-takeaway">${inline(article.takeaway)}</p>
        <aside class="guide-important"><strong>Important to know</strong><p>${inline(article.important)}</p></aside>
${article.steps.length ? `        <section><h3>What to try</h3><ol>${article.steps.map(step => `<li>${inline(step)}</li>`).join('')}</ol></section>` : ''}
        ${sections(article.sections)}
${article.technicalSections.length ? `        <details><summary>Technical detail</summary>${sections(article.technicalSections)}</details>` : ''}
        <a class="text-link" href="#main">Back to topics ↑</a>
      </article>`).join('\n')}
      <section id="support" class="guide-topic"><p class="eyebrow">A person can help</p><h2>Still have a question?</h2>
        <p>Visit the <a href="${escape(document.supportURL)}" rel="noreferrer">Arc Signal support site</a> or email <a href="mailto:${escape(document.supportEmail)}">${escape(document.supportEmail)}</a>. Include the scan mode, selected measurements, what happened, and what you expected.</p>
        <p>In Spectra, choose <b class="ui-label">Settings</b> → <b class="ui-label">Support information</b> → <b class="ui-label">Copy support information</b> for the version, build, iOS, hardware model, detection-engine revision, and catalog revision. It contains no scan data. Review screenshots and exports for personal information before sharing.</p>
        <p>Public support articles are hosted on Arc Signal’s website. Google Workspace handles support email; Zoho Desk handles support tickets and replies. Nothing is attached or sent automatically. For a credible security threat, use a trusted security contact rather than relying on a phone scan or waiting for product support.</p>
      </section>
    </div></div>
  </main>${footer}
</body></html>\n`;
  return html;
}

// Keep every visible version on the same release record. Validate every target
// before writing so a missing marker cannot leave a partial version change.
export function previewNotice(publication) {
  if (publication.status === 'released') return '';
  return `Spectra ${publication.documentationVersion} preview. The App Store version is ${publication.publicVersion}. Some features differ.`;
}

function replaceLabel(page, file, marker, label) {
  const start = `<!-- ${marker} -->`, end = `<!-- /${marker} -->`;
  const from = page.indexOf(start), to = page.indexOf(end);
  if (from < 0 || to < from + start.length || page.lastIndexOf(start) !== from || page.lastIndexOf(end) !== to
    || page.slice(from + start.length, to).includes('<')) throw new Error(`Invalid ${marker} label in ${file}`);
  return page.slice(0, from + start.length) + escape(label) + page.slice(to);
}

export async function renderVersionedPages() {
  const context = await releaseContext();
  const { gallery, publication, preview } = context;
  const version = gallery.appVersion + (preview ? ' preview' : '');
  const labels = {
    'index.html': preview
      ? `iPhone screen · ${version} (${gallery.buildIdentifier}) · Public: ${publication.publicVersion}`
      : `Spectra ${publication.publicVersion} · Illustrated Scan`,
    'spectra.html': preview
      ? ` iPhone screens captured on ${version} build ${gallery.buildIdentifier}. The public App Store version is ${publication.publicVersion}.`
      : '',
  };
  const pages = { 'guide.html': await guideHTML(context) };
  for (const [file, label] of Object.entries(labels)) {
    const page = await readFile(join(root, file), 'utf8');
    pages[file] = replaceLabel(page, file, 'spectra-version', label);
  }
  for (const file of ['spectra.html', 'spectra-privacy.html']) {
    const page = pages[file] ?? await readFile(join(root, file), 'utf8');
    pages[file] = replaceLabel(page, file, 'spectra-preview', preview ? ' · ' + previewNotice(publication) : '');
  }
  return pages;
}

if (process.argv[1]?.endsWith('render-guide.mjs')) {
  for (const [file, html] of Object.entries(await renderVersionedPages())) {
    if (await readFile(join(root, file), 'utf8') === html) continue;
    if (process.argv.includes('--check')) throw new Error(`${file} is stale. Run npm run guide.`);
    await writeFile(join(root, file), html);
  }
}
