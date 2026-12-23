(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Accelerator = factory();
})(this, function () {
  function accelerator(e) {
    const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
    const code = e.code;
    let key = null;
    if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
    else if (/^Digit\d$/.test(code)) key = code.slice(5);
    else if (/^F\d{1,2}$/.test(code)) key = code;
    else if (/^Numpad\d$/.test(code)) key = `num${code.slice(6)}`;
    else if (/^Arrow/.test(code)) key = code.slice(5);
    else {
      key = {
        Space: 'Space', Tab: 'Tab', Enter: 'Enter', Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End',
        PageUp: 'PageUp', PageDown: 'PageDown', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/',
        Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`'
      }[code] || null;
    }
    if (!key) return null;
    if (!/^F\d/.test(key) && !mods.some((mod) => mod !== 'Shift')) return null;
    return [...mods, key].join('+');
  }

  return { accelerator };
});
