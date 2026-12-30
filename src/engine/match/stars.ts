/**
 * Звёзды урока и точность итога (ТЗ-4.1, 2.6, 2.18; 017 §3; 074-Р1 Момент 24 ч. 2). Звёзды — только печатью: гол пенальти
 * ни победу, ни «всухую» не делает. Точность в тысячных — одна функция для звёзд и для строки итога (ТЗ-2.18).
 */
import cfg from '../../content/match.json';
import type { TypingStats } from '../typing/typing';
import type { StrictPreset } from './section';
import type { MatchResult } from './types';

export type Stars = 0 | 1 | 2 | 3;

/** Порог точности для ★★ в тысячных в режимах `classic` / `strict` / `custom` (97,0 %). */
export const TWO_STAR_PERMILLE = 970;
/** Порог точности для ★★★ в мягком режиме `soft` (97,5 %). */
export const SOFT_THREE_STAR_PERMILLE = 975;

/** Точность в тысячных (вниз: 96,9 % не превращается в 97 %); до первого нажатия — 1000. */
export function permille(stats: Pick<TypingStats, 'correct' | 'errors'>): number {
  const total = stats.correct + stats.errors;
  return total === 0 ? 1000 : Math.floor((stats.correct * 1000) / total);
}

/**
 * Потолок ошибок за весь зачётный матч для ★★★ по числу строк атаки и пресету строгости (074-Р1, Момент 24 ч. 2):
 * - `classic` / `custom`: `1 → 2, 2 → 3, 3 → 4, 4 → 5, 5+ → 6`;
 * - `strict`: `1–2 → 1, 3+ → 2`;
 * - `soft`: `null` (вместо потолка ошибок — точность ≥ 97,5 %).
 */
export function starCeiling(rows: number, preset: StrictPreset = 'classic'): number | null {
  if (preset === 'soft') return null;
  if (preset === 'strict') return rows <= 2 ? 1 : 2;
  if (rows <= 1) return 2;
  if (rows === 2) return 3;
  if (rows === 3) return 4;
  if (rows === 4) return 5;
  return 6;
}

/** Эквивалент строк одной атаки по суммарному объёму двух таймов матча (`totalRows / 6`, не меньше 1; 078 Т2). */
export const volumeStarRows = (totalRows: number): number => Math.max(1, Math.round(totalRows / 6));

/** Потолок ошибок на ★★★ по суммарному числу зачётных строк матча (`totalRows`) и пресету строгости. */
export const starCeilingForVolume = (totalRows: number, preset: StrictPreset = 'classic'): number | null =>
  starCeiling(volumeStarRows(totalRows), preset);

/** Помощь урока при матче: без неё, «с запасом» или «с тренером» (ТЗ-2.9). */
export type Assist = 'none' | 'reserve' | 'coach';

export interface StarOpts {
  assist?: Assist;
  /** Урок идёт смягчённой копией (после прохода предыдущего с помощью, 017-Р8): не выше ★★. */
  softened?: boolean;
  /** Матч чемпионата звёзд не даёт (ТЗ-4.1). */
  championship?: boolean;
  /** Порог ★★★ в долях (для `soft` — 0.975 или прежних вызовов без `maxErrors`); по умолчанию — `match.json`. */
  threeStar?: number;
  /** Потолок ошибок на ★★★ (`starCeiling(rows, preset)`): число — строгий потолок, `null` — по точности `threeStar` (975‰ в `soft`). */
  maxErrors?: number | null;
  /** Порог точности для ★★ в тысячных (`970` в `classic/strict/custom`, `0` в `soft`). */
  twoStarPermille?: number;
}

/** Потолок звёзд при помощи: «с запасом» и смягчение — ★★, «с тренером» — ★ (ТЗ-2.9). */
export function starCap(assist: Assist, softened = false): Stars {
  const caps = [assist === 'coach' ? cfg.help.coachCap : 3, assist === 'reserve' ? cfg.help.reserveCap : 3, softened ? cfg.help.softenCap : 3];
  return Math.min(...caps) as Stars;
}

/**
 * Звёзды матча (v2.5):
 * - ★ — победа печатью (`score.me > score.opp`);
 * - ★★ — сухая победа (`score.opp === 0`) и точность `≥ twoStarPermille` (`970` в `classic/strict/custom`, `0` в `soft`);
 * - ★★★ — сухая победа и `play.errors <= maxErrors` (либо `permille(play) >= 975` при `soft` / `maxErrors === null`).
 * Потолок помощи сверху; победа только с пенальти (1:1 + гол = 2:1) — пройден, звёзд 0.
 */
export function starsOf(result: Pick<MatchResult, 'score' | 'play'>, opts: StarOpts = {}): Stars {
  if (opts.championship) return 0;
  const { score, play } = result;
  if (score.me <= score.opp) return 0;
  const acc = permille(play);
  let raw: Stars;
  if (score.opp > 0) {
    raw = 1;
  } else if (opts.twoStarPermille !== undefined && acc < opts.twoStarPermille) {
    raw = 1;
  } else if (typeof opts.maxErrors === 'number') {
    raw = play.errors <= opts.maxErrors ? 3 : 2;
  } else {
    const threshold = Math.round((opts.threeStar ?? (opts.maxErrors === null ? SOFT_THREE_STAR_PERMILLE / 1000 : cfg.threeStar)) * 1000);
    raw = acc < threshold ? 2 : 3;
  }
  return Math.min(raw, starCap(opts.assist ?? 'none', opts.softened)) as Stars;
}

/** Новые звёзды сверх лучшего результата урока (ТЗ-4.1); лучшее не убывает. */
export const newStars = (stars: Stars, best: number): number => Math.max(0, stars - best);
