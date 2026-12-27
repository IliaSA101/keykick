/**
 * Курс: разминка урока (спека 016, design §3) — два удара по 2–3 строки на `warmup` знаков.
 * Чистые функции без Vue и DOM: случайность — от зерна. Строки атак тайма — в `attack.ts`.
 */
import { HOME_KEYS, lettersOf, unique } from './lessonModel';
import { weakKeysOf } from './lessonPlan';
import { recipeWarmup } from './recipes';
import { createRandom, randomInt, shuffle } from '../random';
import type { Keymap } from '../typing/keymap';
import type { TypingStats } from '../typing/typing';
import type { CourseLesson, Dictionary } from './lesson';

/** Букв фокуса в разминке — не больше. */
const WARMUP_MAX_KEYS = 12;
/** Минимум коротких слов для 2-го удара разминки закрепления. */
const MIN_WARMUP_WORDS = 4;
/** Соль зерна: разминка не повторяет текст тайма. */
const SALT_WARMUP = 0x5eed;

/** Перемешанные круги букв: каждая буква появится, прежде чем какая-то повторится. */
function letterStream(rnd: () => number, letters: readonly string[], count: number): string[] {
  const out: string[] = [];
  while (out.length < count) {
    const round = shuffle(rnd, letters);
    if (round.length > 1 && round[0] === out.at(-1)) round.push(round.shift() ?? '');
    out.push(...round);
  }
  return out.slice(0, count);
}

/** Удар разминки: буквы, пары (с «осью» — буквой, которая есть в каждой паре) или короткие слова (Момент 26). */
interface Kick {
  kind: 'letters' | 'pairs' | 'words';
  letters: string[];
  pivot?: string;
  words?: string[];
}

/** Подкормка редких клавиш правого мизинца (Quote/Semicolon) в разминках уроков 22–26 (Момент 26). */
function rareBoostKeys(l: CourseLesson, map: Keymap): string[] {
  if (l.n < 22 || l.n > 26) return [];
  const out: string[] = [];
  for (const row of map.rows) {
    for (const k of row) {
      if (k.code !== 'Quote' && k.code !== 'Semicolon') continue;
      const ch = k.chars?.[l.layout]?.[0];
      if (ch && l.keys.includes(ch)) out.push(ch);
    }
  }
  return out.reverse();
}
function warmupWords(l: CourseLesson, d: Dictionary, priority: readonly string[]): string[] {
  if (l.noWords) return [];
  const fit = d.words.filter((w) => w.length >= 2 && w.length <= 5 && [...w].every((ch) => l.keys.includes(ch)));
  if (fit.length < MIN_WARMUP_WORDS) return [];
  const hot = fit.filter((w) => priority.some((ch) => w.includes(ch)));
  return hot.length >= MIN_WARMUP_WORDS ? hot : fit;
}

/**
 * План ударов (016-Р12 + Момент 26):
 * - уроки с новыми буквами (`newKeys !== ''`): удар новых букв и пары (или «э» + «эж жэ»);
 * - уроки закрепления (`newKeys === ''`): 1-й удар — пары со слабыми клавишами/фокусом (с подкормкой «э» на 22–26),
 *   2-й удар — короткие настоящие слова вместо одиночных букв (если слов хватает, иначе пары).
 */
function warmupKicks(l: CourseLesson, d: Dictionary, map: Keymap, stats?: TypingStats): Kick[] {
  const fresh = unique(l.newKeys);
  const pairs = l.ladder.some((m) => m !== 'letters');
  if (fresh.length === 0 && pairs) {
    const weak = weakKeysOf(l, map, stats, 6);
    const rare = rareBoostKeys(l, map);
    const raw = unique([...weak, ...rare, ...l.focus].join(''));
    const base = (raw.length >= 2 ? raw : unique([...raw, ...lettersOf(l)].join(''))).slice(0, WARMUP_MAX_KEYS);
    const words = warmupWords(l, d, base);
    const first: Kick = { kind: 'pairs', letters: base };
    const second: Kick = words.length >= MIN_WARMUP_WORDS ? { kind: 'words', letters: base, words } : { kind: 'pairs', letters: base };
    return [first, second];
  }
  const base = fresh.length > 0 ? fresh : l.focus ? unique(l.focus).slice(0, WARMUP_MAX_KEYS) : lettersOf(l).slice(0, HOME_KEYS);
  if (base.length === 1) {
    const ch = base[0] ?? '';
    const mates = unique(l.focus).filter((c) => c !== ch);
    const others = mates.length > 0 ? mates : lettersOf(l).filter((c) => c !== ch).slice(0, 2);
    if (others.length === 0) return [{ kind: 'letters', letters: [ch] }, { kind: 'letters', letters: [ch] }];
    return [{ kind: 'letters', letters: [ch] }, pairs ? { kind: 'pairs', letters: others, pivot: ch } : { kind: 'letters', letters: [ch, ...others] }];
  }
  if (pairs) return [{ kind: 'letters', letters: base }, { kind: 'pairs', letters: base }];
  const half = Math.ceil(base.length / 2);
  return [{ kind: 'letters', letters: base.slice(0, half) }, { kind: 'letters', letters: base.slice(half) }];
}

