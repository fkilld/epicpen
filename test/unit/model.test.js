const test = require('node:test');
const assert = require('node:assert');
const { Doc, hit, constrain } = require('../../src/shared/model');
const { merge, HOTKEYS, PALETTE } = require('../../src/shared/defaults');

const stroke = (y) => ({ kind: 'pen', size: 4, points: [{ x: 0, y, p: 0.5 }, { x: 100, y, p: 0.5 }] });

test('add, undo, redo', () => {
  const doc = new Doc();
  doc.add(stroke(10));
  doc.add(stroke(50));
  assert.ok(doc.undo());
  assert.strictEqual(doc.items.length, 1);
  assert.ok(doc.redo());
  assert.strictEqual(doc.items.length, 2);
});

test('eraser removes whole strokes it touches and undo restores order', () => {
  const doc = new Doc();
  const a = stroke(10);
  const b = stroke(50);
  const c = stroke(90);
  [a, b, c].forEach((s) => doc.add(s));
  doc.beginErase();
  doc.eraseAt(50, 52, 5);
  doc.eraseAt(50, 11, 5);
  assert.ok(doc.endErase());
  assert.deepStrictEqual(doc.items, [c]);
  doc.undo();
  assert.deepStrictEqual(doc.items, [a, b, c]);
  doc.redo();
  assert.deepStrictEqual(doc.items, [c]);
});

test('erasing nothing records nothing', () => {
  const doc = new Doc();
  doc.beginErase();
  doc.eraseAt(0, 0, 5);
  assert.strictEqual(doc.endErase(), false);
});

test('clear can be undone', () => {
  const doc = new Doc();
  doc.add(stroke(1));
  doc.add(stroke(2));
  assert.ok(doc.clear());
  assert.strictEqual(doc.items.length, 0);
  doc.undo();
  assert.strictEqual(doc.items.length, 2);
  assert.strictEqual(new Doc().clear(), false);
});

test('fading ink expires and stays out of history', () => {
  const doc = new Doc();
  assert.strictEqual(doc.add({ ...stroke(1), fade: { end: 1000 } }), false);
  assert.strictEqual(doc.expire(999), false);
  assert.strictEqual(doc.expire(1000), true);
  assert.strictEqual(doc.items.length, 0);
  assert.strictEqual(doc.undo(), false);
});

test('hit testing for shapes and text', () => {
  const rect = { kind: 'rect', size: 2, x1: 0, y1: 0, x2: 100, y2: 100 };
  assert.ok(hit(rect, 100, 50, 3));
  assert.ok(!hit(rect, 50, 50, 3));
  const ellipse = { ...rect, kind: 'ellipse' };
  assert.ok(hit(ellipse, 100, 50, 3));
  assert.ok(!hit(ellipse, 2, 2, 3));
  const text = { kind: 'text', x: 10, y: 10, w: 40, h: 20 };
  assert.ok(hit(text, 30, 20, 1));
  assert.ok(!hit(text, 80, 20, 1));
});

test('shift constraint', () => {
  assert.deepStrictEqual(constrain('rect', 0, 0, 30, -10), { x2: 30, y2: -30 });
  const line = constrain('line', 0, 0, 100, 4);
  assert.ok(Math.abs(line.y2) < 1e-9);
});

test('settings merge keeps new defaults and default hotkeys are unique', () => {
  const merged = merge({ hotkeys: { clear: 'F9' }, sizes: { pen: 9 } });
  assert.strictEqual(merged.hotkeys.clear, 'F9');
  assert.strictEqual(merged.hotkeys['tool:pen'], 'Ctrl+Alt+P');
  assert.strictEqual(merged.sizes.pen, 9);
  assert.strictEqual(merged.sizes.eraser, 30);
  const keys = HOTKEYS.map((h) => h[2]).filter(Boolean);
  assert.strictEqual(new Set(keys).size, keys.length);
  assert.strictEqual(PALETTE.length, 24);
  assert.strictEqual(new Set(PALETTE).size, 24);
});
