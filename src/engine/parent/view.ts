/**
 * Страница родителя (071-Т65, кадры Э6.47–50): чистые подсказки для блоков «Поставить урок», «Время игры» и «Правило атаки».
 * Хранилища и Vue нет: курс, порядок уроков и сводка приходят снаружи.
 */
import { lessonPassed, type CourseProgress } from '../course/reconcile';
import type { ActivityMs } from '../day/section';
import { customSettings, methodSettings } from '../match/rules';
import type { MatchSettings } from '../match/section';
import { isObj } from '../save/snapshot';
import type { ParentTimeDay } from './time';

const MINUTE = 60_000;
/** Высота столбика дня на макете (`st-p-col`), px: самый полный день из показанных занимает её целиком. */
export const BAR_MAX_PX = 64;

export interface LessonChoice {
  id: string;
  no: number;
  name: string;
}

/** Курс игрока из раздела `course:*`; не той формы — `null` (блока урока нет, а не «0»). */
export function courseOf(data: unknown): CourseProgress | null {
  return isObj(data) && typeof data.current === 'string' && isObj(data.lessons) ? (data as unknown as CourseProgress) : null;
}

/** «Поставить урок» — только вперёд (018-Р31): с первого непройденного и дальше; всё, что до него, выбрать нельзя. */
export function lessonChoices(course: CourseProgress | null, order: readonly string[], names: Readonly<Record<string, string>>): LessonChoice[] {
  if (course === null) return [];
  const first = order.findIndex((id) => !lessonPassed(Object.hasOwn(course.lessons, id) ? course.lessons[id] : undefined));
  if (first < 0) return [];
  return order.slice(first).map((id, i) => ({ id, no: first + i + 1, name: names[id] ?? id }));
}

/** Целые минуты для таблицы и столбиков: меньше полминуты — 0. */
export const minutesOf = (ms: number): number => Math.round(ms / MINUTE);
export const totalMinutes = (ms: readonly number[]): number => minutesOf(ms.reduce((sum, v) => sum + v, 0));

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
