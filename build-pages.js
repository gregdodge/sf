/**
 * SliceFinder: runs on GitHub each time you upload (see .github/workflows/static.yml).
 * Copies the site into _site/ and adds one small page per restaurant and person:
 *   /restaurants/<slug>   /person/<slug>   /frozen/<slug>   /headlines/<slug>
 * and the "pizza by city / by state" pages the old site had:
 *   /listings/<state>-pizza-restaurants   /listings/<state>/<city>-pizza-restaurants
 * You keep editing restaurant.html, profile.html, frozen.html and news-post.html as usual.
 *
 * It also adds Google Analytics, the footer note and link-preview tags to every public page,
 * and writes sitemap.xml and robots.txt for search engines.
 */
const fs = require('fs'), path = require('path');
const OUT = '_site';
const SKIP = new Set([OUT, '.git', '.github', 'node_modules', 'tools', 'build-pages.js', 'pages.json']);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const json = v => JSON.stringify(v).replace(/</g, '\\u003c');
const SAFE = /^[A-Za-z0-9_-]{1,100}$/;
// same recipe export-map.js uses for restaurant addresses, so city addresses come out the same way
const slugify = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '').slice(0, 80);

// ── Traffic stats ────────────────────────────────────────────────
const GA_ID = 'G-ZSYWDS6MQT';
const NOT_COUNTED = new Set(['admin.html', 'fonts.html', 'sohungrysoscared.html', 'scared.html', 'egg.html']);
// The four template pages (restaurant.html, frozen.html, news-post.html, profile.html) are opened from links inside the site and then
// swap in their friendly address. Google's tag reports the page as soon as it loads (it reads that setting from the GA stream, so
// send_page_view: false does not stop it), which counted the template address. So on those pages the tag is not loaded here at all:
// each page loads it itself, with the final address in place, when it sends its first view.
// Built pages (/restaurants/..., /person/..., /frozen/..., /headlines/...) and every other page keep the normal tag.
const MANUAL_VIEWS = new Set(['restaurant.html', 'frozen.html', 'news-post.html', 'profile.html']);
const gaTag = manual => manual
  ? `  <script>window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} window.SF_GA_ID = '${GA_ID}';</script>\n`
  : `  <script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>
  <script>window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${GA_ID}');</script>
`;
const NOTE = '';
// const NOTE = '<p style="font-size:11px;opacity:.7;margin:0;">We use Google Analytics cookies to see how the site is used.</p>';

// ── Link previews (what shows when someone texts or posts a link) ──
const SITE_URL = 'https://gregdodge.github.io/sf/';   // change to your domain at cutover (keep the trailing slash)
function previewTags(html) {
  const pick = (re, fallback) => ((html.match(re) || [])[1] || fallback).trim().replace(/"/g, '&quot;');
  // the preview picture already says "Find your slice!", so the home title is just the name
  const title = pick(/<title>([\s\S]*?)<\/title>/, 'SliceFinder').replace(/ - Find Your Slice$/i, '');
  const description = pick(/<meta name="description" content="([^"]*)"/, '');
  const url = pick(/<link rel="canonical" href="([^"]*)"/, '');
  return `  <meta property="og:type" content="website">
  <meta property="og:site_name" content="SliceFinder">
  <meta property="og:title" content="${title}">
${description ? `  <meta property="og:description" content="${description}">\n` : ''}${url ? `  <meta property="og:url" content="${url}">\n` : ''}  <meta property="og:image" content="${SITE_URL}images/share.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
`;
}

let HUB_LINKS = '';   // quiet footer links to the browse page; filled in once that page is built
function addAnalytics(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) addAnalytics(file);
    else if (entry.name.endsWith('.html') && !(dir === OUT && NOT_COUNTED.has(entry.name))) {
      const html = fs.readFileSync(file, 'utf8');
      let out = html.replace('</head>', () => previewTags(html) + gaTag(dir === OUT && MANUAL_VIEWS.has(entry.name)) + '</head>').replace('</footer>', () => NOTE + '</footer>');
      // browse links go on the same line as the copyright; a footer with no <p> gets them as a line of their own
      out = /<\/p>\s*<\/footer>/.test(out) ? out.replace(/<\/p>(\s*)<\/footer>/, (m, sp) => HUB_LINKS + '</p>' + sp + '</footer>')
        : out.replace('</footer>', () => `<p>${HUB_LINKS}</p></footer>`);
      fs.writeFileSync(file, out);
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
    `  <meta name="description" content="${esc(page.description)}">\n  <link rel="canonical" href="${esc(SITE_URL + page.path)}">\n` +
    `  <script>window.SF_PAGE = ${json(page.data)};</script>`).replace('<footer>', () => (page.beforeFooter || '') + '<footer>');
}

