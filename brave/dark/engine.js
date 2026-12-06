(() => {
  'use strict';
  // Keep the author CSS intact. Disable our sheet briefly during each measurement pass.
  const sheet = new CSSStyleSheet();
  const attr = 'data-arc-night-' + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  const defaults = { enabled: true, excluded: [], brightness: 100, contrast: 100, saturation: 100 };
  const media =
    'svg,video,picture,img,canvas,iframe,object,embed,[role="img"],[contenteditable="true"]';
  let prefs,
    native = false,
    scheduled = false,
    dirty = new Set(),
    backdrops = new WeakMap(),
    rules = new Map();
  const rgb = /rgba?\(\s*([\d.]+)[, ]+\s*([\d.]+)[, ]+\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)/;
  function parse(s) {
    const m = rgb.exec(s);
    return m ? [+m[1], +m[2], +m[3], +(m[4] ?? 1)] : null;
  }
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const range = (c) => Math.max(...c.slice(0, 3)) - Math.min(...c.slice(0, 3));
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  function paint(c, role, bg = 15) {
    if (!c || !c[3]) return;
    const y = lum(c),
      brand = range(c) > 66;
    let target = y,
      tint = 0;
    if (role === 'surface') {
      if (brand || y < 85) return;
      target = 15 + (255 - y) * 0.28;
      tint = 1;
    } else if (role === 'edge') {
      if (brand || y < 110) return;
      target = 55 + (255 - y) * 0.15;
      tint = 1;
    } else {
      if (bg > 145) {
        if (y < 115) return;
        target = 23;
      } else if (brand) {
        if (y - bg > 90) return;
        target = bg + 132;
      } else target = 235 - y * 0.36;
    }
    target = ((115 + ((target - 115) * prefs.contrast) / 100) * prefs.brightness) / 100;
    if (role === 'text') target = bg > 145 ? Math.min(50, target) : Math.max(bg + 110, target);
    else target = Math.max(12, Math.min(90, target));
    const channels = [-4, 2, 10].map((delta, i) =>
      clamp(target + ((c[i] - y + delta * tint) * prefs.saturation) / 100),
    );
    return 'rgba(' + channels.join(',') + ',' + c[3] + ')';
  }
  function night() {
    for (const el of [document.body, document.documentElement]) {
      if (!el) continue;
      const style = getComputedStyle(el),
        c = parse(style.backgroundColor);
      if (style.backgroundImage.includes('gradient(') && !style.backgroundImage.includes('url(')) {
        const stops = Array.from(style.backgroundImage.matchAll(new RegExp(rgb.source, 'g')), (m) =>
          parse(m[0]),
        ).filter((c) => c[3] > 0.75);
        if (stops.length >= 2 && stops.every((c) => lum(c) < 95)) return true;
      }
      if (c && c[3] > 0.65) return lum(c) < 95;
      if (style.colorScheme === 'dark') return true;
    }
    return false;
  }
  function inspect(el, pseudo) {
    const css = getComputedStyle(el, pseudo);
    if (pseudo && ['none', 'normal'].includes(css.content)) return '';
    const base = backdrops.get(pseudo ? el : el.parentElement) ?? 16;
    const c = parse(css.backgroundColor),
      fill = paint(c, 'surface');
    const image = css.backgroundImage;
    let bg = c ? base * (1 - c[3]) + lum(fill ? parse(fill) : c) * c[3] : base;
    let out = '';
    function put(name, value) {
      if (value) out += name + ':' + value + '!important;';
    }
    put('background-color', fill);
    const photo = image.includes('url(') || image.includes('image-set(');
    if (!photo && image.includes('gradient(')) {
      const gradient = image.replace(
        new RegExp(rgb.source, 'g'),
        (stop) => paint(parse(stop), 'surface') || stop,
      );
      if (gradient !== image) put('background-image', gradient);
      const first = parse(gradient);
      if (first && first[3] > 0.75) bg = lum(first);
    }
    if (!pseudo) backdrops.set(el, bg);
    if (!photo && css.backgroundClip !== 'text') put('color', paint(parse(css.color), 'text', bg));
    for (const edge of ['top', 'right', 'bottom', 'left']) {
      if (css.getPropertyValue('border-' + edge + '-width') !== '0px')
        put(
          'border-' + edge + '-color',
          paint(parse(css.getPropertyValue('border-' + edge + '-color')), 'edge'),
        );
    }
    if (!pseudo && el === document.documentElement) {
      if (!c || !c[3]) put('background-color', '#0c121c');
      put('color-scheme', 'dark');
    }
    return out;
  }
  function reset() {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    for (const el of document.querySelectorAll('[' + attr + ']')) el.removeAttribute(attr);
    sheet.replaceSync('');
    rules.clear();
    backdrops = new WeakMap();
  }
  let queue = [],
    cursor = 0;
  function schedule() {
    if (!scheduled && !document.hidden) {
      scheduled = true;
      requestAnimationFrame(run);
    }
  }
  function run() {
    scheduled = false;
    if (
      !prefs?.enabled ||
      prefs.excluded.includes(location.hostname) ||
      (!dirty.size && cursor >= queue.length)
    )
      return;
    sheet.disabled = true;
    try {
      if (night()) {
        if (!native) reset();
        native = true;
        queue = [];
        dirty.clear();
        return;
      }
      if (native) {
        native = false;
        dirty.add(document.documentElement);
      }
      if (dirty.has(document.documentElement)) {
        queue = [];
        cursor = 0;
        dirty.clear();
        dirty.add(document.documentElement);
        if (rules.size > 6000) reset();
      }
      for (const el of dirty)
        if (el.isConnected && !dirty.has(el.parentElement)) {
          queue.push(el);
          for (const child of el.querySelectorAll('*')) queue.push(child);
        }
      dirty.clear();
      const results = [],
        end = performance.now() + 7;
      while (cursor < queue.length) {
        const el = queue[cursor++];
        if (
          el.isConnected &&
          el instanceof HTMLElement &&
          !el.closest(media) &&
          !el.matches('head,script,link,meta,style,template,title,noscript')
        ) {
          const css = [inspect(el, null), inspect(el, '::before'), inspect(el, '::after')];
          results.push([el, css]);
        }
        if (performance.now() > end) break;
      }
      for (const [el, css] of results) {
        const signature = css.join('|');
        if (signature === '||') {
          el.removeAttribute(attr);
          continue;
        }
        let key = rules.get(signature);
        if (!key) {
          key = String(rules.size + 1);
          rules.set(signature, key);
          const selector = '[' + attr + '="' + key + '"]';
          css.forEach((value, i) => {
            if (value)
              sheet.insertRule(
                selector.repeat(3) + ['', '::before', '::after'][i] + '{' + value + '}',
                sheet.cssRules.length,
              );
          });
        }
        if (el.getAttribute(attr) !== key) el.setAttribute(attr, key);
      }
      if (!document.adoptedStyleSheets.includes(sheet))
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      if (cursor < queue.length) schedule();
      else {
        queue = [];
        cursor = 0;
      }
    } finally {
      sheet.disabled = false;
    }
  }
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'attributes' && r.attributeName === attr) continue;
      if (r.target.nodeName === 'STYLE' || r.target === document.head) {
        dirty.add(document.documentElement);
        break;
      }
      if (
        r.type === 'attributes' &&
        r.attributeName !== 'class' &&
        r.attributeName !== 'style' &&
        r.attributeName !== 'id' &&
        !/theme|mode|scheme|open|state/.test(r.attributeName)
      )
        continue;
      if (r.type === 'attributes' && r.target === document.body)
        dirty.add(document.documentElement);
      else if (r.type === 'attributes') dirty.add(r.target);
      else for (const el of r.addedNodes) if (el.nodeType === 1) dirty.add(el);
    }
    if (dirty.size) schedule();
  });
  function refresh() {
    if (!prefs?.enabled || prefs.excluded.includes(location.hostname)) return;
    dirty.add(document.documentElement);
    schedule();
  }
  function configure(data) {
    prefs = { ...defaults, ...data };
    observer.disconnect();
    reset();
    dirty.clear();
    queue = [];
    cursor = 0;
    if (!prefs.enabled || prefs.excluded.includes(location.hostname)) return;
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
    });
    refresh();
  }
  chrome.storage.local.get(defaults).then(configure);
  chrome.storage.onChanged.addListener((_, area) => {
    if (area === 'local') chrome.storage.local.get(defaults).then(configure);
  });
  document.addEventListener('visibilitychange', schedule);
  document.addEventListener(
    'load',
    (e) => {
      if (e.target.nodeName === 'LINK') refresh();
    },
    true,
  );
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refresh);
  window.addEventListener('load', refresh);
})();
