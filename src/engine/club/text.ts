/** Общая нормализация текста клуба: ввод ребёнка и сравнение названий команд. Чистые функции. */

/** Схлопнуть пробелы, убрать краевые и подрезать до границы поля. */
export function cleanText(s: string, max: number): string {
  return s.replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Сравнение без регистра, лишних пробелов и различия «ё»/«е» (юникод — чтобы в движке не было кириллических литералов). */
export function foldText(s: string): string {
  return s.toLowerCase().replaceAll('\u0451', '\u0435').replace(/\s+/g, ' ').trim();
}
