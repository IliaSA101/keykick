/**
 * Конец учебной игры (ТЗ-7.1, 7.5, 3.3; 067 К-Г): ступень, рекорд, последние игры и монеты по ставке — только через кассу
 * (`learn-coins`, страж С1). На «золоте» (ступень до игры = 3) монет нет — только рекорд. Повтор того же запуска
 * (двойной Enter) — сохранение без изменений. Часы и день приходят снаружи.
 */
import { credit, isPaid, type Wallet } from '../rewards/cash';
import type { Stadium } from '../home/section';
import type { School } from '../school/section';
import { GAMES, gameOf, type LearnCtx } from './queue';
import { rateHundredths } from './rate';
import { RECENT_MAX, type Learn } from './section';
import { rightsCard, stepOf, type LearnRun, type Moment, type RightsCard, type Step } from './steps';

/** Разделы игрока, которые меняет конец игры. */
export interface LearnSave {
  learn: Learn;
  wallet: Wallet;
  school: School;
  stadium: Stadium;
}

/** Имя раздела в конверте → данные: то, что отдают `session.save(patch)`. */
export const learnPatch = (s: LearnSave): Record<string, unknown> => ({ learn: s.learn, wallet: s.wallet });

export interface LearnView {
  /** Ступень за эту игру и лучшая после неё. */
  step: Step;
  stepAll: Step;
  /** Монеты за игру («+1…+6»); на «золоте» 0. */
  coins: number;
  /** Время игры, мс, и лучшее после неё; `record` — побит рекорд времени. */
  ms: number;
  best: number;
  record: boolean;
  /** Карточка «Права на компьютер», если пора (ТЗ-7.6). */
  rights: RightsCard | null;
}

/** Накопленная доля банка игры по ступени медали (075-Р3, Момент 8): Бронза 20 %, Серебро 50 %, Золото 100 %. */
export const CUM_MEDAL_SHARE: Readonly<Record<Step, number>> = { 0: 0, 1: 0.2, 2: 0.5, 3: 1 };

export function finishLearn(save: LearnSave, run: LearnRun, ctx: LearnCtx, moment: Moment = 'break'): { save: LearnSave; view: LearnView | null } {
  const step = stepOf(run);
  const def = GAMES.find((g) => g.id === run.game);
  if (step === null || def === undefined || run.ms === null || isPaid(save.wallet, run.id)) return { save, view: null };
  const prev = gameOf(save.learn, run.game);
  const prevStep = prev.step as Step;
  const stepAll = Math.max(prevStep, step) as Step;
  const best = prev.best === null ? run.ms : Math.min(prev.best, run.ms);

  // монеты: строго за новые ступени медали (stepAll > prevStep) с доплатой разницы, накоплением rest и мин. 1 ●; повтор — 0 ●
  const paying = stepAll > prevStep;
  const added = paying ? Math.round(rateHundredths(ctx.speeds, def.norm) * (CUM_MEDAL_SHARE[stepAll] - CUM_MEDAL_SHARE[prevStep])) : 0;
  const total = (save.learn.rest ?? 0) + added;
  const rawCoins = paying ? Math.floor(total / 100) : 0;
  const coins = paying ? Math.max(1, rawCoins) : 0;
  const nextRest = paying ? (rawCoins < 1 ? 0 : total % 100) : (save.learn.rest ?? 0);
  const purse = credit({ wallet: save.wallet, school: save.school, stadium: save.stadium }, 'learn-coins', coins, run.id);

  const games = { ...save.learn.games, [run.game]: { step: stepAll, plays: prev.plays + 1, best, last: ctx.day } };
  const recent = [...save.learn.recent.filter((id) => id !== run.game), run.game].slice(-RECENT_MAX);
  const learn: Learn = { games, recent, rest: nextRest };
  const view: LearnView = {
    step,
    stepAll,
    coins: purse.gain,
    ms: run.ms,
    best,
    record: prev.best === null || run.ms < prev.best,
    rights: rightsCard(learn, prev.step === 0, moment),
  };
  return { save: { ...save, learn, wallet: purse.purse.wallet }, view };
}
