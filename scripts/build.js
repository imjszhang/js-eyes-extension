#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const archiverModule = require('archiver');

function createZipArchive(options) {
  if (typeof archiverModule.ZipArchive === 'function') {
    return new archiverModule.ZipArchive(options);
  }
  const archiver = archiverModule.default || archiverModule;
  return archiver('zip', options);
}

const ROOT = path.resolve(__dirname, '..');
const SHARED_DIR = path.join(ROOT, 'shared');
const CHROME_DIR = path.join(ROOT, 'chrome');
const FIREFOX_DIR = path.join(ROOT, 'firefox');
const DIST_DIR = path.join(ROOT, 'dist');
const STAGE_ROOT = path.join(DIST_DIR, 'extensions-stage');
const CHROME_STAGE_DIR = path.join(STAGE_ROOT, 'chrome');
const FIREFOX_STAGE_DIR = path.join(STAGE_ROOT, 'firefox');
const SIGNED_DIR = path.join(DIST_DIR, 'firefox-signed');

const EXTENSION_SHARED_COPIES = [
  ['config.js', 'config.js'],
  ['network-capture-methods.js', path.join('background', 'network-capture-methods.js')],
  ['utils.js', path.join('background', 'utils.js')],
  ['connection-methods.js', path.join('background', 'connection-methods.js')],
  ['messaging-methods.js', path.join('background', 'messaging-methods.js')],
  ['operations-methods.js', path.join('background', 'operations-methods.js')],
  ['cookie-write-methods.js', path.join('background', 'cookie-write-methods.js')],
  ['page-interact-core.js', path.join('background', 'page-interact-core.js')],
  ['page-interact-methods.js', path.join('background', 'page-interact-methods.js')],
  ['page-extract-core.js', path.join('background', 'page-extract-core.js')],
  ['page-extract-methods.js', path.join('background', 'page-extract-methods.js')],
  ['routing-methods.js', path.join('background', 'routing-methods.js')],
  ['tabs-methods.js', path.join('background', 'tabs-methods.js')],
  ['browser-control-methods.js', path.join('background', 'browser-control-methods.js')],
];

const EXCLUDE_PATTERNS = [
  '.git/**', '**/.git/**', '**/.DS_Store', '**/Thumbs.db',
  '**/*.swp', '**/*.swo', '.amo-upload-uuid', 'node_modules/**',
];

const GENERATED_SHARED_TARGETS = new Set(
  EXTENSION_SHARED_COPIES.map(([, targetName]) => targetName.replace(/\\/g, '/')),
);

function getVersion() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function copyPlatformTree(sourceRoot, destinationRoot) {
  ensureDir(destinationRoot);
  const stack = [''];
  while (stack.length > 0) {
    const relative = stack.pop();
    const sourceDir = relative ? path.join(sourceRoot, relative) : sourceRoot;
    for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
      const childRelative = relative ? path.join(relative, entry.name) : entry.name;
      const normalized = childRelative.replace(/\\/g, '/');
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      if (entry.isDirectory()) {
        ensureDir(path.join(destinationRoot, childRelative));
        stack.push(childRelative);
        continue;
      }
      if (GENERATED_SHARED_TARGETS.has(normalized)) continue;
      fs.copyFileSync(
        path.join(sourceRoot, childRelative),
        path.join(destinationRoot, childRelative),
      );
    }
  }
}

function injectSharedRuntime(targetDir) {
  for (const [sourceName, targetName] of EXTENSION_SHARED_COPIES) {
    const sourcePath = path.join(SHARED_DIR, sourceName);
    const targetPath = path.join(targetDir, targetName);
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`missing shared runtime file: shared/${sourceName}`);
    }
    ensureDir(path.dirname(targetPath));
    fs.copyFileSync(sourcePath, targetPath);
    if (!fs.readFileSync(sourcePath).equals(fs.readFileSync(targetPath))) {
      throw new Error(`failed to inject ${path.relative(ROOT, targetPath)}`);
    }
  }
}

function stageExtension(platform) {
  const sourceRoot = platform === 'chrome' ? CHROME_DIR : FIREFOX_DIR;
  const stageDir = platform === 'chrome' ? CHROME_STAGE_DIR : FIREFOX_STAGE_DIR;
  if (!fs.existsSync(sourceRoot)) {
    throw new Error(`extension source missing: ${platform}/`);
  }
  ensureDir(STAGE_ROOT);
  fs.rmSync(stageDir, { recursive: true, force: true });
  copyPlatformTree(sourceRoot, stageDir);
  injectSharedRuntime(stageDir);
  injectSharedRuntime(sourceRoot);
  return stageDir;
}

function stageAllExtensions() {
  return {
    chrome: stageExtension('chrome'),
    firefox: stageExtension('firefox'),
  };
}

