const { app, BrowserWindow, Menu, Tray, dialog, globalShortcut, ipcMain, nativeImage, screen, shell } = require('electron');
const path = require('path');
const { TOOLS, SIZE_RANGE, FADE_RANGE, HOTKEYS, PALETTE, settings: defaultSettings } = require('../shared/defaults');
const { Store } = require('./settings');
const { capture, copy } = require('./screenshot');
const { deliver } = require('./deliver');

const root = path.join(__dirname, '..');
const asset = (name) => path.join(root, '..', 'assets', name);
const webPreferences = {
  preload: path.join(root, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  backgroundThrottling: false,
  spellcheck: false
};

let store;
let tray;
let toolbar = null;
let settingsWindow = null;
let quitting = false;
let capturing = false;
let cursorTimer = null;
let lastCursorDisplay = null;
let toolbarSize = { width: 92, height: 560 };
let drag = null;
let failedHotkeys = [];

const overlays = new Map();
const session = { tool: 'cursor', lastTool: 'pen', board: null, ghost: false };
const history = { done: [], undone: [] };

function viewState() {
  const d = store.data;
  return {
    tool: session.tool,
    board: session.board,
    ghost: session.ghost,
    colour: d.colour,
    quickColours: d.quickColours,
    palette: PALETTE,
    sizes: d.sizes,
    pressure: d.pressure,
    fading: d.fading,
    fadeSeconds: d.fadeSeconds,
    halo: d.halo,
    haloColour: d.haloColour,
    haloSize: d.haloSize,
    hotkeys: d.hotkeys
  };
}

function boardFor(displayId) {
  if (!session.board) return null;
  const target = store.data.boardTarget;
  if (target === 'all') return session.board;
  const exists = screen.getAllDisplays().some((d) => String(d.id) === target);
  const chosen = exists ? target : String(screen.getPrimaryDisplay().id);
  return String(displayId) === chosen ? session.board : null;
}

function send(win, channel, data) {
  if (win && !win.isDestroyed()) win.webContents.send('ink', channel, data);
}

function raiseToolbar() {
  if (toolbar && !toolbar.isDestroyed() && toolbar.isVisible()) toolbar.moveTop();
  if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.moveTop();
}

function syncOverlay(win, displayId) {
  const drawing = session.tool !== 'cursor' || capturing;
  const typing = session.tool === 'text' && !capturing;
  win.setIgnoreMouseEvents(!drawing);
  win.setFocusable(typing);
  win.setSkipTaskbar(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  send(win, 'state', { ...viewState(), boardHere: boardFor(displayId) });
}

function broadcast() {
  for (const [id, win] of overlays) syncOverlay(win, id);
  send(toolbar, 'state', viewState());
  send(settingsWindow, 'settings', settingsPayload());
  raiseToolbar();
  updateTray();
  updateCursorTracking();
}

function createOverlay(display) {
  const win = new BrowserWindow({
    ...display.bounds,
    type: process.platform === 'win32' ? 'toolbar' : undefined,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    show: false,
    enableLargerThanScreen: true,
    webPreferences
  });
  win.displayId = display.id;
  win.loadFile(path.join(root, 'overlay', 'overlay.html'));
  win.once('ready-to-show', () => {
    win.showInactive();
    win.setBounds(display.bounds);
    syncOverlay(win, display.id);
    raiseToolbar();
  });
  win.on('close', (e) => { if (!quitting && overlays.get(display.id) === win) e.preventDefault(); });
  win.on('focus', raiseToolbar);
  overlays.set(display.id, win);
}

function clampToolbar(x, y, width, height) {
  const area = screen.getDisplayNearestPoint({ x, y }).workArea;
  return {
    x: Math.round(Math.min(Math.max(x, area.x), area.x + area.width - width)),
    y: Math.round(Math.min(Math.max(y, area.y), area.y + area.height - height))
  };
}

function toolbarHome() {
  if (store.data.toolbarPos) return store.data.toolbarPos;
  const area = screen.getPrimaryDisplay().workArea;
  return { x: area.x + 16, y: area.y + 40 };
}

function createToolbar() {
  const home = toolbarHome();
  const pos = clampToolbar(home.x, home.y, toolbarSize.width, toolbarSize.height);
  toolbar = new BrowserWindow({
    ...pos,
    ...toolbarSize,
    type: process.platform === 'win32' ? 'toolbar' : undefined,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    show: false,
    useContentSize: true,
    webPreferences
  });
  toolbar.setAlwaysOnTop(true, 'screen-saver');
  toolbar.loadFile(path.join(root, 'toolbar', 'toolbar.html'));
  toolbar.once('ready-to-show', () => {
    if (!session.ghost) toolbar.showInactive();
    raiseToolbar();
  });
  toolbar.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    hideToolbar();
  });
}

