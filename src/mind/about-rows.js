// Ответы, для которых переводы надо отобрать: по дню, городу, сумме, схеме, ночные, через банкомат, на кошельки.
import { moneyIn } from '../core/cases.js';
import { total } from '../core/ledger.js';
import { nameOf } from '../core/signs/index.js';
import { day, money, number, transfers } from '../core/words.js';
import { aboutCoins, aboutWallet } from '../crypto/words.js';
import { HOT, button, byRisk, capital, cards, cases, chosen, conditions, dayOf, groupBy, pickRows, risky } from './cards.js';

const CITY = 'Город сам по себе ничего не доказывает: из-за него одного я не лаю.';

/** «Покажи операции в Москве»: город назвали, а в файле его нет. Название узнаём по списку или по большой букве, а «по регионам» это не город. */
const CITIES = /(?<!\p{L})(?:астан|алмат|шымкент|актоб|караганд|тараз|павлодар|усть|семе[йяею]|атырау|костана|кызылорд|уральск|петропавл|актау|темиртау|туркестан|кокшетау|талдыкорган|экибастуз|москв|ташкент|бишкек)/;
const NAMED = /(?<!\p{L})(?:[Вв]о?|[Ии]з|[Пп]о) (?:город\p{L}* )?(?!Казахстан|Росси|Excel)\p{Lu}\p{Ll}{2,}/u;

export const ABOUT_ROWS = {
  biggest(world) {
    const { result, asked } = world, words = conditions(asked), list = pickRows(result.rows, asked).sort((a, b) => b.amount - a.amount),
      [first] = list;
    if (!first) return { say: `${capital(words)}: таких переводов нет.`, chips: ['Самый крупный перевод'] };
    const mood = first.risk.score < HOT ? 'Он спокойный' : risky(first) ? 'Он опасный' : 'К нему есть вопросы';
    return {
      say: words
        ? `${capital(words)}: ${transfers(list.length)} на ${money(total(list))}. Самый крупный ${money(first.amount)}, ${day(first.time)}.`
        : `Самый крупный перевод: ${money(first.amount)}, ${day(first.time)}. ${mood}, риск ${first.risk.score}.`,
      more: [`${first.risk.reasons[0].text}.`], subject: { type: 'row', id: first.id }, items: cards('row', list),
      chips: ['Почему такой риск?', 'Покажи опасные переводы'],
    };
  },

  night(world) {
    const asked = { ...world.asked, night: true }, chips = ['Что такое ночная серия?', 'Покажи опасные переводы'];
    return {
      ...chosen({ ...world, asked }, chips),
      more: ['Сама по себе ночь не опасна. Плохо, когда со счёта за час уходит несколько переводов разным людям.'],
    };
  },

  cash({ result: { rows }, asked }) {
    if (!rows.some(row => row.channel)) return {
      say: 'В этом файле не записано, как отправили деньги, поэтому банкоматы я не вижу.', chips: ['Где сейчас деньги?'],
    };
    const only = { ...asked, channel: null }, words = conditions(only), start = words && `${capital(words)}: `;
    const list = pickRows(rows, only).filter(row => row.channel === 'atm').sort(byRisk), bad = list.filter(risky);
    if (!list.length) return { say: `${start}переводов через банкомат нет.`.replace(/^./, first => first.toUpperCase()), chips: ['Где сейчас деньги?'] };
    return {
      say: `${capital([words, 'через банкомат'].filter(Boolean).join(', '))}: ${transfers(list.length)} на ${money(total(list))}.`
        + (bad.length ? ` Из них в подозрительных делах ${money(total(bad))}.` : ''),
      more: ['Наличные уже не отследить. Поэтому мошенники спешат к банкомату, а мы должны успеть раньше.'],
      items: cards('row', list), chips: ['Сколько времени осталось?', 'Покажи опасные переводы'],
    };
  },

  kinds({ result: { cases: found }, asked: { kind } }) {
    if (kind) {
      const list = found.filter(item => item.kind === kind), name = nameOf(kind);
      return {
        say: `${name}: ${list.length ? `в файле ${cases(list.length)}` : 'таких дел в файле нет'}.`, items: cards('case', list),
        chips: [`Что такое ${name.toLowerCase()}?`, 'Какие схемы нашлись?'],
      };
    }
    if (!found.length) return { say: 'Подозрительных схем в файле нет.', chips: ['Самый крупный перевод'] };
    const list = groupBy(found, item => item.kind).map(({ key, rows }) => `${nameOf(key).toLowerCase()} – ${rows.length}`);
    return {
      say: `Вот что нашлось: ${list.join(', ')}.`, items: cards('case', found, 3),
      chips: ['Что такое цепочка?', 'Что такое сборщик?', 'Что такое ромб?'],
    };
  },

  city(world) {
    if (world.asked.city) return chosen(world, ['Покажи опасные переводы', 'В каком городе больше опасных?']);
    if (!world.result.rows.some(row => row.city)) return { say: 'В этом файле не записаны города.', chips: ['Самый опасный день'] };
    if (NAMED.test(world.text) || CITIES.test(world.text.toLowerCase())) {
      const list = [...new Set(world.result.rows.map(row => row.city))].filter(Boolean).sort();
      return { say: 'Такого города в файле нет.', more: [`Есть ${list.join(', ')}.`], chips: ['В каком городе больше опасных?'] };
    }
    const [first, ...rest] = groupBy(world.result.rows.filter(risky), row => row.city);
    if (!first) return { say: 'Опасных переводов нет ни в одном городе.', chips: ['Что нашлось в файле?'] };
    const others = rest.map(({ key, rows }) => `${key} ${rows.length}`).join(', ');
    return {
      say: `Больше всего опасных переводов даёт ${first.key}: ${number(first.rows.length)}.`, more: [others && `Дальше идут ${others}.`, CITY],
      items: cards('row', first.rows.sort(byRisk)), chips: ['Самый опасный день', 'Покажи опасные переводы'],
    };
  },

  date(world) {
    if (world.asked.period) return chosen(world, ['Самый опасный день', 'Покажи опасные переводы']);
    const [worst] = groupBy(world.result.rows.filter(risky), dayOf);
    if (!worst) return { say: 'Опасных дней нет: подозрительных переводов я не нашёл.', chips: ['Что нашлось в файле?'] };
    return {
      say: `Опаснее всего было ${day(worst.key)}. Опасных переводов ${number(worst.rows.length)}, под вопросом ${money(moneyIn(worst.rows))}.`,
      items: cards('row', worst.rows.sort(byRisk)), chips: ['В каком городе больше опасных?', 'С чего начать?'],
    };
  },

  wallets({ crypto, result: { rows } }) {
    const chips = ['Что такое криптокошелёк?', 'Где сейчас деньги?'];
    if (!crypto?.wallets) {
      return {
        say: 'В банковской выписке кошельков не видно. Добавьте второй файл, с криптовалютой, и я покажу, куда деньги ушли из банка.',
        more: ['Сравниваю суммы и время: почти столько же и сразу после перевода.'],
        buttons: [button('Добавить файл', 'coins'), button('Взять пример', 'coinsExample')], chips,
      };
    }
    const hot = crypto.wallets.filter(wallet => wallet.cases.length), list = hot.length ? hot : crypto.wallets;
    return {
      say: aboutCoins(crypto, rows).found,
      items: list.map(wallet => ({ type: 'wallet', id: wallet.id, title: aboutWallet(wallet).title, note: aboutWallet(wallet).story, score: null })),
      chips,
    };
  },
};
