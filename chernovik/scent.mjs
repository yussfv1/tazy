// «Запах»: доля чужих денег. Деньги, чей приход мы не видели, считаем НЕИЗВЕСТНЫМИ, а не грязными.
export function scent(all, seed) {
  const bal = {}, dirty = {}, f = {};
  for (const x of all) {
    const b = bal[x.s] || 0, d = dirty[x.s] || 0, take = Math.min(b, x.a);
    const moved = seed.has(x.id) ? x.a : (b > 0 ? take * d / b : 0);
    if (b > 0) { dirty[x.s] = Math.max(0, d - take * d / b); bal[x.s] = b - take; }
    bal[x.r] = (bal[x.r] || 0) + x.a; dirty[x.r] = (dirty[x.r] || 0) + moved; f[x.id] = moved / x.a;
  }
  return { f, bal, dirty };
}
