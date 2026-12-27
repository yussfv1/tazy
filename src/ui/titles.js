// Разделы приложения: как называются и в каком порядке стоят. rare: на телефоне лежат в меню «Ещё».
export const PARTS = [
  { id: 'cases', title: 'Дела', count: ({ cases }) => cases.length },
  { id: 'accounts', title: 'Счета', count: ({ accounts }) => accounts.size },
  { id: 'rows', title: 'Переводы', count: ({ rows }) => rows.length },
  { id: 'dog', title: 'Дежурство', apart: true },
  { id: 'check', title: 'Точность', rare: true },
  { id: 'rules', title: 'Как считает', icon: 'help', rare: true },
];

export const titleOf = tab => PARTS.find(({ id }) => id === tab).title;
