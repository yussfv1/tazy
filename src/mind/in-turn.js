// Одно и то же разными словами, по кругу: живой собеседник не повторяется. turn: сколько раз пёс уже отвечал.
export const inTurn = (list, turn = 0) => list[turn % list.length];
