/**
 * Мини-футбол — двусторонний футзал (Момент 19 Вариант А, 23.12; ТЗ-7.13, 036-Р6, Э4.21–25):
 * - Пошаговое продвижение по линиям в обход перекрывающих защитников (2×2: 0→1→Пробел; 3×3: 0→1→2→Пробел, прямой 0→2 перекрыт;
 *   4×4 ромб 1–2–1: 0→открытый край (1 или 2)→3→Пробел, закрытый край и прямой 0→3 перекрыты).
 * - Ротация букв из всех выученных клавиш урока (`pool`) на каждый новый розыгрыш с обязательной сменой буквы форварда (`pool.length > 2`).
 * - Настоящая контратака соперника и живой перехват (`foe`): при пасе в закрытого защитника, чужой клавише или просрочке `holdLimit`
 *   мяч переходит к полосатому игроку и движется к нашим левым воротам за `foeSteps` шагов; нажатие буквы нашего защитника `team[foe.guard]`
 *   отбирает мяч обратно, а промах/таймаут на последнем шаге даёт удар соперника по нашим воротам.
 * - Четыре тактики «Школы» (067-Р22): Фланг (+12 % точности удара после паса через край), Прессинг (3 шага сопернику до наших ворот),
 *   Короткий пас (+2 с к времени удержания мяча), Контратака (живой перехват сразу выводит форварда на удар).
 */
import cfg from '../../../content/base.json';
import { createRandom, shuffle } from '../../random';
import { seedAt, type FunInput } from './input';
import type { Base } from '../section';

const K = cfg.mini;

/** Правило тактики: что меняет и тур «Школы», который её открывает. */
interface Tactic {
  tour: number;
  shotBonus?: number;
  stealsPerGoal?: number;
  foeSteps?: number;
  foeBonusMs?: number;
  holdBonusMs?: number;
  restartAtForward?: boolean;
}
const TACTICS: Readonly<Record<string, Tactic>> = K.tactics;

/** Id тактик по порядку открытия (туры 4, 8, 12, 16). */
export const TACTIC_IDS: readonly string[] = Object.keys(TACTICS);

/** Тур «Школы», который открывает тактику; неизвестный id — 0. */
export const tacticTour = (id: string): number => (Object.hasOwn(TACTICS, id) ? (TACTICS[id]?.tour ?? 0) : 0);

/** Тактики, открытые к `toursDone` пройденных туров «Школы»: тур тактики ≤ пройденных. */
export const openTactics = (toursDone: number): string[] => TACTIC_IDS.filter((id) => (TACTICS[id]?.tour ?? Infinity) <= toursDone);

/** Правило выбранной тактики; нет тактики или id неизвестный — `undefined`. */
const ruleOf = (s: { tactic: string | null }): Tactic | undefined => (s.tactic !== null && Object.hasOwn(TACTICS, s.tactic) ? TACTICS[s.tactic] : undefined);

/** Активная контратака соперника с мячом, движущаяся справа налево к нашим воротам. */
export interface FoeAttack {
  /** Индекс полосатого игрока соперника с мячом (0…size−1). */
  holder: number;
  /** Индекс нашего прессингующего защитника (0…size−1), чья буква перехватывает мяч. */
  guard: number;
  /** Сколько шагов осталось сопернику до удара по нашим воротам (2 в базе, 3 при «Прессинге»). */
  stepsLeft: number;
  /** Начало текущего шага контратаки соперника, мс. */
  since: number;
}

/** Последний нанесённый удар по воротам для короткой анимации полёта мяча. */
export interface MiniShot {
  side: 'us' | 'them';
  goal: boolean;
  at: number;
}

export interface MiniState {
  /** Буквы наших игроков на поле в текущем розыгрыше; последний — нападающий. */
  team: string[];
  /** Ранг клавиши каждого текущего игрока (0…4), в порядке `team`. */
  power: number[];
  /** Полный пул выученных клавиш урока для ротации (необязателен в старых фикстурах). */
  pool?: readonly string[];
  /** Ранги всех клавиш пула (необязателен в старых фикстурах). */
  readonly ranks?: Readonly<Record<string, number>> | undefined;
  /** Номер текущего розыгрыша (0, 1, 2…). */
  rally?: number;
  seed: number;
  /** Номер нашего игрока с мячом (когда `foe == null`). */
  holder: number;
  /** Пасов подряд в текущей атаке. */
  passes: number;
  /** В 4×4: какой из краёв (1 или 2) сейчас перекрыт защитником соперника. */
  blocked?: number | null;
  /** Активная контратака соперника; `null`/`undefined` — мяч у нас. */
  foe?: FoeAttack | null;
  us: number;
  them: number;
  /** Потери/перехваты мяча соперником за матч. */
  steals: number;
  /** Наши успешные живые перехваты в обороне за матч. */
  recovers?: number;
  /** Удары наших по воротам соперника. */
  shots: number;
  /** Последний удар для анимации полёта мяча. */
  lastShot?: MiniShot | null;
  /** Старт матча и последнее действие с мячом, мс. */
  startedAt: number;
  since: number;
  /** Сохранено для совместимости со старыми фикстурами. */
  foeAt: number;
  /** Серия побед до этого матча. */
  streak: number;
  /** Выбранная тактика (067-Р22): id из `TACTIC_IDS` или `null`. */
  tactic: string | null;
  /** Фланг: атака прошла через открытый край и усилила удар форварда. */
  prepared: boolean;
  over: boolean;
}

