const fs = require('fs');
const path = require('path');

function fileName(now) {
  const pad = (n) => String(n).padStart(2, '0');
  return `InkOver ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ` +
    `${pad(now.getHours())}.${pad(now.getMinutes())}.${pad(now.getSeconds())}.png`;
}

function save(png, folder) {
  fs.mkdirSync(folder, { recursive: true });
  let file = path.join(folder, fileName(new Date()));
  for (let n = 2; fs.existsSync(file); n++) file = file.replace(/( \(\d+\))?\.png$/, ` (${n}).png`);
  fs.writeFileSync(file, png);
  return file;
}

async function deliver(png, mode, folder, copy) {
  const done = [];
  const failed = [];
  let file = null;
  if (mode === 'clipboard' || mode === 'both') {
    try {
      await copy(png);
      done.push('copied to clipboard');
    } catch (err) {
      failed.push(`could not copy to clipboard (${err.message})`);
    }
  }
  if (mode === 'file' || mode === 'both') {
    try {
      file = save(png, folder);
      done.push(`saved to ${folder}`);
    } catch (err) {
      failed.push(`could not save to ${folder} (${err.message})`);
    }
  }
  if (!done.length) throw new Error(failed.join(' and '));
  return { file, message: `Screenshot ${done.join(' and ')}${failed.length ? `, but ${failed.join(' and ')}` : ''}` };
}

module.exports = { deliver };
