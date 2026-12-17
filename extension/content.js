// Content script for mail.google.com: adds an Email / Chat toggle next to the thread subject.
// Chat mode hides Gmail's message list and shows the clean timeline from core.js instead.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const store = api?.storage?.local;
  let mode = 'email';
  let lastSig = '';

  // Put HTML built by core.js (all email text escaped there) into an element without innerHTML.
  function setHTML(el, html) {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    el.replaceChildren(...doc.body.childNodes);
  }

  const visible = el => el && el.offsetParent !== null;
  const currentSubject = () => [...document.querySelectorAll('h2.hP')].find(visible);

  function myEmail() {
    const t = document.title.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/);
    if (t) return t[0].toLowerCase();
    return document.querySelector('.g2[name="me"]')?.getAttribute('email')?.toLowerCase() ?? '';
  }

  function isDark(el) {
    for (let e = el; e; e = e.parentElement) {
      const c = getComputedStyle(e).backgroundColor.match(/\d+(\.\d+)?/g);
      if (c && (c.length < 4 || +c[3] > 0)) return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) < 128;
    }
    return false;
  }

  // Gmail's list of messages for the open thread
  function messageList(h2) {
    const pane = h2.closest('.nH.a98') || h2.closest('[role="main"]') || document;
    return pane.querySelector('div[role="list"].bh') || pane.querySelector('div.adn')?.closest('[role="list"]');
  }

  // A single email, not a thread: one message and no "N older messages" circle (a non-message child
  // of the list showing a number). The add-on stays out of the way for these.
  function isSingleEmail(list) {
    const items = [...list.children].filter(el => el.matches('[role="listitem"]'));
    const circle = [...list.children].some(el => !el.matches('[role="listitem"]') && /\d/.test(el.textContent));
    return items.length === 1 && !circle;
  }

  function clickLikeUser(el) {
    // Gmail's newer buttons listen to pointer events, older ones to mouse events
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
      const E = type.startsWith('pointer') && typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
      el.dispatchEvent(new E(type, { bubbles: true, view: window }));
    }
    el.click();
  }

  // Open every collapsed message: Gmail's "Expand all", the "N older messages" circle,
  // and each collapsed row (role=listitem, aria-expanded=false). Limited tries per thread.
  const tries = new Map();
  function expandAll(list) {
    const key = location.hash;
    const n = tries.get(key) || 0;
    if (n >= 4) return;
    tries.set(key, n + 1);
    const label = /^(expand all|laienda kõik)$/i;
    const btn = [...document.querySelectorAll('[aria-label], [data-tooltip]')]
      .find(e => visible(e) && (label.test(e.getAttribute('aria-label') || '') || label.test(e.getAttribute('data-tooltip') || '')));
    if (btn) clickLikeUser(btn);
    // "N older messages" circle: a child of the list that is not a message and shows just a number
    for (const el of list.children) {
      if (el.matches('[role="listitem"]')) continue;
      const num = [...el.querySelectorAll('*')].find(e => !e.children.length && /^\d+$/.test(e.textContent.trim()));
      if (num) clickLikeUser(num);
    }
    for (const li of list.querySelectorAll('[role="listitem"][aria-expanded="false"]')) {
      const target = li.querySelector('.iA, .g6, [email], .zF, .yP') || li.firstElementChild || li;
      clickLikeUser(target);
    }
    console.info('[gmail-thread-view] expand try', n + 1, { expandAllButton: !!btn,
      collapsed: list.querySelectorAll('[role="listitem"][aria-expanded="false"]').length });
  }

  function ensureToggle(h2, dark) {
    let seg = h2.querySelector('.gtv-seg');
    if (!seg) {
      seg = document.createElement('span');
      seg.className = 'gtv-seg';
      for (const [m, label] of [['email', 'Email'], ['chat', 'Chat']]) {
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.mode = m; b.textContent = label;
        seg.appendChild(b);
      }
      seg.addEventListener('click', e => {
        const m = e.target.closest('button')?.dataset.mode;
        if (!m || m === mode) return;
        e.stopPropagation();
        mode = m;
        store?.set({ mode });
        lastSig = '';
        sync();
      });
      h2.appendChild(seg);
    }
    seg.classList.toggle('gtv-dark', dark);
    for (const b of seg.querySelectorAll('button')) b.classList.toggle('gtv-on', b.dataset.mode === mode);
  }

  function ensurePanel(list) {
    let panel = list.previousElementSibling;
    if (!panel?.classList.contains('gtv')) {
      panel = document.createElement('div');
      panel.className = 'gtv';
      const listEl = document.createElement('div');
      listEl.className = 'gtv-list';
      panel.appendChild(listEl);
      panel.addEventListener('click', e => {
        const a = e.target.closest('[data-jump]');
        if (!a) return;
        e.preventDefault();
        const row = panel.querySelector(`[data-post="${a.dataset.jump}"]`);
        if (!row) return;
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
        row.classList.add('gtv-flash');
        setTimeout(() => row.classList.remove('gtv-flash'), 1500);
      });
      list.parentElement.insertBefore(panel, list);
    }
    return panel;
  }

  // Gmail opens the reply box inside the message list. In chat mode we hide the messages but keep
  // every reply box visible: walk from each box up to the list and hide only the branches not on that path.
  let marked = new Set();
  function revealComposers(list) {
    for (const el of marked) el.classList.remove('gtv-hidden');
    marked = new Set();
    const boxes = new Set([...list.querySelectorAll('[contenteditable="true"], .M9')]
      .map(el => el.closest('.ip') || el.closest('.M9') || el));
    if (!boxes.size) { list.classList.add('gtv-hidden'); list.classList.remove('gtv-composing'); return; }
    list.classList.remove('gtv-hidden');
    list.classList.add('gtv-composing');
    const keep = new Set();
    for (const box of boxes) for (let e = box; e && e !== list; e = e.parentElement) keep.add(e);
    keep.add(list);
    for (const e of keep) {
      if (boxes.has(e)) continue;
      for (const c of e.children) if (!keep.has(c)) { c.classList.add('gtv-hidden'); marked.add(c); }
    }
  }

  function sync() {
    const h2 = currentSubject();
    if (!h2) return;
    const list = messageList(h2);
    if (list && isSingleEmail(list)) {
      // Leave Gmail's view as it is; the stored mode stays for the next thread
      h2.querySelector('.gtv-seg')?.remove();
      for (const el of marked) el.classList.remove('gtv-hidden');
      marked = new Set();
      for (const el of document.querySelectorAll('.gtv-hidden, .gtv-composing')) el.classList.remove('gtv-hidden', 'gtv-composing');
      list.previousElementSibling?.classList.contains('gtv') && list.previousElementSibling.remove();
      lastSig = '';
      return;
    }
    const dark = isDark(h2);
    ensureToggle(h2, dark);
    if (!list) return;

    if (mode === 'email') {
      for (const el of marked) el.classList.remove('gtv-hidden');
      marked = new Set();
      list.classList.remove('gtv-hidden', 'gtv-composing');
      list.previousElementSibling?.classList.contains('gtv') && list.previousElementSibling.remove();
      lastSig = '';
      return;
    }

    const msgs = list.querySelectorAll('.h7');
    const bodies = list.querySelectorAll('div.adn .a3s');
    const collapsed = list.querySelectorAll('[role="listitem"][aria-expanded="false"]').length;
    const hiddenCircle = [...list.children].some(el => !el.matches('[role="listitem"]') && /\d/.test(el.textContent));
    if (bodies.length < msgs.length || collapsed || hiddenCircle) expandAll(list);
    const sig = location.hash + '|' + msgs.length + '|' + bodies.length + '|' + collapsed + '|' + dark;
    const panel = ensurePanel(list);
    revealComposers(list);
    if (sig === lastSig) return;
    lastSig = sig;

    panel.classList.toggle('gtv-dark', dark);
    const inner = panel.querySelector('.gtv-list');
    try {
      const posts = GTV.buildPosts(list);
      const missing = Math.max(msgs.length - bodies.length, collapsed);
      setHTML(inner, GTV.renderPosts(posts, myEmail()) +
        (missing > 0 ? `<div class="gtv-note">${missing} message(s) not loaded yet. Use Gmail's "Expand all".</div>` : ''));
    } catch (err) {
      console.error('[gmail-thread-view]', err);
      setHTML(inner, `<div class="gtv-note">Could not build the chat view: ${GTV.esc(err.message)}</div>`);
    }
  }

  let timer = null;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(sync, 250); };
  new MutationObserver(muts => {
    // ignore changes inside our own panel
    if (muts.every(m => m.target.closest?.('.gtv, .gtv-seg'))) return;
    schedule();
  }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('hashchange', schedule);

  Promise.resolve(store?.get('mode')).then(v => { if (v?.mode) mode = v.mode; sync(); }).catch(() => sync());
})();