export interface MiniCtx {
  keys: string[];
  /** Номер текущего урока. */
  cur: number;
  /** Ранг клавиши (буква → 0…4); нет записи — 0. */
  ranks?: Readonly<Record<string, number>>;
  /** Серия побед до матча (её вернул `beginMini`). */
  streak?: number;
  tactic?: string | null;
}

/** Игроков в команде по вехам урока: ≤ 6 → 2, 7…10 → 3, ≥ 11 → 4. */
export const teamSize = (cur: number): number => K.sizes.find((x) => cur > x.after)?.n ?? 2;

/** Нападающий — последний в составе. */
export const forward = (s: MiniState): number => s.team.length - 1;

/** В 4×4 чередуем перекрытый край (1 или 2); при чётном `seed + rally` закрыт нижний `2`, а верхний `1` открыт. */
export const wingBlocked = (seed: number, rally: number): 1 | 2 => ((seed + rally) % 2 === 0 ? 2 : 1);

/** Номер бьющего игрока: мяч у нас, у нападающего, после хотя бы `minPasses` пасов; иначе `null`. */
export const shooter = (s: MiniState): number | null => (s.foe == null && s.holder === forward(s) && s.passes >= K.minPasses ? s.holder : null);

/** Игрок у ворот — Пробел бьёт. */
export const atGoal = (s: MiniState): boolean => shooter(s) !== null;

/** Буква нашего прессингующего защитника во время контратаки соперника (`null`, если мяч у нас). */
export const guardKey = (s: MiniState): string | null => (s.foe != null ? (s.team[s.foe.guard] ?? null) : null);

/** Открытые адресаты паса вперёд в текущей позиции нашей атаки. */
export function openTargets(s: MiniState): number[] {
  if (s.foe != null || atGoal(s)) return [];
  const n = s.team.length;
  const fwd = n - 1;
  if (n <= 2) return s.holder === 0 ? [1] : [];
  if (n === 3) return s.holder === 0 ? [1] : s.holder === 1 ? [2] : [];
  const blocked = s.blocked ?? wingBlocked(s.seed, s.rally ?? 0);
  const openWing = blocked === 1 ? 2 : 1;
  if (s.holder === 0) return [openWing];
  if (s.holder === 1 || s.holder === 2) return [fwd];
  return [];
}

/** Перекрытые защитником соперника адресаты паса в текущей позиции (пас туда ведёт к перехвату). */
export function blockedTargets(s: MiniState): number[] {
  if (s.foe != null || atGoal(s)) return [];
  const n = s.team.length;
  const fwd = n - 1;
  if (n <= 2) return [];
  if (n === 3) return s.holder === 0 ? [2] : [];
  const blocked = s.blocked ?? wingBlocked(s.seed, s.rally ?? 0);
  if (s.holder === 0) return [blocked, fwd];
  if (s.holder === 1 || s.holder === 2) return [s.holder === 1 ? 2 : 1];
  return [];
}

/** Время удержания мяча нашим игроком до отбора, мс (ранг пальца, прессинг по отрыву счёта и бонус «Короткого паса»). */
export function holdLimit(s: MiniState, who: number): number {
  const lead = Math.max(0, s.us - s.them);
  const raw = K.holdMs + K.holdPerRankMs * (s.power[who] ?? 0) - lead * K.holdDropPerLeadMs;
  return Math.max(K.minHoldMs, raw) + (ruleOf(s)?.holdBonusMs ?? 0);
}

/** Длительность одного шага контратаки соперника до следующего паса/удара, мс (ускоряется при нашем отрыве в счёте). */
export function foeStepLimit(s?: Pick<MiniState, 'us' | 'them'>): number {
  const lead = s ? Math.max(0, s.us - s.them) : 0;
  return Math.max(K.minFoeStepMs, K.foeStepMs - lead * K.foeDropPerLeadMs);
}

