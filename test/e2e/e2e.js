const { _electron } = require('playwright-core');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..', '..');
const out = path.join(root, 'test-output');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'inkover-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;

async function check(name, fn) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
  } catch (err) {
    failures++;
    console.log(`FAIL  ${name}: ${err.message}`);
  }
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ toolbarPos: 'broken', colour: 5, sizes: { pen: null } }));
  const packaged = process.env.INKOVER_EXE;
  const app = await _electron.launch({
    args: packaged ? [] : [root, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    executablePath: packaged ? path.resolve(packaged) : require('electron'),
    env: { ...process.env, INKOVER_TEST: '1', INKOVER_DATA: data }
  });
  const errors = [];
  const watch = (page) => {
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  };
  app.on('window', watch);
  await sleep(3000);
  app.windows().forEach(watch);
  const find = (part) => app.windows().find((p) => p.url().includes(part));
  const overlay = find('overlay.html');
  const toolbar = find('toolbar.html');
  assert.ok(overlay && toolbar, 'windows did not open');

  const run = async (action, arg) => {
    await app.evaluate((_e, [a, b]) => global.inkover.run(a, b), [action, arg]);
    await sleep(250);
  };
  const items = () => overlay.evaluate(() => window.__overlay.doc.items.map((i) => ({ ...i })));
  const session = () => app.evaluate(() => ({ ...global.inkover.session }));
  const drag = async (x1, y1, x2, y2) => {
    await overlay.mouse.move(x1, y1);
    await overlay.mouse.down();
    await overlay.mouse.move(x2, y2, { steps: 12 });
    await overlay.mouse.up();
    await sleep(150);
  };

  await check('starts in cursor mode with toolbar visible', async () => {
    assert.strictEqual((await session()).tool, 'cursor');
    assert.ok(await app.evaluate(() => global.inkover.toolbar.isVisible()));
  });

  await check('toolbar button selects the pen', async () => {
    await toolbar.click('#btn-pen');
    await sleep(300);
    assert.strictEqual((await session()).tool, 'pen');
  });

  await check('pen, highlighter, line, arrow, rectangle and ellipse draw', async () => {
    await drag(200, 120, 420, 160);
    let y = 200;
    for (const tool of ['highlighter', 'line', 'arrow', 'rect', 'ellipse']) {
      await run('tool', tool);
      await drag(200, y, 360, y + 50);
      y += 80;
    }
    assert.deepStrictEqual((await items()).map((i) => i.kind), ['pen', 'highlighter', 'line', 'arrow', 'rect', 'ellipse']);
  });

  await check('text tool types onto the screen', async () => {
    await run('tool', 'text');
    await overlay.mouse.click(500, 140);
    await sleep(200);
    await overlay.keyboard.type('Hello from InkOver');
    const stillOpen = await overlay.evaluate(() => {
      const area = document.querySelector('.text-entry');
      for (const key of ['Enter', 'Escape']) area.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing: true }));
      return area.isConnected;
    });
    assert.ok(stillOpen, 'choosing a suggestion closed the text box');
    await overlay.keyboard.press('Enter');
    await sleep(150);
    assert.strictEqual((await items()).pop().text, 'Hello from InkOver');
  });

  await check('colour, quick colour and size apply to new ink', async () => {
    await run('tool', 'pen');
    await run('quick', 1);
    await run('size', { tool: 'pen', value: 12 });
    await drag(500, 220, 700, 260);
    const last = (await items()).pop();
    assert.strictEqual(last.colour, '#0078d7');
    assert.strictEqual(last.size, 12);
    await toolbar.click('#btn-colour');
    await sleep(400);
    await toolbar.screenshot({ path: path.join(out, 'toolbar-colours.png') });
    await toolbar.click('button[data-colour="#16c60c"] >> nth=0');
    await sleep(200);
    assert.strictEqual(await app.evaluate(() => global.inkover.store.data.colour), '#16c60c');
    await toolbar.click('#btn-colour');
  });

  await check('size slider follows the size hotkeys', async () => {
    await run('tool', 'pen');
    await run('size', { tool: 'pen', value: 10 });
    await toolbar.click('#btn-size');
    await sleep(300);
    await run('bigger');
    assert.strictEqual(await toolbar.inputValue('#flyout input'), '12');
    assert.strictEqual(await toolbar.textContent('#flyout .title'), 'Pen size: 12');
    await toolbar.click('#btn-size');
  });

  await check('eraser removes one stroke; undo and redo work', async () => {
    const before = (await items()).length;
    await run('tool', 'eraser');
    await drag(600, 225, 600, 265);
    assert.strictEqual((await items()).length, before - 1);
    await run('undo');
    assert.strictEqual((await items()).length, before);
    await run('redo');
    assert.strictEqual((await items()).length, before - 1);
    await run('undo');
  });

  await overlay.screenshot({ path: path.join(out, 'drawing.png') });

  await check('clear empties the screen and can be undone', async () => {
    const before = (await items()).length;
    await run('clear');
    assert.strictEqual((await items()).length, 0);
    await run('undo');
    assert.strictEqual((await items()).length, before);
  });

  await check('whiteboard and blackboard switch on and off', async () => {
    await run('whiteboard');
    assert.strictEqual(await overlay.evaluate(() => document.getElementById('board').className), 'white');
    await run('blackboard');
    assert.strictEqual(await overlay.evaluate(() => document.getElementById('board').className), 'black');
    await run('blackboard');
    assert.strictEqual(await overlay.evaluate(() => document.getElementById('board').className), '');
  });

  await check('Laser button sets 3 seconds from cursor mode and ink disappears', async () => {
    await run('tool', 'cursor');
    const before = (await items()).length;
    await toolbar.click('#btn-laser');
    await sleep(400);
    await toolbar.screenshot({ path: path.join(out, 'toolbar-laser.png') });
    await toolbar.click('#laser-3');
    await sleep(400);
    assert.strictEqual((await session()).tool, 'pen');
    assert.strictEqual(await toolbar.textContent('#btn-laser'), 'Laser: 3s');
    await drag(600, 320, 800, 340);
    await sleep(1500);
    assert.strictEqual((await items()).length, before + 1, 'gone too early');
    await sleep(2000);
    assert.strictEqual((await items()).length, before, 'still there after 3 seconds');
  });

  await check('Laser times 5, 10, custom and Off apply', async () => {
    for (const seconds of [5, 10]) {
      await toolbar.click('#btn-laser');
      await toolbar.click(`#laser-${seconds}`);
      await sleep(300);
      assert.strictEqual(await toolbar.textContent('#btn-laser'), `Laser: ${seconds}s`);
    }
    await run('laser', 20);
    assert.strictEqual(await toolbar.textContent('#btn-laser'), 'Laser: 20s');
    await toolbar.click('#btn-laser');
    await toolbar.click('#laser-0');
    await sleep(300);
    assert.strictEqual(await toolbar.textContent('#btn-laser'), 'Laser: Off');
  });

  await check('highlighted cursor shows a halo', async () => {
    await run('halo');
    await sleep(300);
    assert.strictEqual(await overlay.evaluate(() => document.getElementById('halo').style.display), 'block');
    await run('halo');
  });

  await check('ghost mode hides and restores the toolbar', async () => {
    await run('ghost');
    assert.strictEqual(await app.evaluate(() => global.inkover.toolbar.isVisible()), false);
    await run('tool', 'pen');
    await run('ghost');
    assert.strictEqual(await app.evaluate(() => global.inkover.toolbar.isVisible()), true);
  });

  await check('screenshot saves a PNG that contains the ink', async () => {
    const folder = path.join(data, 'shots');
    await app.evaluate((_e, f) => global.inkover.store.set({ screenshotTo: 'both', screenshotFolder: f }), folder);
    await run('tool', 'pen');
    await app.evaluate(() => global.inkover.store.set({ colour: '#ff00ff' }));
    await run('tool', 'pen');
    await drag(300, 500, 600, 500);
    await run('screenshot');
    await overlay.mouse.click(10, 10);
    await sleep(1500);
    const toast = await overlay.evaluate(() => document.getElementById('hint').textContent);
    assert.match(toast, /copied to clipboard and saved/, toast);
    const copied = await app.evaluate(async ({ clipboard }) => (await clipboard.has('image/png')));
    assert.ok(copied, 'no image on the clipboard');
    await sleep(2500);
    const files = fs.readdirSync(folder);
    assert.strictEqual(files.length, 1);
    fs.copyFileSync(path.join(folder, files[0]), path.join(out, 'screenshot.png'));
    const magenta = await app.evaluate(({ nativeImage }, file) => {
      const bitmap = nativeImage.createFromPath(file).toBitmap();
      let n = 0;
      for (let i = 0; i < bitmap.length; i += 4) {
        if (bitmap[i] > 220 && bitmap[i + 1] < 40 && bitmap[i + 2] > 220) n++;
      }
      return n;
    }, path.join(folder, files[0]));
    assert.ok(magenta > 300, `only ${magenta} ink pixels found`);
  });

  await check('a cancelled drag does not take a screenshot', async () => {
    const shots = () => fs.readdirSync(path.join(data, 'shots')).length;
    const before = shots();
    await run('screenshot');
    await overlay.mouse.move(300, 300);
    await overlay.mouse.down();
    await overlay.mouse.move(500, 400);
    await overlay.evaluate(() => document.getElementById('live').dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })));
    await overlay.mouse.up();
    await sleep(1500);
    const hint = await overlay.evaluate(() => document.getElementById('hint').textContent);
    await app.evaluate(() => global.inkover.finishScreenshot(null, null));
    await sleep(300);
    assert.match(hint, /^Drag to capture/);
    assert.strictEqual(shots(), before);
  });

  await check('settings window opens and lists hotkeys', async () => {
    await run('settings');
    await sleep(1500);
    const page = find('settings.html');
    assert.ok(page, 'no settings window');
    assert.ok(await page.locator('#hotkeys tr').count() > 20);
    await page.screenshot({ path: path.join(out, 'settings.png') });
    await page.locator('#hotkeys tr', { hasText: 'Clear screen' }).locator('button').click();
    await sleep(200);
    await page.keyboard.press('Control+Alt+J');
    await sleep(400);
    assert.strictEqual(await app.evaluate(() => global.inkover.store.data.hotkeys.clear), 'Ctrl+Alt+J');
    const waiting = page.locator('#hotkeys button', { hasText: 'Press keys...' });
    for (const name of ['Undo', 'Redo']) {
      await page.locator('#hotkeys tr', { hasText: name }).locator('button').click();
      await sleep(200);
    }
    assert.strictEqual(await waiting.count(), 1);
    await page.keyboard.press('Escape');
    await sleep(200);
    assert.strictEqual(await waiting.count(), 0);
    await page.close();
    await sleep(400);
  });

  await check('all default hotkeys registered', async () => {
    const failed = await app.evaluate(() => global.inkover.failedHotkeys);
    assert.deepStrictEqual(failed, []);
  });

  if (process.platform === 'win32') {
    const input = (...args) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'input.ps1'), ...args.map(String)]);
    const origin = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().bounds);
    const scale = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().scaleFactor);
    const px = (v) => Math.round(v * scale);
    await app.evaluate(({ BrowserWindow }) => {
      const win = new BrowserWindow({ x: 250, y: 150, width: 500, height: 400, title: 'target', alwaysOnTop: true });
      win.loadURL('data:text/html,<body style="background:%23ddd" onclick="document.title=Number(document.title||0)+1">target</body>');
      global.target = win;
    });
    await sleep(1500);
    await run('tool', 'pen');
    const windowAt = (x, y) => String(input('who', px(origin.x + x), px(origin.y + y))).trim();
    const who = windowAt(450, 320);
    console.log(`INFO  window under the pointer in pen mode: ${who}; display ${origin.width}x${origin.height} at ${scale}x`);
    const clicks = () => app.evaluate(() => Number(global.target.webContents.getTitle()) || 0);

    await check('Windows: real hotkey Ctrl+Alt+P selects the pen', async () => {
      await run('tool', 'cursor');
      input('ctrlalt', 'P');
      await sleep(600);
      assert.strictEqual((await session()).tool, 'pen');
    });

    await check('Windows: real mouse drawing is captured, not passed to the app below', async () => {
      await run('clear');
      const before = await clicks();
      input('drag', px(origin.x + 350), px(origin.y + 300), px(origin.x + 550), px(origin.y + 350));
      await sleep(600);
      assert.strictEqual((await items()).length, 1);
      assert.strictEqual(await clicks(), before);
    });

    await check('Windows: cursor mode clicks through to the app below, ink stays', async () => {
      await run('tool', 'cursor');
      const before = await clicks();
      const under = windowAt(450, 400);
      input('click', px(origin.x + 450), px(origin.y + 400));
      await sleep(800);
      assert.strictEqual(await clicks(), before + 1, `the click did not reach the app; it was over ${under}`);
      assert.strictEqual((await items()).length, 1);
    });
  }

  await check('no errors in any window', async () => {
    assert.deepStrictEqual(errors, []);
  });

  await run('quit').catch(() => {});
  await app.close().catch(() => {});
  console.log(failures ? `${failures} failed` : 'All passed');
  process.exit(failures ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
