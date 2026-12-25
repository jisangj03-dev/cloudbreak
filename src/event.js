// The one place to dress the game for an event. Empty lines are simply not shown.
// Pictures are files next to index.html, so they also work offline: 'sponsor.svg', 'qr.svg'.
const EVENT = {
  name: '', // 'Fan Fest, hall 3'
  line: '', // 'Scan to follow the team'
  logo: '',
  qr: '',
};

export function showEvent(el, { name, line, logo, qr } = EVENT) {
  const picture = (src, alt) => src && Object.assign(new Image(), { src, alt, className: alt === 'QR code' ? 'qr' : 'logo' });
  const text = (words, tag) => words && Object.assign(document.createElement(tag), { textContent: words });
  el.replaceChildren(...[picture(logo, 'Sponsor'), text(name, 'strong'), picture(qr, 'QR code'), text(line, 'span')].filter(Boolean));
  el.hidden = !el.children.length;
}
