// Глаза пса работают в отдельном потоке, чтобы пёс не замирал, пока читает.
// Сюда приходит снимок окна, обратно уходит только список номеров счетов. Сам снимок сразу выбрасываем.
import { drawLetters } from './letters.js';
import { reader } from './read.js';

let read = () => [];
let canvas = null, last = 0;

onmessage = ({ data }) => {
  if (data.names) {
    read = reader(data.names, drawLetters([...new Set(data.names.join(''))].sort().join('')));
    return;
  }
  const { frame } = data, { width, height } = frame;
  if (canvas?.width !== width || canvas.height !== height) canvas = new OffscreenCanvas(width, height);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(frame, 0, 0);
  frame.close();
  const image = pen.getImageData(0, 0, width, height);
  pen.clearRect(0, 0, width, height);
  const now = sumOf(image);
  postMessage(now === last ? { same: true } : { found: read(image).map(item => item.id) });
  last = now;
};

/** Контрольная сумма снимка: если на экране ничего не изменилось, второй раз не читаем. */
function sumOf({ data, width }) {
  const points = new Uint32Array(data.buffer);
  let sum = width;
  for (let i = 0; i < points.length; i++) sum = Math.imul(sum ^ points[i], 16777619);
  return sum;
}
