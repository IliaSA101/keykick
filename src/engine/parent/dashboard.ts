/**
 * Аналитический дашборд навыка и под-вкладки страницы родителя (074-Р7, Моменты 2 и 10).
 * Чистые функции над уже хранимыми разделами сохранения (`course:*`, `form`, `coach`, `day`, `school`, `learn`, `base`, `cup`)
 * без миграции формата. Без Vue, DOM, часов и случайности.
 */
import cfg from '../../content/match.json';
import { FUN_IDS, type Base } from '../base/section';
import { hardKeys } from '../coach/keys';
import type { CoachKeys } from '../coach/section';
import type { CourseProgress } from '../course/reconcile';
import { playedTours } from '../cup/group';
import { KO_ROUNDS } from '../cup/rounds';
import type { Cup } from '../cup/types';
import type { Day } from '../day/section';
import { fingerOf, rank, windowPermille, type FormState } from '../form/rank';
import type { Learn } from '../learn/section';
import type { Envelope } from '../save/envelope';
import { isObj, num } from '../save/snapshot';
import type { School } from '../school/section';
import { progressFacts } from './progress';
import { timeSummary } from './time';
import { courseOf, minutesOf, totalMinutes } from './view';

export const PARENT_SCOPES = ['player', 'shared'] as const;
export type ParentScope = (typeof PARENT_SCOPES)[number] | 'probe';

export const PARENT_TABS = ['stats', 'level', 'saves', 'danger'] as const;
export type ParentPlayerTab = (typeof PARENT_TABS)[number];
export type ParentTab = ParentPlayerTab | 'probe';

/** Разбор под-вкладки `?tab=…`: по умолчанию `stats`, `probe` разрешена только вне релиза (`allowProbe`). */
export function parseParentTab(raw: unknown, allowProbe = false): ParentTab {
  if (raw === 'level' || raw === 'saves' || raw === 'danger' || raw === 'stats') return raw;
  if (raw === 'probe' && allowProbe) return 'probe';
  return 'stats';
}

/**
 * Разбор масштаба (`Игрок и его клуб` ↔ `Общие: все клубы и браузер` + `🛠 Стенд /next/`, 075-Р5):
 * при `playersCount === 0` автоматически открывает `shared`; `?tab=probe` и `?scope=probe` под `allowProbe` открывают `probe`.
 */
export function resolveParentMode(input: {
  scope?: unknown;
  tab?: unknown;
  playersCount: number;
  allowProbe?: boolean;
}): { scope: ParentScope; tab: ParentPlayerTab } {
  const allowProbe = input.allowProbe ?? false;
  const parsedTab = parseParentTab(input.tab, allowProbe);
  if (allowProbe && (input.scope === 'probe' || parsedTab === 'probe')) {
    return { scope: 'probe', tab: 'stats' };
  }
  const tab: ParentPlayerTab = parsedTab === 'probe' ? 'stats' : parsedTab;
  if (input.playersCount <= 0) return { scope: 'shared', tab };
  const scope: ParentScope = input.scope === 'shared' ? 'shared' : 'player';
  return { scope, tab };
}

/** Выбирает активного здорового игрока в полосе карточек `#/parent`: битый или чужой `tabPid` не оставляет пустую вкладку. */
export function resolveActivePid(players: readonly { pid: string }[], cur: string, tabPid: string | undefined): string {
  if (players.some((e) => e.pid === cur)) return cur;
  if (tabPid !== undefined && players.some((e) => e.pid === tabPid)) return tabPid;
  return players[0]?.pid ?? '';
}

export interface LessonStatRow {
  readonly id: string;
  readonly no: number;
  readonly name: string;
  readonly stars: number;
  readonly best: number;
  readonly bestAcc: number | null;
  readonly tries: number;
}

export interface FingerStat {
  readonly finger: string;
  readonly hand: 'left' | 'right';
  readonly rank: number;
  readonly permille: number | null;
  readonly presses: number;
}

export interface KeyStat {
  readonly ch: string;
  readonly permille: number;
  readonly misses: number;
  readonly presses: number;
  readonly finger: string | null;
}

export interface BaseRecordStat {
  readonly id: string;
  readonly n: number;
  readonly t?: number;
}

export interface SkillDashboard {
  readonly course: {
    readonly lessonNo: number | null;
    readonly lessonsAll: number | null;
    readonly passed: number;
    readonly stars: number;
    readonly starsMax: number | null;
    readonly starCounts: { readonly s3: number; readonly s2: number; readonly s1: number };
    readonly matches: number | null;
    readonly days: number | null;
    readonly weekMin: number;
    readonly twoWeeksMin: number;
  };
  readonly pace: {
    readonly avgSpeed: number | null;
    readonly maxSpeed: number | null;
    readonly avgAcc: number | null;
    readonly recentAcc: readonly number[];
    readonly lessons: readonly LessonStatRow[];
  };
  readonly keys: {
    readonly fingers: readonly FingerStat[];
    readonly hard: readonly KeyStat[];
    readonly strong: readonly KeyStat[];
  };
  readonly extras: {
    readonly school: {
      readonly grade: number | null;
      readonly solved: number;
      readonly knower: number;
      readonly tours: number;
      readonly medals: { readonly gold: number; readonly silver: number; readonly bronze: number };
      readonly emblem: number;
      readonly emblemAll: number;
    };
    readonly learn: {
      readonly medals: { readonly gold: number; readonly silver: number; readonly bronze: number };
      readonly played: number;
      readonly total: number;
    };
    readonly base: {
      readonly records: readonly BaseRecordStat[];
    };
    readonly cup: {
      readonly groupPlayed: number;
      readonly koWon: number;
      readonly title: 'gold' | 'silver' | null;
    };
  };
}