function resizeToolbar(size) {
  if (!toolbar || toolbar.isDestroyed()) return;
  toolbarSize = { width: Math.ceil(size.width), height: Math.ceil(size.height) };
  const home = toolbarHome();
  const pos = clampToolbar(home.x, home.y, toolbarSize.width, toolbarSize.height);
  toolbar.setResizable(true);
  toolbar.setContentBounds({ ...pos, ...toolbarSize });
  toolbar.setResizable(false);
}

function hideToolbar() {
  session.ghost = true;
  toolbar.hide();
  if (!store.data.shownTrayNotice && tray) {
    tray.displayBalloon?.({
      title: 'InkOver is still running',
      content: `Press ${store.data.hotkeys.ghost || 'the tray icon'} to bring the toolbar back.`
    });
    store.set({ shownTrayNotice: true });
  }
  updateTray();
}

function showToolbar() {
  session.ghost = false;
  toolbar.showInactive();
  raiseToolbar();
  updateTray();
}

function updateTray() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: session.ghost ? 'Show toolbar' : 'Hide toolbar (Ghost mode)', click: () => run('ghost') },
    { label: 'Use cursor', click: () => run('tool', 'cursor') },
    { label: 'Clear screen', click: () => run('clear') },
    { label: 'Settings', click: () => run('settings') },
    { type: 'separator' },
    { label: 'Quit InkOver', click: () => run('quit') }
  ]));
}

function updateCursorTracking() {
  if (store.data.halo && !cursorTimer) {
    cursorTimer = setInterval(() => {
      if (capturing) return;
      const point = screen.getCursorScreenPoint();
      const display = screen.getDisplayNearestPoint(point);
      if (lastCursorDisplay !== display.id) send(overlays.get(lastCursorDisplay), 'cursor', null);
      lastCursorDisplay = display.id;
      send(overlays.get(display.id), 'cursor', { x: point.x - display.bounds.x, y: point.y - display.bounds.y });
    }, 16);
  } else if (!store.data.halo && cursorTimer) {
    clearInterval(cursorTimer);
    cursorTimer = null;
  }
}

function setTool(tool) {
  if (!TOOLS.includes(tool)) return;
  if (tool !== 'cursor') session.lastTool = tool;
  session.tool = tool;
  broadcast();
  const win = overlays.get(screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id);
  if (tool === 'text' && win) {
    win.focus();
    raiseToolbar();
  }
}

function toggleBoard(kind) {
  session.board = session.board === kind ? null : kind;
  if (session.board) {
    if (kind === 'white' && store.data.colour === '#ffffff') store.set({ colour: '#000000' });
    if (kind === 'black' && store.data.colour === '#000000') store.set({ colour: '#ffffff' });
    if (session.tool === 'cursor') session.tool = session.lastTool;
  }
  broadcast();
}

function setSize(tool, value) {
  const range = SIZE_RANGE[tool];
  if (!range || !Number.isFinite(value)) return;
  const size = Math.round(Math.min(range[1], Math.max(range[0], value)));
  store.set({ sizes: { ...store.data.sizes, [tool]: size } });
  broadcast();
}

function stepSize(direction) {
  const tool = session.tool === 'cursor' ? session.lastTool : session.tool;
  const current = store.data.sizes[tool];
  setSize(tool, current + direction * Math.max(1, Math.round(current * 0.2)));
}

function setLaser(seconds) {
  if (!Number.isFinite(seconds)) return;
  if (seconds <= 0) {
    store.set({ fading: false });
    return broadcast();
  }
  const fadeSeconds = Math.round(Math.min(FADE_RANGE[1], Math.max(FADE_RANGE[0], seconds)));
  store.set({ fading: true, fadeSeconds });
  if (session.tool === 'cursor' || session.tool === 'eraser') {
    setTool(session.lastTool === 'eraser' ? 'pen' : session.lastTool);
  } else broadcast();
}

function pushOp(displayId, group) {
  const last = history.done[history.done.length - 1];
  if (group && last && last.group === group) last.ids.push(displayId);
  else history.done.push({ ids: [displayId], group });
  if (history.done.length > 500) history.done.shift();
  history.undone = [];
}

function stepHistory(from, to, channel) {
  while (from.length) {
    const entry = from.pop();
    const live = entry.ids.filter((id) => overlays.has(id));
    if (!live.length) continue;
    live.forEach((id) => send(overlays.get(id), channel));
    to.push(entry);
    return;
  }
}

async function startScreenshot() {
  if (capturing) return;
  capturing = true;
  if (toolbar.isVisible()) toolbar.hide();
  for (const [id, win] of overlays) {
    syncOverlay(win, id);
    send(win, 'select', true);
  }
  globalShortcut.register('Escape', () => finishScreenshot(null, null));
}

