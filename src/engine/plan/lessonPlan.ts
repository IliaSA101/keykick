/**
 * Общее для генератора: атака (ступень и длина строки), границы ловушки смены, веса букв.
 * План тайма v1 (attackPlan, HALF_LINES, LINE_RANGES) убран в 016-Т6: тайм v2 строит engine/course/attack.ts.
 */
import { findChar, type Keymap } from '../typing/keymap';
import { lettersOf, type Lesson, type Material } from './lessonModel';
import type { TypingStats } from '../typing/typing';

/** Строка атаки: ступень материала и длина строки в знаках. */
export interface LineSpec {
  material: Material;
  min: number;
  max: number;
  /** Ловушка смены: «в в в … л л л», какая буква первая — по зерну (решающая уроков 1–2). */
  trap?: [string, string];
}

// Вес буквы: основа, прибавка новым клавишам урока, прибавка за каждую ошибку (с потолком).
const BASE_WEIGHT = 1;
const FOCUS_WEIGHT = 2;
/** Доля веса букв фокуса в уроке — не меньше этой (новые буквы не тонут среди 30 знакомых). */
const FOCUS_SHARE = 0.4;
const ERROR_WEIGHT = 1;
const ERROR_CAP = 3;
/** Ловушка смены: первая буква занимает от 40 до 60 % строки. */
export const TRAP_FROM = 0.4;
export const TRAP_TO = 0.6;

/** Вес каждой буквы урока с учётом прошлых ошибок ребёнка. Знаков («.») в весах нет (спека 009). */
export function letterWeights(lesson: Pick<Lesson, 'keys' | 'layout' | 'focus'>, map: Keymap, stats?: TypingStats): Map<string, number> {
  const weights = new Map<string, number>();
  for (const ch of lettersOf(lesson)) {
    const code = findChar(map, lesson.layout, ch)?.key.code;
    const errors = code ? (stats?.keyErrors[code] ?? 0) : 0;
    const w = BASE_WEIGHT + (lesson.focus.includes(ch) ? FOCUS_WEIGHT : 0) + ERROR_WEIGHT * Math.min(ERROR_CAP, errors);
    weights.set(ch, w);
  }
  // Фокус — не меньше FOCUS_SHARE всего веса: среди 30 букв нижнего ряда прибавка +2 тонула,
  // и новая «я» встречалась в тайме 3 раза. В маленьких уроках доля и так больше — без изменений.
  const focus = [...weights].filter(([ch]) => lesson.focus.includes(ch));
  const inFocus = focus.reduce((sum, [, w]) => sum + w, 0);
  const total = [...weights.values()].reduce((sum, w) => sum + w, 0);
  if (inFocus > 0 && inFocus < FOCUS_SHARE * total) {
    const scale = (FOCUS_SHARE * (total - inFocus)) / ((1 - FOCUS_SHARE) * inFocus);
    for (const [ch, w] of focus) weights.set(ch, w * scale);
  }
  return weights;
}

/** До `limit` самых ошибочных клавиш игрока из букв урока (с ошибками > 0), худшая первой. */
export function weakKeysOf(lesson: Pick<Lesson, 'keys' | 'layout'>, map: Keymap, stats: TypingStats | undefined, limit: number): string[] {
  if (limit <= 0 || !stats) return [];
  const errors = (ch: string): number => {
    const code = findChar(map, lesson.layout, ch)?.key.code;
    return code ? (stats.keyErrors[code] ?? 0) : 0;
  };
  return lettersOf(lesson)
    .filter((ch) => errors(ch) > 0)
    .sort((a, b) => errors(b) - errors(a))
    .slice(0, limit);
}
