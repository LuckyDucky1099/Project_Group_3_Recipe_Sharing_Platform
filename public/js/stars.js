// Brenden Cabrera - Phase 2: star display and star input (inline SVG, no external assets).
import { el } from './common.js';

const NS = 'http://www.w3.org/2000/svg';
const STAR = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z';

export function starIcon() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', STAR);
  svg.append(path);
  return svg;
}
const fiveStars = () => [1, 2, 3, 4, 5].map(starIcon);

// Read-only stars, partially filled for averages like 4.3. `value` is null for "no ratings yet".
export function starRow(value) {
  const pct = Math.max(0, Math.min(5, value || 0)) / 5 * 100;
  return el('span', { class: 'stars', role: 'img', 'aria-label': value == null ? 'Not rated yet' : `Rated ${value} out of 5` },
    el('span', { class: 'stars-base' }, fiveStars()),
    el('span', { class: 'stars-fill', style: `width:${pct}%` }, fiveStars()));
}

export function ratingText(average, count) {
  return count ? `${average.toFixed(1)} (${count})` : 'No ratings yet';
}

// Clickable 1-5 stars built from radio buttons so it works with the keyboard and screen readers.
export function starInput({ name, value, onChange }) {
  const group = el('fieldset', { class: 'star-input' }, el('legend', { class: 'sr-only' }, 'Your rating'));
  for (let n = 5; n >= 1; n--) {             // DOM order 5..1 + flex row-reverse lets CSS highlight "this and lower"
    const id = `${name}-${n}`;
    const input = el('input', { type: 'radio', name, id, value: n, checked: value === n });
    input.addEventListener('change', () => onChange(n));
    group.append(input, el('label', { for: id }, starIcon(), el('span', { class: 'sr-only' }, `${n} star${n === 1 ? '' : 's'}`)));
  }
  return group;
}
