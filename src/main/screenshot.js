const { desktopCapturer, clipboard, ClipboardItem, screen } = require('electron');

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

async function copy(png) {
  const blob = new Blob([png], { type: 'image/png' });
  await clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

module.exports = { capture, copy };
