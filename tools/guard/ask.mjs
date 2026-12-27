// Вопросы человеку в консоли. Пароль при вводе не виден и нигде не сохраняется.
import { createInterface } from 'node:readline';

const { stdin, stdout } = process;

/** Обычный вопрос. ready(ответ) возвращает, что не так, и тогда спрашиваем снова. */
export async function ask(question, check = () => null) {
  for (;;) {
    const line = createInterface({ input: stdin, output: stdout });
    const answer = (await new Promise(ready => { line.question(`${question}\n> `, ready); line.once('close', () => ready('')); })).trim();
    line.close();
    const wrong = await check(answer);
    if (!wrong) return answer;
    console.log(`${wrong}\n`);
    if (!stdin.isTTY) process.exit(1); // отвечает не человек, переспрашивать некого
  }
}

export const yes = async (question, usual) => {
  const answer = await ask(`${question} (${usual ? 'Enter: да, н: нет' : 'д: да, Enter: нет'})`);
  return answer ? /^[дy]/i.test(answer) : usual;
};

/** Пароль: вместо букв на экране звёздочки. */
export function askSecret(question) {
  if (!stdin.isTTY) return ask(question);
  stdout.write(`${question}\n> `);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise(ready => {
    let secret = '';
    const hear = keys => {
      for (const key of keys) {
        if (key === '\u0003') { stdout.write('\n'); process.exit(); } // Ctrl+C
        if (key === '\r' || key === '\n') {
          stdin.off('data', hear); stdin.setRawMode(false); stdin.pause(); stdout.write('\n');
          return ready(secret.replace(/\s/g, '')); // Gmail показывает пароль с пробелами, а ждёт без них
        }
        if (key === '\b' || key === '\u007f') {
          if (secret) stdout.write('\b \b');
          secret = secret.slice(0, -1);
        } else if (key >= ' ') { secret += key; stdout.write('*'); }
      }
    };
    stdin.on('data', hear);
  });
}
