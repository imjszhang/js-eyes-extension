# JS Eyes Browser Extensions

Official Chrome/Edge (Manifest V3) and Firefox (Manifest V2) browser extensions for [JS Eyes](https://github.com/imjszhang/js-eyes).

## Repository Layout

- `shared/` — Canonical cross-browser background runtime, page interaction/extraction cores, queue recovery, and network capture engine.
- `chrome/` — Chrome / Edge MV3 platform entrypoints, manifest, and popup UI.
- `firefox/` — Firefox MV2 platform entrypoints, manifest, and popup UI.
- `scripts/` — Shared-runtime staging (`check-shared.js`) and extension packaging/AMO signing (`build.js`).
- `test/` — Unit and contract tests for shared runtime, queue recovery, and Firefox network capture.

## Development

Requires Node.js 22+.

```bash
npm install
npm run sync:shared   # stages dist/extensions-stage/{chrome,firefox}
npm run check:shared  # validates action catalog against @js-eyes/client-sdk/protocol
npm run lint
npm test
npm run build         # unsigned Chrome zip + staged Firefox
```

Load unpacked extensions from the staged directories:
- **Chrome / Edge**: `chrome://extensions/` → Developer mode → Load unpacked → `dist/extensions-stage/chrome`
- **Firefox**: `about:debugging` → This Firefox → Load Temporary Add-on → `dist/extensions-stage/firefox/manifest.json`

## Release

```bash
npm run bump -- <X.Y.Z>
```

Signed Firefox `.xpi` builds require `AMO_API_KEY` and `AMO_API_SECRET` in `.env` or GitHub Actions `release-production` environment secrets (`npm run build:firefox`).
