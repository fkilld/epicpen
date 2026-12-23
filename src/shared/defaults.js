(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Defaults = factory();
})(this, function () {
  const PALETTE = [
    '#000000', '#ffffff', '#7f7f7f', '#c3c3c3', '#e81224', '#ff8c00', '#fff100', '#16c60c',
    '#0078d7', '#886ce4', '#8e562e', '#f472d0', '#880015', '#00b7c3', '#107c10', '#003a75',
    '#ff6f61', '#ffd580', '#b5e61d', '#99d9ea', '#5b2c83', '#e3008c', '#4a5459', '#008272'
  ];

  const TOOLS = ['cursor', 'pen', 'highlighter', 'eraser', 'text', 'line', 'arrow', 'rect', 'ellipse'];

  const SIZE_RANGE = {
    pen: [1, 40], highlighter: [8, 80], eraser: [8, 120], text: [12, 120],
    line: [1, 40], arrow: [2, 40], rect: [1, 40], ellipse: [1, 40]
  };

  const HOTKEYS = [
    ['cursor', 'Cursor / back to last tool', 'Ctrl+Alt+C'],
    ['tool:pen', 'Pen', 'Ctrl+Alt+P'],
    ['tool:highlighter', 'Highlighter', 'Ctrl+Alt+H'],
    ['tool:eraser', 'Eraser', 'Ctrl+Alt+E'],
    ['tool:text', 'Text', 'Ctrl+Alt+T'],
    ['tool:line', 'Line', 'Ctrl+Alt+L'],
    ['tool:arrow', 'Arrow', 'Ctrl+Alt+A'],
    ['tool:rect', 'Rectangle', 'Ctrl+Alt+R'],
    ['tool:ellipse', 'Ellipse', 'Ctrl+Alt+O'],
    ['clear', 'Clear screen', 'Ctrl+Alt+X'],
    ['undo', 'Undo', 'Ctrl+Alt+Z'],
    ['redo', 'Redo', 'Ctrl+Alt+Y'],
    ['screenshot', 'Screenshot', 'Ctrl+Alt+S'],
    ['whiteboard', 'Whiteboard', 'Ctrl+Alt+W'],
    ['blackboard', 'Blackboard', 'Ctrl+Alt+B'],
    ['fading', 'Laser ink (disappearing) on / off', 'Ctrl+Alt+F'],
    ['halo', 'Highlighted cursor', 'Ctrl+Alt+K'],
    ['ghost', 'Ghost mode (hide toolbar)', 'Ctrl+Alt+G'],
    ['bigger', 'Bigger size', 'Ctrl+Alt+Up'],
    ['smaller', 'Smaller size', 'Ctrl+Alt+Down'],
    ['quick:0', 'Quick colour 1', 'Ctrl+Alt+1'],
    ['quick:1', 'Quick colour 2', 'Ctrl+Alt+2'],
    ['quick:2', 'Quick colour 3', 'Ctrl+Alt+3'],
    ['quick:3', 'Quick colour 4', 'Ctrl+Alt+4'],
    ['quick:4', 'Quick colour 5', 'Ctrl+Alt+5'],
    ['quick:5', 'Quick colour 6', 'Ctrl+Alt+6'],
    ['settings', 'Settings', ''],
    ['quit', 'Quit', 'Ctrl+Alt+Q']
  ];

  const FADE_CHOICES = [3, 5, 10];
  const FADE_RANGE = [1, 60];
  const HALO_RANGE = [30, 160];

  function settings() {
    return {
      colour: '#e81224',
      quickColours: ['#e81224', '#0078d7', '#16c60c', '#fff100', '#000000', '#ffffff'],
      sizes: { pen: 4, highlighter: 24, eraser: 30, text: 32, line: 4, arrow: 6, rect: 4, ellipse: 4 },
      pressure: true,
      fading: false,
      fadeSeconds: 5,
      halo: false,
      haloColour: '#fff100',
      haloSize: 70,
      boardTarget: 'all',
      screenshotTo: 'both',
      screenshotFolder: '',
      toolbarPos: null,
      shownTrayNotice: false,
      startWithWindows: false,
      hotkeys: Object.fromEntries(HOTKEYS.map(([id, , key]) => [id, key]))
    };
  }

  const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const isString = (v) => typeof v === 'string';
  const isBoolean = (v) => typeof v === 'boolean';
  const isColour = (v) => isString(v) && /^#[0-9a-f]{6}$/i.test(v);
  const inRange = ([min, max]) => (v) => Number.isFinite(v) && v >= min && v <= max;

  const VALID = {
    colour: isColour,
    quickColours: (v) => Array.isArray(v) && v.length === 6 && v.every(isColour),
    pressure: isBoolean,
    fading: isBoolean,
    fadeSeconds: inRange(FADE_RANGE),
    halo: isBoolean,
    haloColour: isColour,
    haloSize: inRange(HALO_RANGE),
    boardTarget: isString,
    screenshotTo: (v) => ['both', 'clipboard', 'file'].includes(v),
    screenshotFolder: isString,
    toolbarPos: (v) => v === null || (isObject(v) && Number.isFinite(v.x) && Number.isFinite(v.y)),
    shownTrayNotice: isBoolean,
    startWithWindows: isBoolean
  };

  function pick(base, saved, valid) {
    const out = { ...base };
    if (!isObject(saved)) return out;
    for (const name of Object.keys(base)) {
      if (Object.hasOwn(saved, name) && valid(name, saved[name])) out[name] = saved[name];
    }
    return out;
  }

  function merge(saved) {
    const base = settings();
    const from = isObject(saved) ? saved : {};
    const out = pick(base, from, (name, v) => Object.hasOwn(VALID, name) && VALID[name](v));
    out.sizes = pick(base.sizes, from.sizes, (tool, v) => inRange(SIZE_RANGE[tool])(v));
    out.hotkeys = pick(base.hotkeys, from.hotkeys, (_id, v) => isString(v));
    return out;
  }

  return { PALETTE, TOOLS, SIZE_RANGE, HOTKEYS, FADE_CHOICES, FADE_RANGE, settings, merge };
});