/** Сколько шагов нужно сопернику от перехвата до удара по нашим воротам (2 в базе, 3 при «Прессинге»). */
export const foeStepsOf = (s: MiniState): number => ruleOf(s)?.foeSteps ?? K.foeSteps;

/** Надёжность удара нападающего, 0…1. */
export const shotChance = (s: MiniState): number => Math.min(1, K.shotBase + K.shotPerRank * (s.power[forward(s)] ?? 0) + (s.prepared === true ? (ruleOf(s)?.shotBonus ?? 0) : 0));

/** Совместимость со старыми экспортами: интервал в базовом конфиге. */
export const foeEvery = (s: MiniState): number => K.foeMs + (ruleOf(s)?.foeBonusMs ?? 0);

/** Раздача букв на футболки для розыгрыша `rally`: на `rally = 0` — каноничный `shuffle(seed)`, дальше — ротация всех выученных букв с обязательной сменой буквы форварда. */
function dealTeam(pool: readonly string[], ranks: Readonly<Record<string, number>> | undefined, size: number, seed: number, rally: number, prevForward?: string): string[] {
  if (rally === 0 || pool.length < size) return shuffle(createRandom(seed), [...pool]).slice(0, size);
  const rnd = createRandom(seedAt(seed, 500 + rally * 17));
  const ordered = [...pool]
    .map((k) => ({ k, score: rnd() + (ranks?.[k] ?? 0) * 0.1 }))
    .sort((a, b) => a.score - b.score)
    .map((x) => x.k);
  const team = ordered.slice(0, size);
  if (prevForward !== undefined && pool.length > 2 && team[size - 1] === prevForward) {
    if (ordered.length > size) {
      team[size - 1] = ordered[size]!;
    } else {
      const swap = team[0]!;
      team[0] = team[size - 1]!;
      team[size - 1] = swap;
    }
  }
  return team;
}

export function startMini(ctx: MiniCtx, seed: number, t = 0): MiniState {
  const pool = [...new Set(ctx.keys)];
  const size = teamSize(ctx.cur);
  const team = dealTeam(pool, ctx.ranks, size, seed, 0);
  const power = team.map((k) => ctx.ranks?.[k] ?? 0);
  const tactic = ctx.tactic != null && Object.hasOwn(TACTICS, ctx.tactic) ? ctx.tactic : null;
  const blocked = team.length >= 4 ? wingBlocked(seed, 0) : null;
  const s: MiniState = {
    team, power, pool, ranks: ctx.ranks, rally: 0, seed, holder: 0, passes: 0, blocked, foe: null,
    us: 0, them: 0, steals: 0, recovers: 0, shots: 0, lastShot: null,
    startedAt: t, since: t, foeAt: t, streak: ctx.streak ?? 0, tactic, prepared: false, over: team.length < 2,
  };
  return { ...s, foeAt: t + foeEvery(s) };
}

/** Старт матча (067-Р50): серия ставится на кон — `lastN.mini = {n: 0}` без траты лимита; возвращает прежнюю серию. */
export function beginMini(save: { base: Base }): { save: { base: Base }; streak: number } {
  const b = save.base;
  return { save: { base: { ...b, lastN: { ...b.lastN, mini: { n: 0 } } } }, streak: b.lastN.mini?.n ?? 0 };
}

/** Переход к новому розыгрышу со свежей ротацией букв из `pool` и новым перекрытым краем. */
function nextRally(s: MiniState, t: number, extra: Partial<MiniState>): MiniState {
  const rally = (s.rally ?? 0) + 1;
  const pool = s.pool ?? s.team;
  const size = s.team.length;
  const team = dealTeam(pool, s.ranks, size, s.seed, rally, s.team[size - 1]);
  const power = team.map((k) => s.ranks?.[k] ?? 0);
  const blocked = size >= 4 ? wingBlocked(s.seed, rally) : null;
  return { ...s, team, power, rally, blocked, foe: null, passes: 0, prepared: false, since: t, ...extra };
}

/** Потеря мяча в атаке: мяч реально переходит к полосатому игроку соперника и начинается контратака к нашим воротам. */
function loseBall(s: MiniState, t: number, blockedTarget?: number): MiniState {
  const n = s.team.length;
  const foeHolder = blockedTarget !== undefined && blockedTarget >= 0 ? Math.min(n - 1, Math.max(0, blockedTarget - 1)) : Math.min(n - 1, s.holder);
  const guard = s.holder === 0 ? Math.min(1, n - 1) : 0;
  return {
    ...s,
    steals: s.steals + 1,
    passes: 0,
    prepared: false,
    since: t,
    foe: { holder: foeHolder, guard, stepsLeft: foeStepsOf(s), since: t },
  };
}