const FINGERS_ORDER: readonly { finger: string; hand: 'left' | 'right' }[] = [
  { finger: 'lp', hand: 'left' },
  { finger: 'lr', hand: 'left' },
  { finger: 'lm', hand: 'left' },
  { finger: 'li', hand: 'left' },
  { finger: 'ri', hand: 'right' },
  { finger: 'rm', hand: 'right' },
  { finger: 'rr', hand: 'right' },
  { finger: 'rp', hand: 'right' },
];

const EMBLEM_ALL = 10;
const LEARN_TOTAL = 8;

function popcount(mask: number): number {
  let n = 0;
  let v = mask & 1023;
  while (v > 0) {
    n += v & 1;
    v >>= 1;
  }
  return n;
}

function ownSection(env: Envelope, name: string): unknown {
  return Object.hasOwn(env.sections, name) ? env.sections[name]?.data : undefined;
}

function twoWeeksMinutes(day: Day | undefined): number {
  const hist = Array.isArray(day?.history) ? [...day.history].sort((a, b) => a.day.localeCompare(b.day)).slice(-14) : [];
  let sum = 0;
  for (const h of hist) sum += h.ms[0] + h.ms[1] + h.ms[2] + h.ms[3];
  return minutesOf(sum);
}

function recentAccOf(day: Day | undefined): number[] {
  const hist = Array.isArray(day?.history) ? [...day.history].sort((a, b) => a.day.localeCompare(b.day)) : [];
  const all: number[] = [];
  for (const h of hist) {
    if (Array.isArray(h.acc)) {
      for (const a of h.acc) if (typeof a === 'number' && Number.isFinite(a)) all.push(a);
    }
  }
  return all.slice(-8);
}

function lessonStatsOf(course: CourseProgress | null, order: readonly string[], names: Readonly<Record<string, string>>): LessonStatRow[] {
  if (course === null) return [];
  const rows: LessonStatRow[] = [];
  for (let i = 0; i < order.length; i += 1) {
    const id = order[i]!;
    const m = course.lessons[id];
    if (!isObj(m)) continue;
    const stars = num(m.stars) ?? 0;
    const best = num(m.best) ?? 0;
    const tries = num(m.tries) ?? 0;
    if (stars === 0 && tries === 0) continue;
    const acc = num(m.bestAcc);
    rows.push({
      id,
      no: i + 1,
      name: names[id] ?? id,
      stars,
      best,
      bestAcc: acc !== null && acc > 0 ? acc : null,
      tries,
    });
  }
  return rows;
}

function strongKeysOf(coach: CoachKeys, exclude: ReadonlySet<string>, limit = 6): KeyStat[] {
  const out: KeyStat[] = [];
  for (const [raw, w] of Object.entries(coach.keys)) {
    const ch = raw.toLowerCase();
    if (exclude.has(ch) || w.length < cfg.form.minPresses) continue;
    const permille = windowPermille(w);
    if (permille === null) continue;
    const misses = Array.from(w).filter((b) => b === '0').length;
    out.push({ ch, permille, misses, presses: w.length, finger: fingerOf(ch) });
  }
  return out
    .sort((a, b) => b.permille - a.permille || b.presses - a.presses || a.ch.localeCompare(b.ch))
    .slice(0, limit);
}

