// Мостик к ночному сторожу (tools/guard.mjs). Он сам открывает приложение, и тогда таблицу мы берём у него, а не просим выбрать файл.
// Всё это внутри компьютера: адрес 127.0.0.1, в интернет ничего не уходит.
const KEY = 'tazy-post', HOME = '127.0.0.1';

/** Приложение открыл сторож? Тогда { handle, want, listen, say }, иначе null. want: что показать сразу, { do, row }. */
export function guardBridge() {
  if (location.hostname !== HOME) return null;
  const [, key, what, row] = location.hash.match(/^#post=([\w-]{24})&(\w+)=(.*)$/) ?? [];
  if (key) { sessionStorage.setItem(KEY, key); history.replaceState(null, '', location.pathname); } // ключ в адресной строке ни к чему
  const secret = key ?? sessionStorage.getItem(KEY), at = path => `/post/${secret}/${path}`;
  if (!secret) return null;
  let last = null, queue = Promise.resolve(), waiting = 0;
  return {
    want: { do: what, row: decodeURIComponent(row ?? '') },

    /** Притворяется файлом на диске, поэтому открыть его и сторожить умеет тот же код. */
    handle: {
      name: 'таблица сторожа',
      async getFile() {
        const answer = await fetch(`${at('table')}?v=${last?.lastModified ?? ''}`);
        if (answer.status === 204) return last;
        if (!answer.ok) { sessionStorage.removeItem(KEY); throw new DOMException('Сторож ушёл', 'NotFoundError'); }
        this.name = decodeURIComponent(answer.headers.get('X-Name'));
        last = new File([await answer.blob()], this.name, { lastModified: Number(answer.headers.get('X-Version')) });
        return last;
      },
    },

    /** Сторож просит что-то сделать: показать путь, послушать, открыть чат. */
    listen(callback) { new EventSource(at('news')).onmessage = ({ data }) => callback(JSON.parse(data)); },

    /** Что сказать псу на рабочем столе. Говорим по порядку. must: false, если это мелочь и её можно пропустить, пока не дошло прежнее. */
    say(news, must = true) {
      if (waiting && !must) return;
      waiting++;
      queue = queue.then(() => fetch(at('say'), { method: 'POST', body: JSON.stringify(news) })).catch(() => {}).then(() => { waiting--; });
    },
  };
}
