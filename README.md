# no-more-re-re-re

Goal: a small Firefox add-on that shows the open Gmail thread as a chat view, with only the new text
of each message (no quoted history, repeated Zendesk comments, forwards).

Current stage: add-on v0.2, one Manifest V3 source for Firefox and Chrome (`extension/`), no bundler.

## Build
    npm install
    npm run build      # -> dist/firefox/, dist/chrome/ and a store zip for each
    npm test           # duplicate check on samples/

`extension/manifest.json` is shared; `extension/manifest.firefox.json` holds the Firefox-only keys
(gecko id, Firefox 140+: mail.google.com access granted at install (127+) and the data_collection_permissions key (140+, Android 142+), data collection: none).
Lint the Firefox build: `npx web-ext@8 lint --source-dir dist/firefox`.

## Install (users)
Get the files from the [latest release](https://github.com/vlads-garage/no-more-re-re-re/releases/latest).

**Firefox:** open the `.xpi` file in Firefox and confirm. It is signed by Mozilla and updates are manual
(install the new `.xpi`).

**Chrome / Edge / Brave** (not in the Chrome Web Store, so it runs in developer mode):
1. Download `thread-chat-view-chrome-<version>.zip` and unzip it to a folder you keep
   (do not delete the folder later, Chrome loads the add-on from it).
2. Open `chrome://extensions` (Edge: `edge://extensions`) and turn on **Developer mode**.
3. Press **Load unpacked** and pick the unzipped folder (the one with `manifest.json` in it).
4. Open a thread in Gmail and use the Email / Chat toggle next to the subject.

To update: unzip the new version over the same folder, then press the reload icon on the add-on card.
Chrome may show a "developer mode extensions" notice on start; that is expected.

## Install for testing
- Firefox: `about:debugging#/runtime/this-firefox` -> "Load Temporary Add-on..." -> `dist/firefox/manifest.json`
  (gone after a Firefox restart).
- Chrome: `chrome://extensions` -> Developer mode on -> "Load unpacked" -> `dist/chrome/`.
Open a thread in Gmail: an Email / Chat toggle appears next to the subject. The choice is remembered.
After changing code: `npm run build`, then reload the add-on.

## Layout
- `extension/core.js`: thread DOM -> posts -> bubble HTML (shared logic, plain script, `globalThis.GTV`).
- `extension/content.js`: toggle, hides Gmail's message list (`div[role=list]`), opens collapsed messages
  ("Expand all", the "N older" circle, collapsed rows), re-renders when the thread changes. When a
  Reply / Reply all / Forward box is open, only the parts of the list around that box are hidden, so the
  box shows right under the chat. A single email (one message, no "N older" circle) is left alone: no toggle,
  no chat view, the stored mode is kept for the next thread.
- `extension/chat.css`: styles, all under `.gtv`; dark mode follows Gmail's background.
- `prototype/render.mjs`: same core on a saved thread -> standalone page (`npm install` first).
- `scripts/build.mjs` (`npm run build`): writes the per-browser builds and zips into `dist/`.
- `tests/check-dupes.mjs` (`npm test`): runs the core on every saved sample and fails if the same message
  shows up twice.
- `tests/build-harness.mjs`: saved thread + add-on scripts -> `out/harness.html` to try in a browser
  (serve `out/` over http, file:// pages may be blocked).
- `mockups/`: look options shown during design.

Save a thread for testing: devtools, copy the thread pane's outer HTML into `samples/<name>.html`.
`samples/` and `out/` hold real emails and are gitignored.

## What Gmail's HTML gives us (seen in samples/thread-1.html)
- Each message: `div.adn`. Sender: `.gD[name][email]`. Date: `.g3[title]`. Recipients: `.g2[email]`.
- Body: `.a3s`. Gmail wraps parts it thinks are repeated in `.im` / trims in `.adL`, but this misses a lot.
- Subject: `h2.hP`.

## How the timeline is built (extension/core.js)
1. Each email body becomes text lines (Gmail signatures removed; paragraph and indent markers kept).
2. Each body is split at embedded messages: Zendesk comments ("Name" + "Dec 16, 2026, 10:35 GMT+1"),
   Outlook/Gmail quote headers ("From:" + "Sent:/Date:" ... "Subject:"), forwards, "On ... wrote:".
   Every embedded message with a readable date becomes its own post (author, time, recipients).
3. Posts are sorted by time. Each post loses boilerplate, greetings, sign-offs/signatures, and lines
   already shown earlier (short lines follow the long lines around them). A quoted post that is fully
   shown already is dropped, so forwarded/quoted messages appear once. When a message is in the thread
   both as a real email and as a quoted copy, the real email wins (its send time places it on the timeline);
   a message that exists only as a quote uses the quote header's "Sent:" time.
4. Rendering: paragraphs, numbered lists (lines between "1." and "2." nested), "-" bullets,
   links/emails, @mention chips (mentions of me in yellow), avatars, forward card.
