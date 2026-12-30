/**
 * Выбор строк из режиссёрских рецептов `recipes.json` (Методика keykick v2.5, 073 Т1, 074 Т1а)
 * и чистая трансформация ритма/объёма атак без потери методики (078 Т2, Момент 10).
 * Чистые функции: случайность от `seed` и номера попытки `attempt`, адаптация — от `stats?.keyErrors` и `cupWeak`.
 * При `attempt === 0`, пустых ошибках и стандартном объёме всегда отдаёт канон `[0]` (`V22_RECIPES`).
 */
import type { PackLessonRecipe, RecipeSlot } from '../../content/schema/pack';
import { createRandom, randomInt } from '../random';
import type { Keymap, Layout } from '../typing/keymap';
import type { TypingStats } from '../typing/typing';
import type { CourseLesson } from './lesson';

/** Параметры ритма и объёма обычного урока курса (структурно совпадают с `VolumeConfig` из `engine/match/section`). */
export interface LessonVolume {
  preset: 'method' | 'shortAttacks' | 'compact' | 'intensive' | 'custom';
  maxAttackRows: number | null;
  volumePct: 70 | 100 | 130 | 160;
}

declare module './lesson' {
  interface CourseLesson {
    /** Настройки ритма и объёма для обычных уроков курса (078 Т2); для матчей Кубка не задаются. */
    volume?: LessonVolume;
  }
}

/** Рассчитанная геометрия атак матча с учётом ритма и масштаба объёма. */
export interface VolumeLayout {
  /** Число атак в одном тайме. */
  attacksPerHalf: number;
  /** Номинальное (максимальное) число строк в одной атаке. */
  rowsPerAttack: number;
  /** Суммарное число строк в одном тайме. */
  rowsPerHalf: number;
  /** Суммарное число зачётных строк за два тайма матча (`rowsPerHalf * 2`). */
  totalRows: number;
  /** Длины (в строках) каждой атаки одного тайма. */
  halfShape: number[];
  /** Меняет ли настройка исходный расклад урока. */
  modified: boolean;
}

const SALT_WARMUP = 0x5eed;
const SALT_SECOND = 0x51ed27;
const SALT_EXTRA = 0x2c9277b5;

/** Потолок числа атак в одном тайме при нарезке и масштабировании (078 Т2). */
export const MAX_HALF_ATTACKS = 8;
/** Минимум атак в одном тайме для режима `shortAttacks` на 1-строчных уроках (078 Т2). */
export const MIN_SHORT_HALF_ATTACKS = 4;

/** Активна ли трансформация объёма/дробления. */
export const isVolumeActive = (volume?: LessonVolume): volume is LessonVolume =>
  volume !== undefined && (volume.preset !== 'method' || volume.maxAttackRows !== null || volume.volumePct !== 100);

/** Равномерно распределяет `total` строк по `parts` атакам (первые `total % parts` получают на 1 строку больше). */
function splitCounts(total: number, parts: number): number[] {
  const n = Math.max(1, Math.min(total, parts));
  const base = Math.floor(total / n);
  const rem = total % n;
  return Array.from({ length: n }, (_, i) => (i < rem ? base + 1 : base));
}

/** Базовые размеры одного тайма урока (с учётом паттернов `recipe.patterns`, если рецепт присутствует). */
export function lessonVolumeBase(
  lesson: Pick<CourseLesson, 'rows'> & { attacks?: readonly number[] | number | undefined; recipe?: PackLessonRecipe | undefined },
): { attacks: number; rows: number; totalHalfRows: number } {
  if (lesson.recipe && lesson.recipe.half1.length > 0) {
    const pats = lesson.recipe.patterns?.half1;
    const lengths = lesson.recipe.half1.map((block, bi) => pats?.[bi]?.length ?? block.length);
    const totalHalfRows = lengths.reduce((sum, v) => sum + v, 0);
    return {
      attacks: lengths.length,
      rows: Math.max(1, lesson.rows, ...lengths),
      totalHalfRows: Math.max(1, totalHalfRows),
    };
  }
  const attacks = Array.isArray(lesson.attacks)
    ? Math.max(1, lesson.attacks.length)
    : typeof lesson.attacks === 'number'
      ? Math.max(1, Math.floor(lesson.attacks))
      : 3;
  const rows = Math.max(1, Math.floor(lesson.rows));
  return { attacks, rows, totalHalfRows: attacks * rows };
}

