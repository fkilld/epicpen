(function () {
  const icon = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
  const ICONS = {
    cursor: icon('<path d="M6 3l12 10h-7l-3 8z"/>'),
    pen: icon('<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>'),
    highlighter: icon('<path d="M9 14l-2 4h5l2-2M9 14l8-10 4 3-7 9zM3 21h18"/>'),
    eraser: icon('<path d="M4 15l9-10 7 6-8 9H8zM9 10l7 6M12 20h9"/>'),
    text: icon('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'),
    line: icon('<path d="M5 19L19 5"/>'),
    arrow: icon('<path d="M5 19L19 5M9 5h10v10"/>'),
    rect: icon('<rect x="4" y="6" width="16" height="12" rx="1"/>'),
    ellipse: icon('<ellipse cx="12" cy="12" rx="9" ry="7"/>'),
    size: icon('<circle cx="6" cy="12" r="2"/><circle cx="16" cy="12" r="5"/>'),
    laser: icon('<path d="M4 12h5"/><path d="M12 12h3" opacity=".65"/><path d="M19 12h1" opacity=".35"/><circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/>'),
    halo: icon('<circle cx="11" cy="11" r="8" stroke-dasharray="2 3"/><path d="M9 9l10 5-4 1-2 4z"/>'),
    whiteboard: icon('<rect x="3" y="4" width="18" height="13" rx="1" fill="#fff"/><path d="M8 21l2-4M16 21l-2-4"/>'),
    blackboard: icon('<rect x="3" y="4" width="18" height="13" rx="1" fill="#000"/><path d="M8 21l2-4M16 21l-2-4"/>'),
    undo: icon('<path d="M8 6L4 10l4 4M4 10h10a5 5 0 010 10h-3"/>'),
    redo: icon('<path d="M16 6l4 4-4 4M20 10H10a5 5 0 000 10h3"/>'),
    clear: icon('<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>'),
    screenshot: icon('<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    menu: icon('<path d="M4 7h16M4 12h16M4 17h16"/>')
  };
  const NAMES = {
    cursor: 'Cursor (click through)', pen: 'Pen', highlighter: 'Highlighter', eraser: 'Eraser', text: 'Text', line: 'Line',
    arrow: 'Arrow', rect: 'Rectangle', ellipse: 'Ellipse', size: 'Size', laser: 'Laser ink (disappears by itself)', halo: 'Highlighted cursor',
    whiteboard: 'Whiteboard', blackboard: 'Blackboard', undo: 'Undo', redo: 'Redo', clear: 'Clear screen',
    screenshot: 'Screenshot', menu: 'Menu'
  };
  const tools = ['cursor', 'pen', 'highlighter', 'eraser', 'text', 'line', 'arrow', 'rect', 'ellipse', 'size'];
  const actions = ['halo', 'whiteboard', 'blackboard', 'undo', 'redo', 'screenshot', 'clear', 'menu'];
  const { SIZE_RANGE: RANGES, FADE_RANGE, FADE_CHOICES: LASER_CHOICES } = window.Defaults;

  const flyout = document.getElementById('flyout');
  const buttons = {};
  let state = null;
  let open = null;
  let sizeTool = 'pen';
  let syncSize = null;

  const run = (action, arg) => window.ink.send('run', { action, arg });

  function make(tag, props, ...children) {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...children);
    return el;
  }

  function button(id, onClick) {
    const el = make('button', { id: `btn-${id}`, innerHTML: ICONS[id] || '', title: NAMES[id] || '' });
    el.addEventListener('click', onClick);
    buttons[id] = el;
    return el;
  }

  function swatch(colour, onClick) {
    const dot = make('span', { className: 'dot' });
    dot.style.background = colour;
    const el = make('button', { title: colour }, dot);
    el.dataset.colour = colour;
    el.addEventListener('click', onClick);
    return el;
  }

  function toggle(name) {
    open = open === name ? null : name;
    renderFlyout();
  }

  for (const id of tools) {
    document.getElementById('tools').append(button(id, () => {
      if (id === 'size') return toggle('size');
      open = null;
      renderFlyout();
      run('tool', id);
    }));
  }
  for (const id of actions) {
    document.getElementById('actions').append(button(id, () => {
      if (id === 'menu') return toggle('menu');
      open = null;
      renderFlyout();
      run(id);
    }));
  }

  const laserLabel = make('span', { textContent: 'Laser: Off' });
  const laserButton = make('button', { id: 'btn-laser', innerHTML: ICONS.laser, title: NAMES.laser }, laserLabel);
  laserButton.addEventListener('click', () => toggle('laser'));
  document.getElementById('laser').append(laserButton);

  function chooseLaser(seconds) {
    open = null;
    renderFlyout();
    run('laser', seconds);
  }

  const colourButton = make('button', { id: 'btn-colour', title: 'Colours' }, make('span', { className: 'dot' }));
  colourButton.addEventListener('click', () => toggle('colour'));
  document.getElementById('colours').append(colourButton);

  function picker() {
    const canvas = make('canvas', { id: 'picker', width: 208, height: 110 });
    const ctx = canvas.getContext('2d');
    const hues = ctx.createLinearGradient(0, 0, 208, 0);
    ['#f00', '#ff0', '#0f0', '#0ff', '#00f', '#f0f', '#f00'].forEach((c, i) => hues.addColorStop(i / 6, c));
    ctx.fillStyle = hues;
    ctx.fillRect(0, 0, 208, 110);
    const shade = ctx.createLinearGradient(0, 0, 0, 110);
    shade.addColorStop(0, '#fff');
    shade.addColorStop(0.5, 'rgba(255,255,255,0)');
    shade.addColorStop(0.5, 'rgba(0,0,0,0)');
    shade.addColorStop(1, '#000');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 208, 110);
    canvas.addEventListener('click', (e) => {
      const x = Math.max(0, Math.min(207, Math.floor(e.offsetX)));
      const y = Math.max(0, Math.min(109, Math.floor(e.offsetY)));
      const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
      run('colour', `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
    });
    return canvas;
  }

  function renderFlyout() {
    flyout.textContent = '';
    syncSize = null;
    flyout.style.display = open ? 'block' : 'none';
    if (open === 'colour') {
      const grid = make('div', { className: 'swatches' });
      for (const c of state.palette) grid.append(swatch(c, () => run('colour', c)));
      flyout.append(make('div', { className: 'title', textContent: 'Colours (any shade below)' }), grid, picker());
    } else if (open === 'size') {
      sizeTool = state.tool === 'cursor' ? (sizeTool || 'pen') : state.tool;
      const tool = sizeTool;
      const label = make('div', { className: 'title', textContent: `${NAMES[tool]} size: ${state.sizes[tool]}` });
      const range = make('input', { type: 'range', min: RANGES[tool][0], max: RANGES[tool][1], value: state.sizes[tool] });
      range.addEventListener('input', () => {
        label.textContent = `${NAMES[tool]} size: ${range.value}`;
        run('size', { tool, value: Number(range.value) });
      });
      syncSize = () => {
        if (range.matches(':active')) return;
        range.value = state.sizes[tool];
        label.textContent = `${NAMES[tool]} size: ${range.value}`;
      };
      flyout.append(label, range);
    } else if (open === 'laser') {
      const current = state.fading ? state.fadeSeconds : 0;
      const list = make('div', { className: 'menu' });
      for (const seconds of [0, ...LASER_CHOICES]) {
        const el = make('button', {
          id: `laser-${seconds}`,
          className: seconds === current ? 'on' : '',
          textContent: seconds ? `Disappear after ${seconds} seconds` : 'Off (ink stays)'
        });
        el.addEventListener('click', () => chooseLaser(seconds));
        list.append(el);
      }
      const label = make('div', { className: 'title', textContent: `Other time: ${state.fadeSeconds} seconds` });
      const range = make('input', { id: 'laser-custom', type: 'range', min: FADE_RANGE[0], max: FADE_RANGE[1], value: state.fadeSeconds });
      range.addEventListener('input', () => { label.textContent = `Other time: ${range.value} seconds`; });
      range.addEventListener('change', () => chooseLaser(Number(range.value)));
      flyout.append(make('div', { className: 'title', textContent: 'Laser ink' }), list, label, range);
    } else if (open === 'menu') {
      const menu = make('div', { className: 'menu' });
      const items = [['settings', 'Settings'], ['ghost', 'Ghost mode (hide toolbar)'], ['quit', 'Quit InkOver']];
      for (const [action, text] of items) {
        const el = make('button', { id: `menu-${action}`, textContent: text });
        el.addEventListener('click', () => {
          open = null;
          renderFlyout();
          run(action);
        });
        menu.append(el);
      }
      flyout.append(menu);
    }
  }

  function paint() {
    for (const id of tools) buttons[id].classList.toggle('on', state.tool === id);
    laserButton.classList.toggle('on', state.fading);
    laserLabel.textContent = state.fading ? `Laser: ${state.fadeSeconds}s` : 'Laser: Off';
    const laserKey = state.hotkeys.fading;
    laserButton.title = laserKey ? `${NAMES.laser}. On/off: ${laserKey}` : NAMES.laser;
    buttons.halo.classList.toggle('on', state.halo);
    buttons.whiteboard.classList.toggle('on', state.board === 'white');
    buttons.blackboard.classList.toggle('on', state.board === 'black');
    for (const [id, el] of Object.entries(buttons)) {
      const key = state.hotkeys[tools.includes(id) && id !== 'cursor' && id !== 'size' ? `tool:${id}` : id];
      el.title = key ? `${NAMES[id]} (${key})` : NAMES[id];
    }
    colourButton.firstChild.style.background = state.colour;
    const quick = document.getElementById('quick');
    quick.textContent = '';
    state.quickColours.forEach((colour, i) => {
      const el = swatch(colour, () => run('quick', i));
      el.id = `quick-${i}`;
      el.title = `Quick colour ${i + 1}. Right-click to replace with the current colour.`;
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        run('set-quick', i);
      });
      quick.append(el);
    });
  }

  const grip = document.getElementById('grip');
  grip.addEventListener('pointerdown', (e) => {
    grip.setPointerCapture(e.pointerId);
    window.ink.send('drag-start');
  });
  grip.addEventListener('pointerup', () => window.ink.send('drag-end'));
  grip.addEventListener('lostpointercapture', () => window.ink.send('drag-end'));

  window.ink.on((channel, data) => {
    if (channel !== 'state') return;
    const toolChanged = !state || state.tool !== data.tool;
    state = data;
    paint();
    if (open === 'size' && toolChanged) renderFlyout();
    else if (syncSize) syncSize();
  });

  const wrap = document.getElementById('wrap');
  new ResizeObserver(() => {
    window.ink.send('resize', { width: wrap.offsetWidth, height: wrap.offsetHeight });
  }).observe(wrap);
  window.ink.send('ready');
})();
