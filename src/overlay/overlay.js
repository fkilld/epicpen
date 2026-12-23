(function () {
  const { Doc, constrain } = window.Model;
  const FADE_TAIL = 700;

  const inkCanvas = document.getElementById('ink');
  const liveCanvas = document.getElementById('live');
  const ink = inkCanvas.getContext('2d');
  const live = liveCanvas.getContext('2d');
  const board = document.getElementById('board');
  const halo = document.getElementById('halo');
  const ring = document.getElementById('eraser-ring');
  const selection = document.getElementById('selection');
  const hint = document.getElementById('hint');

  const doc = new Doc();
  const active = new Map();
  let state = null;
  let textEntry = null;
  let selecting = null;
  let dirty = true;
  let liveDirty = true;
  let hintTimer = null;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    for (const [canvas, ctx] of [[inkCanvas, ink], [liveCanvas, live]]) {
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    dirty = liveDirty = true;
  }

  function penWidth(item, p) {
    return item.pressure ? Math.max(0.6, item.size * (0.25 + 1.5 * p.p)) : item.size;
  }

  function drawVariable(ctx, item) {
    const pts = item.points;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const b = pts[i];
      const rb = penWidth(item, b) / 2;
      ctx.moveTo(b.x + rb, b.y);
      ctx.arc(b.x, b.y, rb, 0, Math.PI * 2);
      if (!i) continue;
      const a = pts[i - 1];
      const ra = penWidth(item, a) / 2;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (!len) continue;
      const nx = -(b.y - a.y) / len;
      const ny = (b.x - a.x) / len;
      ctx.moveTo(a.x - nx * ra, a.y - ny * ra);
      ctx.lineTo(b.x - nx * rb, b.y - ny * rb);
      ctx.lineTo(b.x + nx * rb, b.y + ny * rb);
      ctx.lineTo(a.x + nx * ra, a.y + ny * ra);
      ctx.closePath();
    }
    ctx.fill();
  }

  function drawPath(ctx, item) {
    const pts = item.points;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 1) ctx.lineTo(pts[0].x + 0.01, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
    }
    if (pts.length > 1) ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    ctx.stroke();
  }

  function drawArrow(ctx, item) {
    const { x1, y1, x2, y2, size } = item;
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 1) return;
    const head = Math.min(len, 10 + size * 3);
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2 - Math.cos(angle) * head * 0.8, y2 - Math.sin(angle) * head * 0.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - 0.45), y2 - head * Math.sin(angle - 0.45));
    ctx.lineTo(x2 - head * Math.cos(angle + 0.45), y2 - head * Math.sin(angle + 0.45));
    ctx.closePath();
    ctx.fill();
  }

  function draw(ctx, item, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha * (item.kind === 'highlighter' ? 0.4 : 1);
    ctx.strokeStyle = ctx.fillStyle = item.colour;
    ctx.lineWidth = item.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (item.kind === 'pen') {
      if (item.pressure) drawVariable(ctx, item);
      else drawPath(ctx, item);
    } else if (item.kind === 'highlighter') {
      drawPath(ctx, item);
    } else if (item.kind === 'line') {
      ctx.beginPath();
      ctx.moveTo(item.x1, item.y1);
      ctx.lineTo(item.x2, item.y2);
      ctx.stroke();
    } else if (item.kind === 'arrow') {
      drawArrow(ctx, item);
    } else if (item.kind === 'rect') {
      ctx.strokeRect(Math.min(item.x1, item.x2), Math.min(item.y1, item.y2), Math.abs(item.x2 - item.x1), Math.abs(item.y2 - item.y1));
    } else if (item.kind === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse((item.x1 + item.x2) / 2, (item.y1 + item.y2) / 2, Math.abs(item.x2 - item.x1) / 2, Math.abs(item.y2 - item.y1) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (item.kind === 'text') {
      ctx.font = `${item.size}px "Segoe UI", sans-serif`;
      ctx.textBaseline = 'middle';
      item.text.split('\n').forEach((line, i) => ctx.fillText(line, item.x, item.y + item.size * 1.25 * (i + 0.5)));
    }
    ctx.restore();
  }

  function alphaOf(item, now) {
    if (!item.fade) return 1;
    return Math.max(0, Math.min(1, (item.fade.end - now) / FADE_TAIL));
  }

  function clearCanvas(ctx) {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }

  function capturesInput() {
    return state && (selecting || state.tool !== 'cursor');
  }

  function frame() {
    const now = Date.now();
    if (doc.expire(now)) dirty = true;
    if (doc.items.some((it) => it.fade && it.fade.end - now < FADE_TAIL)) dirty = true;
    if (dirty) {
      clearCanvas(ink);
      for (const item of doc.items) draw(ink, item, alphaOf(item, now));
      dirty = false;
    }
    if (liveDirty) {
      clearCanvas(live);
      if (capturesInput()) {
        live.fillStyle = 'rgba(0,0,0,0.005)';
        live.fillRect(0, 0, window.innerWidth, window.innerHeight);
      }
      for (const stroke of active.values()) if (stroke.item) draw(live, stroke.item, 1);
      liveDirty = false;
    }
    requestAnimationFrame(frame);
  }

  function fadeStamp() {
    return state.fading ? { end: Date.now() + state.fadeSeconds * 1000 } : null;
  }

  function commit(item) {
    item.fade = fadeStamp();
    if (doc.add(item)) window.ink.send('op');
    dirty = true;
  }

  function pointOf(e) {
    return { x: e.clientX, y: e.clientY, p: e.pressure };
  }

  function showRing(e, size) {
    ring.style.display = 'block';
    ring.style.width = ring.style.height = `${size}px`;
    ring.style.left = `${e.clientX - size / 2 - 2}px`;
    ring.style.top = `${e.clientY - size / 2 - 2}px`;
  }

  function eraseAlong(from, to) {
    const radius = state.sizes.eraser / 2;
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / Math.max(2, radius / 2)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (doc.eraseAt(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, radius)) dirty = true;
    }
  }

  function openText(x, y) {
    closeText(true);
    const size = state.sizes.text;
    const area = document.createElement('textarea');
    area.className = 'text-entry';
    area.spellcheck = false;
    area.style.left = `${x}px`;
    area.style.top = `${y - size * 0.625}px`;
    area.style.fontSize = `${size}px`;
    area.style.color = state.colour;
    const fit = () => {
      const lines = area.value.split('\n');
      ink.save();
      ink.font = `${area.style.fontSize} "Segoe UI", sans-serif`;
      const w = Math.max(...lines.map((l) => ink.measureText(l).width), size * 2);
      ink.restore();
      area.style.width = `${w + size}px`;
      area.style.height = `${lines.length * parseFloat(area.style.fontSize) * 1.25}px`;
    };
    area.addEventListener('input', fit);
    area.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeText(false);
      else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        closeText(true);
      }
    });
    document.body.appendChild(area);
    textEntry = area;
    fit();
    setTimeout(() => area.focus(), 30);
  }

  function closeText(keep) {
    const area = textEntry;
    if (!area) return;
    textEntry = null;
    const text = area.value.replace(/\s+$/, '');
    if (keep && text) {
      const size = parseFloat(area.style.fontSize);
      const lines = text.split('\n');
      ink.save();
      ink.font = `${size}px "Segoe UI", sans-serif`;
      const w = Math.max(...lines.map((l) => ink.measureText(l).width));
      ink.restore();
      commit({
        kind: 'text', text, size, colour: area.style.color,
        x: parseFloat(area.style.left), y: parseFloat(area.style.top), w, h: lines.length * size * 1.25
      });
    }
    area.remove();
  }

  liveCanvas.addEventListener('pointerdown', (e) => {
    if (!state) return;
    window.ink.send('raise-toolbar');
    if (selecting) {
      if (e.button === 2) return window.ink.send('region', null);
      if (selecting.from) return;
      selecting.from = pointOf(e);
      selecting.pointerId = e.pointerId;
      liveCanvas.setPointerCapture(e.pointerId);
      return;
    }
    const eraserEnd = e.button === 5 || (e.buttons & 32) !== 0;
    if (state.tool === 'cursor' || (e.button !== 0 && !eraserEnd)) return;
    const tool = eraserEnd ? 'eraser' : state.tool;
    if (tool === 'text') {
      e.preventDefault();
      openText(e.clientX, e.clientY);
      return;
    }
    liveCanvas.setPointerCapture(e.pointerId);
    const p = pointOf(e);
    if (tool === 'eraser') {
      if (!doc.erasing) doc.beginErase();
      active.set(e.pointerId, { tool, last: p });
      showRing(e, state.sizes.eraser);
      eraseAlong(p, p);
    } else if (tool === 'pen' || tool === 'highlighter') {
      const pressure = tool === 'pen' && state.pressure && e.pointerType === 'pen';
      active.set(e.pointerId, {
        tool,
        item: { kind: tool, colour: state.colour, size: state.sizes[tool], pressure, points: [p] }
      });
    } else {
      active.set(e.pointerId, {
        tool,
        item: { kind: tool, colour: state.colour, size: state.sizes[tool], x1: p.x, y1: p.y, x2: p.x, y2: p.y }
      });
    }
    liveDirty = true;
  });

  liveCanvas.addEventListener('pointermove', (e) => {
    if (selecting && selecting.from) {
      if (e.pointerId !== selecting.pointerId) return;
      const { x, y } = selecting.from;
      selection.style.display = 'block';
      selection.style.left = `${Math.min(x, e.clientX)}px`;
      selection.style.top = `${Math.min(y, e.clientY)}px`;
      selection.style.width = `${Math.abs(e.clientX - x)}px`;
      selection.style.height = `${Math.abs(e.clientY - y)}px`;
      return;
    }
    const stroke = active.get(e.pointerId);
    if (!stroke) {
      if (state && state.tool === 'eraser' && !selecting) showRing(e, state.sizes.eraser);
      return;
    }
    if (stroke.tool === 'eraser') {
      showRing(e, state.sizes.eraser);
      eraseAlong(stroke.last, pointOf(e));
      stroke.last = pointOf(e);
    } else if (stroke.item.points) {
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ev of events.length ? events : [e]) stroke.item.points.push(pointOf(ev));
    } else {
      let end = { x2: e.clientX, y2: e.clientY };
      if (e.shiftKey) end = constrain(stroke.item.kind, stroke.item.x1, stroke.item.y1, end.x2, end.y2);
      Object.assign(stroke.item, end);
    }
    liveDirty = true;
  });

  function finish(e) {
    if (selecting && selecting.from) {
      if (e.pointerId !== selecting.pointerId) return;
      if (e.type === 'pointercancel') {
        selecting.from = null;
        selection.style.display = 'none';
        return;
      }
      const { x, y } = selecting.from;
      const rect = { x: Math.min(x, e.clientX), y: Math.min(y, e.clientY), width: Math.abs(e.clientX - x), height: Math.abs(e.clientY - y) };
      const full = rect.width < 5 || rect.height < 5;
      window.ink.send('region', full ? { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight } : rect);
      return;
    }
    const stroke = active.get(e.pointerId);
    if (!stroke) return;
    active.delete(e.pointerId);
    if (stroke.tool === 'eraser') {
      if (![...active.values()].some((s) => s.tool === 'eraser') && doc.endErase()) window.ink.send('op');
      if (state.tool !== 'eraser') ring.style.display = 'none';
    } else {
      const item = stroke.item;
      if (item.points || Math.hypot(item.x2 - item.x1, item.y2 - item.y1) > 3) commit(item);
    }
    liveDirty = true;
  }

  liveCanvas.addEventListener('pointerup', finish);
  liveCanvas.addEventListener('pointercancel', finish);
  liveCanvas.addEventListener('pointerleave', () => { if (!active.size) ring.style.display = 'none'; });
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  function showHint(text, ms) {
    clearTimeout(hintTimer);
    hint.textContent = text;
    hint.style.display = text ? 'block' : 'none';
    if (text && ms) hintTimer = setTimeout(() => { hint.style.display = 'none'; }, ms);
  }

  function applyState(next) {
    if (state && next.tool !== state.tool) closeText(true);
    state = next;
    board.className = state.boardHere || '';
    document.body.style.cursor = state.tool === 'cursor' ? 'default' : state.tool === 'text' ? 'text' : 'crosshair';
    if (state.tool !== 'eraser') ring.style.display = 'none';
    if (!state.halo) halo.style.display = 'none';
    halo.style.background = state.haloColour;
    halo.style.width = halo.style.height = `${state.haloSize}px`;
    liveDirty = true;
  }

  window.ink.on((channel, data) => {
    if (channel === 'state') applyState(data);
    else if (channel === 'clear') {
      closeText(false);
      active.clear();
      doc.erasing = null;
      if (doc.clear()) window.ink.send('op', data);
      dirty = liveDirty = true;
    } else if (channel === 'undo') {
      doc.undo();
      dirty = true;
    } else if (channel === 'redo') {
      doc.redo();
      dirty = true;
    } else if (channel === 'cursor') {
      if (data && state && state.halo && !selecting) {
        halo.style.display = 'block';
        halo.style.transform = `translate(${data.x - state.haloSize / 2}px, ${data.y - state.haloSize / 2}px)`;
      } else halo.style.display = 'none';
    } else if (channel === 'select') {
      closeText(true);
      selecting = data ? { from: null } : null;
      selection.style.display = 'none';
      ring.style.display = 'none';
      halo.style.display = 'none';
      showHint(data ? 'Drag to capture an area. Click for the whole screen. Esc cancels.' : '');
      document.body.style.cursor = data ? 'crosshair' : 'default';
      liveDirty = true;
    } else if (channel === 'toast') showHint(data, 2500);
  });

  window.addEventListener('resize', resize);
  window.__overlay = { doc, get state() { return state; } };
  resize();
  requestAnimationFrame(frame);
  window.ink.send('ready');
})();
