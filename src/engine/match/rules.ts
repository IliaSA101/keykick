/** Правила матча (ТЗ-2.23, 060-Т9б, 074-Р1, 078 Т2): пороги атаки, 4 пресета строгости, объём/дробление и перерыв. Снимаются на `start` (059 С-25). */
import type { CourseLesson } from '../plan/lesson';
import { lessonVolumeBase, volumeLayout } from '../plan/recipes';
import { hasVolumeOverride, pickVolumeFields, presetOf, volumeOf, type MatchSettings, type StrictPreset } from './section';
import { SOFT_THREE_STAR_PERMILLE, starCeiling, starCeilingForVolume, TWO_STAR_PERMILLE } from './stars';
import type { MatchRules, Outcome } from './types';

/** По умолчанию — правило сына (ТЗ-2.23): 0 ошибок — гол, 1–2 — сейв, 3 и больше — гол соперника. Перерыв — 5 с (060-Р21). */
export const DEFAULT_RULES: Readonly<MatchRules> = { goalMax: 0, concedeMin: 3, breakMs: 5000 };

/** Урок, достаточный для расчёта порогов атаки и объёма. */
export type RuleLesson = Pick<CourseLesson, 'g' | 'c' | 'rows'> & {
  id?: string | undefined;
  attacks?: readonly number[] | number | undefined;
  recipe?: CourseLesson['recipe'] | undefined;
};

const whole = (n: number | undefined, fallback: number, min: number): number =>
  n === undefined || !Number.isFinite(n) ? Math.max(min, fallback) : Math.max(min, Math.floor(n));

/** Классические пороги одной атаки `(g, c)` по её длине в строках (`1→0/3, 2→1/4, 3→1/5, 4→2/5, 5+→2/6`). */
export function classicAttackThresholds(rows: number): { g: number; c: number } {
  if (rows <= 1) return { g: 0, c: 3 };
  if (rows === 2) return { g: 1, c: 4 };
  if (rows === 3) return { g: 1, c: 5 };
  if (rows === 4) return { g: 2, c: 5 };
  return { g: 2, c: 6 };
}

/** Признак турнирного урока Кубка (`ru.yard.cup-N`): на него не накладывается нарезка обычных уроков. */
const isCupLesson = (lesson: { id?: string | undefined }): boolean => typeof lesson.id === 'string' && /\.cup-\d+$/.test(lesson.id);

/** Эффективные базовые пороги и длина одной атаки с учётом активной нарезки (для обычных уроков, не Кубка). */
function effectiveAttackBase(lesson: RuleLesson, saved?: Partial<MatchSettings>): { g: number; c: number; rows: number } {
  if (isCupLesson(lesson) || !hasVolumeOverride(saved)) {
    return { g: lesson.g, c: lesson.c, rows: lesson.rows };
  }
  const layout = volumeLayout(lessonVolumeBase(lesson), volumeOf(saved));
  if (layout.rowsPerAttack === lesson.rows) return { g: lesson.g, c: lesson.c, rows: lesson.rows };
  const thr = classicAttackThresholds(layout.rowsPerAttack);
  return { g: thr.g, c: thr.c, rows: layout.rowsPerAttack };
}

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

/** Общие для методики и ручной ступени границы 050 §5 / 074-Р1 (concedeMin ≤ 7); сохраняет поля объёма из `source`. */
function boundedSettings(
  rules: Partial<MatchRules>,
  custom: boolean,
  preset?: StrictPreset,
  source?: Partial<MatchSettings>,
): MatchSettings {
  const snap = snapshotRules(rules);
  const goalMax = Math.min(3, snap.goalMax);
  const out: MatchSettings = {
    goalMax,
    concedeMin: Math.min(7, Math.max(goalMax + 1, snap.concedeMin)),
    custom,
    ...pickVolumeFields(source),
  };
  if (preset !== undefined) out.preset = preset;
  return out;
}

