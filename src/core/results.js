// results.csv для жюри: ровно две колонки, оценки те же, что на экране.
export function resultsCsv(rows) {
  const lines = [...rows].sort((a, b) => (a.id < b.id ? -1 : 1)).map(row => `${row.id},${row.risk.score}`);
  return ['transaction_id,risk_score', ...lines].join('\n') + '\n';
}
