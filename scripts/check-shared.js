#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const {
  FORWARDABLE_ACTIONS,
  SENSITIVE_BROWSER_ACTIONS,
} = require('@js-eyes/client-sdk/protocol');
const {
  EXTENSION_SHARED_COPIES,
  ROOT,
  SHARED_DIR,
  stageAllExtensions,
} = require('./build');

const write = process.argv.includes('--write');

function validateBrowserOperationCatalog() {
  const config = require('../shared/config');
  const allowed = new Set(config.SECURITY?.allowedActions || []);
  const sensitive = new Set(config.SECURITY?.sensitiveActions || []);
  const missingAllowed = FORWARDABLE_ACTIONS.filter((action) => !allowed.has(action));
  const connectorSensitive = SENSITIVE_BROWSER_ACTIONS.filter(
    (action) => allowed.has(action) || FORWARDABLE_ACTIONS.includes(action),
  );
  const missingSensitive = connectorSensitive.filter((action) => !sensitive.has(action));
  const unexpectedSensitive = [...sensitive]
    .filter((action) => !SENSITIVE_BROWSER_ACTIONS.includes(action));

  if (missingAllowed.length || missingSensitive.length || unexpectedSensitive.length) {
    if (missingAllowed.length) console.error(`allowedActions missing: ${missingAllowed.join(', ')}`);
    if (missingSensitive.length) console.error(`sensitiveActions missing: ${missingSensitive.join(', ')}`);
    if (unexpectedSensitive.length) console.error(`unexpected sensitiveActions: ${unexpectedSensitive.join(', ')}`);
    return false;
  }
  return true;
}

function validateSharedSourcesExist() {
  let ok = true;
  for (const [sourceName] of EXTENSION_SHARED_COPIES) {
    const sourcePath = path.join(SHARED_DIR, sourceName);
    if (!fs.existsSync(sourcePath)) {
      console.error(`missing shared source: shared/${sourceName}`);
      ok = false;
    }
  }
  return ok;
}

function validateVersionConsistency() {
  const expected = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  for (const rel of ['chrome/manifest.json', 'firefox/manifest.json', 'firefox/popup/package.json']) {
    const actual = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')).version;
    if (actual !== expected) {
      console.error(`${rel} has version ${actual}, expected ${expected}`);
      return false;
    }
  }
  return true;
}

const ok = validateBrowserOperationCatalog()
  && validateSharedSourcesExist()
  && validateVersionConsistency();

if (!ok) {
  console.error('Extension shared catalog/source validation failed.');
  process.exit(1);
}

if (write) {
  const staged = stageAllExtensions();
  console.log(`staged chrome -> ${path.relative(ROOT, staged.chrome)}`);
  console.log(`staged firefox -> ${path.relative(ROOT, staged.firefox)}`);
} else {
  console.log('extension shared catalog and sources are valid');
  console.log('run `npm run sync:shared` to prepare dist/extensions-stage for unpacked loading');
}
