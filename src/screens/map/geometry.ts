/**
 * Линии и места Карты Двора (065 Т8): маршрут, ярлыки дворов, автобус. Привязка кадра к сцене (`H`, `pointOf`) — в
 * `components/home/yardGeometry.ts` (общая с Путём клуба). Чистые функции.
 */
import cfg from '../../content/map-yard.json';
import { pointOf, type Pt } from '../../components/home/yardGeometry';
import { bezierOf } from '../../engine/map';

/** Гладкая линия через точки (Catmull-Rom → кривые Безье, звенья — `bezierOf` движка: по ним же едет автобус), как `smooth` макета. */
export function smooth(pts: readonly Pt[]): string {
  const f = (v: number): string => v.toFixed(1);
  const xy = (p: readonly [number, number]): string => `${f(p[0])} ${f(p[1])}`;
  return bezierOf(pts).reduce((d, [, c1, c2, p2]) => `${d} C${xy(c1)} ${xy(c2)} ${xy(p2)}`, `M${xy(pts[0]!)}`);
}

/** Отрезки пути `from`…`to`-1 одной ломаной (без повтора стыков). */
export const joinRoute = (W: number, from: number, to: number): Pt[] => cfg.route.slice(from, to).flatMap((seg, i) => seg.slice(i ? 1 : 0).map((p) => pointOf(W, p)));

/** Место ярлыка двора `stage` (1…10): точка пути плюс сдвиг `dx`, `dy` из контента. */
export function yardAt(W: number, stage: number): Pt {
  const y = cfg.yards[stage - 1] as { at: number[]; dx?: number; dy?: number };
  const [x, yy] = pointOf(W, y.at);
  return [x + (y.dx ?? 0), yy + (y.dy ?? 0)];
}

/**
 * Точка автобуса на отрезке пути: доля `t` длины ломаной (0…1), `dx` — направление звена по горизонтали (знак — зеркало спрайта).
 * Как `along` макета (`tools/mock-map/league.mjs`): считается по сырым точкам, не по сглаженной кривой.
 */
export function alongPath(pts: readonly Pt[], t: number): { x: number; y: number; dx: number } {
  const len = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]));
  let need = t * len.reduce((a, b) => a + b, 0);
  for (let i = 0; i < len.length; i++) {
    if (need <= len[i]!) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const k = len[i]! === 0 ? 0 : need / len[i]!;
      return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, dx: b[0] - a[0] };
    }
    need -= len[i]!;
  }
  const a = pts[pts.length - 2] ?? pts[0]!;
  const b = pts[pts.length - 1]!;
  return { x: b[0], y: b[1], dx: b[0] - a[0] };
}

/** Полный маршрут от Нашего двора до двора `stage` (1…10), px сцены `W`. */
export const routeTo = (W: number, stage: number): Pt[] => joinRoute(W, 0, stage);

/** Точки отрезка пути к двору `stage` (1…10), px сцены `W`. */
export const legOf = (W: number, stage: number): Pt[] => cfg.route[stage - 1]!.map((p) => pointOf(W, p));

/** Ширина карточки уроков двора (Момент 4, 074 Т8): все 32 названия помещаются в 1 строку на 1920 и 1024. */
export const PICK_CARD_W = 396;
const PICK_EDGE = 12;
const PICK_TAIL_EDGE = 24;

/** Зажатая в границы сцены позиция карточки уроков двора и смещение стрелки `--tail-x` к точке двора. */
export function pickCardBox(W: number, sceneInset: number, at: Pt): { left: number; bottom: number; width: number; tailX: number } {
  const minLeft = PICK_EDGE + sceneInset;
  const maxLeft = Math.max(minLeft, W - sceneInset - PICK_CARD_W - PICK_EDGE);
  const left = Math.min(maxLeft, Math.max(minLeft, Math.round(at[0] - PICK_CARD_W / 2)));
  const tailX = Math.min(PICK_CARD_W - PICK_TAIL_EDGE, Math.max(PICK_TAIL_EDGE, Math.round(at[0] - left)));
  return { left, bottom: Math.round(640 - at[1] + 34), width: PICK_CARD_W, tailX };
}