const data = JSON.parse(fs.readFileSync('pages.json', 'utf8'));
let count = 0;
const urls = [SITE_URL, SITE_URL + 'news', SITE_URL + 'frozen'];   // for sitemap.xml: pages worth finding in a search
function write(folder, slug, html, listed = true) {
  if (!SAFE.test(slug)) return;
  fs.writeFileSync(`${OUT}/${folder}/${slug}.html`, html);
  count++;
  if (listed) urls.push(`${SITE_URL}${folder}/${slug}`);
}
const MIN_CITY = 3;       // a city gets its own page when it has at least this many spots
const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana',
  IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan',
  MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire',
  NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas',
  UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
const BY_NAME = Object.fromEntries(Object.entries(STATES).map(([ab, n]) => [n.toLowerCase(), ab]));
const stateOf = s => {   // "CA", "ca" or "California" all work
  const t = String(s || '').trim();
  if (STATES[t.toUpperCase()]) return t.toUpperCase();
  return BY_NAME[t.toLowerCase()] || null;
};
const niceCity = c => /[a-z]/.test(c) ? c.trim().replace(/^[a-z]/, m => m.toUpperCase())   // "palmer" -> "Palmer"
  : c.trim().toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());   // "SAN DIEGO" -> "San Diego"
// which cities get their own page, so each restaurant page can link to its city and state
const cityCount = new Map();
for (const row of data.restaurants) {
  const st = stateOf(row[4]), cs = slugify(row[3]).slice(0, 60);
  if (st && cs) cityCount.set(st + '/' + cs, (cityCount.get(st + '/' + cs) || 0) + 1);
}
function nearbyLinks(city, rawState) {
  const st = stateOf(rawState);
  if (!st) return '';
  const stateName = STATES[st], stateSlug = slugify(stateName), cs = slugify(city).slice(0, 60);
  const links = [];
  if (cs && cityCount.get(st + '/' + cs) >= MIN_CITY) links.push(`<a href="listings/${stateSlug}/${cs}-pizza-restaurants">${esc(niceCity(city))}</a>`);
  links.push(`<a href="listings/${stateSlug}-pizza-restaurants">${esc(stateName)}</a>`);
  return `  <p style="text-align:center;font-size:12px;color:#888;margin:24px 0;">More pizza in ${links.join(' &middot; ')}</p>\n`;
}
fs.mkdirSync(`${OUT}/restaurants`);
fs.mkdirSync(`${OUT}/person`);
const restaurant = template('restaurant'), profile = template('profile');
for (const [id, slug, name, city, state] of data.restaurants) {
  const where = city ? `${name}, ${city}` : name;
  write('restaurants', slug, restaurant({ title: `${where} – SliceFinder`, description: `Reviews and ratings for ${where} on SliceFinder.`, path: `restaurants/${slug}`, data: { id }, beforeFooter: nearbyLinks(city, state) }));
}
for (const [slug, name, uid, aliases] of data.people) {
  const html = profile({ title: `${name} – SliceFinder`, description: `Pizza reviews by ${name} on SliceFinder.`, path: `person/${slug}`, data: uid ? { uid } : { username: name } });
  [slug, ...aliases].forEach((s, i) => write('person', s, html, i === 0));   // old spellings point to the same page
}
fs.mkdirSync(`${OUT}/frozen`);
const frozen = template('frozen');
const frozenSlugs = new Set((data.frozen || []).map(f => f[1]));
for (const [id, slug, name] of data.frozen || []) {
  const html = frozen({ title: `${name} – SliceFinder`, description: `Reviews and ratings for ${name} on SliceFinder.`, path: `frozen/${slug}`, data: { pizza: id } });
  write('frozen', slug, html);
  // the old site had no "-frozen-pizza" on the end, so /frozen/american-flatbread still works
  const old = slug.replace(/-frozen-pizza$/, '');
  if (old !== slug && !frozenSlugs.has(old)) write('frozen', old, html, false);
}
fs.mkdirSync(`${OUT}/headlines`);
const headline = template('news-post');
for (const [id, slug, title, excerpt] of data.headlines || []) {
  write('headlines', slug, headline({ title: `${title} – SliceFinder`, description: excerpt || `${title}: news from SliceFinder.`, path: `headlines/${slug}`, data: { post: id } }));
}

