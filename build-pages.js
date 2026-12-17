/**
 * SliceFinder: runs on GitHub each time you upload (see .github/workflows/static.yml).
 * Copies the site into _site/ and adds one small page per restaurant and person:
 *   /restaurants/<slug>   /person/<slug>   /frozen/<slug>   /headlines/<slug>
 * You keep editing restaurant.html, profile.html, frozen.html and news-post.html as usual.
 *
 * It also adds Google Analytics, the footer note and link-preview tags to every public page.
 */
const fs = require('fs'), path = require('path');
const OUT = '_site';
const SKIP = new Set([OUT, '.git', '.github', 'node_modules', 'build-pages.js', 'pages.json']);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const json = v => JSON.stringify(v).replace(/</g, '\\u003c');
const SAFE = /^[A-Za-z0-9_-]{1,100}$/;

// ── Traffic stats ────────────────────────────────────────────────
const GA_ID = 'G-ZSYWDS6MQT';
const NOT_COUNTED = new Set(['admin.html', 'fonts.html', 'sohungrysoscared.html', 'scared.html', 'egg.html']);
const GA_TAG = `  <script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>
  <script>window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${GA_ID}');</script>
`;
const NOTE = '';
// const NOTE = '<p style="font-size:11px;opacity:.7;margin:0;">We use Google Analytics cookies to see how the site is used.</p>';

// ── Link previews (what shows when someone texts or posts a link) ──
const SITE_URL = 'https://gregdodge.github.io/sf/';   // change to your domain at cutover
function previewTags(html) {
  const pick = (re, fallback) => ((html.match(re) || [])[1] || fallback).trim().replace(/"/g, '&quot;');
  // the preview picture already says "Find your slice!", so the home title is just the name
  const title = pick(/<title>([\s\S]*?)<\/title>/, 'SliceFinder').replace(/ - Find Your Slice$/i, '');
  return `  <meta property="og:type" content="website">
  <meta property="og:site_name" content="SliceFinder">
  <meta property="og:title" content="${title}">
  <meta property="og:image" content="${SITE_URL}images/share.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
`;
}

function addAnalytics(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) addAnalytics(file);
    else if (entry.name.endsWith('.html') && !(dir === OUT && NOT_COUNTED.has(entry.name))) {
      const html = fs.readFileSync(file, 'utf8');
      fs.writeFileSync(file, html.replace('</head>', () => previewTags(html) + GA_TAG + '</head>').replace('</footer>', () => NOTE + '</footer>'));
    }
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
for (const f of fs.readdirSync('.')) if (!SKIP.has(f)) fs.cpSync(f, path.join(OUT, f), { recursive: true });
if (!fs.existsSync('pages.json')) { addAnalytics(OUT); console.log('No pages.json yet: copied the site as it is.'); process.exit(0); }

// Turns restaurant.html / profile.html into a light template that loads its code from one shared file
function template(name) {
  let html = fs.readFileSync(`${name}.html`, 'utf8');
  const script = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  if (!script) throw new Error(`${name}.html: could not find <script type="module">`);
  fs.writeFileSync(`${OUT}/${name}.js`, script[1]);
  html = html.replace(script[0], () => `<script type="module" src="${name}.js"></script>`)
    .replace(/href="#"/g, 'href="javascript:void(0)"')
    .replace(/<title>[\s\S]*?<\/title>\s*/, '');
  return page => html.replace(/<head>/, () => `<head>\n  <base href="../">\n  <title>${esc(page.title)}</title>\n` +
    `  <meta name="description" content="${esc(page.description)}">\n  <link rel="canonical" href="${esc(page.path)}">\n` +
    `  <script>window.SF_PAGE = ${json(page.data)};</script>`);
}

const data = JSON.parse(fs.readFileSync('pages.json', 'utf8'));
let count = 0;
function write(folder, slug, html) {
  if (!SAFE.test(slug)) return;
  fs.writeFileSync(`${OUT}/${folder}/${slug}.html`, html);
  count++;
}
fs.mkdirSync(`${OUT}/restaurants`);
fs.mkdirSync(`${OUT}/person`);
const restaurant = template('restaurant'), profile = template('profile');
for (const [id, slug, name, city] of data.restaurants) {
  const where = city ? `${name}, ${city}` : name;
  write('restaurants', slug, restaurant({ title: `${where} – SliceFinder`, description: `Reviews and ratings for ${where} on SliceFinder.`, path: `restaurants/${slug}`, data: { id } }));
}
for (const [slug, name, uid, aliases] of data.people) {
  const html = profile({ title: `${name} – SliceFinder`, description: `Pizza reviews by ${name} on SliceFinder.`, path: `person/${slug}`, data: uid ? { uid } : { username: name } });
  [slug, ...aliases].forEach(s => write('person', s, html));
}
fs.mkdirSync(`${OUT}/frozen`);
const frozen = template('frozen');
for (const [id, slug, name] of data.frozen || []) {
  write('frozen', slug, frozen({ title: `${name} – SliceFinder`, description: `Reviews and ratings for ${name} on SliceFinder.`, path: `frozen/${slug}`, data: { pizza: id } }));
}
fs.mkdirSync(`${OUT}/headlines`);
const headline = template('news-post');
for (const [id, slug, title, excerpt] of data.headlines || []) {
  write('headlines', slug, headline({ title: `${title} – SliceFinder`, description: excerpt || `${title}: news from SliceFinder.`, path: `headlines/${slug}`, data: { post: id } }));
}
addAnalytics(OUT);
console.log(`Built ${count} friendly pages.`);