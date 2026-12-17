// Builds out/harness.html: a fake Gmail page (saved thread HTML) with the add-on's scripts injected,
// so the content script can be tried in a normal browser without logging in to Gmail.
// Usage: GTV_ME=my@email node tests/build-harness.mjs samples/thread-1.html out/harness.html
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const ext = f => fs.readFileSync(path.join(here, '../extension', f), 'utf8');
const [inFile, outFile] = process.argv.slice(2);
const stub = `globalThis.browser={storage:{local:{_v:{},get(k){return Promise.resolve(this._v)},set(o){Object.assign(this._v,o);return Promise.resolve()}}}};`;
const html = `<!doctype html><meta charset="utf-8"><title>Inbox - ${process.env.GTV_ME || 'alex@example.com'} - Gmail</title>
<style>${ext('chat.css')} body{margin:0;font:14px Roboto,system-ui,sans-serif;background:#fff}</style>
<body>${fs.readFileSync(inFile, 'utf8')}
<script>${stub}
// samples saved while the add-on was on still hold its markup: remove it so the test starts clean
document.querySelectorAll('.gtv, .gtv-seg').forEach(e => e.remove());
document.querySelectorAll('.gtv-hidden, .gtv-composing').forEach(e => e.classList.remove('gtv-hidden', 'gtv-composing'));
</script><script>${ext('core.js')}</script><script>${ext('content.js')}</script></body>`;
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, html);
console.log('wrote', outFile);
