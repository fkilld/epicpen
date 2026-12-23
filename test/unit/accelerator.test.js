const test = require('node:test');
const assert = require('node:assert');
const { accelerator } = require('../../src/shared/accelerator');
const { HOTKEYS } = require('../../src/shared/defaults');

const press = (code, ...mods) => accelerator({
  code, ctrlKey: mods.includes('Ctrl'), altKey: mods.includes('Alt'), shiftKey: mods.includes('Shift'), metaKey: mods.includes('Super')
});

test('normal typing cannot become a global hotkey', () => {
  assert.strictEqual(press('KeyA'), null);
  assert.strictEqual(press('KeyA', 'Shift'), null);
  assert.strictEqual(press('Digit1', 'Shift'), null);
  assert.strictEqual(press('Tab', 'Shift'), null);
});

test('combinations and function keys are accepted', () => {
  assert.strictEqual(press('KeyA', 'Ctrl', 'Alt'), 'Ctrl+Alt+A');
  assert.strictEqual(press('KeyA', 'Ctrl', 'Shift'), 'Ctrl+Shift+A');
  assert.strictEqual(press('F9'), 'F9');
  assert.strictEqual(press('F9', 'Shift'), 'Shift+F9');
  assert.strictEqual(press('Numpad4', 'Alt'), 'Alt+num4');
  assert.strictEqual(press('ControlLeft', 'Ctrl'), null);
});

test('every default hotkey can be typed again', () => {
  const code = (key) => (/^[A-Z]$/.test(key) ? `Key${key}` : /^\d$/.test(key) ? `Digit${key}` : `Arrow${key}`);
  for (const [, , keys] of HOTKEYS.filter((h) => h[2])) {
    const parts = keys.split('+');
    assert.strictEqual(press(code(parts.pop()), ...parts), keys);
  }
});