/** Строки удара ровно на `budget` знаков (пробелы считаются), каждая не длиннее `cap`; зерно `seed` даёт тот же текст. */
function fillKick(kick: Kick, seed: number, budget: number, cap: number): string[] {
  const rnd = createRandom(seed);
  if (kick.kind === 'words' && kick.words && kick.words.length > 0) {
    const pool = kick.words;
    const rows: string[] = [];
    let left = budget;
    let bag: string[] = [];
    const nextWord = (maxLen: number, prev: string | undefined): string | null => {
      if (bag.length === 0) bag = shuffle(rnd, pool);
      const idx = bag.findIndex((w) => w.length <= maxLen && w !== prev);
      if (idx >= 0) return bag.splice(idx, 1)[0] ?? null;
      const fit = pool.filter((w) => w.length <= maxLen && w !== prev);
      return fit.length > 0 ? fit[randomInt(rnd, fit.length)]! : pool.find((w) => w.length <= maxLen) ?? null;
    };
    while (left > 0) {
      const tokens: string[] = [];
      let length = 0;
      while (left > 0) {
        const gap = tokens.length > 0 ? 1 : 0;
        const room = Math.min(left - gap, gap > 0 ? cap - length - 1 : cap);
        if (room < 1) break;
        let t = nextWord(room, tokens.at(-1));
        if (t === null) {
          // Хвостик в 1 знак добиваем буквой из фокуса, чтобы сумма знаков осталась ровно `budget`.
          const ch = kick.letters[randomInt(rnd, kick.letters.length)] ?? kick.letters[0] ?? '';
          t = room >= 2 ? ch + (kick.letters.find((c) => c !== ch) ?? ch) : ch;
        }
        if (gap > 0 && length + 1 + t.length > cap) break;
        tokens.push(t);
        length += gap + t.length;
        left -= gap + t.length;
      }
      rows.push(tokens.join(' '));
    }
    return rows;
  }
  const isPairs = kick.kind === 'pairs';
  // С осью поток — «соседи» по кругу, пара собирается с осью в случайном порядке.
  const stream = letterStream(rnd, kick.letters, budget * 2);
  const rows: string[] = [];
  let left = budget;
  let at = 0;
  while (left > 0) {
    const tokens: string[] = [];
    let length = 0;
    while (left > 0) {
      const gap = tokens.length > 0 ? 1 : 0;
      if (left - gap < 1) break;
      const size = isPairs && left - gap >= 2 ? 2 : 1;
      let t: string;
      if (kick.pivot !== undefined && size === 2) t = rnd() < 0.5 ? kick.pivot + (stream[at] ?? '') : (stream[at] ?? '') + kick.pivot;
      else if (kick.pivot !== undefined) t = kick.pivot;
      else t = stream.slice(at, at + size).join('');
      // Та же пара дважды подряд не идёт — повтор переворачивается («вл лв вл»).
      if (size === 2 && t === tokens.at(-1)) t = [...t].reverse().join('');
      if (gap > 0 && length + 1 + t.length > cap) break;
      tokens.push(t);
      at += kick.pivot !== undefined ? 1 : size;
      length += gap + t.length;
      left -= gap + t.length;
    }
    rows.push(tokens.join(' '));
  }
  return rows;
}

/**
 * Удар в 2–3 строки (016-Р12): ширина строки подбирается так, чтобы знаки легли ровно в 2 строки (иначе в 3), а
 * последняя строка вышла самой длинной — без хвоста из одной буквы. Не легло — null.
 */
function fitKick(kick: Kick, seed: number, budget: number, rowWidth: number): string[] | null {
  for (const n of [2, 3]) {
    let best: string[] | null = null;
    for (let cap = Math.max(1, Math.ceil(budget / n)); cap <= rowWidth; cap++) {
      const rows = fillKick(kick, seed, budget, cap);
      if (rows.length <= n && (best === null || (rows.at(-1)?.length ?? 0) > (best.at(-1)?.length ?? 0))) best = rows;
    }
    if (best) return best;
  }
  return null;
}

/**
 * Разминка: ровно `warmup` знаков строками не длиннее `rowWidth`, два удара по 2–3 строки (урок 1 тоже).
 * Состав ударов — `warmupKicks` (умная разминка со словарём `d` и слабыми клавишами `stats`, Момент 26).
 */
export function makeCourseWarmup(l: CourseLesson, d: Dictionary, map: Keymap, seed: number, stats?: TypingStats): string[][] {
  if (l.warmup <= 0) return [];
  const fromRecipe = recipeWarmup(l, seed, map, stats);
  if (fromRecipe !== null) return fromRecipe;
  const rnd = createRandom(seed ^ SALT_WARMUP);
  const kicks = warmupKicks(l, d, map, stats);
  const seeds = kicks.map(() => randomInt(rnd, 0x7fffffff));
  const first = Math.ceil(l.warmup / 2);
  for (const shift of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
    const budgets = [first + shift, l.warmup - first - shift];
    const blocks = kicks.map((kick, k) => (budgets[k]! > 0 ? fitKick(kick, seeds[k]!, budgets[k]!, l.rowWidth) : []));
    if (blocks.every((b) => b !== null)) return blocks;
  }
  // Не легло и так (узкая строка или очень длинная разминка): ровные удары по ширине строки, строк — сколько выйдет.
  return kicks.map((kick, k) => fillKick(kick, seeds[k]!, k === 0 ? first : l.warmup - first, l.rowWidth));
}
