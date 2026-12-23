const test = require('node:test');
const assert = require('node:assert');
const { merge, settings } = require('../../src/shared/defaults');

test('unusable settings files fall back to the defaults', () => {
  for (const saved of [null, undefined, 'text', 7, true, [], {}]) assert.deepStrictEqual(merge(saved), settings());
});

test('only the damaged values are replaced', () => {
  const merged = merge({
    colour: 5, haloColour: '#ABCDEF', fadeSeconds: 900, haloSize: 'big', toolbarPos: 'left', screenshotTo: 'printer',
    quickColours: ['#000000', null, '#000000', '#000000', '#000000', '#000000'],
    sizes: { pen: '9', eraser: 5000, line: 7 }, hotkeys: { clear: 'F9', undo: 3 }, halo: true
  });
  const base = settings();
  assert.deepStrictEqual(merged, {
    ...base,
    haloColour: '#ABCDEF',
    halo: true,
    sizes: { ...base.sizes, line: 7 },
    hotkeys: { ...base.hotkeys, clear: 'F9' }
  });
});

test('every valid setting survives a save and load', () => {
  const saved = {
    ...settings(), colour: '#123456', fading: true, fadeSeconds: 60, haloSize: 30, boardTarget: '2528732444',
    screenshotTo: 'file', screenshotFolder: 'C:\\Shots', toolbarPos: { x: -1200, y: 40 }, startWithWindows: true
  };
  saved.hotkeys.clear = '';
  assert.deepStrictEqual(merge(JSON.parse(JSON.stringify(saved))), saved);
});
