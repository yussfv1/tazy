// Про какие суммы спросили: «больше 500 тысяч», «от 100 до 200 тысяч», «ровно по 49900».
const HALF = { полмиллиона: 0.5, полтора: 1.5, полторы: 1.5, полутора: 1.5 };
export const MORE = /^(больше|свыше|выше|дороже|крупнее|более|от|минимум)$/;
export const LESS = /^(меньше|дешевле|менее|ниже|до|максимум)$/;
const WHOLE = /^(от|до|минимум|максимум)$/; // «от 5000» берёт и ровно 5000, а «больше 5000» нет
export const UNIT = /^(миллион|млн|лям|тыс|к$)/;

const scaleOf = unit => (/^(миллион|млн|лям)/.test(unit) ? 1e6 : /^(тыс|к$)/.test(unit) ? 1000 : 1);

/** Одна сумма: «500 тысяч», «полмиллиона», «49900 тенге». null, если это не деньги: «больше 5 переводов». */
function sumAt(words, i) {
  const own = /^(миллион|млн|лям)/.test(words[i] ?? ''), start = own ? 1 : Number((words[i] ?? '').replace(',', '.')) || HALF[words[i]];
  const unit = own ? words[i] : words[i] === 'полмиллиона' ? 'млн' : words[words[i + 1] === 'до' ? i + 3 : i + 1] ?? ''; // «от 100 до 200 тысяч»
  const sum = start * scaleOf(unit);
  return sum >= 1000 || (sum > 0 && /^(тенге|тг)$/.test(unit)) ? sum : null;
}

/** «больше 500 тысяч» → min: 500000. «не больше миллиона» → max. «ровно по 49900» → и min, и max. */
export function sumsOf(words) {
  const from = words.indexOf('между'), [low, and, high, unit = ''] = words.slice(from + 1); // «между 100 и 200 тысяч»
  const found = { min: 0, max: Infinity, over: false, under: false };
  if (from >= 0 && and === 'и' && Number(low) && Number(high)) {
    const times = scaleOf(unit), max = Number(high) * times;
    if (max >= 1000) return { ...found, min: Number(low) * (low * 1 < 1000 ? times : 1), max };
  }
  words.forEach((word, i) => {
    const more = MORE.test(word), at = /^(по|на|в)$/.test(words[i + 1] ?? '') ? i + 2 : i + 1;
    if (/^(ровно|точно)$/.test(word) || (word === 'по' && /^(тенге|тг)$/.test(words[i + 2] ?? ''))) {
      const sum = sumAt(words, at);
      if (sum) Object.assign(found, { min: sum, max: sum });
    }
    const sum = more || LESS.test(word) ? sumAt(words, i + 1) : null, not = words[i - 1] === 'не';
    if (!sum) return;
    if (more !== not) Object.assign(found, { min: sum, over: !not && !WHOLE.test(word) }); // «не больше» это «до»
    else Object.assign(found, { max: sum, under: !not && !WHOLE.test(word) });
  });
  return found;
}