/** Собирает 4 блока аналитического дашборда навыка из уже хранимых разделов игрока. */
export function skillDashboard(
  env: Envelope,
  order: readonly string[],
  names: Readonly<Record<string, string>>,
  today: string,
): SkillDashboard {
  const facts = progressFacts(env, order);
  const course = courseOf(ownSection(env, `course:${env.course}`));
  const day = ownSection(env, 'day') as Day | undefined;
  const form = (ownSection(env, 'form') as FormState | undefined) ?? { fingers: {} };
  const coachRaw = ownSection(env, 'coach') as Partial<CoachKeys> | undefined;
  const coach: CoachKeys = { keys: isObj(coachRaw?.keys) ? coachRaw.keys : {} };
  const schoolRaw = ownSection(env, 'school') as Partial<School> | undefined;
  const learnRaw = ownSection(env, 'learn') as Partial<Learn> | undefined;
  const baseRaw = ownSection(env, 'base') as Partial<Base> | undefined;
  const cupRaw = ownSection(env, 'cup') as Partial<Cup> | undefined;

  const lessons = lessonStatsOf(course, order, names);
  const starCounts = { s3: 0, s2: 0, s1: 0 };
  for (const l of lessons) {
    if (l.stars >= 3) starCounts.s3 += 1;
    else if (l.stars === 2) starCounts.s2 += 1;
    else if (l.stars === 1) starCounts.s1 += 1;
  }

  const time = timeSummary(day ?? ({} as Day), today);
  const weekMin = totalMinutes(time.week);
  const twoWeeksMin = twoWeeksMinutes(day);

  const speeds = lessons.map((l) => l.best).filter((v) => v > 0);
  const avgSpeed = speeds.length > 0 ? Math.round(speeds.reduce((s, v) => s + v, 0) / speeds.length) : null;
  const maxSpeed = speeds.length > 0 ? Math.max(...speeds) : null;
  const recentAcc = recentAccOf(day);
  const accList = lessons.map((l) => l.bestAcc).filter((v): v is number => v !== null);
  const accSource = accList.length > 0 ? accList : recentAcc;
  const avgAcc = accSource.length > 0 ? Math.round(accSource.reduce((s, v) => s + v, 0) / accSource.length) : null;

  const fingers: FingerStat[] = FINGERS_ORDER.map(({ finger, hand }) => {
    const f = form.fingers?.[finger];
    const w = typeof f?.w === 'string' ? f.w : '';
    return {
      finger,
      hand,
      rank: rank(form, finger),
      permille: windowPermille(w),
      presses: w.length,
    };
  });

  const hard: KeyStat[] = hardKeys(coach, 6).map((k) => ({
    ch: k.ch.toLowerCase(),
    permille: k.permille,
    misses: k.misses,
    presses: k.presses,
    finger: fingerOf(k.ch),
  }));
  const hardSet = new Set(hard.map((k) => k.ch));
  const strong = strongKeysOf(coach, hardSet, 6);

  const tours = Array.isArray(schoolRaw?.tours) ? schoolRaw.tours : [];
  const schoolMedals = { gold: 0, silver: 0, bronze: 0 };
  for (const t of tours) {
    if (t.medal === 3) schoolMedals.gold += 1;
    else if (t.medal === 2) schoolMedals.silver += 1;
    else if (t.medal === 1) schoolMedals.bronze += 1;
  }
  const grade = typeof schoolRaw?.grade === 'number' && Number.isInteger(schoolRaw.grade) && schoolRaw.grade >= 1 && schoolRaw.grade <= 8 ? schoolRaw.grade : null;

  const learnGames = isObj(learnRaw?.games) ? Object.values(learnRaw.games) : [];
  const learnMedals = { gold: 0, silver: 0, bronze: 0 };
  let learnPlayed = 0;
  for (const g of learnGames) {
    if (!isObj(g)) continue;
    const plays = num(g.plays) ?? 0;
    const step = num(g.step) ?? 0;
    if (plays > 0 || step > 0) learnPlayed += 1;
    if (step >= 3) learnMedals.gold += 1;
    else if (step === 2) learnMedals.silver += 1;
    else if (step === 1) learnMedals.bronze += 1;
  }

  const records: BaseRecordStat[] = [];
  if (isObj(baseRaw?.records)) {
    for (const id of FUN_IDS) {
      const r = baseRaw.records[id];
      if (isObj(r) && typeof r.n === 'number') {
        records.push(typeof r.t === 'number' ? { id, n: r.n, t: r.t } : { id, n: r.n });
      }
    }
  }

  const cupTours = Array.isArray(cupRaw?.tours) && cupRaw.tours.length === 3 ? cupRaw.tours : null;
  const groupPlayed = cupTours ? playedTours(cupTours) : 0;
  const koWon = isObj(cupRaw?.ko) ? KO_ROUNDS.filter((r) => Boolean(cupRaw.ko?.[r]?.won)).length : 0;
  const cupTitle = cupRaw?.title === 'gold' || cupRaw?.title === 'silver' ? cupRaw.title : null;

  return {
    course: {
      lessonNo: facts.lessonNo,
      lessonsAll: facts.lessonsAll,
      passed: facts.passed ?? 0,
      stars: facts.stars ?? 0,
      starsMax: facts.lessonsAll !== null ? facts.lessonsAll * 3 : null,
      starCounts,
      matches: facts.matches,
      days: facts.days,
      weekMin,
      twoWeeksMin,
    },
    pace: {
      avgSpeed,
      maxSpeed,
      avgAcc,
      recentAcc,
      lessons,
    },
    keys: {
      fingers,
      hard,
      strong,
    },
    extras: {
      school: {
        grade,
        solved: Array.isArray(schoolRaw?.solved) ? schoolRaw.solved.length : 0,
        knower: num(schoolRaw?.knower) ?? 0,
        tours: tours.length,
        medals: schoolMedals,
        emblem: typeof schoolRaw?.emblem === 'number' ? popcount(schoolRaw.emblem) : 0,
        emblemAll: EMBLEM_ALL,
      },
      learn: {
        medals: learnMedals,
        played: learnPlayed,
        total: LEARN_TOTAL,
      },
      base: { records },
      cup: { groupPlayed, koWon, title: cupTitle },
    },
  };
}
