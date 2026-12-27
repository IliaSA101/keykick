/**
 * Отпечаток строки — FNV-1a, беззнаковое 32 бита. Один на всех: семя Кубка из id игрока (068-Р4, `seedOf`) и id реплики тренера
 * в `seen.firsts` (071-Р7, `coachLineId`). Менять нельзя: от значения зависят чужие матчи Кубка и закрытые реплики в сохранениях.
 * Чистая функция: часов и случайности нет.
 */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
