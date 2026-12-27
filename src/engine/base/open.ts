/**
 * Открытие игр на интерес (ТЗ-7.10, 7.12, 10.1; 074 Момент 21; 076-Р1 Момент 1): чистые функции, день и состояние игрока приходят снаружи.
 * Все открытые по вехам игры на интерес доступны сразу (без ежедневного «после матча» и без суточного лимита) на рекорд за 0 монет.
 */
import cfg from '../../content/base.json';
import type { Learn } from '../learn/section';
import { FUN_IDS, lastIsRecord, type Base, type FunRecord, type LastScore } from './section';
export { FUN_IDS };

export type FunId = 'keepy' | 'mini' | 'free' | 'memo' | 'keeper';

export interface OpenRule {
  kind: 'base' | 'lesson' | 'cup';
  after: number;
}

export interface FunGame {
  id: FunId;
  open: OpenRule;
  better: 'high' | 'low';
}

export const FUN_GAMES = cfg.games as FunGame[];

export interface BaseCtx {
  /** Календарный день `ГГГГ-ММ-ДД`. */
  day: string;
  /** Номер текущего (не пройденного) урока Двора, 1…32; 33 — Двор пройден. */
  cur: number;
  /** База открыта по замку (`systemOpen('base', …)`, ТЗ-1.9). */
  open: boolean;
  /** Матчей сыграно сегодня (сохраняется в контексте; ежедневного замка у игр на интерес нет, 076-Р1 Момент 1). */
  matchesToday: number;
  /** Сыгран первый матч Кубка (Штрафной, ТЗ-7.12). */
  cupPlayed: boolean;
}

/** Почему игра закрыта: `later` — веха не достигнута (или База закрыта). */
export type Wait = 'later';

export interface FunView {
  id: FunId;
  open: boolean;
  /** Веха достигнута, игру ещё не открывали — метка «новая». */
  newMark: boolean;
  /** Рекорд; `null` — не было. */
  record: FunRecord | null;
  /** Последний счёт игры; `null` — не играли. */
  last: LastScore | null;
  /** Последняя игра — рекорд (Э4.08). */
  lastRecord: boolean;
  /** Сыграна сегодня (метка «сегодня сыграна»): `played` относится к `base.day`. */
  played: boolean;
  wait: Wait | null;
}

export interface BaseView {
  fun: FunView[];
}

/** Достигнута ли веха игры (без замка Базы). */
export function milestone(g: FunGame, ctx: BaseCtx): boolean {
  if (g.open.kind === 'base') return true;
  const passed = ctx.cur > g.open.after;
  return g.open.kind === 'cup' ? passed && ctx.cupPlayed : passed;
}

export function baseView(base: Base, _learn: Learn, ctx: BaseCtx): BaseView {
  const fun = FUN_GAMES.map((g): FunView => {
    const reached = ctx.open && milestone(g, ctx);
    const wait: Wait | null = reached ? null : 'later';
    return { id: g.id, open: wait === null, newMark: reached && !base.seen.includes(g.id), record: base.records[g.id] ?? null, last: base.lastN[g.id] ?? null, lastRecord: lastIsRecord(base, g.id), played: base.day === ctx.day && base.played.includes(g.id), wait };
  });
  return { fun };
}
