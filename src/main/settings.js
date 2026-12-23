const fs = require('fs');
const path = require('path');
const { merge } = require('../shared/defaults');

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'settings.json');
    let saved = null;
    try {
      saved = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      saved = null;
    }
    this.data = merge(saved);
    this.timer = null;
  }

  set(patch) {
    Object.assign(this.data, patch);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 300);
  }

  flush() {
    clearTimeout(this.timer);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data, null, 2));
      fs.renameSync(`${this.file}.tmp`, this.file);
    } catch (err) {
      console.error('Could not save settings', err.message);
    }
  }
}

module.exports = { Store };
