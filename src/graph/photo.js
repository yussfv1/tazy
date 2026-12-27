// Снимок графа: тот же рисунок обычной картинкой PNG, чтобы вставить её в письмо или служебную записку.
// Рисует сам браузер, на сервер ничего не уходит.
import { HILLS } from './layout.js';

const SCALE = 2, LONGEST = 8000;           // вдвое крупнее экрана, но не больше, чем браузер умеет рисовать
const SKY = HILLS + 20;                    // полоса с холмами над графом
const FOOT = 52, SIDE = 24;                // полоса с подписью под рисунком
const NOTE = 'Тазы. Оценка не доказывает вину, решает человек';
// Цвета и шрифты лежат в styles/graph.css. В картинку стили не попадают, поэтому переносим их в сами фигуры
const LOOK = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity',
  'paint-order', 'text-anchor', 'font-family', 'font-size', 'font-weight', 'font-stretch', 'font-variant-numeric'];

/** svg и frame вернул drawGraph. Пустое место над графом и под ним на снимок не попадает. */
export async function graphPhoto({ svg, frame }, title) {
  const { width } = svg.viewBox.baseVal, height = frame.height + SKY, foot = height + FOOT;
  const scale = Math.min(SCALE, LONGEST / Math.max(width, foot));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(width * scale), height: Math.round(foot * scale) });
  const pen = canvas.getContext('2d'), { fontFamily: font } = getComputedStyle(document.body);
  pen.scale(scale, scale);
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, width, foot);
  pen.drawImage(await toImage(svg, { top: frame.top - SKY, width, height }), 0, 0, width, height);

  const line = height + FOOT / 2 + 6;
  pen.fillStyle = '#0e2229';
  pen.font = `600 16px ${font}`;
  pen.fillText(title, SIDE, line);
  pen.fillStyle = '#4b6068';
  pen.font = `14px ${font}`;
  if (pen.measureText(NOTE).width + pen.measureText(title).width * 1.2 + SIDE * 3 < width) {
    pen.textAlign = 'right';
    pen.fillText(NOTE, width - SIDE, line);
  }
  return new Promise(done => canvas.toBlob(done, 'image/png'));
}

/** Вырезает из графа полосу от top высотой height и превращает её в картинку. */
async function toImage(svg, { top, width, height }) {
  const copy = svg.cloneNode(true), copies = [copy, ...copy.querySelectorAll('*')];
  [svg, ...svg.querySelectorAll('*')].forEach((node, i) => {
    const style = getComputedStyle(node);
    copies[i].setAttribute('style', LOOK.map(name => `${name}:${style.getPropertyValue(name)}`).join(';'));
  });
  for (const extra of copy.querySelectorAll('.runner, .halo')) extra.remove();
  for (const [name, value] of Object.entries({ viewBox: `0 ${top} ${width} ${height}`, width, height })) copy.setAttribute(name, value);
  copy.querySelector('.hills').setAttribute('transform', `translate(0 ${top})`);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  return image;
}