function loadEnvFile() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return null;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [key, ...rest] = trimmed.split('=');
    if (key && rest.length > 0 && !process.env[key.trim()]) {
      process.env[key.trim()] = rest.join('=').replace(/^["']|["']$/g, '').trim();
    }
  }
  return envPath;
}

async function buildChrome() {
  const version = getVersion();
  const stageDir = stageExtension('chrome');
  ensureDir(DIST_DIR);
  const outputFile = path.join(DIST_DIR, `js-eyes-chrome-v${version}.zip`);
  if (fs.existsSync(outputFile)) fs.unlinkSync(outputFile);

  const output = fs.createWriteStream(outputFile);
  const archive = createZipArchive({ zlib: { level: 9 } });

  await new Promise((resolve, reject) => {
    output.on('close', resolve);
    output.on('error', reject);
    archive.on('error', reject);
    archive.pipe(output);
    archive.glob('**/*', { cwd: stageDir, dot: false, ignore: EXCLUDE_PATTERNS });
    archive.finalize();
  });

  const stat = fs.statSync(outputFile);
  console.log(`✓ Chrome extension: ${path.relative(ROOT, outputFile)} (${formatSize(stat.size)})`);
  return outputFile;
}

function finalizeFirefoxArtifact(version) {
  const xpiFiles = fs.existsSync(SIGNED_DIR)
    ? fs.readdirSync(SIGNED_DIR).filter((file) => file.endsWith('.xpi'))
    : [];
  if (xpiFiles.length === 0) {
    throw new Error('No signed XPI artifact found in dist/firefox-signed');
  }
  const preferred = xpiFiles.find((file) => file.includes(`-${version}.xpi`));
  const latest = preferred || xpiFiles.sort().reverse()[0];
  const distPath = path.join(DIST_DIR, `js-eyes-firefox-v${version}.xpi`);
  fs.copyFileSync(path.join(SIGNED_DIR, latest), distPath);
  const stat = fs.statSync(distPath);
  console.log(`✓ Firefox signed XPI: ${path.relative(ROOT, distPath)} (${formatSize(stat.size)})`);
  return distPath;
}

async function buildFirefox(sign = true) {
  const version = getVersion();
  const stageDir = stageExtension('firefox');

  if (!sign) {
    console.log(`✓ Firefox staged (unsigned): ${path.relative(ROOT, stageDir)}`);
    return stageDir;
  }

  loadEnvFile();
  const apiKey = process.env.AMO_API_KEY;
  const apiSecret = process.env.AMO_API_SECRET;
  if (!apiKey || !apiSecret) {
    throw new Error('AMO_API_KEY and AMO_API_SECRET are required to sign Firefox XPI');
  }

  ensureDir(SIGNED_DIR);
  ensureDir(DIST_DIR);

  const existing = fs.readdirSync(SIGNED_DIR)
    .filter((file) => file.endsWith('.xpi') && file.includes(`-${version}.xpi`));
  if (existing.length > 0) {
    return finalizeFirefoxArtifact(version);
  }

  const args = [
    'sign',
    `--api-key=${apiKey}`,
    `--api-secret=${apiSecret}`,
    `--artifacts-dir=${SIGNED_DIR}`,
    '--channel=unlisted',
  ];
  execFileSync('web-ext', args, { cwd: stageDir, stdio: 'inherit' });
  return finalizeFirefoxArtifact(version);
}

function bumpVersion(newVersion) {
  if (!newVersion || !/^\d+\.\d+\.\d+$/.test(newVersion)) {
    throw new Error(`Invalid version: ${newVersion || '(missing)'} (expected X.Y.Z)`);
  }
  const files = [
    'package.json',
    'chrome/manifest.json',
    'firefox/manifest.json',
    'firefox/popup/package.json',
  ];
  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const json = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const old = json.version;
    json.version = newVersion;
    fs.writeFileSync(abs, `${JSON.stringify(json, null, 2)}\n`, 'utf8');
    console.log(`✓ ${rel}: ${old} -> ${newVersion}`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const target = args[0] || 'all';
  const noSign = args.includes('--no-sign');

  switch (target) {
    case 'chrome':
      await buildChrome();
      break;
    case 'firefox':
      await buildFirefox(!noSign);
      break;
    case 'all':
      await buildChrome();
      await buildFirefox(!noSign);
      break;
    case 'bump':
      bumpVersion(args[1]);
      break;
    default:
      throw new Error(`Unknown command: ${target}`);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`build error: ${err.message}`);
    process.exit(1);
  });
}

module.exports = {
  CHROME_DIR,
  CHROME_STAGE_DIR,
  DIST_DIR,
  EXTENSION_SHARED_COPIES,
  FIREFOX_DIR,
  FIREFOX_STAGE_DIR,
  ROOT,
  SHARED_DIR,
  buildChrome,
  buildFirefox,
  bumpVersion,
  getVersion,
  stageAllExtensions,
  stageExtension,
};
