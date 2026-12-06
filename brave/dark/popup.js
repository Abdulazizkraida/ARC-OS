const $ = (id) => document.getElementById(id);
async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const host = /^https?:/.test(tab?.url) ? new URL(tab.url).hostname : '';
  const data = await chrome.storage.local.get({
    enabled: true,
    excluded: [],
    brightness: 100,
    contrast: 100,
    saturation: 100,
  });
  const save = (patch) =>
    chrome.storage.local
      .set(patch)
      .catch(() => ($('status').textContent = 'Unable to save settings.'));
  $('domain').textContent = host || 'Unavailable on this page';
  $('enabled').checked = data.enabled;
  $('enabled').onchange = (e) => save({ enabled: e.target.checked });
  $('excluded').disabled = !host;
  function render() {
    $('excluded').checked = data.excluded.includes(host);
    $('list').replaceChildren();
    if (!data.excluded.length) $('list').textContent = 'None';
    for (const name of data.excluded) {
      const row = document.createElement('div'),
        button = document.createElement('button');
      button.textContent = 'Remove';
      button.onclick = () => exclude(name, false);
      row.append(name, button);
      $('list').append(row);
    }
  }
  function exclude(name, add) {
    data.excluded = data.excluded.filter((h) => h !== name);
    if (add) data.excluded.push(name);
    save({ excluded: data.excluded });
    render();
  }
  $('excluded').onchange = (e) => exclude(host, e.target.checked);
  render();
  for (const id of ['brightness', 'contrast', 'saturation']) {
    const label = document.createElement('label'),
      input = document.createElement('input'),
      output = document.createElement('output');
    label.htmlFor = id;
    label.append(id[0].toUpperCase() + id.slice(1), output);
    input.type = 'range';
    input.min = id === 'saturation' ? 0 : 75;
    input.max = id === 'saturation' ? 150 : 125;
    input.id = id;
    input.value = data[id];
    input.oninput = () => (output.value = input.value + '%');
    input.oninput();
    input.onchange = () => save({ [id]: Number(input.value) });
    document.querySelector('main').append(label, input);
  }
  $('reset').onclick = async () => {
    if (confirm('Reset Adaptive Dark on all sites?')) {
      await chrome.storage.local.clear();
      location.reload();
    }
  };
}
init().catch(() => {
  $('status').textContent = 'Unable to read settings.';
});
