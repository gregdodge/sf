/**
 * SliceFinder: make the two files the site is built from (runs on GitHub, see refresh.yml).
 *
 *   node tools/export-data.js      needs the FIREBASE_SERVICE_ACCOUNT secret
 *
 *   map-data.json  restaurant pins for the map
 *   pages.json     friendly addresses for restaurants, people, frozen pizzas and headlines,
 *                  plus the state, zip, phone, address and rating the city and state pages show
 *
 * Both files are written to the top folder of the site (next to index.html).
 * Each run reads every restaurant and review once. It also saves a "slug" on
 * any restaurant or reviewer that does not have one yet.
 */
const admin = require('firebase-admin');
const fs = require('fs'), path = require('path');
const TOP = path.join(__dirname, '..');   // the site's top folder
if (!process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set (it comes from the repository secret).');
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
const round = n => Math.round(n * 1e5) / 1e5; // about 1 metre
const millis = t => (t && t.toMillis ? t.toMillis() : 0);
const slugify = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '').slice(0, 80);
const SAFE = /^[A-Za-z0-9_-]{1,100}$/;

// Gives each entry its own address. Addresses already saved are kept.
function assign(list, fallback) {
  const taken = new Set();
  list.sort((a, b) => a.age - b.age || a.id.localeCompare(b.id));
  for (const e of list) {
    if (e.saved && SAFE.test(e.saved) && !taken.has(e.saved.toLowerCase())) {
      e.slug = e.saved; taken.add(e.slug.toLowerCase());
    }
  }
  for (const e of list) {
    if (e.slug) continue;
    const base = slugify(e.text) || fallback;
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    e.slug = slug; taken.add(slug); e.isNew = true;
  }
}

async function saveSlugs(collection, entries) {
  const fresh = entries.filter(e => e.isNew);
  for (let i = 0; i < fresh.length; i += 400) {
    const batch = db.batch();
    fresh.slice(i, i + 400).forEach(e => batch.set(db.collection(collection).doc(e.id), { slug: e.slug }, { merge: true }));
    await batch.commit();
  }
  return fresh.length;
}

async function main() {
  const generatedAt = Date.now();
  const [restSnap, revSnap, userSnap, frozenSnap, newsSnap] = await Promise.all(
    ['restaurants', 'reviews', 'users', 'frozen_pizzas', 'news'].map(c => db.collection(c).get()));

  const rows = [], places = [];
  let noLocation = 0;
  restSnap.forEach(d => {
    const r = d.data();
    places.push({ id: d.id, saved: r.slug, text: `${r.name || ''} ${r.city || ''}`, age: millis(r.createdAt), name: r.name || '', city: r.city || '',
      state: r.state || '', zip: r.zip || '', phone: r.phone || '', address: r.address || '', rating: r.avgRating ?? null, reviews: r.reviewCount || 0 });
    const lat = Number(r.lat), lng = Number(r.lng);
    if (!lat || !lng) { noLocation++; return; }
    rows.push([d.id, r.name || '', round(lat), round(lng), r.avgRating ?? null, r.reviewCount || 0,
      r.address || '', r.city || '', r.tags || [], r.hours || null,
      r.createdAt?.toMillis ? r.createdAt.toMillis() : null]);
  });
  if (!rows.length) throw new Error('No restaurants found, so the old files were left alone.');
  assign(places, 'restaurant');

  // People: everyone who has written a review
  const users = new Map();
  userSnap.forEach(d => users.set(d.id, d.data()));
  const people = new Map(); // key: uid, or "name:<username>" for people who have not signed up
  const reviews = [];
  revSnap.forEach(d => reviews.push({ id: d.id, ...d.data() }));
  for (const r of reviews) {
    const uid = r.uid && users.has(r.uid) ? r.uid : null;
    const name = (uid && users.get(uid).displayName) || r.username || '';
    if (!name || name.includes('@')) continue; // never put an email address in a web address
    const key = uid || 'name:' + name;
    if (!people.has(key)) people.set(key, { id: uid || key, uid, name, text: name, age: uid ? 0 : 1, saved: uid ? users.get(uid).slug : null, old: new Set() });
  }
  const persons = [...people.values()];
  assign(persons, 'reviewer');

  // Old usernames, so old /person/... links still work after someone renames or signs up
  const oldFile = path.join(__dirname, 'old-usernames.json');   // { reviewId: oldUsername }
  if (fs.existsSync(oldFile)) {
    const before = new Map(Object.entries(JSON.parse(fs.readFileSync(oldFile, 'utf8'))));
    for (const r of reviews) {
      const was = before.get(r.id);
      if (was && people.has(r.uid)) people.get(r.uid).old.add(was);
    }
  }
  const used = new Set(persons.map(p => p.slug));
  const extra = (p, name) => {
    if (name && SAFE.test(name) && !used.has(name)) { used.add(name); p.aliases.push(name); }
  };
  persons.forEach(p => { p.aliases = []; });
  // exact old spelling first (old addresses may have had capitals), then the lower-case form
  persons.forEach(p => [p.name, ...p.old].forEach(n => { extra(p, n); extra(p, slugify(n)); }));

  const pizzas = [];
  frozenSnap.forEach(d => {
    const p = d.data();
    pizzas.push({ id: d.id, saved: p.slug, text: String(p.name || '').replace(/\s*frozen pizza\s*$/i, ''), name: p.name || '', age: millis(p.createdAt) });
  });
  assign(pizzas, 'pizza');

  // Headlines: the address comes from the title, and stays the same if the title is edited later
  const headlines = [];
  newsSnap.forEach(d => {
    const n = d.data();
    headlines.push({ id: d.id, saved: n.slug, text: n.title || '', name: n.title || '', age: millis(n.createdAt),
      excerpt: String(n.body || '').replace(/\s+/g, ' ').trim().slice(0, 160) });
  });
  assign(headlines, 'post');

  const newPlaces = await saveSlugs('restaurants', places);
  const newPizzas = await saveSlugs('frozen_pizzas', pizzas);
  const newPeople = await saveSlugs('users', persons.filter(p => p.uid));
  const newHeadlines = await saveSlugs('news', headlines);

  const json = JSON.stringify({ generatedAt, rows });
  fs.writeFileSync(path.join(TOP, 'map-data.json'), json);
  fs.writeFileSync(path.join(TOP, 'pages.json'), JSON.stringify({
    // the first four columns are what the restaurant pages use; the rest feed the city and state pages
    restaurants: places.map(p => [p.id, p.slug, p.name, p.city, p.state, p.zip, p.phone, p.address, p.rating, p.reviews]),
    people: persons.map(p => [p.slug, p.name, p.uid, p.aliases]),
    frozen: pizzas.map(p => [p.id, p.slug, p.name]),
    headlines: headlines.map(p => [p.id, p.slug, p.name, p.excerpt]),
  }));
  console.log(`\nmap-data.json: ${rows.length} restaurants, ${(json.length / 1e6).toFixed(1)} MB (${noLocation} left out with no location)`);
  console.log(`pages.json: ${places.length} restaurants, ${persons.length} people, ${pizzas.length} frozen pizzas, ${headlines.length} headlines`);
  console.log(`New addresses saved: ${newPlaces} restaurants, ${newPeople} accounts, ${newPizzas} frozen pizzas, ${newHeadlines} headlines`);
}
main().then(() => process.exit(0)).catch(e => { console.error(e.message); process.exit(1); });
