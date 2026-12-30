/**
 * Страница родителя (071-Т65, кадры Э6.47–50): чистые подсказки для блоков «Поставить урок», «Время игры» и «Правило атаки».
 * Хранилища и Vue нет: курс, порядок уроков и сводка приходят снаружи.
 */
import type { CourseProgress } from '../course/reconcile';
import type { ActivityMs } from '../day/section';
import { customSettings, methodSettings, presetRules, type RuleLesson } from '../match/rules';
import {
  ATTACK_ROW_MAX,
  ATTACK_ROW_MIN,
  presetOf,
  VOLUME_PCTS,
  volumeOf,
  volumePresetOf,
  type MatchSettings,
  type StrictPreset,
  type VolumePct,
  type VolumePreset,
} from '../match/section';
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

/** «По методике»: пороги выбранного урока (с сохранением полей объёма); уже стоят — `null` (холостое нажатие ничего не пишет). */
export function methodStep(current: MatchSettings, lesson: (Partial<RuleLesson> & { g: number; c: number }) | undefined): MatchSettings | null {
  if (lesson === undefined) return null;
  const next = methodSettings(lesson, current);
  return next.goalMax === current.goalMax && next.concedeMin === current.concedeMin && !current.custom && presetOf(current) === 'classic'
    ? null
    : next;
}

/**
 * Переключение пресета строгости (074-Р1, 074-Р7, 078 Т2):
 * `classic`/`soft`/`strict` ставят `preset` и `custom: false` по порогам текущего урока (с учётом активной нарезки атак);
 * `custom` переводит текущие пороги в `custom: true, preset: 'custom'`. Все поля объёма сохраняются; холостой клик → `null`.
 */
export function presetStep(
  current: MatchSettings,
  preset: StrictPreset,
  lesson: RuleLesson | undefined,
): MatchSettings | null {
  const curPreset = presetOf(current);
  const base: RuleLesson = lesson ?? { g: 0, c: 3, rows: 1 };
  const next =
    preset === 'custom'
      ? customSettings(presetRules(base, current), {})
      : presetRules(base, { ...current, preset, custom: false });
  if (curPreset === preset && next.goalMax === current.goalMax && next.concedeMin === current.concedeMin && next.custom === current.custom) {
    return null;
  }
  return next;
}

const sameMatchSettings = (a: MatchSettings, b: MatchSettings): boolean =>
  a.goalMax === b.goalMax &&
  a.concedeMin === b.concedeMin &&
  a.custom === b.custom &&
  a.preset === b.preset &&
  a.volumePreset === b.volumePreset &&
  a.maxAttackRows === b.maxAttackRows &&
  a.volumePct === b.volumePct;

const clampAttackRows = (n: number): number => Math.max(ATTACK_ROW_MIN, Math.min(ATTACK_ROW_MAX, Math.floor(n)));

/** Применяет новые поля объёма, сохраняя пресет строгости (для не-`custom` пересчитывает `goalMax / concedeMin` под новую длину атаки). */
function applyVolume(current: MatchSettings, patch: Pick<MatchSettings, 'volumePreset' | 'maxAttackRows' | 'volumePct'>, lesson?: RuleLesson): MatchSettings {
  const merged: MatchSettings = {
    goalMax: current.goalMax,
    concedeMin: current.concedeMin,
    custom: current.custom,
    ...(current.preset === undefined ? {} : { preset: current.preset }),
  };
  if (patch.volumePreset !== undefined) merged.volumePreset = patch.volumePreset;
  if (patch.maxAttackRows !== undefined) merged.maxAttackRows = patch.maxAttackRows;
  if (patch.volumePct !== undefined) merged.volumePct = patch.volumePct;
  if (presetOf(current) === 'custom' || lesson === undefined) return merged;
  return presetRules(lesson, merged);
}

