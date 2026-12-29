/**
 * SliceFinder — Build stats docs
 * --------------------------------
 * Builds two pre-computed summary docs in Firestore:
 *   stats/top_reviewers   — top 5 reviewers by review count
 *   stats/most_reviewed   — top 5 restaurants by review count
 *
 * Runs on GitHub after each data refresh (see refresh.yml):
 *   node tools/update-stats.js
 *
 * Between refreshes both docs stay current as users submit reviews.
 */

const admin = require('firebase-admin');
if (!process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set (it comes from the repository secret).');

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();

async function main() {
  console.log('\n🍕 Building stats docs…\n');

  // ── Top Reviewers ─────────────────────────────────────────────────
  console.log('Reading reviews…');
  const reviewSnap = await db.collection('reviews').get();
  console.log(`  ${reviewSnap.size} reviews found`);

  const counts = {};
  reviewSnap.forEach(d => {
    const rv = d.data();
    const key  = rv.uid || rv.username || 'Anonymous';
    const name = rv.username || rv.uid || 'Anonymous';
    if (name === 'Anonymous') return;
    if (!counts[key]) counts[key] = { name, uid: rv.uid || null, count: 0 };
    counts[key].count++;
  });

  const reviewers = Object.values(counts)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map(({ name, uid, count }) => ({ name, uid: uid || null, count }));

  console.log('\n  Top reviewers:');
  reviewers.forEach(r => console.log(`    ${r.name}: ${r.count}`));

  await db.collection('stats').doc('top_reviewers').set({
    reviewers,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });
  console.log('✅ stats/top_reviewers written\n');

  // ── Most Reviewed Restaurants ─────────────────────────────────────
  console.log('Reading most reviewed restaurants…');
  const restSnap = await db.collection('restaurants')
    .orderBy('reviewCount', 'desc')
    .limit(5)
    .get();

  const restaurants = [];
  restSnap.forEach(d => {
    const r = d.data();
    if (r.name) restaurants.push({ id: d.id, name: r.name, reviewCount: r.reviewCount || 0 });
  });

  console.log('\n  Most reviewed:');
  restaurants.forEach(r => console.log(`    ${r.name}: ${r.reviewCount}`));

  await db.collection('stats').doc('most_reviewed').set({
    restaurants,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });
  console.log('✅ stats/most_reviewed written\n');

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('✅ All stats docs built successfully!');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
