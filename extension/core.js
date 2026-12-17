// Gmail thread -> clean chat timeline. Shared by the add-on (content script) and prototype/render.mjs.
// Plain script: defines globalThis.GTV. Needs only a DOM (browser or linkedom).
//
// Steps:
// 1. Each email body -> plain text lines.
// 2. Lines -> "posts": the sender's own text, plus one post per embedded Zendesk comment
//    (a "Name" line followed by a "Dec 16, 2026, 10:35 GMT+1" line).
// 3. The sender's own text stops at the first quote marker (From:, forwarded message, "On ... wrote:").
// 4. A Zendesk comment is kept once (same author + time).
// 5. Each post loses greetings, sign-offs, signatures, boilerplate, and long lines already shown earlier.
// 6. Posts are sorted by time and rendered as bubbles.
(() => {
  // Line markers: PARA at the start = a blank line came before (new paragraph); '\t' = indented line.
  const PARA = '\u0002';
  const bare = l => l.replace(/^\u0002?\t?/, '');
  const norm = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Inline formatting: links (shortened), emails, @mentions (mentions of me highlighted).
  let meKeys = [];
  // my first name(s) in plain text, also with endings ("Alexile"); off inside my own bubbles
  let myNameRe = null, markMyName = false;
  const plain = t => {
    if (!markMyName || !myNameRe) return esc(t);
    let out = '', last = 0;
    for (const m of t.matchAll(myNameRe)) { out += esc(t.slice(last, m.index)) + `<span class="gtv-name-me">${esc(m[0])}</span>`; last = m.index + m[0].length; }
    return out + esc(t.slice(last));
  };
  const INLINE = /(https?:\/\/[^\s<>"]+)|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|(^|[\s(])@([\p{L}][\p{L}\p{N}_-]*)/gu;
  function linkify(s) {
    let out = '', last = 0;
    for (const m of s.matchAll(INLINE)) {
      out += plain(s.slice(last, m.index));
      last = m.index + m[0].length;
      if (m[1]) {
        const url = m[1].replace(/[.,;:!?)\]]+$/, '');
        last = m.index + url.length;
        let shown = url.replace(/^https?:\/\/(www\.)?/, '');
        if (shown.length > 48) shown = shown.slice(0, 45) + '…';
        out += `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(shown)}</a>`;
      } else if (m[2]) {
        out += `<a href="mailto:${esc(m[2])}">${esc(m[2])}</a>`;
      } else {
        const isMe = meKeys.includes(norm(m[4]));
        out += `${plain(m[3])}<span class="gtv-at${isMe ? ' gtv-at-me' : ''}">@${esc(m[4])}</span>`;
      }
    }
    return out + plain(s.slice(last));
  }

  const ZD_DATE = /^([A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2}) GMT([+-]\d{1,2})$/;
  const QUOTE_START = [/^From: /, /^-+ ?(Forwarded|Original) message ?-+$/i, /^On .+ wrote:$/, /^Kirjutas .+:$/,
    /^Saatja: /, /^\d{1,2}\. .+ kirjutas .+:$/];
  const DROP = [/^##- Please type your reply above this line -##$/, /^Your request \(\d+\) was updated\.?$/,
    /^To add additional comments reply to this email/, /^link\.?$/, /^https:\/\/[^ ]+\/requests\/\d+$/,
    /^(From|Sent|To|Cc|CC|Subject|Date):/, /^\[[0-9A-Z]{6}-[0-9A-Z]{5}\]$/, /^Attachment\(s\)$/, /^This email was scanned by \w+$/, /^~WRD\d+\.\w+$/];
  const GREETING = /^(dear|hi|hello|hey|hei|tere|tervist)\b[^.?]{0,40}[,!]?$/i;
  const SIGNOFF = /^(best|kind|warm)?\s*(regards|wishes)[,!.]?$|^(thanks|thank you|cheers|br|lugupidamisega|parimat|aitäh|tervitades|tervitustega|parimate soovidega|heade soovidega)[,!.]?$/i;

  function bodyLines(body) {
    const b = body.cloneNode(true);
    for (const el of b.querySelectorAll('style,script,.gmail_signature,[data-smartmail="gmail_signature"]')) el.remove();
    for (const ol of b.querySelectorAll('ol')) [...ol.children].forEach((li, i) => li.prepend(`${i + 1}. `));
    for (const li of b.querySelectorAll('ul > li')) li.prepend('• ');
    for (const el of b.querySelectorAll('br')) el.replaceWith('\n');
    for (const el of b.querySelectorAll('div,tr,li,h1,h2,h3,table,blockquote')) el.append('\n');
    for (const el of b.querySelectorAll('p')) el.append('\n\n');
    const out = [];
    let gap = false;
    for (const raw of b.textContent.split('\n')) {
      const t = raw.replace(/\s+/g, ' ').trim();
      if (!t) { gap = true; continue; }
      out.push((gap && out.length ? PARA : '') + (/^[\s\u00a0]{4,}\S/.test(raw) ? '\t' : '') + t);
      gap = false;
    }
    return out;
  }

  function parseZdDate(s) {
    const [, d, off] = s.match(ZD_DATE);
    const sign = off.startsWith('-') ? '-' : '+';
    return new Date(`${d.replace(/,(?= \d{4})/, '')} GMT${sign}${off.replace(/^[+-]/, '').padStart(2, '0')}00`);
  }

  function parseGmailDate(m) {
    const el = m.querySelector('.g3');
    const t = el?.getAttribute('title') || el?.textContent || '';
    const d = new Date(t.replace(/,(?= \d{1,2}:)/, '').replace(/ /g, ' '));
    return isNaN(d) ? null : d;
  }

  function clean(p, seen) {
    let ls = p.lines.filter(l => !DROP.some(r => r.test(bare(l))));
    while (ls.length && GREETING.test(bare(ls[0]))) ls.shift();
    // already shown earlier: long lines by text; short lines follow the long lines around them
    // (a short line between two already-shown lines, or after the last one, is part of that old block)
    const isLong = l => norm(l).length >= 25;
    const old = ls.map(l => isLong(l) ? seen.includes(norm(l)) : null);
    ls = ls.filter((l, i) => {
      if (old[i] !== null) return !old[i];
      let a = i - 1; while (a >= 0 && old[a] === null) a--;
      let b = i + 1; while (b < ls.length && old[b] === null) b++;
      const before = a >= 0 && old[a], after = b >= ls.length ? before : old[b];
      return !(before && after);
    });
    // signature: cut at a sign-off line, or a line that is just the author's name, near the end
    const first = norm(p.author.split(/\s+/)[0]), full = norm(p.author);
    for (let i = Math.max(0, ls.length - 12); i < ls.length; i++) {
      const n = norm(ls[i]);
      if (SIGNOFF.test(bare(ls[i])) || (i > 0 && (n === full || n === first))) { ls = ls.slice(0, i); break; }
    }
    return ls;
  }


  // --- quoted / forwarded headers ------------------------------------------------
  const MONTHS = { jan: 0, jaa: 0, feb: 1, veb: 1, mar: 2, mär: 2, apr: 3, may: 4, mai: 4, jun: 5, jul: 6,
    aug: 7, sep: 8, oct: 9, okt: 9, nov: 10, dec: 11, det: 11 };
  function monthOf(w) {
    w = w.toLowerCase();
    if (w.startsWith('juun')) return 5;
    if (w.startsWith('juul')) return 6;
    return MONTHS[w.slice(0, 3)];
  }
  // "Friday, December 4, 2026 10:02 AM", "teisipäev, 24. november 2026 10:52",
  // "Friday, 04 December 2026 10:01:50", "Thu, 17. Dec 2026 at 12:36", "4.12.2026 10:02"
  function parseAnyDate(s) {
    s = s.replace(/\u202f/g, ' ');
    const hm = (h, mi, ap) => { h = +h; if (ap) { ap = ap.toUpperCase(); if (ap === 'PM' && h < 12) h += 12; if (ap === 'AM' && h === 12) h = 0; } return [h, +mi]; };
    let m = s.match(/(\d{1,2})\.?\s+([\p{L}]+)\.?,?\s+(\d{4})(?:,|\s+at|\s+kell)?\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/iu);
    if (m && monthOf(m[2]) !== undefined) { const [h, mi] = hm(m[4], m[5], m[6]); return new Date(+m[3], monthOf(m[2]), +m[1], h, mi); }
    m = s.match(/([\p{L}]+)\.?\s+(\d{1,2}),?\s+(\d{4})(?:,|\s+at)?\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/iu);
    if (m && monthOf(m[1]) !== undefined) { const [h, mi] = hm(m[4], m[5], m[6]); return new Date(+m[3], monthOf(m[1]), +m[2], h, mi); }
    m = s.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\D+(\d{1,2}):(\d{2})/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]);
    return null;
  }
  // "Name <a@b.c>", "'X' via Info <info@example.com>", "a@b.c"
  function person(s) {
    const em = (s.match(/<([^>]+@[^>]+)>/) || s.match(/([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/) || [])[1] || '';
    let name = s.replace(/<[^>]*>?/g, '').replace(/\s+via\s+.+$/i, '').replace(/^["'\s]+|["'\s]+$/g, '').trim();
    if (!name || name.includes('@')) name = em.split('@')[0];
    return { name, email: em.toLowerCase() };
  }
  const shortName = s => {
    let n = person(s).name.split(/\s+/)[0];
    if (/[._]/.test(n)) n = n.split(/[._]/)[0];
    return n && n[0].toUpperCase() + n.slice(1);
  };
  const FIELD = /^(From|Sent|Date|To|Cc|CC|Subject|Saatja|Saadetud|Kuupäev|Adressaat|Saaja|Koopia|Teema|Von|Gesendet|An|Betreff):\s*(.*)$/;
  const FROM = /^(From|Saatja|Von):\s*(.+)$/;
  const WROTE = /^(?:On\s+)?(.*\d{1,2}:\d{2}(?:\s*[AP]M)?),?\s+(.+?<[^>]+>)\s+(?:wrote|kirjutas|schrieb):$/i;

  // All embedded messages in a body: Zendesk comments, Outlook/Gmail quote headers, forwards.
  // Each head: { start (first header line), bodyStart, author, email, when, to, zendesk }
  function findHeads(flat) {
    const heads = [];
    for (let i = 0; i < flat.length; i++) {
      const l = flat[i];
      if (i > 0 && ZD_DATE.test(l)) {
        let start = i - 1, author = flat[i - 1];
        if (author.startsWith('(') && i >= 2) { start = i - 2; author = flat[i - 2]; }
        heads.push({ start, bodyStart: i + 1, author: author.replace(/\s*\(.*\)\s*$/, ''), when: parseZdDate(l), zendesk: true });
        continue;
      }
      let fm = l.match(FROM);
      const marker = /^-+ ?(Forwarded|Original) message ?-+$/i.test(l);
      if (fm || marker) {
        let j = i + (marker ? 1 : 0);
        if (marker) { fm = flat[j]?.match(FROM); if (!fm) continue; }
        const f = {};
        let k = j;
        while (k < flat.length && k < j + 10) {
          const fl = flat[k].match(FIELD);
          if (fl) { f[fl[1].toLowerCase()] = fl[2]; k++; continue; }
          // wrapped field value (e.g. a long Cc line): glue to the previous field, unless a Subject was seen
          if (k > j && !('subject' in f) && !('teema' in f) && !('betreff' in f) && flat[k].length < 120 && /[<>;@]/.test(flat[k])) { k++; continue; }
          break;
        }
        const dateTxt = f.sent || f.date || f.saadetud || f['kuupäev'] || f.gesendet;
        if (!dateTxt) continue; // a "From:" line in normal text
        const who = person(fm[2]);
        const to = [f.to, f.cc, f.adressaat, f.saaja, f.koopia, f.an].filter(Boolean).join(';')
          .split(/[;,](?![^<]*>)/).map(x => x.trim()).filter(Boolean).map(shortName)
          .filter((n, x, a) => n && a.indexOf(n) === x);
        heads.push({ start: i, bodyStart: k, author: who.name, email: who.email, when: parseAnyDate(dateTxt), to });
        i = k - 1;
        continue;
      }
      const w = l.match(WROTE);
      if (w) {
        const who = person(w[2]);
        heads.push({ start: i, bodyStart: i + 1, author: who.name, email: who.email, when: parseAnyDate(w[1]), to: null });
      }
    }
    return heads;
  }

  // root: any element/document that contains the thread's div.adn messages
  function buildPosts(root) {
    const raw = [];
    let lastWhen = new Date(0);
    for (const m of root.querySelectorAll('div.adn')) {
      const body = m.querySelector('.a3s');
      if (!body) continue; // collapsed message: no body in the DOM
      const from = m.querySelector('.gD');
      const email = from?.getAttribute('email') ?? '';
      const name = from?.getAttribute('name') ?? '?';
      const when = parseGmailDate(m) || new Date(+lastWhen + 1);
      lastWhen = when;
      const lines = bodyLines(body);
      const img = m.querySelector('img.ajn')?.getAttribute('src') || '';
      const photo = img && !/profile_mask|default-user/.test(img) ? img : '';
      const flat = lines.map(bare); // for detection rules
      const to = [...m.querySelectorAll('.g2')].map(x => {
        const n = (x.getAttribute('name') || x.getAttribute('email') || '').trim();
        return n.includes('@') ? n.split('@')[0] : n;
      }).filter((n, i, a) => n && a.indexOf(n) === i);

      const heads = findHeads(flat);
      const ownEnd = heads.length ? heads[0].start : lines.length;
      const isNotification = heads.length && flat.slice(0, ownEnd).every(l => DROP.some(r => r.test(l)));
      const fwdAt = flat.findIndex(l => /^-+ ?Forwarded message ?-+$/i.test(l));
      if (!isNotification) raw.push({ author: name, email, when, lines: lines.slice(0, ownEnd), key: null, to,
        fwdText: fwdAt !== -1 ? norm(lines.slice(fwdAt).join(' ')) : null, msg: m, photo });

      heads.forEach((h, k) => {
        if (!h.when) return; // no readable date: treat as plain quote, skip
        const endAt = k + 1 < heads.length ? heads[k + 1].start : lines.length;
        raw.push({ author: h.author, email: h.email || '', when: h.when, lines: lines.slice(h.bodyStart, endAt),
          key: h.zendesk ? h.author + '|' + +h.when : null, quoted: !h.zendesk, to: h.to || to, msg: m });
      });
    }

    const photos = new Map();
    for (const p of raw) if (p.photo) photos.set(norm(p.author), p.photo);
    for (const p of raw) if (!p.photo) p.photo = photos.get(norm(p.author)) || '';
    const keys = new Set();
    let posts = raw.filter(p => !p.key || (!keys.has(p.key) && keys.add(p.key)));
    // A quoted copy of a message that is also in the thread as a real email (or Zendesk comment) is dropped
    // before sorting: the real one carries the true send time, recipients and avatar, so the timeline
    // shows each message once, at the time it was first sent.
    const realText = posts.filter(p => !p.quoted).map(p => norm(p.lines.map(bare).join(' ')));
    posts = posts.filter(p => {
      if (!p.quoted) return true;
      const longs = p.lines.map(l => norm(bare(l))).filter(n => n.length >= 25);
      return !(longs.length && realText.some(t => longs.every(n => t.includes(n))));
    });
    posts.sort((a, b) => a.when - b.when);
    let seen = '';
    for (const p of posts) {
      p.text = clean(p, seen);
      if (p.quoted && seen.includes(norm(p.text.join(' ')))) p.text = []; // a quoted copy of something shown
      seen += norm(p.text.join(' '));
    }
    posts = posts.filter(p => p.text.length);
    for (const p of posts) if (p.fwdText) {
      p.fwdOf = posts.filter(o => o !== p && o.when < p.when &&
        o.text.some(l => norm(l).length >= 25 && p.fwdText.includes(norm(l)))).pop();
    }
    posts.forEach((p, i) => { p.id = i; });
    return posts;
  }

  // Lines -> HTML. Numbered lines ("1.", "2) ...") become a real list; lines between item n and n+1
  // are nested under n (Zendesk and Outlook often flatten nested lists into plain lines).
  const NUM = /^(\d{1,2})[.)](?:\s+(.*))?$/;
  const BULLET = /^[•\-*–]\s+/;
  const line = l => {
    const cls = [l.startsWith(PARA) && 'gtv-p', bare(l) !== l.replace(PARA, '') && 'gtv-ind'].filter(Boolean).join(' ');
    return `<div${cls ? ` class="${cls}"` : ''}>${linkify(bare(l))}</div>`;
  };
  function renderText(lines) {
    const out = [];
    let i = 0;
    const numAt = k => { const m = lines[k] && bare(lines[k]).match(NUM); return m ? +m[1] : null; };
    while (i < lines.length) {
      if (numAt(i) === null) {
        if (BULLET.test(bare(lines[i]))) {
          const items = [];
          while (i < lines.length && BULLET.test(bare(lines[i]))) items.push(`<li>${linkify(bare(lines[i++]).replace(BULLET, ''))}</li>`);
          out.push(`<ul>${items.join('')}</ul>`);
        } else out.push(line(lines[i++]));
        continue;
      }
      let n = numAt(i);
      const start = n, items = [];
      while (i < lines.length && numAt(i) === n) {
        const text = bare(lines[i]).match(NUM)[2] || '';
        i++;
        let j = i;
        while (j < lines.length && numAt(j) !== n + 1) j++;
        const end = j < lines.length ? j : (text ? i : lines.length);
        const kids = lines.slice(i, end);
        i = end;
        items.push(`<li>${text ? linkify(text) : ''}${kids.length ? `<div class="gtv-sub">${kids.map(line).join('')}</div>` : ''}</li>`);
        n++;
      }
      out.push(`<ol${start !== 1 ? ` start="${start}"` : ''}>${items.join('')}</ol>`);
    }
    return out.join('');
  }

  const AV_COLORS = ['#5b8def', '#e8710a', '#12a4af', '#9c27b0', '#d93025', '#188038', '#c26401', '#5f6368'];
  function avatar(p) {
    if (p.photo) return `<img class="gtv-av" src="${esc(p.photo)}" alt="">`;
    let h = 0;
    for (const c of p.author) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const letter = (p.author.match(/\p{L}/u) || ['?'])[0].toUpperCase();
    return `<div class="gtv-av" style="background:${AV_COLORS[h % AV_COLORS.length]}">${esc(letter)}</div>`;
  }

  // Returns inner HTML for the timeline (bubbles + day separators). Styles: extension/chat.css (.gtv scope).
  function renderPosts(posts, me) {
    const time = d => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const myName = posts.find(p => p.email === me)?.author;
    meKeys = [me && norm(me.split('@')[0].split(/[._-]/)[0]), me && norm(me.split('@')[0]),
      myName && norm(myName.split(/\s+/)[0]), myName && norm(myName)].filter(Boolean);
    const firstNames = [...new Set([me && me.split('@')[0].split(/[._-]/)[0], myName && myName.split(/\s+/)[0]]
      .filter(n => n && n.length >= 3).map(n => n.toLowerCase()))];
    myNameRe = firstNames.length
      ? new RegExp(`(?<![\\p{L}\\p{N}@._-])(?:${firstNames.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\p{L}*`, 'giu')
      : null;
    let prevAuthor = null, prevDay = null, prevTo = null;
    return posts.map(p => {
      const mine = (me && p.email === me) || (myName && p.author === myName);
      const day = p.when.toDateString();
      const sep = day !== prevDay ? `<div class="gtv-day">${esc(p.when.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>` : '';
      const toTxt = p.to.length ? 'to ' + p.to.join(', ') : '';
      const showName = sep || p.author !== prevAuthor || toTxt !== prevTo;
      prevAuthor = p.author; prevDay = day; prevTo = toTxt;
      const fw = p.fwdOf
        ? `<a class="gtv-fw" href="#" data-jump="${p.fwdOf.id}">↪ ${esc(p.fwdOf.author)}, ${time(p.fwdOf.when)}<br>${esc(bare(p.fwdOf.text[0]).slice(0, 80))}…</a>`
        : p.fwdText ? '<div class="gtv-fw">↪ forwarded</div>' : '';
      const av = mine ? '' : showName ? avatar(p) : '<div class="gtv-av gtv-av-gap"></div>';
      return `${sep}<div class="gtv-row${mine ? ' gtv-me' : ''}" data-post="${p.id}">${av}<div class="gtv-bubble">
  ${showName ? `<div class="gtv-who">${esc(p.author)}</div>${toTxt ? `<div class="gtv-to">${esc(toTxt)}</div>` : ''}` : ''}
  <div class="gtv-text">${(markMyName = !mine, renderText(p.text))}</div>${fw}
  <div class="gtv-when">${time(p.when)}</div>
</div></div>`;
    }).join('\n');
  }

  globalThis.GTV = { buildPosts, renderPosts, esc };
})();
