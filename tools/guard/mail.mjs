// Письмо из ящика человека ему же. Библиотек нет: с почтовым сервером говорим сами и только по шифрованной связи.
// Почта просит не обычный пароль, а «пароль приложения»: он открывает только отправку писем, и его можно в любой момент отозвать.
import { randomUUID } from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';

const WAIT = 20_000, HOME = '127.0.0.1'; // свой компьютер: без шифрования говорим только с ним, в тестах
const POSTS = [
  {
    mail: /@(gmail|googlemail)\.com$/i, server: 'smtp.gmail.com', port: 465,
    how: 'включите двухэтапный вход и откройте myaccount.google.com/apppasswords',
  },
  {
    mail: /@(mail|bk|list|inbox|internet)\.ru$/i, server: 'smtp.mail.ru', port: 465,
    how: 'настройки Почты Mail.ru, раздел «Безопасность», «Пароли для внешних приложений»',
  },
  { mail: /@(yandex\.[a-z]+|ya\.ru)$/i, server: 'smtp.yandex.ru', port: 465, how: 'id.yandex.ru, раздел «Безопасность», «Пароли приложений»' },
  {
    mail: /@(icloud|me|mac)\.com$/i, server: 'smtp.mail.me.com', port: 587,
    how: 'account.apple.com, раздел «Вход и безопасность», «Пароли приложений»',
  },
];
/** Сервер для этого адреса и где взять пароль приложения. null: такую почту мы не знаем. */
export const postOf = address => POSTS.find(({ mail }) => mail.test(address)) ?? null;
export const isAddress = text => /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(text);

/** Отправить письмо. Ошибку человеческими словами объяснит explain(). */
export async function sendMail({ server, port = 465, user, password, to = user }, letter) {
  const wire = await connect(server, port);
  try {
    await wire.hear(220);
    await wire.say('EHLO localhost', 250);
    if (port !== 465 && server !== HOME) {
      await wire.say('STARTTLS', 220);
      await wire.hide(server);
      await wire.say('EHLO localhost', 250);
    }
    await wire.say(`AUTH PLAIN ${base64(`\0${user}\0${password}`)}`, 235);
    await wire.say(`MAIL FROM:<${user}>`, 250);
    await wire.say(`RCPT TO:<${to}>`, 250, 251);
    await wire.say('DATA', 354);
    await wire.say(`${message({ user, to, ...letter })}\r\n.`, 250);
    await wire.say('QUIT', 221).catch(() => {}); // письмо уже принято
  } finally { wire.close(); }
}

/** Что пошло не так, простыми словами. Пароля в тексте не бывает. */
export function explain(problem) {
  if ([534, 535].includes(problem.answer)) return 'Почта не приняла пароль. Нужен не обычный пароль от ящика, а пароль приложения.';
  if (problem.answer) return `Почта отказала: ${problem.message}`;
  if (/ENOTFOUND|EAI_AGAIN|ECONN|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH/.test(problem.code ?? '')) return 'Нет связи с почтой.';
  if (/CERT|TLS|SSL/.test(problem.code ?? '')) return 'Почтовый сервер не доказал, что он настоящий, поэтому пароль я ему не сказал.';
  return problem.message;
}

async function connect(host, port) {
  const socket = host === HOME || port !== 465 ? net.connect({ host, port }) : tls.connect({ host, port, servername: host });
  return wireOf(socket);
}

/** Разговор с сервером: сказали строку и ждём ответ с нужным числом. */
function wireOf(first) {
  let socket, text = '', done = null, fail = null, broken = null;
  const check = () => {
    const lines = text.split(/\r?\n/), last = lines.at(-2) ?? ''; // многострочный ответ кончается строкой, где после числа пробел
    if (!done || !/^\d{3}( |$)/.test(last)) return;
    const answer = { code: Number(last.slice(0, 3)), text: last.slice(4) }, finish = done;
    [text, done, fail] = ['', null, null];
    finish(answer);
  };
  const stop = problem => { broken ??= problem; fail?.(broken); };
  const use = next => {
    socket = next;
    socket.setEncoding('utf8');
    socket.on('data', part => { text += part; check(); });
    socket.on('error', stop);
    socket.on('close', () => stop(Object.assign(new Error('Почта оборвала связь.'), { code: 'ECONNRESET' })));
    socket.setTimeout(WAIT, () => { stop(Object.assign(new Error('Почта долго молчит.'), { code: 'ETIMEDOUT' })); socket.destroy(); });
  };
  use(first);
  const hear = async (...codes) => {
    const answer = await new Promise((ready, wrong) => { [done, fail] = [ready, wrong]; if (broken) wrong(broken); else check(); });
    if (!codes.includes(answer.code)) throw Object.assign(new Error(answer.text), { answer: answer.code });
    return answer;
  };
  return {
    hear,
    say(line, ...codes) { socket.write(`${line}\r\n`); return hear(...codes); },
    /** Дальше говорим шифром. Чужой или поддельный сервер проверку не пройдёт. */
    async hide(servername) {
      for (const name of ['data', 'error', 'close', 'timeout']) socket.removeAllListeners(name);
      const secret = tls.connect({ socket, servername });
      await new Promise((ready, wrong) => { secret.once('secureConnect', ready); secret.once('error', wrong); });
      use(secret);
    },
    close: () => socket.destroy(),
  };
}

const base64 = text => Buffer.from(text, 'utf8').toString('base64');
/** Русская тема: по кускам, чтобы ни одна строка не была длиннее положенного и ни одна буква не разрезалась. */
const encoded = text => ([...text].join('').match(/.{1,20}/gsu) ?? ['']).map(part => `=?UTF-8?B?${base64(part)}?=`).join('\r\n ');
const body = text => base64(text).replace(/.{76}/g, '$&\r\n');

function message({ user, to, subject, text, html }) {
  const border = `tazy-${randomUUID()}`,
    part = (type, content) => `--${border}\r\nContent-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${body(content)}\r\n`;
  return [
    `From: ${encoded('Тазы')} <${user}>`, `To: <${to}>`, `Subject: ${encoded(subject)}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${randomUUID()}@tazy>`, 'MIME-Version: 1.0', `Content-Type: multipart/alternative; boundary="${border}"`, '',
    `${part('text/plain', text)}${part('text/html', html)}--${border}--`,
  ].join('\r\n');
}