// ── Pizza by city and by state ───────────────────────────────────
// Same addresses as the old site:  /listings/<state>-pizza-restaurants
//                                  /listings/<state>/<city>-pizza-restaurants
// Built from pages.json (needs the state, zip, phone, address and rating columns that export-map.js saves).
const plural = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : (many || one + 's')}`;
const news = fs.existsSync('news.html') ? fs.readFileSync('news.html', 'utf8') : '';
const navHtml = ((news.match(/<nav[\s\S]*?<\/nav>\s*<script src="nav\.js[^"]*"><\/script>/) || [''])[0] ||
  '<nav class="navbar navbar-inverse"><div class="container-fluid"><div class="navbar-header"><a class="navbar-brand" href="index.html">SliceFinder</a></div></div></nav>')
  .replace('<li class="active">', '<li>').replace('<li><a href="index.html">Restaurants', '<li class="active"><a href="index.html">Restaurants');
const footerHtml = (news.match(/<footer>[\s\S]*?<\/footer>/) || ['<footer><p>SliceFinder</p></footer>'])[0];
const cssHref = (news.match(/href="(styles\.css[^"]*)"/) || [, 'styles.css'])[1];   // same version tag as the other pages

function shell({ title, description, path: where, depth, heading, body }) {
  return `<!DOCTYPE html>
<html class="pg-news pg-listing" lang="en">
<head>
${depth ? `  <base href="${'../'.repeat(depth)}">\n` : ''}  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(SITE_URL + where)}">
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="shortcut icon" type="image/png" href="https://gregdodge.github.io/sf/images/slice-icon.png">
  <link rel="apple-touch-icon" sizes="180x180" href="https://gregdodge.github.io/sf/images/slice-icon.png">
  <link rel="stylesheet" href="https://maxcdn.bootstrapcdn.com/bootstrap/3.4.1/css/bootstrap.min.css">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css?family=Alfa%20Slab%20One">
  <link rel="stylesheet" href="${cssHref}">
</head>
<body>
  ${navHtml}
  <div id="news-header"><span>${esc(heading)}</span></div>
  <div class="page-container">
${body}
  </div>
  ${footerHtml}
