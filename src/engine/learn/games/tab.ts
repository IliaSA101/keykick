/**
 * «Tab по защитникам» (057, игра 3; Момент 18, 13.12): пас игроку с названным номером — Tab, Shift+Tab, Enter/Пробел;
 * пять пасов. В каждой партии детерминированно гарантированы минимум 2 коротких прямых хода (+1/+2 → Tab) и минимум
 * 2 коротких обратных хода (-1/-2 → Shift+Tab) вперемешку.
 * Промах — нажатие, уводящее от нужного номера дальше кратчайшего пути; Enter на чужом; щелчок мышью.
 */
import cfg from '../../../content/learn.json';
import { createRandom, randomInt, shuffle } from '../../random';
import type { Playing } from './common';

export interface TabState extends Playing {
  /** Номера игроков по кругу фокуса. */
  numbers: readonly number[];
  /** Где фокус (индекс). */
  focus: number;
  /** Кому пас (индекс). */
  target: number;
  /** План коротких смещений по кругу на все пасы партии (+1/+2 или -1/-2). */
  deltas: readonly number[];
  /** Сколько пасов отдано. */
  passes: number;
  seed: number;
}

export type TabInput = 'tab' | 'shiftTab' | 'enter' | 'click';

const STEPS = [1, 2, -1, -2] as const;

function shiftIndex(n: number, focus: number, delta: number): number {
  return (((focus + delta) % n) + n) % n;
}

function isValidDeltas(plan: readonly number[], players: number): boolean {
  const minDir = plan.length >= 4 ? 2 : 1;
  let pos = 0;
  let neg = 0;
  let cur = 0;
  const visited = new Set<number>([0]);
  const targets = new Set<number>();
  for (let i = 0; i < plan.length; i++) {
    const d = plan[i]!;
    if (i > 0 && d === -plan[i - 1]!) return false;
    if (d > 0) pos++;
    else neg++;
    cur = shiftIndex(players, cur, d);
    visited.add(cur);
    targets.add(cur);
  }
  return pos >= minDir && neg >= minDir && visited.size >= Math.min(players, 5) && targets.size >= Math.min(plan.length, players - 1);
}

/** Детерминированный конструктивный фолбэк без пинг-понга с обходом ≥ 5 защитников и ≥ 2 Tab / Shift+Tab. */
function constructDeltas(total: number, players: number, offset: number): number[] {
  const minDir = total >= 4 ? 2 : 1;
  const ordered = STEPS.map((_, i) => STEPS[(i + offset) % STEPS.length]!);
  const path: number[] = [];
  const dfs = (cur: number, pos: number, neg: number, targets: ReadonlySet<number>): boolean => {
    if (path.length === total) return pos >= minDir && neg >= minDir;
    const rem = total - path.length;
    if (pos + rem < minDir || neg + rem < minDir) return false;
    const prev = path.length > 0 ? path[path.length - 1]! : 0;
    for (const d of ordered) {
      if (d === -prev) continue;
      const next = shiftIndex(players, cur, d);
      if (targets.size < players - 1 && targets.has(next)) continue;
      path.push(d);
      const nextTargets = new Set(targets);
      nextTargets.add(next);
      if (dfs(next, pos + (d > 0 ? 1 : 0), neg + (d < 0 ? 1 : 0), nextTargets)) return true;
      path.pop();
    }
    return false;
  };
  if (dfs(0, 0, 0, new Set())) return path;
  return [2, -1, 2, 2, -1].slice(0, total);
}

/** Детерминированный план смещений для `total` пасов без пинг-понга: ≥ 2 Tab, ≥ 2 Shift+Tab и ≥ 5 разных защитников. */
function buildDeltas(total: number, players: number, rnd: () => number): number[] {
  for (let attempt = 0; attempt < 32; attempt++) {
    const plan: number[] = [];
    for (let k = 0; k < total; k++) {
      const prev = k > 0 ? plan[k - 1]! : 0;
      const opts = STEPS.filter((d) => d !== -prev);
      plan.push(opts[randomInt(rnd, opts.length)]!);
    }
    if (isValidDeltas(plan, players)) return plan;
  }
  return constructDeltas(total, players, randomInt(rnd, STEPS.length));
}

export function startTab(seed: number): TabState {
  const rnd = createRandom(seed);
  const { players, numberMax, passes: total } = cfg.play.tab;
  const numbers = shuffle(rnd, Array.from({ length: numberMax - 1 }, (_, i) => i + 2)).slice(0, players);
  const deltas = buildDeltas(total, players, rnd);
  return { numbers, focus: 0, target: shiftIndex(players, 0, deltas[0] ?? 1), deltas, passes: 0, seed, misses: 0, done: false };
}

export function inputTab(s: TabState, input: TabInput): TabState {
  if (s.done) return s;
  const n = s.numbers.length;
  const ahead = (s.target - s.focus + n) % n;
  const back = (s.focus - s.target + n) % n;
  if (input === 'click') return { ...s, misses: s.misses + 1 };
  if (input === 'tab' || input === 'shiftTab') {
    const forward = input === 'tab';
    // фокус уже на цели: любой Tab проскакивает её — промах
    const shortest = ahead !== 0 && (forward ? ahead <= back : back <= ahead);
    return { ...s, focus: (s.focus + (forward ? 1 : n - 1)) % n, misses: s.misses + (shortest ? 0 : 1) };
  }
  if (s.focus !== s.target) return { ...s, misses: s.misses + 1 };
  const passes = s.passes + 1;
  if (passes >= cfg.play.tab.passes) return { ...s, passes, done: true };
  const delta = s.deltas[passes] ?? (1 + randomInt(createRandom(s.seed * 17 + passes), n - 1));
  return { ...s, passes, target: shiftIndex(n, s.focus, delta) };
}
