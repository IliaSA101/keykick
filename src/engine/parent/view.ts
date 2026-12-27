/**
 * Страница родителя (071-Т65, кадры Э6.47–50): чистые подсказки для блоков «Поставить урок», «Время игры» и «Правило атаки».
 * Хранилища и Vue нет: курс, порядок уроков и сводка приходят снаружи.
 */
import type { CourseProgress } from '../course/reconcile';
import type { ActivityMs } from '../day/section';
import { customSettings, methodSettings, presetRules } from '../match/rules';
import { presetOf, type MatchSettings, type StrictPreset } from '../match/section';
import { isObj } from '../save/snapshot';
import type { ParentTimeDay } from './time';

const MINUTE = 60_000;
/** Высота столбика дня на макете (`st-p-col`), px: самый полный день из показанных занимает её целиком. */
export const BAR_MAX_PX = 64;

export interface LessonChoice {
  id: string;
  no: number;
  name: string;
  current: boolean;
}

/** Курс игрока из раздела `course:*`; не той формы — `null` (блока урока нет, а не «0»). */
export function courseOf(data: unknown): CourseProgress | null {
  return isObj(data) && typeof data.current === 'string' && isObj(data.lessons) ? (data as unknown as CourseProgress) : null;
}

/** «Поставить урок» — все уроки курса вперёд и назад (Момент 11, 08.12); текущий помечен `current: true`. */
export function lessonChoices(course: CourseProgress | null, order: readonly string[], names: Readonly<Record<string, string>>): LessonChoice[] {
  if (course === null) return [];
  return order.map((id, i) => ({ id, no: i + 1, name: names[id] ?? id, current: id === course.current }));
}

/** Целые минуты для таблицы и столбиков: меньше полминуты — 0. */
export const minutesOf = (ms: number): number => Math.round(ms / MINUTE);
export const totalMinutes = (ms: readonly number[]): number => minutesOf(ms.reduce((sum, v) => sum + v, 0));
/** Ненулевая активность короче 1 минуты: отображается как `< 1 мин` вместо `0 мин` (Момент 11). */
export const isSubMinute = (ms: number): boolean => ms > 0 && ms < MINUTE;
export const isTotalSubMinute = (ms: readonly number[]): boolean => isSubMinute(ms.reduce((sum, v) => sum + v, 0));

/** Высоты сегментов столбика в порядке макета снизу вверх: печать, «Школа», учебное, развлечения; масштаб — по самому полному дню. */
export function barSegments(days: readonly ParentTimeDay[], max = BAR_MAX_PX): { ms: ActivityMs; px: number[] }[] {
  const peak = Math.max(1, ...days.map((d) => d.totalMs));
  return days.map((d) => ({ ms: d.ms, px: d.ms.map((v) => Math.round((v / peak) * max)) }));
}

/** Шаг ручного порога: `custom:true`, границы и порядок — как у раздела `match` (`customSettings`). */
export function stepRule(current: MatchSettings, field: 'goalMax' | 'concedeMin', delta: 1 | -1): MatchSettings {
  return customSettings(current, { [field]: current[field] + delta });
}

/** Можно ли шагнуть: вне границ 050 §5 кнопка не нажимается, холостой шаг не пишет раздел. */
export function canStep(current: MatchSettings, field: 'goalMax' | 'concedeMin', delta: 1 | -1): boolean {
  const next = stepRule(current, field, delta);
  return next[field] === current[field] + delta && (next.goalMax !== current.goalMax || next.concedeMin !== current.concedeMin);
}

/** «По методике»: пороги выбранного урока; уже стоят — `null` (холостое нажатие ничего не пишет). */
export function methodStep(current: MatchSettings, lesson: { g: number; c: number } | undefined): MatchSettings | null {
  if (lesson === undefined) return null;
  const next = methodSettings(lesson);
  return next.goalMax === current.goalMax && next.concedeMin === current.concedeMin && !current.custom ? null : next;
}

/**
 * Переключение пресета строгости (074-Р1, 074-Р7, Момент 24 ч. 3):
 * `classic`/`soft`/`strict` ставят `preset` и `custom: false` по порогам текущего урока (или `0/3`, `rows: 1` без урока);
 * `custom` переводит текущие пороги в `custom: true, preset: 'custom'`. Холостое нажатие на уже активный пресет → `null`.
 */
export function presetStep(
  current: MatchSettings,
  preset: StrictPreset,
  lesson: { g: number; c: number; rows: number } | undefined,
): MatchSettings | null {
  const curPreset = presetOf(current);
  const base = lesson ?? { g: 0, c: 3, rows: 1 };
  const next =
    preset === 'custom'
      ? customSettings(presetRules(base, current), {})
      : presetRules(base, { ...current, preset, custom: false });
  if (curPreset === preset && next.goalMax === current.goalMax && next.concedeMin === current.concedeMin && next.custom === current.custom) {
    return null;
  }
  return next;
}
