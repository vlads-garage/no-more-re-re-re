// Builds the store images as HTML pages from the made-up demo thread, using the add-on's real core.js + chat.css.
// Then screenshot them at their exact size (see store/README.md).
//   store/screens/1-chat.html      1280x800  chat view
//   store/screens/2-email.html     1280x800  the same thread in the normal email view
//   store/screens/3-compare.html   1280x800  email vs chat side by side
//   store/screens/promo-440x280.html          small promo tile (Chrome)
import { parseHTML } from 'linkedom';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
await import(path.join(root, 'extension/core.js'));
const { buildPosts, renderPosts, esc } = globalThis.GTV;
const demo = fs.readFileSync(path.join(here, 'demo-thread.html'), 'utf8');
const { document } = parseHTML('<html><body>' + demo + '</body></html>');
const ME = 'alex@example.com';
const subject = document.querySelector('h2.hP').textContent;
const chatHTML = renderPosts(buildPosts(document), ME);
const css = fs.readFileSync(path.join(root, 'extension/chat.css'), 'utf8');

// raw email view: every message expanded, quotes and signatures included
const emailHTML = [...document.querySelectorAll('div.adn')].map(m => {
  const g = m.querySelector('.gD');
  const to = [...m.querySelectorAll('.g2')].map(x => x.getAttribute('name')).join(', ');
  const letter = g.getAttribute('name')[0];
  return `<div class="mail"><div class="mh"><div class="mav">${letter}</div><div><b>${esc(g.getAttribute('name'))}</b> <span class="em">&lt;${esc(g.getAttribute('email'))}&gt;</span><div class="mto">to ${esc(to)}</div></div><div class="md">${esc(m.querySelector('.g3').getAttribute('title'))}</div></div>
  <div class="mb">${m.querySelector('.a3s').innerHTML}</div></div>`;
}).join('');

const shell = (body, extra = '') => `<!doctype html><meta charset="utf-8"><title>screen</title>
<style>${css}
*{box-sizing:border-box} html,body{margin:0}
body{width:1280px;height:800px;overflow:hidden;background:#f2f4f7;font:14px/1.45 Roboto,"Segoe UI",system-ui,sans-serif;color:#1f2328}
.app{display:flex;height:800px}
.side{width:220px;padding:18px 14px;color:#5f6368}
.side .compose{background:#fff;border-radius:16px;padding:14px 18px;font-weight:600;color:#1f2328;margin-bottom:18px;box-shadow:0 1px 2px rgba(0,0,0,.08);width:120px}
.side div.it{padding:7px 12px;border-radius:16px;margin:2px 0}.side div.on{background:#d3e3fd;color:#1f2328;font-weight:600}
.pane{flex:1;margin:12px 16px 0 0;background:#fff;border-radius:16px 16px 0 0;overflow:hidden;display:flex;flex-direction:column}
.bar{height:48px;border-bottom:1px solid #eceff1;display:flex;align-items:center;gap:22px;padding:0 20px}.bar i{width:18px;height:18px;border-radius:4px;background:#dfe3e8;display:block}
.head{padding:16px 28px 6px 72px}
.subj{font-size:22px;font-weight:400}
.scroll{flex:1;overflow:hidden;padding-left:56px;padding-right:20px}
.mail{border-bottom:1px solid #eceff1;padding:14px 8px}
.mh{display:flex;gap:12px;align-items:flex-start}.mav{width:36px;height:36px;border-radius:50%;background:#7e57c2;color:#fff;display:grid;place-items:center;font-weight:600;flex:none}
.em,.mto,.md{color:#5f6368;font-size:12.5px}.md{margin-left:auto}
.mb{margin:8px 0 0 48px;font-size:13.5px}.mb p{margin:0 0 8px}
.mb blockquote,.mb .gmail_quote{color:#6b7280}.mb blockquote{border-left:2px solid #d0d7de;margin:6px 0 0;padding-left:10px}
${extra}</style>
<div class="app"><div class="side"><div class="compose">✎ Compose</div><div class="it on">Inbox</div><div class="it">Starred</div><div class="it">Sent</div><div class="it">Drafts</div></div>
<div class="pane"><div class="bar"><i></i><i></i><i></i><i></i></div>${body}</div></div>`;