/**
 * Переключение пресета ритма и объёма атак (`method | shortAttacks | compact | intensive | custom`, 078 Т2).
 * Сохраняет пресет строгости; при переходе в `custom` наследует текущие эффективные `maxAttackRows` и `volumePct`.
 * Холостое нажатие на уже активный пресет → `null`.
 */
export function volumePresetStep(
  current: MatchSettings,
  volumePreset: VolumePreset,
  lesson?: RuleLesson,
): MatchSettings | null {
  const curPreset = volumePresetOf(current);
  const curVol = volumeOf(current);
  let patch: Pick<MatchSettings, 'volumePreset' | 'maxAttackRows' | 'volumePct'>;
  if (volumePreset === 'custom') {
    const inheritedRows = curVol.maxAttackRows ?? clampAttackRows(lesson?.rows ?? 3);
    patch = { volumePreset: 'custom', maxAttackRows: inheritedRows, volumePct: curVol.volumePct };
  } else if (volumePreset === 'method') {
    patch = {};
  } else {
    patch = { volumePreset };
  }
  const next = applyVolume(current, patch, lesson);
  if (curPreset === volumePreset && sameMatchSettings(current, next)) return null;
  if (volumePreset === 'method' && curPreset === 'method' && current.maxAttackRows == null && (current.volumePct ?? 100) === 100) return null;
  return next;
}

/** Текущее значение счётчика «Строк в одной атаке» (1..5) для отображения и шага `− / +`. */
export const currentAttackRows = (current: MatchSettings, lesson?: Pick<RuleLesson, 'rows'>): number =>
  volumeOf(current).maxAttackRows ?? clampAttackRows(lesson?.rows ?? 3);

/** Можно ли шагнуть счётчиком «Строк в одной атаке» (`1..5`). */
export function canStepAttackRows(current: MatchSettings, delta: 1 | -1, lesson?: Pick<RuleLesson, 'rows'>): boolean {
  const cur = currentAttackRows(current, lesson);
  const next = cur + delta;
  return next >= ATTACK_ROW_MIN && next <= ATTACK_ROW_MAX;
}

/** Шаг счётчика «Строк в одной атаке» (`1..5`): переводит объём в `custom`, сохраняя строгость и `volumePct`. */
export function stepAttackRows(current: MatchSettings, delta: 1 | -1, lesson?: RuleLesson): MatchSettings | null {
  if (!canStepAttackRows(current, delta, lesson)) return null;
  const nextRows = clampAttackRows(currentAttackRows(current, lesson) + delta);
  const next = applyVolume(current, { volumePreset: 'custom', maxAttackRows: nextRows, volumePct: volumeOf(current).volumePct }, lesson);
  return sameMatchSettings(current, next) ? null : next;
}

/** Можно ли шагнуть счётчиком «Общий объём» по ступеням `70 / 100 / 130 / 160 %`. */
export function canStepVolumePct(current: MatchSettings, delta: 1 | -1): boolean {
  const idx = VOLUME_PCTS.indexOf(volumeOf(current).volumePct);
  const next = idx + delta;
  return idx >= 0 && next >= 0 && next < VOLUME_PCTS.length;
}

/** Шаг счётчика «Общий объём» (`70 / 100 / 130 / 160 %`): переводит объём в `custom`, сохраняя строгость и `maxAttackRows`. */
export function stepVolumePct(current: MatchSettings, delta: 1 | -1, lesson?: RuleLesson): MatchSettings | null {
  if (!canStepVolumePct(current, delta)) return null;
  const curVol = volumeOf(current);
  const idx = VOLUME_PCTS.indexOf(curVol.volumePct);
  const nextPct: VolumePct = VOLUME_PCTS[idx + delta]!;
  const maxRows = curVol.maxAttackRows;
  const next = applyVolume(
    current,
    { volumePreset: 'custom', ...(maxRows === undefined ? {} : { maxAttackRows: maxRows }), volumePct: nextPct },
    lesson,
  );
  return sameMatchSettings(current, next) ? null : next;
}
