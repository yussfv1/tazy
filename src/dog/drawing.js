// Рисунок тазы. Пёс собран из фигур, поэтому может бежать, вилять хвостом и спать.
// Функции возвращают SVG-разметку. Чужих данных в ней нет, только числа и цвета из styles/base.css.

const COAT = 'var(--coat)', DARK = 'var(--coat-dark)', TAN = 'var(--tan)';

const FRONT = {
  thigh: 'M-7-8C-7 8-4.500 26-2.600 46L2.400 46C4 30 8 12 9-8Z', knee: '0 45',
  shin: 'M-2.500-1L-2 11C-1.500 16 4 17 10 16.500C10 13 6 11.500 2.900 11L2.400-1Z',
};
const BACK = {
  thigh: 'M-11-9C-15 7-5 17 1 25C-3 32-10 36-13 42L-7.500 46C0 41 9 34 12 24C15 11 16-3 12-12Z', knee: '-10 43',
  shin: 'M-3-1C-2.500 8-1.600 15-1.200 20C1 23.500 6 23.500 11 22.500C11 18.500 6.500 17.500 3.700 17C3.200 10 3 4 2.700-1Z',
};

const leg = (shape, x, y, hip, knee, far) => `<g transform="translate(${x} ${y}) rotate(${hip.toFixed(1)})"><path d="${shape.thigh}" fill="${far ? DARK : COAT}"/><g transform="translate(${shape.knee}) rotate(${knee.toFixed(1)})"><path d="${shape.shin}" fill="${far ? DARK : TAN}"/></g></g>`;

/**
 * Пёс стоит или бежит. Лапы стоят в точке (0, 0), высота около 118.
 * phase: фаза бега в радианах; speed: 0 стоит, 1 бежит во весь опор;
 * tail и ear: на сколько градусов подняты хвост и ухо.
 */
export function standing(phase = 0, speed = 0, tail = 0, ear = 0) {
  const sin = Math.sin(phase), cos = Math.cos(phase);
  const front = far => {
    const p = phase + (far ? 0.6 : 0);
    return leg(FRONT, 24, -62, -speed * 50 * Math.sin(p), speed * 62 * Math.max(0, -Math.cos(p)), far);
  };
  const back = far => {
    const p = phase + (far ? 0.6 : 0);
    return leg(BACK, -27, -66, speed * 46 * Math.sin(p + 0.35), -speed * 34 * Math.max(0, Math.cos(p)), far);
  };
  return `<g transform="translate(0 ${(-speed * 9 * Math.abs(cos)).toFixed(1)}) rotate(${(speed * 5 * cos).toFixed(1)} 0 -64)">
    ${front(true)}${back(true)}
    <g transform="translate(-37 -70) rotate(${(speed * 58 + speed * 8 * sin + tail).toFixed(1)})">
      <path d="M1-1C-7 6-11 20-14 33C-17 46-29 49-31 39C-31 33-25 32-24 37" fill="none" stroke="${COAT}" stroke-width="4.200" stroke-linecap="round"/>
      <path d="M-8 14C-13 22-15 30-17 38C-13 34-9 26-6 16Z" fill="${COAT}"/>
    </g>
    <path d="M-39-70C-34-79-23-85-12-84C-2-83 10-82 20-84C30-88 37-99 45-111C48-117 56-117 62-112C73-109 85-104 95-100C99-98 97-94 91-94C81-93 70-94 62-95C56-94 51-87 47-79C44-71 42-63 36-55C30-46 20-43 11-47C3-53-6-61-16-62C-25-62-34-61-40-65Z" fill="${COAT}"/>
    <path d="M66-111C75-108 86-103 95-100C99-98 97-94 91-94C82-93 73-94 65-95.500C70-100 71-106 66-111Z" fill="${TAN}"/>
    <path d="M47-79C44-71 42-63 36-55C31-48 24-45 17-45C27-51 35-61 40-76Z" fill="${TAN}"/>
    <path d="M33-96L53-88L50-81L29-90Z" fill="var(--collar)"/>
    <circle cx="62.500" cy="-107" r="1.900" fill="var(--eye)"/><circle cx="95" cy="-98.500" r="2.500" fill="var(--eye)"/>
    <g transform="translate(49 -113) rotate(${(speed * 52 + speed * 10 * sin + ear).toFixed(1)})"><path d="M2-3C-6 0-14 12-16 27C-14 35-7 34-4 26C0 16 8 9 9 1Z" fill="${DARK}"/></g>
    ${back(false)}${front(false)}
  </g>`;
}

const TAIL = `<path d="M-44-5C-60-3-60 6-42 4C-28 2-18 4-10 1" fill="none" stroke="${COAT}" stroke-width="4.500" stroke-linecap="round"/>`;
const PAWS = `<path d="M-26-7H-1C5-7 5 0-1 0H-28Z" fill="${TAN}"/><path d="M18-9C32-10 52-9 70-8C78-7 78 0 70 0H16Z" fill="${TAN}"/>`;
const HAUNCH = `<path d="M-46-3C-50-17-40-28-27-28C-14-28-8-18-10-8C-10-3-14 0-19 0H-43Z" fill="${DARK}"/>`;

