/**
 * SliceFinder: runs on GitHub each time you upload (see .github/workflows/static.yml).
 * Copies the site into _site/ and adds one small page per restaurant and person:
 *   /restaurants/<slug>   /person/<slug>   /frozen/<slug>
 * You keep editing restaurant.html, profile.html and frozen.html as usual.
 */
const fs = require('fs'), path = require('path');
const OUT = '_site';
const SKIP = new Set([OUT, '.git', '.github', 'node_modules', 'build-pages.js', 'pages.json']);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const json = v => JSON.stringify(v).replace(/</g, '\\u003c');
const SAFE = /^[A-Za-z0-9_-]{1,100}$/;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
for (const f of fs.readdirSync('.')) if (!SKIP.has(f)) fs.cpSync(f, path.join(OUT, f), { recursive: true });
if (!fs.existsSync('pages.json')) { console.log('No pages.json yet: copied the site as it is.'); process.exit(0); }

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
console.log(`Built ${count} friendly pages.`);