async function finishScreenshot(displayId, rect) {
  if (!capturing) return;
  globalShortcut.unregister('Escape');
  for (const win of overlays.values()) send(win, 'select', false);
  const display = screen.getAllDisplays().find((d) => d.id === displayId);
  let message = null;
  try {
    if (display && rect) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      const image = await capture(display, rect);
      const folder = store.data.screenshotFolder || path.join(app.getPath('pictures'), 'InkOver');
      message = (await deliver(image.toPNG(), store.data.screenshotTo, folder, copy)).message;
    }
  } catch (err) {
    message = `Screenshot failed: ${err.message}`;
    console.error(message);
  }
  capturing = false;
  if (!session.ghost) toolbar.showInactive();
  broadcast();
  if (message) send(overlays.get(displayId), 'toast', message);
}

function run(action, arg) {
  if (capturing && action !== 'quit') return;
  if (action === 'tool') setTool(arg);
  else if (action === 'cursor') setTool(session.tool === 'cursor' ? session.lastTool : 'cursor');
  else if (action === 'colour' && /^#[0-9a-f]{6}$/i.test(arg)) {
    store.set({ colour: arg.toLowerCase() });
    if (session.tool === 'cursor' || session.tool === 'eraser') {
      setTool(session.lastTool === 'eraser' ? 'pen' : session.lastTool);
    } else broadcast();
  } else if (action === 'quick') run('colour', store.data.quickColours[Number(arg)]);
  else if (action === 'set-quick') {
    const quickColours = [...store.data.quickColours];
    if (quickColours[arg] !== undefined) quickColours[arg] = store.data.colour;
    store.set({ quickColours });
    broadcast();
  } else if (action === 'size') setSize(arg.tool, arg.value);
  else if (action === 'bigger') stepSize(1);
  else if (action === 'smaller') stepSize(-1);
  else if (action === 'clear') {
    const group = `clear-${Date.now()}-${Math.random()}`;
    for (const win of overlays.values()) send(win, 'clear', group);
  } else if (action === 'undo') stepHistory(history.done, history.undone, 'undo');
  else if (action === 'redo') stepHistory(history.undone, history.done, 'redo');
  else if (action === 'whiteboard') toggleBoard('white');
  else if (action === 'blackboard') toggleBoard('black');
  else if (action === 'fading') setLaser(store.data.fading ? 0 : store.data.fadeSeconds);
  else if (action === 'laser') setLaser(Number(arg)); else if (action === 'halo') {
    store.set({ halo: !store.data.halo });
    if (!store.data.halo) for (const win of overlays.values()) send(win, 'cursor', null);
    broadcast();
  } else if (action === 'ghost') {
    if (session.ghost) showToolbar();
    else hideToolbar();
  } else if (action === 'screenshot') startScreenshot();
  else if (action === 'settings') openSettings();
  else if (action === 'quit') {
    quitting = true;
    app.quit();
  }
}

function registerHotkeys() {
  globalShortcut.unregisterAll();
  failedHotkeys = [];
  for (const [id] of HOTKEYS) {
    const key = store.data.hotkeys[id];
    if (!key) continue;
    const [action, arg] = id.split(':');
    let ok = false;
    try {
      ok = globalShortcut.register(key, () => run(action, arg));
    } catch {
      ok = false;
    }
    if (!ok) failedHotkeys.push(id);
  }
}

function settingsPayload() {
  return {
    settings: store.data,
    hotkeyList: HOTKEYS,
    failedHotkeys,
    displays: screen.getAllDisplays().map((d, i) => ({ id: String(d.id), label: `Screen ${i + 1} (${d.bounds.width}x${d.bounds.height})` })),
    defaultFolder: path.join(app.getPath('pictures'), 'InkOver')
  };
}

function openSettings() {
  if (settingsWindow) return settingsWindow.focus();
  session.tool = 'cursor';
  settingsWindow = new BrowserWindow({
    width: 560,
    height: 640,
    title: 'InkOver settings',
    icon: asset('icon.png'),
    autoHideMenuBar: true,
    alwaysOnTop: true,
    webPreferences
  });
  settingsWindow.setAlwaysOnTop(true, 'screen-saver');
  settingsWindow.loadFile(path.join(root, 'settings', 'settings.html'));
  settingsWindow.on('closed', () => {
    settingsWindow = null;
    registerHotkeys();
  });
  broadcast();
}

