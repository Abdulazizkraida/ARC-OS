const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const read = (p) => fs.readFileSync(p, 'utf8');
const sandbox = { URL };
vm.runInNewContext(read('docs/commands.js'), sandbox);
test('HTTPS destinations and untrusted input', () => {
  for (const x of [
    null,
    1,
    'http://example.com',
    'https://u:p@site.org',
    'https://a\\@b',
    'data:text/html,hi',
    'javascript:alert(1)',
    '//bad',
    'https:///test',
  ])
    assert.equal(sandbox.secureSite(x), null);
  assert.equal(sandbox.secureSite('https://example.com'), 'https://example.com/');
});
test('Search encodes free text safely', () => {
  for (const q of ['صقر #123', 'A&B', 'notes 123'])
    assert.equal(
      sandbox.destination(' ' + q + ' '),
      'https://search.brave.com/search?q=' + encodeURIComponent(q),
    );
  for (const invalid of [null, 42, ' ', 'x'.repeat(501), '\ud800'])
    assert.equal(sandbox.destination(invalid), null);
});
test('shell and permission boundaries', () => {
  const html = read('docs/index.html');
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /unsafe-inline|unsafe-eval|<script[^>]*src="https?:/);
  const tab = JSON.parse(read('brave/new-tab/manifest.json'));
  assert.deepEqual(tab.chrome_url_overrides, { newtab: 'index.html' });
  assert.equal(tab.background, undefined);
  assert.equal(tab.permissions, undefined);
  assert.equal(tab.host_permissions, undefined);
  assert.deepEqual(JSON.parse(read('brave/dark/manifest.json')).permissions, [
    'storage',
    'activeTab',
  ]);
  assert.equal(JSON.parse(read('brave/theme/manifest.json')).manifest_version, 3);
  assert.equal(JSON.parse(read('docs/manifest.webmanifest')).scope, './');
  for (const file of ['reactor.js', 'commands.js', 'app.js', 'app.css', 'dtrf.svg'])
    assert.equal(read('docs/' + file), read('brave/new-tab/' + file));
  assert.ok(!read('docs/sw.js').includes('/*SHELL*/'));
  for (const dir of ['docs', 'brave/new-tab', 'brave/dark'])
    for (const file of fs.readdirSync(dir))
      if (file.endsWith('.js')) new vm.Script(read(dir + '/' + file));
});

test('Edge and Brave share code, theme colors, navigation and permission boundaries', () => {
  for (const part of ['new-tab', 'dark', 'theme']) {
    const src = 'brave/' + part + '/',
      dst = 'edge/' + part + '/';
    const base = JSON.parse(read(src + 'manifest.json'));
    assert.deepEqual(JSON.parse(read(dst + 'manifest.json')), {
      ...base,
      name: base.name + ' for Edge',
    });
    for (const file of fs.readdirSync(src).filter((f) => /\.(js|css|html|png|svg)$/.test(f))) {
      assert.deepEqual(fs.readFileSync(src + file), fs.readFileSync(dst + file), file);
    }
  }
});
