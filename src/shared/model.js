(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Model = factory();
})(this, function () {
  function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function outline(item) {
    if (item.points) return item.points;
    const { x1, y1, x2, y2 } = item;
    if (item.kind === 'rect') {
      return [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }, { x: x1, y: y1 }];
    }
    if (item.kind === 'ellipse') {
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const rx = Math.abs(x2 - x1) / 2;
      const ry = Math.abs(y2 - y1) / 2;
      return Array.from({ length: 73 }, (_, i) => ({
        x: cx + rx * Math.cos((i / 72) * Math.PI * 2),
        y: cy + ry * Math.sin((i / 72) * Math.PI * 2)
      }));
    }
    return [{ x: x1, y: y1 }, { x: x2, y: y2 }];
  }

  function hit(item, x, y, radius) {
    if (item.kind === 'text') {
      return x >= item.x - radius && x <= item.x + item.w + radius &&
        y >= item.y - radius && y <= item.y + item.h + radius;
    }
    const pts = outline(item);
    const reach = radius + item.size / 2;
    if (pts.length === 1) return Math.hypot(x - pts[0].x, y - pts[0].y) <= reach;
    for (let i = 1; i < pts.length; i++) {
      if (distToSegment(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= reach) return true;
    }
    return false;
  }

  function constrain(kind, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (kind === 'rect' || kind === 'ellipse') {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      return { x2: x1 + side * (Math.sign(dx) || 1), y2: y1 + side * (Math.sign(dy) || 1) };
    }
    const step = Math.PI / 4;
    const angle = Math.round(Math.atan2(dy, dx) / step) * step;
    const len = Math.hypot(dx, dy);
    return { x2: x1 + len * Math.cos(angle), y2: y1 + len * Math.sin(angle) };
  }

  class Doc {
    constructor() {
      this.items = [];
      this.done = [];
      this.undone = [];
      this.erasing = null;
    }

    add(item) {
      this.items.push(item);
      if (item.fade) return false;
      this.done.push({ type: 'add', item });
      this.undone = [];
      return true;
    }

    beginErase() {
      this.erasing = [];
    }

    eraseAt(x, y, radius) {
      let removed = false;
      for (let i = this.items.length - 1; i >= 0; i--) {
        const item = this.items[i];
        if (!hit(item, x, y, radius)) continue;
        this.items.splice(i, 1);
        if (!item.fade && this.erasing) this.erasing.push({ item, index: i });
        removed = true;
      }
      return removed;
    }

    endErase() {
      const entries = this.erasing;
      this.erasing = null;
      if (!entries || !entries.length) return false;
      this.done.push({ type: 'erase', entries });
      this.undone = [];
      return true;
    }

    clear() {
      const entries = [];
      for (let i = this.items.length - 1; i >= 0; i--) {
        if (!this.items[i].fade) entries.push({ item: this.items[i], index: i });
      }
      this.items = [];
      if (!entries.length) return false;
      this.done.push({ type: 'erase', entries });
      this.undone = [];
      return true;
    }

    expire(now) {
      const before = this.items.length;
      this.items = this.items.filter((it) => !it.fade || now < it.fade.end);
      return this.items.length !== before;
    }

    undo() {
      const op = this.done.pop();
      if (!op) return false;
      if (op.type === 'add') this.items = this.items.filter((it) => it !== op.item);
      else this._restore(op.entries);
      this.undone.push(op);
      return true;
    }

    redo() {
      const op = this.undone.pop();
      if (!op) return false;
      if (op.type === 'add') this.items.push(op.item);
      else {
        const gone = new Set(op.entries.map((e) => e.item));
        this.items = this.items.filter((it) => !gone.has(it));
      }
      this.done.push(op);
      return true;
    }

    _restore(entries) {
      for (let i = entries.length - 1; i >= 0; i--) {
        const { item, index } = entries[i];
        this.items.splice(Math.min(index, this.items.length), 0, item);
      }
    }
  }

  return { Doc, hit, distToSegment, constrain };
});
