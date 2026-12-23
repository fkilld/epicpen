const test = require('node:test');
const assert = require('node:assert');
const { hit } = require('../../src/shared/model');

test('the eraser touches the wide part of an arrowhead', () => {
  const arrow = { kind: 'arrow', size: 6, x1: 0, y1: 0, x2: 200, y2: 0 };
  assert.ok(hit(arrow, 176, 10, 1));
  assert.ok(hit(arrow, 176, -10, 1));
  assert.ok(!hit(arrow, 176, 20, 1));
  assert.ok(!hit(arrow, 100, 10, 1));
  assert.ok(!hit({ ...arrow, x2: 0 }, 50, 50, 1));
});

test('pressure strokes are as wide to the eraser as they look', () => {
  const stroke = (p) => ({ kind: 'pen', size: 20, pressure: true, points: [{ x: 0, y: 0, p }, { x: 100, y: 0, p }] });
  assert.ok(hit(stroke(1), 50, 16, 1));
  assert.ok(!hit(stroke(0.1), 50, 8, 1));
  assert.ok(hit({ ...stroke(1), points: [{ x: 0, y: 0, p: 1 }] }, 16, 0, 1));
});
