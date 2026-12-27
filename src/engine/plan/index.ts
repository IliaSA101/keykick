/**
 * План урока по методике 011 на данных пакета (060-Т9а, 060-Р4): `planLesson` — контракт Т9а → Т9б.
 * Чистая функция: зерно и статистика ошибок приходят снаружи, результат при том же зерне — тот же бит в бит
 * (голден `tests/golden/plan/ru.yard.json`). Строки делают `warmup.ts` и `attack.ts`.
 */
import type { Keymap } from '../typing/keymap';
import type { TypingStats } from '../typing/typing';
import { makeCourseHalf, makeExtraAttack, wrapRows } from './attack';
import type { CourseLesson, Dictionary } from './lesson';
import { recipeExtra, recipeHalf } from './recipes';
import { makeCourseWarmup } from './warmup';

/** Фаза матча, к которой относится атака: разминка, тайм 1, тайм 2, доп. время. */
export type Phase = 'warmup' | 'half1' | 'half2' | 'extra';

/**
 * Одна атака плана: что напечатать подряд. `rows` — строки на экране (перенос по `rowWidth` урока); у удара разминки
 * строки — сам удар. Знаки строк набираются без перерыва между строками одной атаки.
 */
export interface Attack {
  phase: Phase;
  /** Номер в фазе, с 0: удар разминки или атака тайма. */
  index: number;
  rows: string[];
}

function halfAttacks(lesson: CourseLesson, dict: Dictionary, keymap: Keymap, seed: number, stats: TypingStats | undefined, second: boolean): Attack[] {
  const phase: Phase = second ? 'half2' : 'half1';
  const fromRecipe = recipeHalf(lesson, seed, keymap, stats, second);
  if (fromRecipe !== null) return fromRecipe.map((rows, index): Attack => ({ phase, index, rows }));
  return makeCourseHalf(lesson, dict, keymap, seed, stats, second).map((line, index): Attack => ({
    phase,
    index,
    rows: wrapRows(line, lesson.rowWidth),
  }));
}

function extraAttack(lesson: CourseLesson, dict: Dictionary, keymap: Keymap, seed: number, stats?: TypingStats): Attack {
  const fromRecipe = recipeExtra(lesson, seed, keymap, stats);
  const rows = fromRecipe !== null ? fromRecipe : wrapRows(makeExtraAttack(lesson, dict, keymap, seed, stats), lesson.rowWidth);
  return { phase: 'extra', index: 0, rows };
}

/**
 * Весь план урока в порядке матча: удары разминки, атаки тайма 1, атаки тайма 2 (в последней — ловушка смены,
 * если урок с `trap`), доп. атака. `keymap` — карта клавиатуры сборки (раскладка урока — `lesson.layout`);
 * `stats` — ошибки игрока по клавишам: буквы с ошибками встречаются чаще, у уроков с `focusWeak` — в фокусе.
 */
export function planLesson(lesson: CourseLesson, dict: Dictionary, keymap: Keymap, seed: number, stats?: TypingStats): Attack[] {
  const warmup = makeCourseWarmup(lesson, dict, keymap, seed, stats).map((rows, index): Attack => ({ phase: 'warmup', index, rows }));
  return [
    ...warmup,
    ...halfAttacks(lesson, dict, keymap, seed, stats, false),
    ...halfAttacks(lesson, dict, keymap, seed, stats, true),
    extraAttack(lesson, dict, keymap, seed, stats),
  ];
}

/**
 * Пересборка 2-го тайма и доп. времени на перерыве (`HalfTwoEvent`, 073 Т1) от `seed` и свежих ошибок
 * разминки + 1-го тайма. Чистая функция без внешних источников — сохраняет 100 % детерминизм `replay.ts`.
 */
export function planSecondHalf(lesson: CourseLesson, dict: Dictionary, keymap: Keymap, seed: number, stats?: TypingStats): Attack[] {
  return [...halfAttacks(lesson, dict, keymap, seed, stats, true), extraAttack(lesson, dict, keymap, seed, stats)];
}