async function onSetting(channel, data) {
  if (channel === 'set-hotkey' && HOTKEYS.some(([id]) => id === data.id)) {
    const hotkeys = { ...store.data.hotkeys };
    if (data.key) for (const id of Object.keys(hotkeys)) if (hotkeys[id] === data.key) hotkeys[id] = '';
    hotkeys[data.id] = data.key;
    store.set({ hotkeys });
    registerHotkeys();
  } else if (channel === 'reset-hotkeys') {
    store.set({ hotkeys: defaultSettings().hotkeys });
    registerHotkeys();
  } else if (channel === 'capture-hotkey') {
    if (data) globalShortcut.unregisterAll();
    else registerHotkeys();
    return;
  } else if (channel === 'set-option') {
    const allowed = ['pressure', 'fadeSeconds', 'haloColour', 'haloSize', 'boardTarget', 'screenshotTo', 'startWithWindows'];
    if (!allowed.includes(data.name)) return;
    let { value } = data;
    if (data.name === 'fadeSeconds') value = Math.round(Math.min(FADE_RANGE[1], Math.max(FADE_RANGE[0], Number(value) || 5)));
    store.set({ [data.name]: value });
    if (data.name === 'startWithWindows' && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!data.value });
  } else if (channel === 'choose-folder') {
    const result = await dialog.showOpenDialog(settingsWindow, { properties: ['openDirectory', 'createDirectory'] });
    if (!result.canceled) store.set({ screenshotFolder: result.filePaths[0] });
  } else if (channel === 'open-folder') {
    const folder = store.data.screenshotFolder || path.join(app.getPath('pictures'), 'InkOver');
    require('fs').mkdirSync(folder, { recursive: true });
    shell.openPath(folder);
  }
  broadcast();
}

ipcMain.on('ink', (event, channel, data) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  const fromOverlay = win.displayId !== undefined && overlays.get(win.displayId) === win;
  if (channel === 'ready') {
    if (fromOverlay) syncOverlay(win, win.displayId);
    else send(toolbar, 'state', viewState());
  } else if (channel === 'op' && fromOverlay) pushOp(win.displayId, data);
  else if (channel === 'region' && fromOverlay) finishScreenshot(win.displayId, data);
  else if (channel === 'raise-toolbar') raiseToolbar();
  else if (channel === 'run' && win === toolbar) run(data.action, data.arg);
  else if (channel === 'resize' && win === toolbar) resizeToolbar(data);
  else if (channel === 'drag-start' && win === toolbar) {
    clearInterval(drag);
    const start = screen.getCursorScreenPoint();
    const [wx, wy] = toolbar.getPosition();
    drag = setInterval(() => {
      const now = screen.getCursorScreenPoint();
      const pos = clampToolbar(wx + now.x - start.x, wy + now.y - start.y, toolbarSize.width, toolbarSize.height);
      toolbar.setContentBounds({ ...pos, ...toolbarSize });
      store.set({ toolbarPos: pos });
    }, 16);
  } else if (channel === 'drag-end' && win === toolbar) {
    clearInterval(drag);
    drag = null;
  }
});

ipcMain.handle('ink', (event, channel, data) => {
  if (!settingsWindow || event.sender !== settingsWindow.webContents) return null;
  if (channel === 'get') return settingsPayload();
  return onSetting(channel, data);
});

function refreshDisplays() {
  const displays = screen.getAllDisplays();
  for (const [id, win] of [...overlays]) {
    if (displays.some((d) => d.id === id)) continue;
    overlays.delete(id);
    win.destroy();
  }
  for (const display of displays) {
    const win = overlays.get(display.id);
    if (win) win.setBounds(display.bounds);
    else createOverlay(display);
  }
  resizeToolbar(toolbarSize);
  broadcast();
}

function start() {
  store = new Store(app.getPath('userData'));
  Menu.setApplicationMenu(null);
  screen.getAllDisplays().forEach(createOverlay);
  createToolbar();
  tray = new Tray(nativeImage.createFromPath(asset('tray.png')));
  tray.setToolTip('InkOver');
  tray.on('click', () => { if (session.ghost) showToolbar(); else raiseToolbar(); });
  updateTray();
  registerHotkeys();
  updateCursorTracking();
  screen.on('display-added', refreshDisplays);
  screen.on('display-removed', refreshDisplays);
  screen.on('display-metrics-changed', refreshDisplays);
  if (process.env.INKOVER_TEST) {
    global.inkover = {
      run,
      session,
      history,
      overlays,
      finishScreenshot,
      get toolbar() { return toolbar; },
      get store() { return store; },
      get failedHotkeys() { return failedHotkeys; }
    };
  }
}

if (process.env.INKOVER_DATA) app.setPath('userData', process.env.INKOVER_DATA);

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (toolbar) showToolbar(); });
  app.whenReady().then(start);
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    if (store) store.flush();
  });
  app.on('window-all-closed', () => app.quit());
}
