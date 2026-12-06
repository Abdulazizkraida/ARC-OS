'use strict';
const $ = (id) => document.getElementById(id);
const extension = location.protocol === 'chrome-extension:';
const key = 'arc-os-v2';
const defaults = [
  ['Calendar', 'https://calendar.google.com/'],
  ['YouTube', 'https://www.youtube.com/'],
  ['Discord', 'https://discord.com/app'],
  ['Twitch', 'https://www.twitch.tv/'],
  ['Gmail', 'https://mail.google.com/'],
  ['GitHub', 'https://github.com/'],
  ['Reddit', 'https://www.reddit.com/'],
  ['DTRF', 'https://dtrf.sa/'],
];
const glyphs = [
  'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2',
  'M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3M10 9l5 3-5 3z',
  'M5 4h14q2 0 2 2v10q0 2-2 2h-9l-5 3v-3q-2 0-2-2V6q0-2 2-2M8 11h.5m3.5 0h.5m3.5 0h.5',
  'M8 7h8q4 0 5 4l1 6q0 4-3 2l-3-3H8l-3 3q-3 2-3-2l1-6q1-4 5-4M6 12h4M8 10v4m7-2h.2m2-2h.2',
  'M3 5h18v14H3zM3 6l9 7 9-7',
  'M7 6l-5 6 5 6m10-12 5 6-5 6M14 3l-4 18',
  'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m5 0h8m-4-4v8',
  'M4 8l8-5 8 5v9l-8 5-8-5zM4 8l8 5 8-5m-8 5v9',
];
function read(name) {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}
const legacy = (name) => read('arc-os-' + name) ?? read('jarvis-mobile-' + name);
function load() {
  let data = {};
  try {
    data = JSON.parse(read(key)) || {};
  } catch {}
  let sites = data.sites;
  if (!Array.isArray(sites)) {
    try {
      sites = JSON.parse(legacy('sites'));
    } catch {}
  }
  if (!Array.isArray(sites)) sites = defaults;
  return {
    sites: sites
      .filter(
        (s) =>
          Array.isArray(s) &&
          typeof s[0] === 'string' &&
          s[0].trim() &&
          s[0].length <= 40 &&
          secureSite(s[1]),
      )
      .slice(0, 40)
      .map(([name, url]) => [name, url]),
    accent: ['azure', 'mint', 'violet', 'amber'].includes(data.accent) ? data.accent : 'azure',
    motion: ['auto', 'full', 'eco', 'off'].includes(data.motion)
      ? data.motion
      : legacy('motion') === 'off'
        ? 'off'
        : 'auto',
    startup: ['always', 'never', 'once'].includes(data.startup) ? data.startup : 'once',
    audio: typeof data.audio === 'boolean' ? data.audio : legacy('sound') === 'on',
    voice: data.voice === true,
    hour24: data.hour24 !== false,
  };
}
let prefs = load();
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    notify('Storage unavailable. Changes are temporary.');
  }
}
let timeout;
function notify(message) {
  clearTimeout(timeout);
  $('notice').textContent = message;
  timeout = setTimeout(() => ($('notice').textContent = ''), 3800);
}
let audio;
function effect(launch = false) {
  if (!prefs.audio || document.hidden) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume().catch(() => {});
    const duration = launch ? 0.64 : 0.064;
    const noise = audio.createBuffer(1, Math.floor(audio.sampleRate * duration), audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++)
      samples[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / samples.length, 2);
    const source = audio.createBufferSource();
    source.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(launch ? 320 : 2900, audio.currentTime);
    filter.frequency.exponentialRampToValueAtTime(
      launch ? 4300 : 670,
      audio.currentTime + duration,
    );
    const gain = audio.createGain();
    gain.gain.value = 0.12;
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start();
  } catch {
    notify('Audio unavailable');
  }
}
function announce() {
  if (!prefs.voice || document.hidden) return;
  const voice = window.speechSynthesis
    ?.getVoices()
    .find((v) => v.localService && /^en/i.test(v.lang));
  if (!voice) {
    const message = 'Install an English system voice to use local announcements.';
    if ($('prefs').open) $('help').textContent = message;
    else notify(message);
    return;
  }
  const speech = new SpeechSynthesisUtterance('Arc OS online.');
  speech.voice = voice;
  speech.rate = 0.94;
  speechSynthesis.cancel();
  speechSynthesis.speak(speech);
}
let timer;
function clock() {
  clearTimeout(timer);
  if (document.hidden) return;
  const now = new Date();
  const h = now.getHours();
  const pad = (n) => String(n).padStart(2, '0');
  $('clock').textContent = pad(prefs.hour24 ? h : h % 12 || 12) + ':' + pad(now.getMinutes());
  const detail = document.createElement('small');
  detail.textContent = prefs.hour24 ? pad(now.getSeconds()) : h >= 12 ? 'PM' : 'AM';
  $('seconds').replaceChildren(detail);
  $('date').textContent = now.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  $('zone').textContent = Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_', ' ');
  timer = setTimeout(clock, 1010 - now.getMilliseconds());
}
const reactor = createReactor($('reactor'));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const colors = { azure: 199, mint: 161, violet: 261, amber: 38 };
let fps,
  intro = 0,
  animation;
