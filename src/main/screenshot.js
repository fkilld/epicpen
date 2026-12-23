const { desktopCapturer, clipboard, ClipboardItem, screen } = require('electron');
const fs = require('fs');
const path = require('path');

async function capture(display, rect) {
  const scale = display.scaleFactor;
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(display.bounds.width * scale),
      height: Math.round(display.bounds.height * scale)
    }
  });
  const index = screen.getAllDisplays().findIndex((d) => d.id === display.id);
  const source = sources.find((s) => s.display_id === String(display.id)) || sources[index] || sources[0];
  if (!source || source.thumbnail.isEmpty()) throw new Error('Windows returned no screen image');
  const size = source.thumbnail.getSize();
  const fx = size.width / display.bounds.width;
  const fy = size.height / display.bounds.height;
  const x = Math.max(0, Math.round(rect.x * fx));
  const y = Math.max(0, Math.round(rect.y * fy));
  return source.thumbnail.crop({
    x,
    y,
    width: Math.max(1, Math.min(size.width - x, Math.round(rect.width * fx))),
    height: Math.max(1, Math.min(size.height - y, Math.round(rect.height * fy)))
  });
}

function fileName(now) {
  const pad = (n) => String(n).padStart(2, '0');
  return `InkOver ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ` +
    `${pad(now.getHours())}.${pad(now.getMinutes())}.${pad(now.getSeconds())}.png`;
}

async function deliver(image, mode, folder) {
  const done = [];
  if (mode === 'clipboard' || mode === 'both') {
    const blob = new Blob([image.toPNG()], { type: 'image/png' });
    await clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    done.push('copied to clipboard');
  }
  let file = null;
  if (mode === 'file' || mode === 'both') {
    fs.mkdirSync(folder, { recursive: true });
    file = path.join(folder, fileName(new Date()));
    for (let n = 2; fs.existsSync(file); n++) file = file.replace(/( \(\d+\))?\.png$/, ` (${n}).png`);
    fs.writeFileSync(file, image.toPNG());
    done.push(`saved to ${folder}`);
  }
  return { file, message: `Screenshot ${done.join(' and ')}` };
}

module.exports = { capture, deliver };