const seg = on => `<span class="gtv-seg"><button class="${on === 'email' ? 'gtv-on' : ''}">Email</button><button class="${on === 'chat' ? 'gtv-on' : ''}">Chat</button></span>`;
const head = on => `<div class="head"><span class="subj">${esc(subject)}</span>${seg(on)}</div>`;
const out = path.join(here, 'screens');
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(root, 'extension/icons/icon.svg'), path.join(out, 'icon.svg'));

fs.writeFileSync(path.join(out, '1-chat.html'), shell(`${head('chat')}<div class="scroll" style="padding-left:24px"><div class="gtv"><div class="gtv-list">${chatHTML}</div></div></div>`));
fs.writeFileSync(path.join(out, '2-email.html'), shell(`${head('email')}<div class="scroll">${emailHTML}</div>`));
fs.writeFileSync(path.join(out, '3-compare.html'), `<!doctype html><meta charset="utf-8"><title>compare</title>
<style>${css}
*{box-sizing:border-box} html,body{margin:0}
body{width:1280px;height:800px;overflow:hidden;background:#eef1f5;font:14px/1.45 Roboto,"Segoe UI",system-ui,sans-serif;color:#1f2328;padding:28px 32px}
h1{font-size:26px;margin:0 0 18px;font-weight:600}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:24px;height:690px}
.col{background:#fff;border-radius:16px;overflow:hidden;display:flex;flex-direction:column}
.lab{padding:12px 18px;font-weight:600;border-bottom:1px solid #eceff1;display:flex;justify-content:space-between}
.lab span{font-weight:400;color:#5f6368}
.in{flex:1;overflow:hidden;padding:4px 14px;font-size:12.5px}
.mail{border-bottom:1px solid #eceff1;padding:10px 4px}.mh{display:flex;gap:8px}.mav{display:none}.em,.mto,.md{color:#5f6368;font-size:11.5px}.md{margin-left:auto}
.mb{margin-top:4px}.mb p{margin:0 0 5px}.mb blockquote,.mb .gmail_quote{color:#6b7280}.mb blockquote{border-left:2px solid #d0d7de;margin:4px 0 0;padding-left:8px}
.gtv{font-size:12.5px}.gtv-list{padding:6px 2px}
</style>
<h1>Read the thread, not the quotes</h1>
<div class="cols">
<div class="col"><div class="lab">Email view <span>5 emails, every reply repeats the last one</span></div><div class="in">${emailHTML}</div></div>
<div class="col"><div class="lab">Chat view <span>7 messages, each one once, in order</span></div><div class="in"><div class="gtv"><div class="gtv-list">${chatHTML}</div></div></div></div>
</div>`);
fs.writeFileSync(path.join(out, 'promo-440x280.html'), `<!doctype html><meta charset="utf-8"><title>promo</title>
<style>*{box-sizing:border-box}html,body{margin:0}
body{width:440px;height:280px;overflow:hidden;background:linear-gradient(135deg,#1a73e8,#0b57d0);color:#fff;font:15px/1.35 Roboto,"Segoe UI",system-ui,sans-serif;display:flex;align-items:center;padding:0 30px;gap:22px}
.t{font-size:23px;font-weight:700;line-height:1.15}.s{margin-top:10px;opacity:.9}
.b{display:flex;flex-direction:column;gap:7px;flex:none;width:150px}
.bu{background:#fff;color:#1f2328;border-radius:12px;padding:6px 10px;font-size:11.5px;width:120px}.bu.me{background:#d9f2e4;align-self:flex-end}
.bu b{display:block;font-size:10.5px}
</style>
<div class="b"><div class="bu"><b>Maria</b>Can we go live before the holidays?</div><div class="bu me">Friday the 18th works.</div><div class="bu"><b>Tom</b>Ready from my side.</div></div>
<div><img src="icon.svg" width="52" height="52" style="display:block;margin-bottom:10px"><div class="t">Thread Chat View<br>for Gmail</div><div class="s">Email threads as a clean chat. No quotes, no signatures.</div></div>`);
console.log('wrote', fs.readdirSync(out).join(', '));
