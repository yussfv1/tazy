// Общее для выдуманного города и для схем в нём.
export const CITIES = ['Актобе', 'Алматы', 'Астана', 'Шымкент', 'Караганда', 'Атырау', 'Уральск'];
export const START = Date.UTC(2025, 2, 1);

export const round = (amount, step) => Math.max(500, Math.round(amount / step) * step);
export const repeat = (count, action) => { for (let i = 0; i < count; i++) action(i); };