/**
 * Чистый расчёт числа атак, строк на атаку и суммарного объёма матча по базовому уроку и `volume` (078 Т2):
 * - `method`: без изменений;
 * - `shortAttacks`: 100 % авторских строк (на 1-строчных — минимум 4 атаки в тайме), нарезка в 1–2 строки (≤ 8 атак в тайме);
 * - `compact` / `intensive` / `custom`: масштаб `volumePct` (`70/100/130/160 %`) + потолок `maxAttackRows` (`1..5`), не выше 8 атак в тайме.
 */
export function volumeLayout(
  base: { attacks: number; rows: number; totalHalfRows?: number },
  volume?: LessonVolume,
): VolumeLayout {
  const baseAttacks = Math.max(1, Math.floor(base.attacks));
  const baseRows = Math.max(1, Math.floor(base.rows));
  const baseHalfRows = Math.max(1, Math.floor(base.totalHalfRows ?? baseAttacks * baseRows));

  if (!isVolumeActive(volume)) {
    const halfShape = splitCounts(baseHalfRows, baseAttacks);
    const rowsPerAttack = Math.max(...halfShape, 1);
    return { attacksPerHalf: halfShape.length, rowsPerAttack, rowsPerHalf: baseHalfRows, totalRows: baseHalfRows * 2, halfShape, modified: false };
  }

  if (volume.preset === 'shortAttacks') {
    const chunk = baseRows <= 2 ? 1 : 2;
    const rowsPerHalf = baseRows <= 1 ? Math.max(MIN_SHORT_HALF_ATTACKS, baseHalfRows) : baseHalfRows;
    const attacksPerHalf = Math.min(MAX_HALF_ATTACKS, Math.max(1, Math.ceil(rowsPerHalf / chunk)));
    const halfShape = splitCounts(rowsPerHalf, attacksPerHalf);
    const rowsPerAttack = Math.max(...halfShape, 1);
    return { attacksPerHalf: halfShape.length, rowsPerAttack, rowsPerHalf, totalRows: rowsPerHalf * 2, halfShape, modified: true };
  }

  const pct = volume.volumePct;
  const rowsPerHalf =
    pct === 100
      ? baseHalfRows
      : pct < 100
        ? baseHalfRows <= 1
          ? 1
          : Math.max(2, Math.round((baseHalfRows * pct) / 100))
        : Math.max(baseHalfRows + 1, Math.round((baseHalfRows * pct) / 100));

  const cap = volume.maxAttackRows === null ? baseRows : Math.max(1, Math.min(5, Math.floor(volume.maxAttackRows)));
  const minAttacks = Math.min(baseAttacks, rowsPerHalf);
  const needed = Math.ceil(rowsPerHalf / cap);
  const attacksPerHalf = Math.min(MAX_HALF_ATTACKS, Math.max(1, minAttacks, needed));
  const halfShape = splitCounts(rowsPerHalf, attacksPerHalf);
  const rowsPerAttack = Math.max(...halfShape, 1);
  const modified = halfShape.length !== baseAttacks || rowsPerHalf !== baseHalfRows || rowsPerAttack !== baseRows;
  return { attacksPerHalf: halfShape.length, rowsPerAttack, rowsPerHalf, totalRows: rowsPerHalf * 2, halfShape, modified };
}

/**
 * Переупаковка уже развёрнутых строк тайма (строго ПОСЛЕ `pickBlock` / генератора) по `volume`:
 * при `rowsPerHalf === baseRows.length` сохраняет 100 % авторских строк в исходном порядке;
 * при сжатии (`70 %`) отбирает строки равномерно, включая первую и решающую последнюю;
 * при расширении (`130/160 %` или 1-строчный `shortAttacks`) сохраняет 100 % исходных строк и добирает хвост из `extraPool`.
 */
