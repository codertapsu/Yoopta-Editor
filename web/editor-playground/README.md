# editor-playground

A test bench for the new editor on real phones: `@codertapsu/editor-core` (the
Tiptap 3 schema on branch `next`) with the mobile UI the Zira editor is getting —
one editing surface, a toolbar docked on the keyboard, an insert sheet and
@mentions.

No Zira code, data, login or backend. Vite serves it from this machine on the
local network, so a phone on the same Wi-Fi can open it. It answers one question
before any Zira UI is built: does typing Vietnamese — Telex, VNI, autocorrect,
dictation, paste — work in Safari, Chrome and the Zalo and Telegram in-app
browsers?

## Run it

```sh
yarn install                           # once, at the repo root
yarn workspace editor-playground dev
```

Vite prints a `Network:` address such as `http://192.168.1.23:5180/` (the Wi-Fi
one, usually `en0`). On a phone on the same Wi-Fi:

- **Safari or Chrome:** open the address.
- **Zalo or Telegram:** send the address to yourself (Zalo: _Cloud của tôi_;
  Telegram: _Saved Messages_) and tap it. It opens in the app's in-app browser —
  the same engine as its Mini App webview (WKWebView on iOS, Android System
  WebView), but not the same container: a Mini App's viewport and keyboard
  handling can still differ.

The page imports editor-core's TypeScript source, not its build: editing
`packages/next/core/src` reloads the phone.

| Address suffix       | Effect                                                                                                                                                                                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `?dock=top`          | Start with the toolbar pinned to the top instead of on the keyboard — the fallback for hosts whose keyboard covers a bottom bar.                                                                                                               |
| `?iw=resizes-visual` | Chrome's own keyboard mode instead of the default (`interactive-widget=resizes-content`, set on Android only), to compare: only the visual viewport shrinks and the bar is lifted by script. `overlays-content` too; `none` drops the setting. |

**The phone can't open it?** Both devices must be on the same network, and guest
Wi-Fi often isolates devices. On iOS an app needs Local Network access
(_Settings → Privacy & Security → Local Network_). If an app still can't reach
it, serve the page through an HTTPS tunnel for that app.

## Test

The page carries the device script: run each case, then tap **Đạt** (pass) or
**Lỗi** (fail). When something fails, open **Gỡ lỗi và báo cáo** and tap **Sao
chép báo cáo**. It copies a report ready to paste into a chat:

- the browser and the address options;
- the viewport and keyboard numbers, and the safe-area inset;
- the case results;
- the last 40 input events (keydown, beforeinput, composition, transactions);
- the last 40 viewport changes, each with the gap between the docked bar and
  the keyboard (positive is a gap, negative an overlap);
- the document.

The log, the trace and the marks live in the tab's session storage, so they
survive the reloads Android does when you switch apps (to change keyboards, or
to paste the report). Each load is logged as a `page` event. **Xoá nhật ký**
clears the log and the trace before you reproduce something.

Close that panel while judging how typing feels: it re-renders on every
keystroke.

### Smoke test

Before reaching for a phone, with the dev server running:

```sh
yarn workspace editor-playground smoke     # or: smoke http://<address>:5180/
```

It drives two emulated phones and fails on any page error:

- Chromium as a Pixel 7 types Telex the way Gboard sends it, through CDP IME
  composition: the composing word is replaced on every keystroke, then
  committed. It types into the empty editor, with bold pending and after
  Markdown shortcuts, and also checks @mentions, the insert sheet and
  checkboxes.
- Chromium again with a stubbed visual viewport: the bar must sit on the
  keyboard in the same frame, to the fraction of a pixel, also with the view
  panned or the layout viewport shrunk (WebViews); the @ list rides above it; a
  tap at the bottom of the page while typing lands where it was aimed; the log
  and the marks survive a reload.
- WebKit as an iPhone 15 covers typing, the dock and checkboxes.

Without Playwright's own Chromium build it uses the installed Google Chrome;
`yarn playwright install webkit` fetches WebKit. Emulation has no on-screen
keyboard and no real IME: it catches breakage, the device script decides.

## What it is not

Not the Zira editor. The real UI is built in zira-client, with uploads,
collaboration, theming and i18n; none of that is here. What carries over is
this behaviour:

- toolbar taps that keep the keyboard open;
- a sheet choice that reopens it on iOS;
- a checkbox tap that does not open it;
- suggestions read from the document, never from key events.
