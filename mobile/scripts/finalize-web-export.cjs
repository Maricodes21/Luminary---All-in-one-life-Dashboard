const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const dist = path.resolve(__dirname, '../dist');
const indexPath = path.join(dist, 'index.html');
const basePath = process.env.PAGES_BASE_PATH?.replace(/\/$/, '') ?? '';
let html = fs.readFileSync(indexPath, 'utf8');
const metadata = `
    <meta name="theme-color" content="#0c0e10" />
    <meta name="application-name" content="Luminary" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Luminary" />
    <meta name="description" content="Luminary is your connected daily companion for reflection, health, meals, money and music." />
    <link rel="manifest" href="${basePath}/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="${basePath}/icons/apple-touch-icon.png" />`;

if (!html.includes('rel="manifest"')) {
  html = html.replace('</head>', `${metadata}\n  </head>`);
}

const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+\.js)"[^>]*>/g)].map(
  ([, src]) => src,
);
if (!scripts.length || scripts.some((src) => !src.startsWith(`${basePath}/_expo/`))) {
  throw new Error('Expo generated unexpected JavaScript URLs for this web export.');
}

const shell = [
  './',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  ...scripts.map((src) => src.slice(basePath.length + 1)),
];
const workerPath = path.join(dist, 'service-worker.js');
const worker = fs.readFileSync(workerPath, 'utf8');
const revision = createHash('sha256').update(html).update(worker);
for (const file of shell.slice(1)) {
  revision.update(fs.readFileSync(path.join(dist, file)));
}
const workerVariables = [
  'const REVISION = ' + JSON.stringify(revision.digest('hex').slice(0, 16)) + ';',
  'const SHELL_FILES = ' + JSON.stringify(shell) + ';',
];
fs.writeFileSync(workerPath, [...workerVariables, worker].join('\n'));

fs.writeFileSync(indexPath, html);
fs.writeFileSync(path.join(dist, '404.html'), html);
const callbackDir = path.join(dist, 'spotify-callback');
fs.mkdirSync(callbackDir, { recursive: true });
fs.writeFileSync(path.join(callbackDir, 'index.html'), html);

console.log('Luminary web install metadata verified.');
