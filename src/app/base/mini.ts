/**
 * Мини-футбол на экране (067 Т21, Момент 19 Вариант А, кадры Э4.21–25, 42, 43): связь движка `engine/base/games/mini` с кадром —
 * клавиша события (буква или Пробел), сила игрока по рангу клавиши, старт матча, события шага, заморозка часов на гол, итог и рекорд.
 */
import cfg from '../../content/base.json';
import { TACTIC_IDS, atGoal, beginMini, foeStepLimit, holdLimit, openTactics, scoreMini, startMini, type MiniState, won } from '../../engine/base/games/mini';
import { lastNumbered } from '../../engine/school/order';
import { schoolDef, type School } from '../../engine/school/section';
import { fingerOf, rank, type FormState } from '../../engine/form/rank';
import { formDef } from '../../engine/form/section';
import { isLetter } from '../../engine/typing/keymap';
import { mmss } from '../learn/view';
import { dataOf, finishGame, pressedChar, type FunEnd } from './play';
import { baseOf } from './run';

type Sections = Parameters<typeof baseOf>[0];
type Save = (patch: Record<string, unknown>) => { ok: boolean };

/** Сколько длится показ гола, мс: часы матча в это время стоят (067-Р52). */
export const GOAL_PAUSE_MS = 900;

/** Клавиша матча: буква выученной клавиши (пас/перехват) или Пробел (удар); служебная и повтор — `null`. */
export const miniChar = (e: Parameters<typeof pressedChar>[0]): string | null => pressedChar(e, (ch) => isLetter(ch) || ch === ' ');

/** Ранг клавиши каждой буквы (0…4) по форме пальцев (`ctx.ranks` движка; ТЗ-7.13). */
export function miniRanks(sections: Sections, letters: readonly string[]): Record<string, number> {
  const form = dataOf<FormState>(sections, formDef);
  return Object.fromEntries(letters.map((ch) => [ch, rank(form, fingerOf(ch) ?? '')]));
}

/** Тактики, открытые ребёнку (067-Р22): по пройденным турам «Школы» (повторы не считаются). */
export const tacticsOf = (sections: Sections): string[] => openTactics(lastNumbered(dataOf<School>(sections, schoolDef)));

/** Клавиша на экране выбора тактики: стрелки и цифры 1…4. */
export function tacticKey(open: readonly string[], current: string, key: string): string | null {
  const i = open.indexOf(current);
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0;
  const next = step !== 0 ? open[Math.min(open.length - 1, Math.max(0, i + step))] : /^[1-9]$/.test(key) ? TACTIC_IDS[Number(key) - 1] : undefined;
  return next !== undefined && next !== current && open.includes(next) ? next : null;
}

/** Старт матча: серия побед ставится на кон (`lastN.mini = 0`, лимит дня не тратится). */
export function startMatch(sections: Sections, save: Save): number {
  const begun = beginMini({ base: baseOf(sections) });
  save({ base: begun.save.base });
  return begun.streak;
}

/** Время матча: «1:30» и «0:52» (осталось на момент `t`). */
export const matchLength = (): string => mmss(cfg.mini.matchMs);
export const matchLeft = (s: MiniState, t: number): string => mmss(Math.max(0, cfg.mini.matchMs - (t - s.startedAt)) + 999);

/** Событие шага для подсказки и анимации на поле. */
export type MiniEvent = 'goal' | 'foeGoal' | 'steal' | 'recover' | 'foeSaved' | 'saved' | 'earlySpace' | 'selfPass' | 'defenseSpace';
export function miniEvent(prev: MiniState, next: MiniState, key?: string): MiniEvent | null {
  if (next.us > prev.us) return 'goal';
  if (next.them > prev.them) return 'foeGoal';
  if ((next.recovers ?? 0) > (prev.recovers ?? 0)) return 'recover';
  if (prev.foe != null && next.foe == null && next.lastShot?.side === 'them' && !next.lastShot.goal) return 'foeSaved';
  if (next.shots > prev.shots) return 'saved';
  if (next.steals > prev.steals) return 'steal';
  if (key === ' ' && prev.foe != null) return 'defenseSpace';
  if (key === ' ' && !atGoal(prev)) return 'earlySpace';
  if (key !== undefined && prev.foe == null && prev.team[prev.holder] === key && next.steals === prev.steals && next.holder === prev.holder) return 'selfPass';
  return null;
}

/** Доля оставшегося времени (0…1): в обороне — до следующего шага соперника, в атаке — до отбора за удержание. */
export function holdRatio(s: MiniState, t: number): number {
  if (s.foe != null) {
    const limit = foeStepLimit(s);
    return limit <= 0 ? 0 : Math.max(0, Math.min(1, 1 - (t - s.foe.since) / limit));
  }
  const limit = holdLimit(s, s.holder);
  if (limit <= 0) return 0;
  return Math.max(0, Math.min(1, 1 - (t - s.since) / limit));
}

/** Момент заметного срабатывания выбранной тактики (067-Р285, Момент 19 Вариант А). */
export function tacticFlash(prev: MiniState, next: MiniState): 'wing' | 'press' | 'short' | 'counter' | null {
  if (prev.tactic === 'wing' && !prev.prepared && next.prepared) return 'wing';
  if (prev.tactic === 'press' && prev.foe == null && next.foe != null && next.foe.stepsLeft > cfg.mini.foeSteps) return 'press';
  if (prev.tactic === 'short' && prev.foe == null && next.foe == null && next.passes === 1 && prev.passes === 0 && next.since - prev.since >= cfg.mini.holdMs) return 'short';
  if (prev.tactic === 'counter' && prev.foe != null && next.foe == null && (next.recovers ?? 0) > (prev.recovers ?? 0) && atGoal(next)) return 'counter';
  return null;
}

/** Гол (наш или соперника) замораживает часы матча на `GOAL_PAUSE_MS`. */
export const pauseOf = (e: MiniEvent | null): number => (e === 'goal' || e === 'foeGoal' ? GOAL_PAUSE_MS : 0);

/** Часы матча с заморозкой на гол (067-Р52). */
export interface MiniClock {
  frozenUntil: number;
  paused: number;
}
export const freshClock = (): MiniClock => ({ frozenUntil: 0, paused: 0 });
export const clockAt = (c: MiniClock, real: number): { at: number; frozen: boolean } => ({ at: real - c.paused, frozen: real < c.frozenUntil });
export const freezeClock = (c: MiniClock, real: number, wait: number): MiniClock => (wait > 0 ? { frozenUntil: real + wait, paused: c.paused + wait } : c);

/** Состав матча по зерну — тот же, что возьмёт `startMini` на старте. */
export const lineupOf = (keys: readonly string[], cur: number, seed: number): string[] => startMini({ keys: [...keys], cur }, seed).team;

/** Итог матча словами игры: победа, ничья, поражение. */
export const miniResult = (s: MiniState): 'win' | 'draw' | 'lose' => (won(s) ? 'win' : s.us === s.them ? 'draw' : 'lose');

/** Записать итог матча: счёт — серия побед после матча, рекорд — больше. */
export const finishMini = (sections: Sections, save: Save, score: number, run: string, day: string): FunEnd => finishGame('mini', sections, save, score, run, day);
export { scoreMini };

/** Кадр стенда (фикстура `base.mini`). */
export interface MiniStand {
  phase: 'start' | 'play' | 'end';
  pick?: boolean;
  seed?: number;
  state?: MiniState;
  now?: number;
  end?: FunEnd;
}
