// Вопросы сторожа перед первым дежурством: за чем следить, куда писать, сажать ли пса на стол. Каждое разрешение отдельно.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ask, askSecret, yes } from './ask.mjs';
import { explain, isAddress, postOf, sendMail } from './mail.mjs';

const SAVED = fileURLToPath(new URL('../../guard.json', import.meta.url)); // пароля в этом файле нет, и в репозиторий он не попадает
const TRIES = 3, WRONG = [534, 535]; // так почта отвечает на неверный пароль
const unquoted = path => path.replace(/^"|"$/g, ''); // Windows копирует путь в кавычках

/** Ответы с прошлого раза или новые вопросы: { watch, mail: { user, server, port } | null, numbers, dog, awake, limit } */
export async function answers({ demo, again, canSit, canStay }) {
  const old = existsSync(SAVED) && !again && JSON.parse(readFileSync(SAVED, 'utf8'));
  if (old && demo) {
    const real = Boolean(old.mail) && await yes('Слать учебные письма на ваш настоящий ящик?', false);
    return real ? old : { ...old, mail: null, numbers: true };
  }
  if (old && existsSync(old.watch)) return old;

  const watch = demo ? null : resolve(unquoted(await ask('За чем следить? Путь к файлу CSV или к папке с выписками.',
    path => (path && existsSync(unquoted(path)) ? null : 'Такого файла или папки нет.'))));
  const user = await ask('На какой ящик писать? Письма пойдут из него же, вам самим. Enter: без почты, письма покажу здесь.',
    address => (!address || isAddress(address) ? null : 'Это не похоже на адрес почты.'));
  const mail = user ? { user, ...await serverFor(user) } : null;
  const numbers = user ? await yes('Писать в письмах суммы и номера счетов? Почту могут увидеть и другие.', false) : true;
  const dog = canSit && await yes('Посадить пса на рабочий стол, прямо поверх окон?', true);
  const awake = !demo && canStay && await yes('Не давать компьютеру уснуть, пока я на посту? Экран погаснет как обычно.', true);

  const found = { watch, mail, numbers, dog, awake, limit: 70 };
  if (!demo) {
    writeFileSync(SAVED, `${JSON.stringify(found, null, 2)}\n`);
    console.log('\nЗапомнил ответы в файле guard.json. Пароля там нет.');
  }
  return found;
}

async function serverFor(user) {
  const known = postOf(user);
  if (known) return { server: known.server, port: known.port };
  const answer = await ask('Такую почту я не знаю. Адрес её сервера для отправки писем (SMTP), например smtp.pochta.kz:465',
    text => (/^[\w.-]+(:\d+)?$/.test(text) ? null : 'Нужен адрес вида smtp.pochta.kz:465.'));
  const [server, port = 465] = answer.split(':');
  return { server, port: Number(port) };
}

/** Кто отправляет письма. Пароль сразу проверяем первым письмом, а без почты показываем письма в консоли. */
export async function mailman(mail, hello) {
  if (!mail) return async ({ subject, text }) => console.log(`\n┌ ПИСЬМО: ${subject}\n${text.split('\n').map(line => `│ ${line}`).join('\n')}\n└\n`);
  const how = postOf(mail.user)?.how, given = process.env.TAZY_PASSWORD;
  for (let left = TRIES; left; left--) {
    const password = given ?? await askSecret(
      `Пароль приложения для ${mail.user}. Это не пароль от ящика.${how ? ` Где взять: ${how}.` : ''} Я его нигде не записываю.`);
    const send = letter => sendMail({ ...mail, password }, letter);
    try {
      await send(hello);
      console.log(`✉ ${hello.subject}. Письмо уже в вашем ящике.`);
      return send;
    } catch (problem) {
      console.log(`! ${explain(problem)}`);
      if (!WRONG.includes(problem.answer)) return send; // дело не в пароле: попробуем ещё раз, когда залаем
      if (given) break;
    }
  }
  console.log('С таким паролем писать не получится. Проверьте его и запустите сторожа снова.');
  process.exit(1);
}
