import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const shell = [
  'index.html',
  'app.css',
  'app.js',
  'commands.js',
  'reactor.js',
  'dtrf.svg',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
  'manifest.webmanifest',
];
const worker = readFileSync('tools/sw-source.js', 'utf8');
const hash = createHash('sha256').update(worker);
for (const file of shell) {
  const bytes = readFileSync('docs/' + file);
  hash.update(file).update(bytes);
  if (file === 'manifest.webmanifest' || file === 'icon-512.png') continue;
  if (file === 'index.html')
    writeFileSync(
      'brave/new-tab/' + file,
      bytes
        .toString()
        .replace(/^ *<link[^>]*rel="manifest"[^>]*>\n/m, '')
        .replace('Once per session', 'First launch'),
    );
  else copyFileSync('docs/' + file, 'brave/new-tab/' + file);
}
copyFileSync('brave/dark/icon.png', 'brave/new-tab/icon.png');
writeFileSync(
  'docs/sw.js',
  worker
    .replace('/*HASH*/', hash.digest('hex').slice(0, 16))
    .replace(/\/\*SHELL\*\/\s*\[\]/, JSON.stringify(shell)),
);

// Edge consumes the same audited code. Never copy local browser caches or profile files.
const edgeAssets = {
  'new-tab': [
    ...shell.filter((file) => !['manifest.webmanifest', 'icon-512.png'].includes(file)),
    'icon.png',
  ],
  dark: ['engine.js', 'popup.html', 'popup.css', 'popup.js', 'icon.png'],
  theme: [],
};
for (const [part, assets] of Object.entries(edgeAssets)) {
  const source = 'brave/' + part + '/';
  const output = 'edge/' + part + '/';
  mkdirSync(output, { recursive: true });
  for (const file of assets) copyFileSync(source + file, output + file);
  const manifest = JSON.parse(readFileSync(source + 'manifest.json', 'utf8'));
  manifest.name += ' for Edge';
  writeFileSync(output + 'manifest.json', JSON.stringify(manifest, null, 2) + '\n');
}
