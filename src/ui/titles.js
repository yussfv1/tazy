// Разделы приложения: как называются и в каком порядке стоят. rare: на телефоне лежат в меню «Ещё».
// count: сколько в разделе всего. Раздел с count без файла не показываем: в нём пусто.
export const PARTS = [
  { id: 'cases', title: 'Дела', count: ({ cases }) => cases.length },
  { id: 'danger', title: 'Опасные', count: ({ summary }) => summary.suspicious },
  { id: 'accounts', title: 'Счета', count: ({ accounts }) => accounts.size, rare: true },
  { id: 'rows', title: 'Переводы', count: ({ rows }) => rows.length, rare: true },
  { id: 'dog', title: 'Дежурство', apart: true },
  { id: 'check', title: 'Точность', rare: true },
  { id: 'trick', title: 'Обмани пса', rare: true },
  { id: 'rules', title: 'Как считает', icon: 'help', rare: true },
];

export const titleOf = tab => PARTS.find(({ id }) => id === tab).title;
/** Эти разделы открываются только с файлом. Без него на их месте первый экран. */
export const needsFile = tab => Boolean(PARTS.find(({ id }) => id === tab).count);
