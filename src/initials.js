// Three letters, arcade style: set with the arrows on screen, or typed.
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function createInitials(slots) {
  let value = [];
  let now = 0;
  let touched = false;
  const paint = () =>
    [...slots.children].forEach((slot, i) => {
      slot.querySelector('output').textContent = value[i];
      slot.classList.toggle('now', i === now);
    });
  const turn = (i, by) => {
    value[i] = LETTERS[(LETTERS.indexOf(value[i]) + by + LETTERS.length) % LETTERS.length];
    now = i;
    touched = true;
    paint();
  };
  const arrow = (i, by, path, label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.ariaLabel = `${label} letter, place ${i + 1}`;
    const [svg, line] = ['svg', 'path'].map((tag) => document.createElementNS('http://www.w3.org/2000/svg', tag));
    svg.setAttribute('viewBox', '0 0 20 11');
    line.setAttribute('d', path);
    svg.append(line);
    b.append(svg);
    b.onclick = () => turn(i, by);
    return b;
  };
  for (let i = 0; i < 3; i++) {
    const slot = Object.assign(document.createElement('div'), { className: 'slot' });
    slot.append(arrow(i, 1, 'M2 9l8-7 8 7', 'Next'), document.createElement('output'), arrow(i, -1, 'M2 2l8 7 8-7', 'Previous'));
    slots.append(slot);
  }
  return {
    reset() {
      value = ['A', 'A', 'A'];
      now = 0;
      touched = false;
      paint();
    },
    value: () => value.join(''),
    touched: () => touched,
    key(k) {
      if (/^[a-z0-9]$/i.test(k)) {
        touched = true;
        value[now] = k.toUpperCase();
        now = Math.min(2, now + 1);
      } else if (k === 'Backspace' || k === 'ArrowLeft') now = Math.max(0, now - 1);
      else if (k === 'ArrowRight') now = Math.min(2, now + 1);
      else if (k === 'ArrowUp') turn(now, 1);
      else if (k === 'ArrowDown') turn(now, -1);
      paint();
    },
  };
}
