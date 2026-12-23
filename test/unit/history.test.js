const test = require('node:test');
const assert = require('node:assert');
const { History } = require('../../src/shared/history');

test('undo and redo follow the order across screens', () => {
  const history = new History();
  history.push(1);
  history.push(2);
  assert.deepStrictEqual(history.undo(), [2]);
  assert.deepStrictEqual(history.undo(), [1]);
  assert.deepStrictEqual(history.undo(), []);
  assert.deepStrictEqual(history.redo(), [1]);
  history.push(1);
  assert.deepStrictEqual(history.redo(), []);
});

test('one clear on several screens is one step', () => {
  const history = new History();
  history.push(1);
  history.push(1, 'clear-a');
  history.push(2, 'clear-a');
  assert.deepStrictEqual(history.undo(), [1, 2]);
  assert.deepStrictEqual(history.undo(), [1]);
});

test('steps from an unplugged screen are forgotten', () => {
  const history = new History();
  history.push(1);
  history.push(1, 'clear-a');
  history.push(2, 'clear-a');
  history.push(2);
  history.push(2);
  history.undo();
  history.forget(2);
  assert.deepStrictEqual(history.redo(), []);
  assert.deepStrictEqual(history.undo(), [1]);
  assert.deepStrictEqual(history.undo(), [1]);
  assert.deepStrictEqual(history.undo(), []);
});

test('the oldest steps are dropped at the limit', () => {
  const history = new History(2);
  [1, 2, 3].forEach((id) => history.push(id));
  assert.deepStrictEqual([history.undo(), history.undo(), history.undo()], [[3], [2], []]);
});
