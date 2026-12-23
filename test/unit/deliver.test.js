const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { deliver } = require('../../src/main/deliver');

const png = Buffer.from('png');
const busy = async () => { throw new Error('clipboard is busy'); };
const temp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inkover-unit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('a screenshot is still saved when the clipboard fails', async (t) => {
  const folder = path.join(temp(t), 'shots');
  const result = await deliver(png, 'both', folder, busy);
  assert.deepStrictEqual(fs.readFileSync(result.file), png);
  assert.match(result.message, /^Screenshot saved to .*, but could not copy to clipboard \(clipboard is busy\)$/);
});

test('a screenshot is still copied when the folder cannot be used', async (t) => {
  const blocked = path.join(temp(t), 'file');
  fs.writeFileSync(blocked, '');
  let copied = null;
  const result = await deliver(png, 'both', blocked, async (data) => { copied = data; });
  assert.strictEqual(copied, png);
  assert.strictEqual(result.file, null);
  assert.match(result.message, /^Screenshot copied to clipboard, but could not save to /);
});

test('it reports an error when nothing worked', async () => {
  await assert.rejects(deliver(png, 'clipboard', '', busy), /clipboard is busy/);
});

test('two screenshots in the same second get different names', async (t) => {
  const folder = temp(t);
  const files = new Set();
  for (let i = 0; i < 3; i++) files.add((await deliver(png, 'file', folder, busy)).file);
  assert.strictEqual(files.size, 3);
  assert.strictEqual(fs.readdirSync(folder).length, 3);
});
