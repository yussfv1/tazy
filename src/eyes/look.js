// Пёс смотрит на одно окно, которое человек сам выбрал. Весь экран браузер не предложит, а если выберут, откажемся.
const PAUSE = 1200; // между снимками, мс

export const canLook = () => Boolean(
  navigator.mediaDevices?.getDisplayMedia && window.OffscreenCanvas && window.Worker);

/** Глаза работают в отдельном потоке. В сборке одним файлом их код лежит прямо на странице. */
function openEyes() {
  const inside = document.getElementById('src/eyes/worker.js');
  if (!inside) return new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const address = URL.createObjectURL(new Blob([inside.textContent], { type: 'text/javascript' }));
  const eyes = new Worker(address);
  URL.revokeObjectURL(address);
  return eyes;
}

/**
 * names: номера счетов из открытого файла, только их пёс и умеет читать.
 * onSee(список номеров) зовём, когда на экране сменились счета. onEnd(причина), когда смотреть больше нельзя.
 * clock: окно, чьими часами пользоваться. У окошка пса они не засыпают, когда браузер свёрнут.
 */
export async function lookAtWindow(names, { onSee, onEnd, clock = window }) {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { displaySurface: 'window', frameRate: 4 }, audio: false,
    monitorTypeSurfaces: 'exclude', selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude',
  });
  const [track] = stream.getVideoTracks();
  if (!['window', 'browser'].includes(track.getSettings().displaySurface)) {
    track.stop();
    throw new Error('Весь экран псу показывать нельзя. Выберите одно окно.');
  }

  let eyes;
  try { eyes = openEyes(); } catch (problem) { track.stop(); throw problem; } // смотреть нечем, значит и снимать окно нельзя
  const video = Object.assign(clock.document.createElement('video'), { srcObject: stream, muted: true });
  let timer = 0, over = false, last = null;
  const stop = reason => {
    if (over) return;
    over = true;
    clock.clearTimeout(timer);
    track.stop();
    eyes.terminate();
    video.srcObject = null;
    onEnd?.(reason);
  };
  const next = () => { timer = clock.setTimeout(shoot, PAUSE); };
  const shoot = async () => {
    try {
      const frame = await createImageBitmap(video);
      eyes.postMessage({ frame }, [frame]);
    } catch { next(); } // окно свёрнуто, снимка пока нет
  };

  track.addEventListener('ended', () => stop('closed'));
  eyes.onerror = () => stop('broken');
  eyes.onmessage = ({ data }) => {
    if (over) return;
    const seen = data.same ? last : [...new Set(data.found)];
    if (seen?.join() !== last?.join()) onSee(last = seen);
    next();
  };
  eyes.postMessage({ names });
  try { await video.play(); } catch (problem) { stop('broken'); throw problem; } // без этого окно осталось бы под присмотром
  shoot();
  return { stop: () => stop('stopped'), title: track.label };
}