export function reshapeHalfRows(
  rawAttacks: readonly (readonly string[])[],
  lessonRows: number,
  volume?: LessonVolume,
  extraPool?: readonly string[],
): string[][] {
  if (!isVolumeActive(volume)) return rawAttacks.map((rows) => [...rows]);
  const flatRows = rawAttacks.flat();
  if (flatRows.length === 0) return [];
  const baseRows = Math.max(1, lessonRows, ...rawAttacks.map((r) => r.length));
  const layout = volumeLayout({ attacks: rawAttacks.length, rows: baseRows, totalHalfRows: flatRows.length }, volume);
  let scaled: string[];
  if (layout.rowsPerHalf === flatRows.length) {
    scaled = flatRows;
  } else if (layout.rowsPerHalf < flatRows.length) {
    if (layout.rowsPerHalf === 1) {
      scaled = [flatRows[0]!];
    } else {
      scaled = Array.from({ length: layout.rowsPerHalf }, (_, i) => {
        const idx = Math.round((i * (flatRows.length - 1)) / (layout.rowsPerHalf - 1));
        return flatRows[idx]!;
      });
    }
  } else {
    const pool = extraPool && extraPool.length > 0 ? extraPool : flatRows;
    const need = layout.rowsPerHalf - flatRows.length;
    const extra = Array.from({ length: need }, (_, i) => pool[i % pool.length]!);
    scaled = [...flatRows, ...extra];
  }
  const out: string[][] = [];
  let cursor = 0;
  for (const len of layout.halfShape) {
    out.push(scaled.slice(cursor, cursor + len));
    cursor += len;
  }
  return out;
}

/** Приводит длину одной атаки доп. времени к потолку строк атаки текущего `volumeLayout`. */
export function reshapeExtraRows(
  rawRows: readonly string[],
  lesson: Pick<CourseLesson, 'rows' | 'volume'> & { attacks?: readonly number[] | number | undefined; recipe?: PackLessonRecipe | undefined },
): string[] {
  if (!isVolumeActive(lesson.volume)) return [...rawRows];
  const layout = volumeLayout(lessonVolumeBase(lesson), lesson.volume);
  const cap = Math.max(1, layout.rowsPerAttack);
  return rawRows.length <= cap ? [...rawRows] : rawRows.slice(0, cap);
}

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

/** Атаки одного тайма по рецепту урока (после развёртки `pickBlock` — при активном `lesson.volume` применяется масштаб/дробление). */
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
  const raw = blocks.map((block, bi) => pickBlock(block, pats?.[bi], halfSeed, attempt, bi * 16, weights));
  if (!isVolumeActive(lesson.volume)) return raw;
  const baseRowsCount = raw.reduce((sum, rows) => sum + rows.length, 0);
  const baseRows = Math.max(1, lesson.rows, ...raw.map((r) => r.length));
  const layout = volumeLayout({ attacks: raw.length, rows: baseRows, totalHalfRows: baseRowsCount }, lesson.volume);
  const extraPool = layout.rowsPerHalf > baseRowsCount
    ? blocks.flatMap((block, bi) => pickBlock(block, pats?.[bi], halfSeed, attempt + 1, bi * 16, weights))
    : undefined;
  return reshapeHalfRows(raw, lesson.rows, lesson.volume, extraPool);
}

/** Доп. время по рецепту урока (после развёртки `pickBlock` — при активном `lesson.volume` ограничивается длиной атаки). */
export function recipeExtra(lesson: CourseLesson, seed: number, map: Keymap, stats?: TypingStats): string[] | null {
  if (!lesson.recipe) return null;
  const attempt = lesson.attempt ?? 0;
  const weights = charWeights(lesson.layout, map, stats, lesson.cupWeak);
  const raw = pickBlock(lesson.recipe.extra, lesson.recipe.patterns?.extra, seed + SALT_EXTRA, attempt, 0, weights);
  return reshapeExtraRows(raw, lesson);
}

/** Авторский сценарий матча Кубка для урока-якоря (`ru.yard.cup-<N>`, Методика v2.5, 074 Т1а). */
export function cupRecipe(base: CourseLesson): PackLessonRecipe | undefined {
  return base.cupRecipe;
}
