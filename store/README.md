# Store material

- `listing.md`: name, descriptions, category, Chrome privacy-tab answers, Firefox notes.
- `PRIVACY.md`: privacy policy. Public at https://github.com/vlads-garage/no-more-re-re-re/blob/main/store/PRIVACY.md (contact: GitHub issues).
- `demo-thread.html`: made-up thread (invented people and addresses) used for all screenshots.
- `make-screens.mjs`: `node store/make-screens.mjs` writes the screenshot pages into `screens/`
  using the real `extension/core.js` + `chat.css`. Screenshot each page at its own size
  (1280x800, promo 440x280) over http (file:// is blocked in Playwright) into the matching `.png`.
- `icon-options.html`: the three icon options; C was chosen -> `extension/icons/`.

## Submit checklist
Firefox (addons.mozilla.org, free):
1. `npm run build`, upload `dist/thread-chat-view-firefox-<version>.zip`.
2. Choose "On your own" (unlisted). Mozilla signs it; download the signed .xpi and share it.

Chrome (Chrome Web Store, one-time $5 developer fee, 2-step verification on the Google account):
1. Upload `dist/thread-chat-view-chrome-<version>.zip`.
2. Store listing: texts from `listing.md`, icon 128, screenshots 1-3, promo tile 440x280.
3. Privacy tab: answers from `listing.md`, privacy policy URL.
4. Distribution: Visibility "Unlisted". Submit for review.

For every update: bump `version` in `extension/manifest.json`, `npm run build`, upload the new zips.
