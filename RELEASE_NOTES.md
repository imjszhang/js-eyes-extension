# Release Notes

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
