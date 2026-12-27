/**
 * Разбор строки на текст и серии звёзд: «★ 24 из 30 — ещё 6 ★» → текст, звезда ×1, текст, звезда ×1.
 * Нужен, чтобы звёзды внутри фраз тоже рисовала единая объёмная `StarIcon`, а не плоский символ (Момент 15).
 */
export type StarPart = { kind: 'text'; text: string } | { kind: 'star'; n: number };

export function starParts(text: string): StarPart[] {
  return text
    .split(/(★+)/)
    .filter((p) => p !== '')
    .map((p): StarPart => (p.startsWith('★') ? { kind: 'star', n: p.length } : { kind: 'text', text: p }));
}