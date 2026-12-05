/**
 * Автобус едет по отрезку Карты (071 Т5, 1.4; 065-Р172, 071-Р5): где он и каким боком к нам. Чистые функции: время (мс от начала езды)
 * и длину езды передаёт экран, часов и случайности здесь нет. Путь — та же гладкая кривая, что рисует золотой отрезок (`smooth`
 * экрана берёт звенья отсюда), ракурс — `busFacing` по направлению кривой в этой точке (8 направлений из 5 спрайтов и зеркала).
 */
import { busFacing, type BusView } from './travel';

export type Pt = readonly [number, number];
/** Звено кривой Безье: начало, две опорные точки, конец. */
export type Bezier = readonly [Pt, Pt, Pt, Pt];

/** Гладкая линия через точки: звенья Безье по Catmull-Rom (края — повтором крайней точки), как `smooth` макета. */
export function bezierOf(pts: readonly Pt[]): Bezier[] {
  const out: Bezier[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    out.push([p1, [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6], p2]);
  }
  return out;
}

/** Точек на звено при разборе кривой на отрезки: хватает, чтобы ракурс не «ступенил» на изгибе. */
const STEPS = 16;
function sample(pts: readonly Pt[]): Pt[] {
  const out: Pt[] = pts.length ? [pts[0]!] : [];
  for (const [a, b, c, d] of bezierOf(pts)) {
    for (let i = 1; i <= STEPS; i++) {
      const u = i / STEPS;
      const v = 1 - u;
      const f = (k: 0 | 1): number => v * v * v * a[k] + 3 * v * v * u * b[k] + 3 * v * u * u * c[k] + u * u * u * d[k];
      out.push([f(0), f(1)]);
    }
  }
  return out;
}

export interface RideAt {
  x: number;
  y: number;
  view: BusView;
  flip: boolean;
}

/** Доля пути `share` (0…1 по длине кривой): точка и ракурс по направлению звена, на котором стоит автобус. Пустой путь — нулевая точка спереди. */
export function atShare(leg: readonly Pt[], share: number): RideAt {
  const dots = sample(leg);
  if (dots.length < 2) return { x: dots[0]?.[0] ?? 0, y: dots[0]?.[1] ?? 0, ...busFacing(0, 0) };
  const len = dots.slice(1).map((p, i) => Math.hypot(p[0] - dots[i]![0], p[1] - dots[i]![1]));
  const all = len.reduce((a, b) => a + b, 0);
  let need = Math.min(1, Math.max(0, share)) * all;
  let i = 0;
  while (i < len.length - 1 && (need > len[i]! || len[i]! === 0)) need -= len[i++]!;
  // звено нулевой длины на конце (путь из совпавших точек) — направления нет, ракурс спереди
  const a = dots[i]!;
  const b = dots[i + 1]!;
  const k = len[i]! === 0 ? 0 : Math.min(1, need / len[i]!);
  return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, ...busFacing(b[0] - a[0], b[1] - a[1]) };
}

/** Кривая хода (ease-in-out, два квадрата): с места мягко, у двора мягко; `u` — доля времени 0…1. */
export const easeRide = (u: number): number => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));
/** Обратная к `easeRide`: за какую долю времени автобус проезжает долю пути `share` (кадр Э2.08 — 60 % пути в гости, 35 % — к нам). */
export const easeRideBack = (share: number): number => (share < 0.5 ? Math.sqrt(share / 2) : 1 - Math.sqrt((1 - share) / 2));
/** Доли пути, на которых автобус стоит в кадре Э2.08 (стенд): в гости — 60 %, к нам — 35 % от них (065-Р172). */
export const STAND_SHARE = { away: 0.6, incoming: 0.35 } as const;

/**
 * Автобус через `t` мс езды длиной `ms` по отрезку `leg` (точки пути, порядок — по ходу автобуса: в гости — от нас к ним,
 * к нам — отрезок наоборот). `t ≥ ms` и `ms ≤ 0` («меньше движения») — точка двора, конец пути.
 */
export function rideAt(leg: readonly Pt[], t: number, ms: number): RideAt {
  if (ms <= 0 || t >= ms) return atShare(leg, 1);
  return atShare(leg, easeRide(Math.max(0, t) / ms));
}
