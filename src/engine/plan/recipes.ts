/**
 * Выбор строк из режиссёрских рецептов `recipes.json` (Методика keykick v2.5, 073 Т1, 074 Т1а).
 * Чистые функции: случайность от `seed` и номера попытки `attempt`, адаптация — от `stats?.keyErrors` и `cupWeak`.
 * При `attempt === 0` и пустых ошибках всегда отдаёт канон `[0]` (`V22_RECIPES`).
 */
import type { PackLessonRecipe, RecipeSlot } from '../../content/schema/pack';
import { createRandom, randomInt } from '../random';
import type { Keymap, Layout } from '../typing/keymap';
import type { TypingStats } from '../typing/typing';
import type { CourseLesson } from './lesson';

const SALT_WARMUP = 0x5eed;
const SALT_SECOND = 0x51ed27;
const SALT_EXTRA = 0x2c9277b5;

/** Нормализует слот рецепта (`string | string[]`) в непустой список вариантов. */
export function slotVariants(slot: RecipeSlot): readonly string[] {
  return Array.isArray(slot) ? slot : [slot];
}

/** Ошибки игрока по строчным буквам раскладки из `stats.keyErrors` плюс слабые клавиши формы `weak`. */
function charWeights(layout: Layout, map: Keymap, stats?: TypingStats, weak = ''): Map<string, number> {
  const out = new Map<string, number>();
  for (const ch of weak.toLowerCase()) {
    if (ch.trim() !== '') out.set(ch, (out.get(ch) ?? 0) + 1);
  }
  if (!stats) return out;
  for (const [code, count] of Object.entries(stats.keyErrors)) {
    if (!count || count <= 0) continue;
    const ch = map.byCode.get(code)?.chars?.[layout]?.[0]?.toLowerCase();
    if (ch) out.set(ch, (out.get(ch) ?? 0) + count * 3);
  }
  return out;
}

/** Оценка строки по суммарному весу проблемных и слабых букв игрока. */
function errorScore(line: string, errChars: ReadonlyMap<string, number>): number {
  let score = 0;
  for (const ch of line) score += errChars.get(ch.toLowerCase()) ?? 0;
  return score;
}

/**
 * Выбор одного варианта из слота рецепта:
 * - `attempt === 0` и нет ошибок/слабых клавиш — всегда канон `[0]`;
 * - есть ошибки или слабые клавиши — приоритет вариантам с наибольшим покрытием + детерминированный сдвиг от `errHash`;
 * - при `attempt > 0` (переигровка) — детерминированный выбор из пула от `seed + attempt`.
 */
export function pickSlot(
  slot: RecipeSlot,
  seed: number,
  attempt: number,
  slotIndex: number,
  errChars: ReadonlyMap<string, number>,
): string {
  const variants = slotVariants(slot);
  if (variants.length <= 1) return variants[0] ?? '';
  if (attempt <= 0 && errChars.size === 0) return variants[0]!;

  let pool: readonly string[] = variants;
  let errHash = 0;
  if (errChars.size > 0) {
    for (const [ch, count] of errChars) {
      errHash = (Math.imul(errHash ^ ch.charCodeAt(0), 16777619) + count) >>> 0;
    }
    const scores = variants.map((v) => errorScore(v, errChars));
    const best = Math.max(...scores);
    const worst = Math.min(...scores);
    if (best > worst) pool = variants.filter((_, i) => scores[i] === best);
  }
  if (pool.length === 1) return pool[0]!;
  const mix = (Math.imul(seed ^ errHash ^ (attempt * 2654435761), 1664525) + slotIndex * 1013904223) >>> 0;
  const rnd = createRandom(mix);
  return pool[randomInt(rnd, pool.length)]!;
}

/** Разворачивает блок слотов с учётом паттерна (`'AABBC'`, `'ABABC'`, ...): сначала выбор дублёра в слоте, затем парность по паттерну. */
function pickBlock(
  block: readonly RecipeSlot[],
  pattern: string | undefined,
  seed: number,
  attempt: number,
  baseIndex: number,
  weights: ReadonlyMap<string, number>,
): string[] {
  const picked = block.map((slot, si) => pickSlot(slot, seed, attempt, baseIndex + si, weights));
  if (pattern === undefined) return picked;
  return Array.from(pattern, (ch) => picked[ch.charCodeAt(0) - 65] ?? picked[0] ?? '');
}

/** Разминка по рецепту урока (если рецепт есть); `null` — рецепта нет, работать по генератору. */
export function recipeWarmup(lesson: CourseLesson, seed: number, map: Keymap, stats?: TypingStats): string[][] | null {
  if (!lesson.recipe) return null;
  if (lesson.warmup <= 0) return [];
  const attempt = lesson.attempt ?? 0;
  const weights = charWeights(lesson.layout, map, stats, lesson.cupWeak);
  return lesson.recipe.warmup.map((block, bi) =>
    block.map((slot, si) => pickSlot(slot, seed ^ SALT_WARMUP, attempt, bi * 16 + si, weights)),
  );
}

/** Атаки одного тайма по рецепту урока (массив атак, каждая атака — точный массив строк без переупаковки). */
export function recipeHalf(
  lesson: CourseLesson,
  seed: number,
  map: Keymap,
  stats: TypingStats | undefined,
  second: boolean,
): string[][] | null {
  if (!lesson.recipe) return null;
  const attempt = lesson.attempt ?? 0;
  const weights = charWeights(lesson.layout, map, stats, lesson.cupWeak);
  const blocks = second ? lesson.recipe.half2 : lesson.recipe.half1;
  const pats = second ? lesson.recipe.patterns?.half2 : lesson.recipe.patterns?.half1;
  const halfSeed = second ? seed + SALT_SECOND : seed;
  return blocks.map((block, bi) => pickBlock(block, pats?.[bi], halfSeed, attempt, bi * 16, weights));
}

/** Доп. время по рецепту урока (точный массив строк атаки). */
export function recipeExtra(lesson: CourseLesson, seed: number, map: Keymap, stats?: TypingStats): string[] | null {
  if (!lesson.recipe) return null;
  const attempt = lesson.attempt ?? 0;
  const weights = charWeights(lesson.layout, map, stats, lesson.cupWeak);
  return pickBlock(lesson.recipe.extra, lesson.recipe.patterns?.extra, seed + SALT_EXTRA, attempt, 0, weights);
}

/** Авторский сценарий матча Кубка для урока-якоря (`ru.yard.cup-<N>`, Методика v2.5, 074 Т1а). */
export function cupRecipe(base: CourseLesson): PackLessonRecipe | undefined {
  return base.cupRecipe;
}
