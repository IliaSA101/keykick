/** Правила матча (ТЗ-2.23, 060-Т9б, 074-Р1): пороги атаки, 4 пресета строгости и перерыв. Снимаются на `start` (059 С-25). */
import type { CourseLesson } from '../plan/lesson';
import { presetOf, type MatchSettings, type StrictPreset } from './section';
import { SOFT_THREE_STAR_PERMILLE, starCeiling, TWO_STAR_PERMILLE } from './stars';
import type { MatchRules, Outcome } from './types';

/** По умолчанию — правило сына (ТЗ-2.23): 0 ошибок — гол, 1–2 — сейв, 3 и больше — гол соперника. Перерыв — 5 с (060-Р21). */
export const DEFAULT_RULES: Readonly<MatchRules> = { goalMax: 0, concedeMin: 3, breakMs: 5000 };

const whole = (n: number | undefined, fallback: number, min: number): number =>
  n === undefined || !Number.isFinite(n) ? Math.max(min, fallback) : Math.max(min, Math.floor(n));

/**
 * Правила на старт: недостающие поля — по умолчанию, дробное и отрицательное — к целому не ниже 0, а порог гола
 * соперника — всегда выше порога гола (иначе сейва между ними нет и «≤ g» спорит с «≥ c»).
 * Снимки порогов звёзд (`maxErrors`, `twoStarPermille`, `threeStarPermille`) переносятся как есть для детерминизма `replay`.
 */
export function snapshotRules(rules: Partial<MatchRules>): Readonly<MatchRules> {
  const goalMax = whole(rules.goalMax, DEFAULT_RULES.goalMax, 0);
  const out: MatchRules = {
    goalMax,
    concedeMin: whole(rules.concedeMin, DEFAULT_RULES.concedeMin, goalMax + 1),
    breakMs: whole(rules.breakMs, DEFAULT_RULES.breakMs, 0),
  };
  if (rules.maxErrors !== undefined) out.maxErrors = rules.maxErrors === null ? null : whole(rules.maxErrors, 0, 0);
  if (rules.twoStarPermille !== undefined) out.twoStarPermille = whole(rules.twoStarPermille, 0, 0);
  if (rules.threeStarPermille !== undefined) out.threeStarPermille = whole(rules.threeStarPermille, 0, 0);
  return out;
}

/** Старт из раздела игрока: раздела нет — прежний 0/3; служебный `custom` в правила матча не попадает. */
export const attackRules = (saved?: Partial<MatchSettings>): Readonly<MatchRules> => snapshotRules(saved ?? {});

/** Общие для методики и ручной ступени границы 050 §5 / 074-Р1 (concedeMin ≤ 7); нормализация — через `snapshotRules`. */
function boundedSettings(rules: Partial<MatchRules>, custom: boolean, preset?: StrictPreset): MatchSettings {
  const snap = snapshotRules(rules);
  const goalMax = Math.min(3, snap.goalMax);
  const out: MatchSettings = { goalMax, concedeMin: Math.min(7, Math.max(goalMax + 1, snap.concedeMin)), custom };
  if (preset !== undefined) out.preset = preset;
  return out;
}

/** «По методике»: пороги выбранного урока, ручная отметка снята. Урок не мутируется. */
export const methodSettings = (lesson: Pick<CourseLesson, 'g' | 'c'>): MatchSettings => boundedSettings({ goalMax: lesson.g, concedeMin: lesson.c }, false);

/**
 * Пороги атаки по 4 пресетам строгости (074-Р1, Момент 24 ч. 1 и 3):
 * - `classic`: `lesson.g / lesson.c` (`0/3, 1/4, 1/5, 2/5, 2/6`);
 * - `soft`: `+1` к `g` и `c` (`1/4, 2/5, 2/6, 3/6, 3/7`);
 * - `strict`: `rows <= 2 → 0/3, 3 → 1/4, 4 → 1/5, 5+ → 1/6`;
 * - `custom`: ручные `saved.goalMax / saved.concedeMin` (`custom: true`).
 */
export function presetRules(lesson: Pick<CourseLesson, 'g' | 'c' | 'rows'>, saved?: Partial<MatchSettings>): MatchSettings {
  const preset = presetOf(saved);
  if (preset === 'custom') {
    const goalMax = saved?.goalMax ?? lesson.g;
    const concedeMin = saved?.concedeMin ?? lesson.c;
    return boundedSettings({ goalMax, concedeMin }, true, 'custom');
  }
  if (preset === 'soft') {
    return boundedSettings({ goalMax: Math.min(3, lesson.g + 1), concedeMin: Math.min(7, lesson.c + 1) }, false, 'soft');
  }
  if (preset === 'strict') {
    const goalMax = lesson.rows <= 2 ? 0 : 1;
    const concedeMin = lesson.rows <= 2 ? 3 : lesson.rows === 3 ? 4 : lesson.rows === 4 ? 5 : 6;
    return boundedSettings({ goalMax, concedeMin }, false, 'strict');
  }
  return boundedSettings({ goalMax: lesson.g, concedeMin: lesson.c }, false, 'classic');
}

/** Снимок порогов звёзд для `StartEvent` / `FinishCtx` по строкам урока и пресету строгости. */
export function starRulesOf(rows: number, preset: StrictPreset): Pick<MatchRules, 'maxErrors' | 'twoStarPermille' | 'threeStarPermille'> {
  const maxErrors = starCeiling(rows, preset);
  if (preset === 'soft') return { maxErrors: null, twoStarPermille: 0, threeStarPermille: SOFT_THREE_STAR_PERMILLE };
  return { maxErrors, twoStarPermille: TWO_STAR_PERMILLE };
}

/** Ручная ступень: неуказанное поле остаётся из сохранения, границы и порядок восстанавливаются, входы не мутируются. */
export function customSettings(current: MatchSettings | undefined, patch: Partial<Pick<MatchSettings, 'goalMax' | 'concedeMin'>>): MatchSettings {
  const base = current ?? { goalMax: DEFAULT_RULES.goalMax, concedeMin: DEFAULT_RULES.concedeMin };
  return boundedSettings({ ...base, ...patch }, true, 'custom');
}

/** Исход атаки по числу ошибок: ≤ goalMax — гол, ≥ concedeMin — гол соперника, между — сейв. */
export function attackOutcome(errors: number, rules: Pick<MatchRules, 'goalMax' | 'concedeMin'>): Outcome {
  if (errors <= rules.goalMax) return 'goal';
  return errors >= rules.concedeMin ? 'concede' : 'save';
}
