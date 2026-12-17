// Runs extension/core.js on saved threads and reports posts that look like the same message twice.
// Usage: node tests/check-dupes.mjs samples/*.html
import { parseHTML } from 'linkedom';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
await import(path.join(here, '../extension/core.js'));
const norm = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
let bad = 0;
for (const f of process.argv.slice(2)) {
  const { document } = parseHTML('<html><body>' + fs.readFileSync(f, 'utf8') + '</body></html>');
  const posts = globalThis.GTV.buildPosts(document);
  const longs = posts.map(p => p.text.map(norm).filter(n => n.length >= 25));
  const pairs = [];
  for (let i = 0; i < posts.length; i++) for (let j = i + 1; j < posts.length; j++) {
    const a = longs[i], b = longs[j];
    if (!a.length || !b.length) continue;
    const shared = a.filter(x => b.some(y => y.includes(x) || x.includes(y))).length;
    const ratio = shared / Math.min(a.length, b.length);
    if (ratio >= 0.5) pairs.push(`${posts[i].author} ${posts[i].when.toISOString()} <-> ${posts[j].author} ${posts[j].when.toISOString()} (${Math.round(ratio * 100)}%)`);
  }
  bad += pairs.length;
  console.log(`${path.basename(f)}: ${posts.length} posts (${posts.filter(p => p.quoted).length} from quotes), duplicates: ${pairs.length}`);
  pairs.forEach(p => console.log('  ' + p));
}
process.exitCode = bad ? 1 : 0;
