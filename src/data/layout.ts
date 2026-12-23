/** Keyboard layouts as data. Add another layout by adding another list of rows. Units are key units (19.05 mm). */
export interface Key { code: string; label: string; x: number; y: number; w: number; row: number; stab: boolean; letter: boolean; i: number }
export interface Layout { id: string; name: string; cols: number; rows: number; keys: Key[] }

type Cell = number | [code: string, label: string, w?: number]; // a number is a gap
const TKL: { y: number; row: number; cells: Cell[] }[] = [
  { y: 0, row: 1, cells: [['Escape', 'Esc'], 1, ['F1', 'F1'], ['F2', 'F2'], ['F3', 'F3'], ['F4', 'F4'], .5, ['F5', 'F5'], ['F6', 'F6'], ['F7', 'F7'], ['F8', 'F8'], .5, ['F9', 'F9'], ['F10', 'F10'], ['F11', 'F11'], ['F12', 'F12'], .25, ['PrintScreen', 'PrtSc'], ['ScrollLock', 'ScrLk'], ['Pause', 'Pause']] },
  { y: 1.25, row: 1, cells: [['Backquote', '`'], ['Digit1', '1'], ['Digit2', '2'], ['Digit3', '3'], ['Digit4', '4'], ['Digit5', '5'], ['Digit6', '6'], ['Digit7', '7'], ['Digit8', '8'], ['Digit9', '9'], ['Digit0', '0'], ['Minus', '-'], ['Equal', '='], ['Backspace', 'Backspace', 2], .25, ['Insert', 'Ins'], ['Home', 'Home'], ['PageUp', 'PgUp']] },
  { y: 2.25, row: 2, cells: [['Tab', 'Tab', 1.5], ['KeyQ', 'Q'], ['KeyW', 'W'], ['KeyE', 'E'], ['KeyR', 'R'], ['KeyT', 'T'], ['KeyY', 'Y'], ['KeyU', 'U'], ['KeyI', 'I'], ['KeyO', 'O'], ['KeyP', 'P'], ['BracketLeft', '['], ['BracketRight', ']'], ['Backslash', '\\', 1.5], .25, ['Delete', 'Del'], ['End', 'End'], ['PageDown', 'PgDn']] },
  { y: 3.25, row: 3, cells: [['CapsLock', 'Caps', 1.75], ['KeyA', 'A'], ['KeyS', 'S'], ['KeyD', 'D'], ['KeyF', 'F'], ['KeyG', 'G'], ['KeyH', 'H'], ['KeyJ', 'J'], ['KeyK', 'K'], ['KeyL', 'L'], ['Semicolon', ';'], ['Quote', "'"], ['Enter', 'Enter', 2.25]] },
  { y: 4.25, row: 4, cells: [['ShiftLeft', 'Shift', 2.25], ['KeyZ', 'Z'], ['KeyX', 'X'], ['KeyC', 'C'], ['KeyV', 'V'], ['KeyB', 'B'], ['KeyN', 'N'], ['KeyM', 'M'], ['Comma', ','], ['Period', '.'], ['Slash', '/'], ['ShiftRight', 'Shift', 2.75], 1.25, ['ArrowUp', '↑']] },
  { y: 5.25, row: 5, cells: [['ControlLeft', 'Ctrl', 1.25], ['MetaLeft', 'Win', 1.25], ['AltLeft', 'Alt', 1.25], ['Space', '', 6.25], ['AltRight', 'Alt', 1.25], ['MetaRight', 'Win', 1.25], ['ContextMenu', 'Menu', 1.25], ['ControlRight', 'Ctrl', 1.25], .25, ['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→']] },
];

function build(id: string, name: string, rows: typeof TKL): Layout {
  const keys: Key[] = [];
  let cols = 0, h = 0;
  for (const r of rows) {
    let x = 0;
    for (const c of r.cells) {
      if (typeof c === 'number') { x += c; continue; }
      const w = c[2] ?? 1;
      keys.push({ code: c[0], label: c[1], x: x + w / 2, y: r.y + .5, w, row: r.row, stab: w >= 2, letter: /^Key/.test(c[0]), i: keys.length });
      x += w;
    }
    cols = Math.max(cols, x); h = Math.max(h, r.y + 1);
  }
  return { id, name, cols, rows: h, keys };
}

export const LAYOUTS: Record<string, Layout> = { tkl: build('tkl', 'TKL 87-key ANSI', TKL) };
export const LAYOUT = LAYOUTS.tkl;
export const KEY_BY_CODE = new Map(LAYOUT.keys.map(k => [k.code, k]));
