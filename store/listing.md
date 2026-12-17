# Store listing texts

Visibility: unlisted on both stores (only people with the link can install).

## Name
Thread Chat View for Gmail

## Short description / summary (Chrome max 132 chars, Firefox summary max 250)
See Gmail threads as a clean chat: each message once, in order, without quoted replies, signatures or repeated text.

## Long description
Long email threads are hard to read: every reply repeats the whole history, signatures pile up,
and forwards hide the actual answer deep in the quotes.

Thread Chat View adds an Email / Chat switch next to the subject of any Gmail thread.
In Chat mode the thread becomes a simple timeline:

• Each message is shown once, at the time it was sent, even if it was quoted or forwarded many times
• Quoted history, signatures, greetings and email headers are removed
• Messages hidden inside forwards and quotes ("From: ... Sent: ...") become their own bubbles
• Zendesk-style notification emails are split into the real comments and their authors
• Your messages on the right, others on the left, with avatars and recipients
• Lists, paragraphs, links and @mentions kept readable; your name is highlighted
• Reply, Reply all and Forward still work as usual

Switch back to Email at any time. Your choice is remembered.

Privacy: everything happens in your browser. The add-on sends nothing anywhere, has no server and no
analytics. It stores only your Email / Chat choice.

Not affiliated with Google. Gmail is a trademark of Google LLC.

## Category
Chrome: Productivity (Workflow & Planning) · Firefox: Social & Communication

## Chrome privacy tab
Single purpose: Shows the open Gmail thread as a chat timeline with quoted text, signatures and duplicates removed.

Permission justifications:
- storage: Remembers whether the user last chose the Email or the Chat view.
- Host permission (https://mail.google.com/*): The content script reads the open thread on the Gmail page
  to build the chat view on that same page. Nothing is sent anywhere.
- Remote code: No, all code is in the package.

Data usage: tick "Personal communications" (the add-on reads email content on the page to display it).
Certify: not sold to third parties; not used for anything unrelated to the single purpose; not used for
creditworthiness or lending.
Privacy policy URL: https://github.com/vlads-garage/no-more-re-re-re/blob/main/store/PRIVACY.md

## Firefox (AMO) notes
- Data collection: none (declared in the manifest as `data_collection_permissions: none`).
- Source code: not needed, the package is not minified or built.
- Distribution: "On your own" (unlisted). Mozilla signs it; share the .xpi link.

## Images
- Icon: extension/icons/icon-128.png (also 16, 32, 48)
- Screenshots 1280x800: store/screens/1-chat.png, 2-email.png, 3-compare.png
- Chrome small promo tile 440x280: store/screens/promo-440x280.png
All screenshots use the made-up demo thread in store/demo-thread.html.