function apply() {
  const hue = colors[prefs.accent];
  document.documentElement.style.setProperty('--tone', hue);
  $('sound').setAttribute('aria-pressed', String(prefs.audio));
  fps =
    reduced.matches || prefs.motion === 'off'
      ? 0
      : prefs.motion === 'eco'
        ? 12
        : prefs.motion === 'full'
          ? 60
          : matchMedia('(pointer:coarse)').matches
            ? 18
            : 30;
  document.body.classList.toggle('static', !fps);
  if (!fps && intro) finish();
  reactor(hue, fps, intro);
  clock();
}
function finish() {
  cancelAnimationFrame(animation);
  intro = 0;
  $('boot').hidden = true;
  document.body.classList.remove('booting');
  document.body.classList.add('arrive');
  for (const node of document.querySelectorAll('header,main,footer')) node.inert = false;
  reactor(colors[prefs.accent], fps);
  announce();
}
function boot() {
  if (!fps) {
    notify('Motion is disabled');
    return;
  }
  intro = performance.now();
  document.querySelector('progress').value = 0;
  if (navigator.userActivation?.isActive) effect(true);
  document.body.classList.remove('arrive');
  document.body.classList.add('booting');
  $('boot').hidden = false;
  for (const node of document.querySelectorAll('header,main,footer')) node.inert = true;
  $('skip').focus({ preventScroll: true });
  reactor(colors[prefs.accent], fps, intro);
  function assemble(now) {
    const p = Math.max(0, (now - intro) / 2550);
    if (p >= 1) return finish();
    const phase = ['Aligning core', 'Calibrating optics', 'Assembling interface', 'System ready'][
      Math.floor(p * 4)
    ];
    if ($('phase').textContent !== phase) $('phase').textContent = phase;
    document.querySelector('progress').value = p * 100;
    animation = requestAnimationFrame(assemble);
  }
  animation = requestAnimationFrame(assemble);
}
$('skip').onclick = finish;
$('replay').onclick = () => {
  boot();
};
$('sound').onclick = () => {
  prefs.audio = !prefs.audio;
  persist();
  apply();
  effect();
};
document.addEventListener('click', (e) => {
  if (e.target.closest('button,a') && !e.target.closest('#sound,#replay')) effect();
});
reduced.addEventListener('change', apply);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audio?.suspend().catch(() => {});
    window.speechSynthesis?.cancel();
  }
  clock();
});
let editing = false;
let index;
function openEditor(i) {
  index = i;
  const current = prefs.sites[i];
  $('name').value = current?.[0] || '';
  $('url').value = current?.[1] || '';
  $('remove').hidden = !current;
  $('error').textContent = '';
  $('editorTitle').textContent = current ? 'Edit shortcut' : 'Add shortcut';
  $('editor').showModal();
}
function render() {
  $('sites').replaceChildren();
  $('edit').textContent = editing ? 'Done' : 'Edit';
  $('add').disabled = prefs.sites.length >= 40;
  prefs.sites.forEach(([name, url], i) => {
    const item = document.createElement(editing ? 'button' : 'a');
    if (editing) item.onclick = () => openEditor(i);
    else {
      item.href = secureSite(url);
      item.rel = 'noopener noreferrer';
    }
    const mark = document.createElement('b');
    const icon = defaults.findIndex((s) => s[1] === url);
    if (icon < 0) mark.textContent = Array.from(name).slice(0, 2).join('').toUpperCase();
    else {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      const path = document.createElementNS(svg.namespaceURI, 'path');
      path.setAttribute('d', glyphs[icon]);
      svg.append(path);
      mark.append(svg);
    }
    mark.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = name;
    item.title = name;
    item.append(mark, label);
    $('sites').append(item);
  });
}
$('edit').onclick = () => {
  editing = !editing;
  render();
};
$('add').onclick = () => openEditor(-1);
$('cancel').onclick = () => $('editor').close();
$('remove').onclick = () => {
  if (index < 0 || !confirm('Remove this shortcut?')) return;
  prefs.sites.splice(index, 1);
  persist();
  render();
  $('editor').close();
};
$('editForm').onsubmit = (e) => {
  e.preventDefault();
  const name = $('name').value.trim();
  const url = secureSite($('url').value.trim());
  if (!name || !url || (index < 0 && prefs.sites.length >= 40)) {
    $('error').textContent = 'Use a name and an HTTPS address without credentials. Limit 40 sites.';
    return;
  }
  prefs.sites[index < 0 ? prefs.sites.length : index] = [name, url];
  persist();
  render();
  $('editor').close();
};
$('search').onsubmit = (e) => {
  e.preventDefault();
  const url = destination($('q').value);
  if (!url) return notify('Enter a search term.');
  location.assign(url);
};
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (intro && e.key === 'Escape') finish();
  if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && document.activeElement !== $('q')) {
    e.preventDefault();
    if (intro) finish();
    $('q').focus();
  }
});
const options = ['motion', 'startup', 'accent', 'audio', 'voice', 'hour24'];
$('settings').onclick = () => {
  for (const id of options) $(id)[$(id).type === 'checkbox' ? 'checked' : 'value'] = prefs[id];
  $('help').textContent = 'Your preferences stay on this device.';
  $('prefs').showModal();
};
for (const id of options)
  $(id).onchange = () => {
    const value = $(id).type === 'checkbox' ? $(id).checked : $(id).value.trim();
    prefs[id] = value;
    persist();
    apply();
    if (id === 'voice') value ? announce() : window.speechSynthesis?.cancel();
    if (id === 'audio') effect();
  };
