/**
 * Чистая интерполяция счётчиков М2 (итог победы: 0 → монеты, 0 → болельщики за ~850 мс с ease-out).
 * Без Vue, DOM и часов: вызывается из `ResultCard.vue` в `requestAnimationFrame` и проверяется юнит-тестами напрямую.
 */
import { plural, type PluralForms } from '../../i18n/plural';

/** Длительность досчёта чисел М2, мс. */
export const COUNT_UP_MS = 850;

/** Задержка начала досчёта М2 (совпадает с проявлением строки `.purse`), мс. */
export const COUNT_UP_DELAY_MS = 1030;

/** Кубическое замедление к концу (`ease-out`): 0 → 0, 1 → 1, плавный добег к финальному числу. */
export function easeOutCubic(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - (1 - u) ** 3;
}

/** Промежуточное целое значение счётчика от 0 до `target` на моменте `elapsedMs` из `durationMs`. */
export function countUpValue(target: number, elapsedMs: number, durationMs = COUNT_UP_MS): number {
  const end = Math.max(0, Math.round(target));
  if (end === 0 || durationMs <= 0 || elapsedMs >= durationMs) return end;
  if (elapsedMs <= 0) return 0;
  return Math.round(end * easeOutCubic(elapsedMs / durationMs));
}

/** Извлекает целевое неотрицательное число из готовой строки вида `27 монет` или `+552 болельщиков`. */
export function parseCount(text: string): number {
  const m = text.match(/\d+/);
  return m ? Number(m[0]) : 0;
}

/** Подставляет текущее целое число в строку итога с верным склонением существительного. */
export function formatCounted(text: string, value: number, forms: PluralForms): string {
  const prefix = text.startsWith('+') ? '+' : '';
  return `${prefix}${value} ${plural(value, forms)}`;
}