/** Лает. open от 0 до 1: насколько открыта пасть; tail: на сколько градусов поднят хвост. */
export function barking(open = 1, tail = 0) {
  return `${leg(FRONT, 27, -62, -9, 5, true)}${leg(BACK, -31, -61, 7, -6, true)}
    <path d="M-38-71C-46-78-55-88-57-98C-58-107-50-110-47-103" transform="rotate(${tail.toFixed(1)} -38 -71)" fill="none" stroke="${COAT}" stroke-width="4.200" stroke-linecap="round"/>
    <path d="M-39-70C-34-79-23-85-12-84C-2-83 10-82 20-84C30-87 40-82 44-74C44-66 41-60 36-55C30-46 20-43 11-47C3-53-6-61-16-62C-25-62-34-61-40-65Z" fill="${COAT}"/>
    <path d="M45-76C44-69 42-62 36-55C31-48 24-45 17-45C27-51 35-61 39-75Z" fill="${TAN}"/>
    <g transform="rotate(${(-4 - open * 13).toFixed(1)} 32 -76)">
      <g transform="rotate(${(open * 15).toFixed(1)} 58 -95)"><path d="M58-99H86L84-91H60Z" fill="#6e3022"/><path d="M53-96C66-95.500 76-94.500 86-91.500C89-90.500 88-87.700 84.500-87.800C74-87.500 64-87.500 52-85Z" fill="${TAN}"/></g>
      <path d="M12-81C28-87 37-99 45-111C48-117 56-117 62-112C73-109 85-104 95-100C98.500-98.500 97-95.300 92-95.500C82-95.500 74-97 67-97.500C60-95 54-91 50-84C47-76 43-66 38-58C26-60 14-70 12-81Z" fill="${COAT}"/>
      <path d="M66-111C75-108 86-103 95-100C98.500-98.500 97-95.300 92-95.500C82-95.500 74-97 66-97.500C70-101 71-106 66-111Z" fill="${TAN}"/>
      <path d="M33-96L53-88L49.500-80L29-90Z" fill="var(--collar)"/>
      <circle cx="62.500" cy="-107" r="1.900" fill="var(--eye)"/><circle cx="95" cy="-98.500" r="2.500" fill="var(--eye)"/>
      <g transform="translate(49 -113) rotate(16)"><path d="M2-3C-6 0-14 12-16 27C-14 35-7 34-4 26C0 16 8 9 9 1Z" fill="${DARK}"/></g>
    </g>
    ${leg(BACK, -27, -66, -3, 2, false)}${leg(FRONT, 24, -62, 2, 0, false)}`;
}

/** Лежит с поднятой головой: слушает и ждёт. */
export function resting(breath = 0, ear = 0) {
  return `${TAIL}
    <g transform="scale(1 ${(1 + breath * 0.012).toFixed(3)})">
      <path d="M-48-4C-53-20-43-34-26-35C-10-36 4-34 13-39C24-45 33-55 40-65C43-71 51-71 57-66C68-63 80-58 90-54C94-52 92-48 86-48C76-47 65-48 57-49C51-48 47-41 46-33C46-22 46-11 43 0H-44Z" fill="${COAT}"/>${HAUNCH}
      <path d="M46-33C46-24 46-14 44-6L33-8C38-16 41-24 41.500-33Z" fill="${TAN}"/>
      <path d="M61-65C70-62 81-57 90-54C94-52 92-48 86-48C77-47 68-48 60-49.500C65-54 66-60 61-65Z" fill="${TAN}"/>
      <path d="M29.500-52L48.500-43L46-35.500L25.500-46.500Z" fill="var(--collar)"/>
      <circle cx="57.500" cy="-60.500" r="1.900" fill="var(--eye)"/><circle cx="90" cy="-52.500" r="2.500" fill="var(--eye)"/>
      <g transform="translate(44 -67) rotate(${ear.toFixed(1)})"><path d="M2-3C-6 0-14 12-16 27C-14 35-7 34-4 26C0 16 8 9 9 1Z" fill="${DARK}"/></g>
    </g>${PAWS}`;
}

/** Пёс спит. breath от −1 до 1: вдох и выдох. */
export function lying(breath = 0) {
  return `${TAIL}
    <g transform="scale(1 ${(1 + breath * 0.025).toFixed(3)})"><path d="M-48-4C-53-20-43-35-26-36C-8-37 8-33 22-31C34-29 42-22 43-13L42 0H-44Z" fill="${COAT}"/>${HAUNCH}</g>${PAWS}
    <path d="M33-27L46-20L43-9L31-13Z" fill="var(--collar)"/>
    <path d="M41-23C43-32 56-33 63-28C72-24 83-20 90-15C94-12 92-8 87-8C73-7 57-7 48-9C41-11 40-17 41-23Z" fill="${COAT}"/>
    <path d="M67-26C75-23 84-19 90-15C94-12 92-8 87-8C76-7 66-8 60-10C65-14 68-20 67-26Z" fill="${TAN}"/>
    <circle cx="90.500" cy="-13" r="2.600" fill="var(--eye)"/><path d="M60-21q3.500 3 7 .5" fill="none" stroke="${TAN}" stroke-width="1.800" stroke-linecap="round"/>
    <path d="M47-29C39-24 36-11 40-4C44 0 51-2 53-9C54-17 55-24 53-30Z" fill="${DARK}"/>`;
}
