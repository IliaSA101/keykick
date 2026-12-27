/**
 * Окно вех (072 Т1, ТЗ-3.3, лист П18; 068-Р107, 068-Р108): что видно в окне, которое открывают звёзды и болельщики шапки.
 * Чистый вид без Vue и текстов — ключи и числа; подписи ступеней берёт экран из `i18n` по `id`.
 *
 * Звёзды — трек из 7 вех Двора (012-Р27, владелец 07.11): 10 звезда на груди, 20 кант, 30 «Звёздная I», 45 звёздный сектор,
 * 60 искры, 80 «Звёздная II», 96 табличка «Идеальный двор». Пороги — из мест, где веху уже выдают (`KANT_FROM`, `STAR_PRIZES`,
 * `yard.json`): второй копии чисел нет. Болельщики — по одному за верное нажатие (ТЗ-3.13): ступени — места трибун и звёздного сектора.
 */
import cfg from '../../content/yard.json';
import { CHEST_STAR_FROM, KANT_FROM } from '../album/locker';
import { STAR_PRIZES } from '../album/prizes';


/** Искры при выходе на поле (012-Р27). */
export const SPARKS_FROM = 60;

export type StarStepId = 'chest' | 'kant' | 'form1' | 'sector' | 'sparks' | 'form2' | 'plaque';
export type FanStepId = 'stand' | 'sector';
/** `done` — получено; `next` — ближайшая цель (одна на шкалу); `locked` — дальше ближайшей. */
export type StepState = 'done' | 'next' | 'locked';

export interface StarStep { id: StarStepId; stars: number; state: StepState }
export interface FanStep {
  id: FanStepId;
  /** Сколько болельщиков заполняют места до этой ступени. */
  fans: number;
  /** Для звёздного сектора — с какой звезды он открывается; у трибуны `null`. */
  needStars: number | null;
  state: StepState;
}

export interface MilestonesInput {
  /** Звёзды лиги, 0…96. */
  stars: number;
  /** Болельщики за всё время. */
  fans: number;
  /** Золотой титул Кубка (за него достроен весь стадион, `builtOf`). */
  cupWon: boolean;
  /** Золотые ступени стадиона 1…10 (`stadiumView().golds`); не передано — ни одной. */
  golds?: readonly number[];
}

/** Одна из 10 ступеней «Коробки» в карточке «Золотой стадион» (`k` — номер ступени, `id` — из `yard.json`, у 10-й — `null`). */
export interface GoldStep { k: number; id: string | null; gold: boolean }

export interface MilestonesView {
  stars: { n: number; of: number; steps: StarStep[]; next: { id: StarStepId; stars: number; left: number } | null };
  fans: {
    n: number;
    /** За что растут болельщики: по одному за верное нажатие матча (ТЗ-3.13), и в проигранный день. */
    perPress: number;
    steps: FanStep[];
    /** `left` — сколько болельщиков не хватает; `needStars` — сколько звёзд не хватает до сектора (0 — хватает). */
    next: { id: FanStepId; fans: number; left: number; needStars: number } | null;
  };
  /** Стадион достроен за титул (веха Кубка рядом со шкалами). */
  stadiumFull: boolean;
  /** Карточка `15 ★ · Золотой стадион` (074 Т3, Момент 13): открыта с `from` ★, `n` золотых из `of`, список всех ступеней. */
  gold: { from: number; open: boolean; n: number; of: number; steps: GoldStep[] };
}

/** Ступени звёзд по возрастанию: порог берётся там, где веху выдают. */
export const STAR_STEPS: ReadonlyArray<{ id: StarStepId; stars: number }> = [
  { id: 'chest', stars: CHEST_STAR_FROM },
  { id: 'kant', stars: KANT_FROM },
  { id: 'form1', stars: STAR_PRIZES[0]!.stars },
  { id: 'sector', stars: cfg.seats.sectorFromStars },
  { id: 'sparks', stars: SPARKS_FROM },
  { id: 'form2', stars: STAR_PRIZES[1]!.stars },
  { id: 'plaque', stars: cfg.gold.maxStars },
];

const clamp = (n: number, max: number): number => Math.max(0, Math.min(max, Number.isFinite(n) ? Math.floor(n) : 0));

/** Первая невыполненная ступень — `next`, остальные — `locked`. */
function states(done: readonly boolean[]): StepState[] {
  const first = done.indexOf(false);
  return done.map((d, k) => (d ? 'done' : k === first ? 'next' : 'locked'));
}

export function milestonesView(input: MilestonesInput): MilestonesView {
  const n = clamp(input.stars, cfg.gold.maxStars);
  const fans = Math.max(0, Number.isFinite(input.fans) ? Math.floor(input.fans) : 0);
  const starState = states(STAR_STEPS.map((s) => n >= s.stars));
  const steps = STAR_STEPS.map((s, k): StarStep => ({ id: s.id, stars: s.stars, state: starState[k]! }));
  const upcoming = steps.find((s) => s.state === 'next');

  const stand = cfg.seats.stand * cfg.seats.figure;
  const sector = (cfg.seats.stand + cfg.seats.sector) * cfg.seats.figure;
  const needSector = Math.max(0, cfg.seats.sectorFromStars - n);
  const fanState = states([fans >= stand, fans >= sector && needSector === 0]);
  const fanSteps: FanStep[] = [
    { id: 'stand', fans: stand, needStars: null, state: fanState[0]! },
    { id: 'sector', fans: sector, needStars: cfg.seats.sectorFromStars, state: fanState[1]! },
  ];
  const fanNext = fanSteps.find((s) => s.state === 'next');

  return {
    stars: { n, of: cfg.gold.maxStars, steps, next: upcoming === undefined ? null : { id: upcoming.id, stars: upcoming.stars, left: upcoming.stars - n } },
    fans: {
      n: fans,
      perPress: 1,
      steps: fanSteps,
      next: fanNext === undefined ? null : { id: fanNext.id, fans: fanNext.fans, left: Math.max(0, fanNext.fans - fans), needStars: fanNext.id === 'sector' ? needSector : 0 },
    },
    stadiumFull: input.cupWon,
    gold: goldOf(n, input.golds ?? []),
  };
}

/** Карточка «Золотой стадион»: золотые ступени считаются только с `gold.fromStars` ★ (как у `stadiumView`). */
function goldOf(stars: number, golds: readonly number[]): MilestonesView['gold'] {
  const open = stars >= cfg.gold.fromStars;
  const of = cfg.stepsTotal;
  const steps = Array.from({ length: of }, (_, i): GoldStep => ({ k: i + 1, id: cfg.steps[i]?.id ?? null, gold: open && golds.includes(i + 1) }));
  return { from: cfg.gold.fromStars, open, n: steps.filter((s) => s.gold).length, of, steps };
}
