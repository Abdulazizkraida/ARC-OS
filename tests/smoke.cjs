const { chromium } = require('playwright');
const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const fixture =
  '<!doctype html><style>body{background:white;color:black}body.night{background:#101010;color:white}article{background:linear-gradient(white,#ededed)}section{background:rgba(255,255,255,.85)}button{background:#ff0033}aside:before{content:"";background:white}</style><article>Gradient</article><section>Overlay</section><button>Brand</button><aside></aside><img alt="Media"><video></video>';
const server = http.createServer((req, res) => {
  const f = new URL(req.url, 'http://localhost').pathname.slice(1);
  if (f === 'fixture') {
    res.setHeader('Content-Type', 'text/html');
    return res.end(fixture);
  }
  const file = f === 'arc/' ? 'index.html' : f.slice(4);
  if (
    !f.startsWith('arc/') ||
    !/^[\w.-]+$/.test(file) ||
    !fs.existsSync('docs/' + file) ||
    !fs.statSync('docs/' + file).isFile()
  ) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader(
    'Content-Type',
    {
      html: 'text/html',
      js: 'application/javascript',
      css: 'text/css',
      svg: 'image/svg+xml',
      png: 'image/png',
      webmanifest: 'application/manifest+json',
    }[file.split('.').pop()] || 'text/plain',
  );
  res.end(fs.readFileSync('docs/' + file));
});
async function run() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const url = origin + '/arc/';
  const errors = [];
  const browserOptions = {
    headless: true,
    channel: process.env.ARC_BROWSER ? undefined : 'chromium',
    executablePath: process.env.ARC_BROWSER || undefined,
  };
  const browser = await chromium.launch(browserOptions);
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    p.setDefaultTimeout(6500);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text());
    });
    p.on('dialog', (d) => d.accept());
    await p.goto(url);
    await p.waitForSelector('#boot');
    await p.waitForSelector('#boot', { state: 'hidden' });
    await p.waitForFunction(() => document.querySelector('#cache').textContent === 'Offline ready');
    await p.waitForTimeout(900);
    const shoot = (name) =>
      process.env.ARC_SHOTS
        ? p.screenshot({ path: path.join(process.env.ARC_SHOTS, name + '.png'), fullPage: true })
        : null;
    await shoot('desktop');
    await p.click('#replay');
    await p.click('#skip');
    await p.click('#sound');
    assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'true');
    await p.click('#settings');
    await p.selectOption('#accent', 'mint');
    await p.selectOption('#motion', 'eco');
    await p.click('#done');
    await p.click('#add');
    await p.fill('#name', '<img src=x>');
    await p.fill('#url', 'http://test.invalid/');
    await p.click('#save');
    assert.ok(await p.innerText('#error'));
    await p.fill('#url', 'https://test.invalid');
    await p.click('#save');
    await p.reload();
    assert.equal(await p.locator('#sites a').count(), 9);
    assert.equal(await p.locator('#sites img').count(), 0);
    await p.click('#edit');
    await p.locator('#sites button').last().click();
    await p.fill('#name', 'Sample');
    await p.click('#save');
    await p.locator('#sites button').last().click();
    await p.click('#remove');
    await p.click('#edit');
    await p.click('#settings');
    const downloaded = p.waitForEvent('download');
    await p.click('#export');
    const config = await (await downloaded).path();
    await p.click('#reset');
    await p.click('#settings');
    await p.setInputFiles('#backup', {
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        '{"format":"arc-os-2","settings":{"sites":[["x","javascript:alert()"]]}}',
      ),
    });
    await p.waitForFunction(() =>
      document.querySelector('#help').textContent.startsWith('Invalid backup'),
    );
    await p.setInputFiles('#backup', config);
    await p.waitForFunction(() => !document.querySelector('#prefs').open);
    assert.equal(await p.evaluate(() => prefs.accent), 'mint');
    await p.click('#settings');
    await p.click('#reset');
    assert.equal(await p.locator('#sites a').count(), 8);
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await ctx.setOffline(true);
    await p.reload();
    await p.waitForSelector('#clock');
    assert.equal(await p.isVisible('#boot'), false);
    assert.equal(await p.innerText('#network').then((s) => s.toLowerCase()), 'offline');
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [390, 844],
      [430, 932],
      [844, 390],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(150);
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'overflow ' + width,
      );
      if (width === 390) await shoot('mobile');
      await p.click('#settings');
      assert.ok(
        await p.evaluate(
          () =>
            document.querySelector('dialog').scrollWidth <=
            document.querySelector('dialog').clientWidth,
        ),
      );
      await p.click('#done');
    }
    await ctx.setOffline(false);
    await p.route('https://**/*', (r) => r.fulfill({ body: 'ok', contentType: 'text/html' }));
    for (const [q, expected] of [
      ['my notes', 'https://search.brave.com/search?q=my%20notes'],
      ['blue & red', 'https://search.brave.com/search?q=blue%20%26%20red'],
    ]) {
      await p.goto(url);
      await p.fill('#q', q);
      await p.press('#q', 'Enter');
      await p.waitForURL(expected);
    }
    assert.deepEqual(errors, []);
    console.log('PASS boot, settings, shortcuts, offline, reduced motion, 5 viewports, navigation');
  } finally {
    await browser.close();
  }
  const edition = process.env.ARC_EDITION === 'edge' ? 'edge' : 'brave';
  const dirs = ['dark', 'new-tab'].map((f) => path.resolve(edition, f)).join(',');
  const ctx = await chromium.launchPersistentContext('', {
    ...browserOptions,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--disable-extensions-except=' + dirs, '--load-extension=' + dirs],
  });
  try {
    const p = await ctx.newPage();
    p.setDefaultTimeout(5000);
    await p.goto(origin + '/fixture');
    const bg = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await p.waitForFunction(
      () => getComputedStyle(document.body).backgroundColor !== 'rgb(255, 255, 255)',
    );
    const info = await p.evaluate(() =>
      [...document.body.children].map((el) => {
        const s = getComputedStyle(el);
        return [s.backgroundColor, s.backgroundImage, s.filter];
      }),
    );
    console.log(info);
    assert.ok(!info[0][1].includes('255, 255, 255') && info[0][1].includes('gradient'));
    assert.match(info[1][0], /0.85/);
    assert.equal(info[2][0], 'rgb(255, 0, 51)');
    assert.equal(info[4][2], 'none');
    assert.equal(info[5][2], 'none');
    await p.evaluate(() => document.body.append(document.createElement('section')));
    await p.waitForFunction(
      () =>
        !getComputedStyle(document.body.lastElementChild).backgroundColor.includes('255, 255, 255'),
    );
    await p.evaluate(() => (document.body.className = 'night'));
    await p.waitForFunction(
      () => getComputedStyle(document.documentElement).backgroundColor === 'rgba(0, 0, 0, 0)',
    );
    assert.equal(await bg(), 'rgb(16, 16, 16)');
    await p.evaluate(() => (document.body.className = ''));
    await p.waitForFunction(
      () => getComputedStyle(document.body).backgroundColor !== 'rgb(255, 255, 255)',
    );
    const crypto = require('node:crypto');
    const extensionId = (part) =>
      crypto
        .createHash('sha256')
        .update(path.resolve(edition, part), process.platform === 'win32' ? 'utf16le' : 'utf8')
        .digest('hex')
        .slice(0, 32)
        .replace(/./g, (x) => String.fromCharCode(97 + parseInt(x, 16)));
    const settings = await ctx.newPage();
    await settings.goto('chrome-extension://' + extensionId('dark') + '/popup.html');
    await settings.waitForSelector('#brightness', { timeout: 3000 });
    await settings.evaluate(() => {
      const b = document.querySelector('#brightness');
      b.value = '120';
      b.dispatchEvent(new Event('change'));
    });
    await settings.waitForFunction(
      async () => (await chrome.storage.local.get('brightness')).brightness === 120,
    );
    await settings.evaluate(() => chrome.storage.local.set({ excluded: ['127.0.0.1'] }));
    await p.bringToFront();
    await p.waitForFunction(
      () => getComputedStyle(document.body).backgroundColor === 'rgb(255, 255, 255)',
    );
    await settings.evaluate(() => chrome.storage.local.clear());
    await p.waitForFunction(
      () => getComputedStyle(document.body).backgroundColor !== 'rgb(255, 255, 255)',
    );
    console.log('PASS site exclusion, restoration, slider');
    const home = await ctx.newPage();
    await home.goto('chrome-extension://' + extensionId('new-tab') + '/index.html');
    await home.waitForSelector('#sites a', { state: 'attached', timeout: 5000 });
    assert.equal(await home.title(), 'ARC OS');
    assert.equal(
      await home.evaluate(() => chrome.runtime.getManifest().name),
      'ARC OS • New Tab' + (edition === 'edge' ? ' for Edge' : ''),
    );
    console.log(
      edition,
      'PASS unpacked extensions, dark mode, media, brand, gradient, dynamic, native, new tab',
    );
  } finally {
    await ctx.close();
  }
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
