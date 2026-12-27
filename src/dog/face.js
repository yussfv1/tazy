// Голова тазы в профиль: логотип в шапке и на отчёте. Такая же голова на иконке icons/icon.svg.
import { el } from '../ui/dom.js';

const COAT = 'var(--coat)', DARK = 'var(--coat-dark)', TAN = 'var(--tan)', INK = 'var(--eye)';

const FACE = `<g transform="rotate(-7 20 40)">
  <path d="M9 64C10 53 11 45 12 36L29 40C29 49 31 57 35 64Z" fill="${COAT}"/>
  <path d="M10.400 52C18 54.500 25 53 30 49.500L32 56.500C26 60 17 61.500 9.600 59Z" fill="var(--collar)"/>
  <path d="M11 25C12 14 20 8 29 9C34 9.600 37 12 40 16L38 40C30 45 19 45 14 39C11 35 10.500 30 11 25Z" fill="${COAT}"/>
  <path d="M36 12.500C44 18 53 23 60.500 27.500C63 29.300 63 34 60 35.300C52 37.500 43 39 35 41Z" fill="${COAT}"/>
  <path d="M38 27C46 25.500 54 26.500 61.500 28.700C63 31 62.500 34.300 60 35.300C52 37.500 43 39 35 41C34 35 35 30 38 27Z" fill="${TAN}"/>
  <path d="M57 25.300C60 25 64 27 63.700 30C62 31.500 59.500 31.300 58 30C56.700 28.800 56.300 27 57 25.300Z" fill="${INK}"/>
  <path d="M43 34.800C48 35 53 34.500 58.500 33" stroke="${INK}" stroke-width="1.300" fill="none" stroke-linecap="round"/>
  <ellipse cx="34.500" cy="15.600" rx="2.300" ry="1.500" transform="rotate(20 34.500 15.600)" fill="${TAN}"/>
  <ellipse cx="36.500" cy="21" rx="2.900" ry="2.100" transform="rotate(14 36.500 21)" fill="#f0c981"/><circle cx="37.100" cy="21.100" r="1.500" fill="${INK}"/>
  <path d="M20 11C11 11 5.500 21 4 32C2.700 43 3.500 51 7 56C9 54 9.500 53 10 51.500C11.500 53 12 53 13 52.500C13.500 50.500 14 49.500 14.500 48C16 48.500 16.700 48 17.500 47C20 42 22 38 23.500 33C26 26 28 20 26 15C25 12 23 11 20 11Z" fill="${DARK}"/>
</g>`;

export function face(style = 'svg.logo') {
  const picture = el(style, { viewBox: '0 0 68 66', 'aria-hidden': 'true' });
  picture.innerHTML = FACE;
  return picture;
}
