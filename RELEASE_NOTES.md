# Release Notes

## v2.13.2

- Fix the Chrome popup showing a disconnected status after startup by reusing one connection and message listener per service worker.

## v2.13.1

- Fix page state reads and element references across isolated browser script executions, including waits and clicks.
- Keep network capture helpers available when injected into a page.

## v2.13.0

- Support open Shadow DOM traversal and HTML serialization (`get_html`, `click`, `scroll`, `wheel`) via the self-contained `@js-eyes/client-sdk@^2.13.0` `page-interact-core` runtime.
- Route Chrome (`chrome.scripting.executeScript`) and Firefox (`browser.tabs.executeScript`) `handleGetHtml` and `handleGetHtmlRequest` handlers through `JSEyesPageInteractCore.getOuterHtmlInPage`.
- Enable automated GitHub Release and Firefox AMO signing on `main` version bumps or `v*` tag pushes.

## v2.12.1

- Replace the legacy DeepSeek Cowork description with JS Eyes branding in the English and Simplified Chinese locales for Chrome / Edge and Firefox.
- Describe the extension as providing local-first browser automation for AI agents.
- Publish Chrome / Edge packages and the AMO-signed Firefox XPI from the standalone `imjszhang/js-eyes-extension` repository.
- No protocol or capability changes; compatible with JS Eyes server 2.12.0.

## v2.12.0

Initial standalone repository release split out from `imjszhang/js-eyes` at `v2.12.0`:

- Chrome / Edge MV3 extension (`js-eyes-chrome-v2.12.0.zip`)
- Firefox MV2 extension (`js-eyes-firefox-v2.12.0.xpi`)
- Includes first-class `page.drag`, `page.wheel`, `page.selectText`, `tab.zoom`, `recording.start` / `recording.stop`, extension instance deduplication, queue recovery, and Firefox scoped network capture.