</body>
</html>
`;
}

const stars = (rating, n) => {
  const k = Math.min(5, Math.max(0, Math.round(rating)));
  return `<span class="li-stars">${'★'.repeat(k)}${'☆'.repeat(5 - k)}</span> ${Number(rating).toFixed(1)} (${plural(n, 'review')})`;
};
const byRating = (a, b) => ((b.count > 0) - (a.count > 0)) || (b.rating - a.rating) || (b.count - a.count) || a.name.localeCompare(b.name);

function item(r, st) {
  const place = [r.address, r.cityName].filter(Boolean).join(', ') + `, ${st}` + (r.zip ? ` ${r.zip}` : '') + (r.phone ? ` | ${r.phone}` : '');
  return `      <li class="listing-item">
        <div class="li-main">
          <a class="li-name" href="restaurants/${r.slug}">${esc(r.name)}</a>
          <div class="li-addr">${esc(place)}</div>
          <div class="li-rating">${r.count > 0 ? stars(r.rating, r.count) : '<span class="li-none">No ratings yet</span>'}</div>
        </div>
        <a class="li-rate" href="restaurants/${r.slug}">${r.count > 0 ? 'See reviews' : 'Rate it'}</a>
      </li>`;
}

function listingPages() {
  const states = new Map();      // ST -> Map(citySlug -> { names: Map(spelling -> n), spots: [] })
  let skipped = 0;
  for (const row of data.restaurants) {
    const [id, slug, name, city, rawState, zip, phone, address, rating, reviews] = row;
    const st = stateOf(rawState), citySlug = slugify(city).slice(0, 60);
    if (!st || !citySlug || !name || !SAFE.test(slug)) { skipped++; continue; }
    if (!states.has(st)) states.set(st, new Map());
    const cities = states.get(st);
    if (!cities.has(citySlug)) cities.set(citySlug, { names: new Map(), spots: [] });
    const c = cities.get(citySlug);
    c.names.set(city.trim(), (c.names.get(city.trim()) || 0) + 1);
    c.spots.push({ slug, name, zip: String(zip || ''), phone: String(phone || ''), address: String(address || ''),
      rating: Number(rating) || 0, count: Number(reviews) || 0, cityName: '' });
  }
  if (!states.size) return { made: 0, skipped };

  fs.mkdirSync(`${OUT}/listings`);
  const hub = [];
  let made = 0;
  const put = (folder, file, html) => {
    if (!SAFE.test(file)) return;
    fs.mkdirSync(`${OUT}/${folder}`, { recursive: true });
    fs.writeFileSync(`${OUT}/${folder}/${file}.html`, html);
    urls.push(`${SITE_URL}${folder}/${file}`);
    made++;
  };

  for (const [st, cities] of [...states].sort()) {
    const stateName = STATES[st], stateSlug = slugify(stateName);
    for (const c of cities.values()) {   // most common spelling of the city name
      c.name = niceCity([...c.names].sort((a, b) => b[1] - a[1])[0][0]);
      c.spots.forEach(s => { s.cityName = c.name; });
      c.spots.sort(byRating);
    }
    const all = [...cities].map(([slug, c]) => ({ slug, ...c }));
    const big = all.filter(c => c.spots.length >= MIN_CITY).sort((a, b) => a.name.localeCompare(b.name));
    const small = all.filter(c => c.spots.length < MIN_CITY).sort((a, b) => a.name.localeCompare(b.name));
    const total = all.reduce((n, c) => n + c.spots.length, 0);
    const stateUrl = `listings/${stateSlug}-pizza-restaurants`;
    hub.push({ st, stateName, stateSlug, total, big });

    // one page per city
    for (const c of big) {
      const n = c.spots.length, rated = c.spots.filter(s => s.count > 0).length;
      const top = c.spots.slice(0, 3).map(s => s.name);
      const nearby = big.filter(o => o !== c).sort((a, b) => b.spots.length - a.spots.length).slice(0, 12).sort((a, b) => a.name.localeCompare(b.name));
      const body = `    <div class="listing-crumbs"><a href="index.html">Restaurants</a> &raquo; <a href="${stateUrl}">${esc(stateName)}</a> &raquo; ${esc(c.name)}</div>
    <p class="listing-intro">SliceFinder lists ${plural(n, 'pizza restaurant')} in ${esc(c.name)}, ${esc(stateName)}${rated ? `, ${rated} of them with ratings and reviews from SliceFinder visitors` : ''}. Tap a name for the full page, a map and reviews.</p>
    <ol class="listing-list">
${c.spots.map(s => item(s, st)).join('\n')}
    </ol>
${nearby.length ? `    <h2 class="listing-sub">More pizza in ${esc(stateName)}</h2>
    <ul class="listing-cities">
${nearby.map(o => `      <li><a href="listings/${stateSlug}/${o.slug}-pizza-restaurants">${esc(o.name)}</a> <span>${o.spots.length}</span></li>`).join('\n')}
    </ul>` : ''}
    <p class="listing-intro"><a href="${stateUrl}">All pizza restaurants in ${esc(stateName)} &rsaquo;</a></p>`;
      put(`listings/${stateSlug}`, `${c.slug}-pizza-restaurants`, shell({
        title: `Pizza Restaurants in ${c.name}, ${stateName} – SliceFinder`,
        description: `${plural(n, 'pizza restaurant')} in ${c.name}, ${stateName}, including ${top.join(', ')}. Addresses, phone numbers, ratings and reviews on SliceFinder.`,
        path: `listings/${stateSlug}/${c.slug}-pizza-restaurants`, depth: 2, heading: `Pizza Restaurants in ${c.name}, ${stateName}`, body }));
    }

    // the state page: cities, best rated, and the spots in towns too small for their own page
    const best = all.flatMap(c => c.spots).filter(s => s.count > 0).sort(byRating).slice(0, 25);
    const smallSpots = small.flatMap(c => c.spots.map(s => ({ ...s, town: c.name }))).slice(0, 600);
    const body = `    <div class="listing-crumbs"><a href="index.html">Restaurants</a> &raquo; ${esc(stateName)}</div>
    <p class="listing-intro">SliceFinder lists ${plural(total, 'pizza restaurant')} in ${plural(all.length, 'city and town', 'cities and towns')} across ${esc(stateName)}.${big.length ? ` Pick a city below to see every spot there${small.length ? '; spots in smaller towns are listed at the bottom' : ''}.` : ''}</p>
