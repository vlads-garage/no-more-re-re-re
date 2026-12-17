// Render a saved Gmail thread HTML with the add-on's own logic (extension/core.js) into a standalone page.
// Usage: node prototype/render.mjs samples/thread-1.html out/thread-1.html [my@email]
import { parseHTML } from 'linkedom';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
// my@email: whose messages go on the right (default: $GTV_ME, else none)
const [inFile, outFile, me = process.env.GTV_ME || ''] = process.argv.slice(2);
const { document } = parseHTML('<html><body>' + fs.readFileSync(inFile, 'utf8') + '</body></html>');
await import(path.join(here, '../extension/core.js'));
const { buildPosts, renderPosts, esc } = globalThis.GTV;

const posts = buildPosts(document);
const subject = document.querySelector('h2.hP')?.textContent.trim() ?? '';
const css = fs.readFileSync(path.join(here, '../extension/chat.css'), 'utf8');
const html = `<!doctype html><meta charset="utf-8"><title>${esc(subject)}</title>
<style>${css}
body{margin:0} h1{font:600 15px system-ui,sans-serif;margin:0;padding:12px 16px}
@media (prefers-color-scheme:dark){h1{color:#e6e6e6}}</style>
<h1>${esc(subject)}</h1>
<div class="gtv"><div class="gtv-list">${renderPosts(posts, me)}</div></div>
<script>
if (matchMedia('(prefers-color-scheme: dark)').matches) document.querySelector('.gtv').classList.add('gtv-dark');
document.addEventListener('click', e => { const a = e.target.closest('[data-jump]'); if (!a) return; e.preventDefault();
  const r = document.querySelector('[data-post="' + a.dataset.jump + '"]'); r.scrollIntoView({behavior:'smooth',block:'center'});
  r.classList.add('gtv-flash'); setTimeout(() => r.classList.remove('gtv-flash'), 1500); });
</script>`;
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, html);
console.log(posts.map(p => `${p.when.toISOString()} ${p.author} (${p.text.length} lines)`).join('\n'));