$('done').onclick = () => $('prefs').close();
$('export').onclick = () => {
  const link = document.createElement('a');
  link.download = 'ARC-OS-setup.json';
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ format: 'arc-os-2', settings: prefs }, null, 2)], {
      type: 'application/json',
    }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  $('help').textContent = 'Keep the file private. It includes your shortcuts.';
};
$('import').onclick = () => $('backup').click();
$('backup').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 600000) throw Error();
    const { format, settings: s } = JSON.parse(await file.text());
    if (
      format !== 'arc-os-2' ||
      !Array.isArray(s.sites) ||
      s.sites.length > 40 ||
      !s.sites.every(
        (a) =>
          Array.isArray(a) &&
          a.length === 2 &&
          typeof a[0] === 'string' &&
          a[0].trim() &&
          a[0].length <= 40 &&
          secureSite(a[1]),
      ) ||
      !['azure', 'mint', 'violet', 'amber'].includes(s.accent) ||
      !['auto', 'full', 'eco', 'off'].includes(s.motion) ||
      !['always', 'never', 'once'].includes(s.startup) ||
      !['audio', 'voice', 'hour24'].every((k) => typeof s[k] === 'boolean')
    )
      throw Error();
    if (
      !confirm(
        'Replace settings and shortcuts with ' +
          s.sites.length +
          ' sites from this file? Import only a file you trust.',
      )
    )
      return;
    prefs = { sites: s.sites, ...Object.fromEntries(options.map((k) => [k, s[k]])) };
    persist();
    editing = false;
    apply();
    render();
    $('prefs').close();
  } catch {
    $('help').textContent = 'Invalid backup. Choose an unmodified ARC OS setup file.';
  }
};
$('reset').onclick = () => {
  if (!confirm('Remove all ARC OS preferences and shortcuts on this device?')) return;
  try {
    localStorage.removeItem(key);
    for (const prefix of ['arc-os-', 'jarvis-mobile-'])
      for (const k of ['motion', 'sound', 'sites']) localStorage.removeItem(prefix + k);
    sessionStorage.removeItem(key + '-boot');
    localStorage.removeItem(key + '-boot');
  } catch {
    notify('Storage access blocked');
  }
  window.speechSynthesis?.cancel();
  prefs = load();
  editing = false;
  $('q').value = '';

  $('prefs').close();
  apply();
  render();
};
window.addEventListener('storage', (e) => {
  if (e.key !== key && e.key !== null) return;
  $('editor').close();
  $('prefs').close();
  prefs = load();
  apply();
  render();
});
function network() {
  $('network').textContent = navigator.onLine ? 'Online' : 'Offline';
  $('network').classList.toggle('offline', !navigator.onLine);
}
window.addEventListener('online', network);
window.addEventListener('offline', network);
network();
$('cache').textContent = extension ? 'Local extension' : 'Local mode';
if (
  location.protocol !== 'file:' &&
  !extension &&
  'serviceWorker' in navigator &&
  window.isSecureContext
) {
  navigator.serviceWorker
    .register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => ($('cache').textContent = 'Offline ready'))
    .catch(() => ($('cache').textContent = 'Cache unavailable'));
}
apply();
render();
let seen = false;
try {
  const store = extension ? localStorage : sessionStorage;
  seen = !!store.getItem(key + '-boot');
  store.setItem(key + '-boot', '1');
} catch {}
if (fps && (prefs.startup === 'always' || (prefs.startup === 'once' && !seen))) boot();
