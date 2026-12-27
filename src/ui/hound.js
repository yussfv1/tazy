// Тазы на экранах приложения: сидит на первом экране, ведёт обучение, спит, когда дел нет.
import { dog, sizeOf } from '../dog/drawing.js';
import { drawing } from './dom.js';

const AIR = 3; // поле вокруг рисунка

/** pose: stand, sit, sniff, rest, sleep или bark. Высоту задаёт класс в стилях, ширина получится сама. */
export function hound(pose, style = '') {
  const { w, h } = sizeOf(pose);
  return drawing(dog(pose), `${-w / 2 - AIR} ${-h - AIR} ${w + AIR * 2} ${h + AIR * 2}`, `svg.dog-art.${pose}`, {
    class: style,
  });
}
