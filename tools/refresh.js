/**
 * SliceFinder: refresh the site's data on GitHub (what publish.js and nightly.js do on the Mac).
 *
 *   1. export from Firebase -> map-data.json and pages.json
 *   2. refuse to go on if the new map is much smaller than the live one (same safety check as publish.js)
 *   3. rebuild the Top Reviewers and Most Reviewed lists
 *
 * Committing and deploying are done by refresh.yml after this finishes.
 */
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const TOP = path.join(__dirname, '..');
const MAP = path.join(TOP, 'map-data.json');
const count = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).rows.length; } catch (e) { return 0; } };

function run(script) {
  const r = spawnSync(process.execPath, [path.join(__dirname, script)], { cwd: TOP, stdio: 'inherit', env: process.env });
  if (r.status !== 0) throw new Error(script + ' did not finish');
}

try {
  const before = count(MAP);
  run('export-data.js');
  const after = count(MAP);
  if (after < before * 0.9 && process.env.FORCE !== 'true') {
    throw new Error(`The new map has ${after} restaurants but the live one has ${before}. Nothing was published.\n` +
      'If you meant to delete that many, run the workflow again with "Allow a much smaller map" ticked.');
  }
  run('update-stats.js');
  console.log(`\nDone. Map: ${before} -> ${after} restaurants.`);
} catch (e) {
  console.error('\n' + e.message + '\n');
  process.exit(1);
}
