class History {
  constructor(limit = 500) {
    this.limit = limit;
    this.done = [];
    this.undone = [];
  }

  push(id, group) {
    const last = this.done[this.done.length - 1];
    if (group && last && last.group === group) last.ids.push(id);
    else this.done.push({ ids: [id], group });
    if (this.done.length > this.limit) this.done.shift();
    this.undone = [];
  }

  undo() {
    return this._step(this.done, this.undone);
  }

  redo() {
    return this._step(this.undone, this.done);
  }

  forget(id) {
    for (const name of ['done', 'undone']) {
      this[name] = this[name]
        .map((entry) => ({ ...entry, ids: entry.ids.filter((other) => other !== id) }))
        .filter((entry) => entry.ids.length);
    }
  }

  _step(from, to) {
    const entry = from.pop();
    if (!entry) return [];
    to.push(entry);
    return entry.ids;
  }
}

module.exports = { History };