/** «По методике»: пороги выбранного урока (с учётом активного дробления, если передан `current`), ручная отметка снята. Урок не мутируется. */
export function methodSettings(
  lesson: Pick<CourseLesson, 'g' | 'c'> & { id?: string | undefined; rows?: number | undefined; attacks?: readonly number[] | number | undefined; recipe?: CourseLesson['recipe'] | undefined },
  current?: Partial<MatchSettings>,
): MatchSettings {
  const base = lesson.rows !== undefined ? effectiveAttackBase({ ...lesson, rows: lesson.rows }, current) : { g: lesson.g, c: lesson.c };
  return boundedSettings({ goalMax: base.g, concedeMin: base.c }, false, undefined, current);
}

/**
 * Пороги атаки по 4 пресетам строгости (074-Р1, 078 Т2):
 * - при активном дроблении атак (для обычных уроков) базовые `g/c` пересчитываются от длины одной атаки;
 * - `classic`: `base.g / base.c` (`0/3, 1/4, 1/5, 2/5, 2/6`);
 * - `soft`: `+1` к `g` и `c` (`1/4, 2/5, 2/6, 3/6, 3/7`);
 * - `strict`: `rows <= 2 → 0/3, 3 → 1/4, 4 → 1/5, 5+ → 1/6`;
 * - `custom`: ручные `saved.goalMax / saved.concedeMin` (`custom: true`).
 * Все 3 поля объёма (`volumePreset`, `maxAttackRows`, `volumePct`) из `saved` сохраняются.
 */
export function presetRules(lesson: RuleLesson, saved?: Partial<MatchSettings>): MatchSettings {
  const preset = presetOf(saved);
  const eff = effectiveAttackBase(lesson, saved);
  if (preset === 'custom') {
    const goalMax = saved?.goalMax ?? eff.g;
    const concedeMin = saved?.concedeMin ?? eff.c;
    return boundedSettings({ goalMax, concedeMin }, true, 'custom', saved);
  }
  if (preset === 'soft') {
    return boundedSettings({ goalMax: Math.min(3, eff.g + 1), concedeMin: Math.min(7, eff.c + 1) }, false, 'soft', saved);
  }
  if (preset === 'strict') {
    const goalMax = eff.rows <= 2 ? 0 : 1;
    const concedeMin = eff.rows <= 2 ? 3 : eff.rows === 3 ? 4 : eff.rows === 4 ? 5 : 6;
    return boundedSettings({ goalMax, concedeMin }, false, 'strict', saved);
  }
  return boundedSettings({ goalMax: eff.g, concedeMin: eff.c }, false, 'classic', saved);
}

/** Снимок порогов звёзд для `StartEvent` / `FinishCtx` по строкам урока (или суммарному объёму `totalRows`) и пресету строгости. */
export function starRulesOf(
  rows: number,
  preset: StrictPreset,
  totalRows?: number,
): Pick<MatchRules, 'maxErrors' | 'twoStarPermille' | 'threeStarPermille'> {
  const maxErrors = totalRows !== undefined ? starCeilingForVolume(totalRows, preset) : starCeiling(rows, preset);
  if (preset === 'soft') return { maxErrors: null, twoStarPermille: 0, threeStarPermille: SOFT_THREE_STAR_PERMILLE };
  return { maxErrors, twoStarPermille: TWO_STAR_PERMILLE };
}

/** Ручная ступень: неуказанное поле остаётся из сохранения, границы, порядок и поля объёма сохраняются, входы не мутируются. */
export function customSettings(current: MatchSettings | undefined, patch: Partial<Pick<MatchSettings, 'goalMax' | 'concedeMin'>>): MatchSettings {
  const base = current ?? { goalMax: DEFAULT_RULES.goalMax, concedeMin: DEFAULT_RULES.concedeMin };
  return boundedSettings({ ...base, ...patch }, true, 'custom', current);
}

/** Исход атаки по числу ошибок: ≤ goalMax — гол, ≥ concedeMin — гол соперника, между — сейв. */
export function attackOutcome(errors: number, rules: Pick<MatchRules, 'goalMax' | 'concedeMin'>): Outcome {
  if (errors <= rules.goalMax) return 'goal';
  return errors >= rules.concedeMin ? 'concede' : 'save';
}
