(function () {
  const $ = (id) => document.getElementById(id);
  const { accelerator } = window.Accelerator;
  const checks = ['pressure', 'startWithWindows'];
  const values = ['fadeSeconds', 'boardTarget', 'haloColour', 'haloSize', 'screenshotTo'];
  let capturing = null;

  const set = (name, value) => window.ink.ask('set-option', { name, value });
  for (const name of checks) $(name).addEventListener('change', (e) => set(name, e.target.checked));
  for (const name of values) {
    $(name).addEventListener('change', (e) => set(name, name === 'haloSize' || name === 'fadeSeconds' ? Number(e.target.value) : e.target.value));
  }
  $('choose').addEventListener('click', () => window.ink.ask('choose-folder'));
  $('open').addEventListener('click', () => window.ink.ask('open-folder'));
  $('reset').addEventListener('click', () => window.ink.ask('reset-hotkeys'));

  function stop() {
    if (!capturing) return;
    capturing = null;
    window.ink.ask('capture-hotkey', false).then(load);
  }

  window.addEventListener('keydown', (e) => {
    if (!capturing) return;
    e.preventDefault();
    const id = capturing;
    if (e.key === 'Escape') return stop();
    const key = e.key === 'Backspace' ? '' : accelerator(e);
    if (key === null) return;
    capturing = null;
    window.ink.ask('set-hotkey', { id, key });
  });

  function render({ settings, hotkeyList, failedHotkeys, displays, defaultFolder }) {
    for (const name of checks) $(name).checked = !!settings[name];
    const target = $('boardTarget');
    target.textContent = '';
    target.add(new Option('All screens', 'all'));
    for (const d of displays) target.add(new Option(d.label, d.id));
    for (const name of values) $(name).value = settings[name];
    $('folder').textContent = settings.screenshotFolder || defaultFolder;
    const table = $('hotkeys');
    table.textContent = '';
    for (const [id, label] of hotkeyList) {
      const row = table.insertRow();
      row.insertCell().textContent = label;
      const box = document.createElement('button');
      box.className = `key${failedHotkeys.includes(id) ? ' bad' : ''}`;
      box.textContent = capturing === id ? 'Press keys...' : settings.hotkeys[id] || 'Not set';
      box.addEventListener('click', () => {
        capturing = id;
        window.ink.ask('capture-hotkey', true).then(() => { box.textContent = 'Press keys...'; });
      });
      row.insertCell().append(box);
    }
  }

  function load() {
    return window.ink.ask('get').then(render);
  }

  window.addEventListener('blur', stop);
  window.ink.on((channel, data) => { if (channel === 'settings') render(data); });
  load();
})();