${big.length ? `    <h2 class="listing-sub">Cities</h2>
    <ul class="listing-cities">
${big.map(c => `      <li><a href="listings/${stateSlug}/${c.slug}-pizza-restaurants">${esc(c.name)}</a> <span>${c.spots.length}</span></li>`).join('\n')}
    </ul>` : ''}
${best.length ? `    <h2 class="listing-sub">Top rated in ${esc(stateName)}</h2>
    <ol class="listing-list">
${best.map(s => item(s, st)).join('\n')}
    </ol>` : ''}
${smallSpots.length ? `    <h2 class="listing-sub">${big.length ? 'More places' : 'Places'} in ${esc(stateName)}</h2>
    <ul class="listing-more">
${smallSpots.map(s => `      <li><a href="restaurants/${s.slug}">${esc(s.name)}</a> <span>${esc(s.town)}</span></li>`).join('\n')}
    </ul>` : ''}`;
    put('listings', `${stateSlug}-pizza-restaurants`, shell({
      title: `Pizza Restaurants in ${stateName} – SliceFinder`,
      description: `Find pizza in ${stateName}: ${plural(total, 'pizza restaurant')} in ${plural(all.length, 'city and town', 'cities and towns')}, with addresses, ratings and reviews on SliceFinder.`,
      path: stateUrl, depth: 1, heading: `Pizza Restaurants in ${stateName}`, body }));
  }
  // the browse page: every state, then every city, so footer links can reach all of it from any page
  hub.sort((a, b) => a.stateName.localeCompare(b.stateName));
  const stateChips = hub.map(h => `      <li><a href="listings/${h.stateSlug}-pizza-restaurants">${esc(h.stateName)}</a> <span>${h.total.toLocaleString('en-US')}</span></li>`).join('\n');
  const cityBlocks = hub.filter(h => h.big.length).map(h => `    <h3 class="listing-state"><a href="listings/${h.stateSlug}-pizza-restaurants">${esc(h.stateName)}</a></h3>
    <ul class="listing-cities">
${h.big.map(c => `      <li><a href="listings/${h.stateSlug}/${c.slug}-pizza-restaurants">${esc(c.name)}</a> <span>${c.spots.length}</span></li>`).join('\n')}
    </ul>`).join('\n');
  const body = `    <div class="listing-crumbs"><a href="index.html">Restaurants</a> &raquo; Browse</div>
    <p class="listing-intro">Find pizza by state or by city. SliceFinder lists ${plural(hub.reduce((n, h) => n + h.total, 0), 'pizza restaurant')} across the US.</p>
    <h2 class="listing-sub" id="states">By state</h2>
    <ul class="listing-cities">
${stateChips}
    </ul>
    <h2 class="listing-sub" id="cities">By city</h2>
${cityBlocks}`;
  fs.writeFileSync(`${OUT}/listings.html`, shell({
    title: 'Browse Pizza Restaurants by State and City – SliceFinder',
    description: `Browse ${plural(hub.reduce((n, h) => n + h.total, 0), 'pizza restaurant')} by state and city, with addresses, ratings and reviews on SliceFinder.`,
    path: 'listings', depth: 0, heading: 'Pizza by State and City', body }));
  urls.push(`${SITE_URL}listings`);
  made++;
  HUB_LINKS = `<span style="font-size:12px;opacity:.85;"> &middot; <a href="listings#states" style="color:inherit;">Pizza by state</a> &middot; <a href="listings#cities" style="color:inherit;">Pizza by city</a></span>`;
  return { made, skipped };
}
const listing = listingPages();
count += listing.made;

// ── For search engines ───────────────────────────────────────────
// robots.txt only counts when it sits at the top of the domain, so it starts working once the site is on slicefinder.com
fs.writeFileSync(`${OUT}/robots.txt`, `User-agent: *\nAllow: /\nDisallow: /admin.html\n\nSitemap: ${SITE_URL}sitemap.xml\n`);
fs.writeFileSync(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map(u => `<url><loc>${esc(u)}</loc></url>`).join('\n') + `\n</urlset>\n`);
if (urls.length > 50000) console.warn(`sitemap.xml has ${urls.length} addresses; Google's limit is 50,000 per file.`);

addAnalytics(OUT);
console.log(`Built ${count} friendly pages (${listing.made} city and state pages), ${urls.length} addresses in sitemap.xml.`);
if (listing.skipped) console.log(`${listing.skipped} restaurants left out of the city and state pages (no recognizable state or city yet).`);