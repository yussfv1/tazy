// Показ: пёс проживает один час из открытого файла, чтобы человек увидел, как он лает.
import { clock } from '../core/words.js';
import { Duty } from '../dog/duty.js';
import { ShowClock, pickShow } from '../dog/show.js';
import { app } from './state.js';
import { changed, desk, emptyPost, post, raise, remember } from './desk.js';

export function startShow() {
  const show = pickShow(app.result);
  if (!show) return;
  desk.demo = { ...emptyPost(), duty: new Duty(show.past, post.limit), last: null };
  const place = desk.demo;
  desk.demo.clock = new ShowClock(show, {
    onTime: (time, part) => desk.dog.strip.set({ time: clock(time), part }),
    onRow: row => {
      place.last = row;
      const news = place.duty.add([row]);
      remember(place, [row], news);
      raise(place, news);
      changed();
      if (!news.length && desk.dog.view.kind === 'quiet') desk.dog.home();
    },
    onEnd: () => desk.dog.strip.set({ button: 'ещё раз' }),
  });
  desk.dog.onFrame = step => place.clock.step(step, desk.helper.talks());
  desk.dog.strip.set({ time: clock(show.from), part: 0, button: 'пауза' });
  post.showing = true;
  desk.dog.home();
  changed();
}

export function pause() {
  const { clock: time } = desk.demo;
  if (time.now >= time.to) return startShow();
  time.paused = !time.paused;
  desk.dog.strip.set({ button: time.paused ? 'дальше' : 'пауза' });
}

export function stopShow() {
  desk.demo = null;
  desk.dog.onFrame = null;
  desk.dog.strip.hide();
  post.showing = false;
  desk.dog.home();
  changed();
}