/** Шаг контратаки соперника: продвижение ближе к нашим левым воротам либо удар по нашим воротам на последнем шаге. */
function advanceFoe(s: MiniState, t: number): MiniState {
  const f = s.foe;
  if (f == null) return s;
  const n = s.team.length;
  if (f.stepsLeft > 1) {
    const nextHolder = f.holder > 0 ? f.holder - 1 : 0;
    const nextGuard = (f.guard + 1) % n;
    return { ...s, foe: { holder: nextHolder, guard: nextGuard, stepsLeft: f.stepsLeft - 1, since: t } };
  }
  const roll = createRandom(seedAt(s.seed, 2000 + s.steals * 11 + s.them * 7 + (s.rally ?? 0)))();
  const goal = roll < K.foeShotChance;
  return nextRally(s, t, {
    holder: 0,
    them: s.them + (goal ? 1 : 0),
    lastShot: { side: 'them', goal, at: t },
  });
}

/** Успешный живой перехват в обороне: мяч возвращается нашим; при «Контратаке» — сразу форварду в зону удара. */
function recoverBall(s: MiniState, t: number): MiniState {
  const fast = ruleOf(s)?.restartAtForward === true;
  const fwd = forward(s);
  return nextRally(s, t, {
    recovers: (s.recovers ?? 0) + 1,
    holder: fast ? fwd : 0,
    passes: fast ? K.minPasses : 0,
  });
}

/** Наш удар в правые ворота: гол — новый розыгрыш от задней линии; сейв вратаря — мгновенный выброс в контратаку соперника. */
function shoot(s: MiniState, t: number): MiniState {
  const roll = createRandom(seedAt(s.seed, 1000 + s.shots))();
  const goal = roll < shotChance(s);
  const shots = s.shots + 1;
  if (goal) {
    return nextRally(s, t, { shots, us: s.us + 1, holder: 0, lastShot: { side: 'us', goal: true, at: t } });
  }
  const n = s.team.length;
  return nextRally(s, t, {
    shots,
    holder: 0,
    lastShot: { side: 'us', goal: false, at: t },
    foe: { holder: n - 1, guard: Math.min(1, n - 1), stepsLeft: foeStepsOf(s), since: t },
  });
}

/** События по часам до момента `t`: в обороне — шаги контратаки соперника, в атаке — таймер удержания мяча. */
function clock(s: MiniState, t: number): MiniState {
  let cur = s;
  const endAt = cur.startedAt + K.matchMs;
  for (let i = 0; i < 100; i++) {
    if (cur.foe != null) {
      const stepAt = cur.foe.since + foeStepLimit(cur);
      if (stepAt >= endAt || stepAt >= t) return cur;
      cur = advanceFoe(cur, stepAt);
    } else {
      const holdAt = cur.since + holdLimit(cur, cur.holder);
      if (holdAt >= endAt || holdAt >= t) return cur;
      cur = loseBall(cur, holdAt);
    }
  }
  return cur;
}

export function stepMini(s: MiniState, input: FunInput, t: number): MiniState {
  if (s.over) return s;
  const c = clock(s, t);
  if (t - c.startedAt >= K.matchMs) return { ...c, over: true };
  if (input.kind === 'tick') return c;

  // Фаза обороны: мяч у соперника, ждём букву нашего прессингующего защитника `team[foe.guard]`.
  if (c.foe != null) {
    if (input.key === ' ') return c;
    if (input.key === c.team[c.foe.guard]) return recoverBall(c, t);
    return advanceFoe(c, t);
  }

  // Фаза атаки: Пробел у ворот — удар, ранний Пробел и своя клавиша — без штрафа.
  if (input.key === ' ') return atGoal(c) ? shoot(c, t) : c;
  const to = c.team.indexOf(input.key);
  if (to === c.holder) return c;
  if (to < 0 || blockedTargets(c).includes(to)) return loseBall(c, t, to >= 0 ? to : undefined);
  if (openTargets(c).includes(to)) {
    return { ...c, holder: to, passes: c.passes + 1, prepared: c.tactic === 'wing' && (c.prepared || to !== forward(c)), since: t };
  }
  // Безопасный отыгрыш назад на уже пройденного открытого защитника.
  return { ...c, holder: to, passes: 0, prepared: false, since: t };
}

/** Итог матча: победа — наших голов больше. */
export const won = (s: MiniState): boolean => s.us > s.them;
/** Счёт для рекорда: серия побед подряд после матча. */
export const scoreMini = (s: MiniState): number => (won(s) ? s.streak + 1 : 0);
