/**
 * Поле Мини-футбола (Момент 19 Вариант А; кадры Э4.21–25, 42, 43): слои стадиона, динамическая расстановка в 3 фазах
 * (начало атаки / продвижение вперёд / контратака соперника) и чистая геометрия стрелок паса, блока и перехвата.
 * Координаты — пиксели картинки 1920×1072; все фишки держатся в коридоре y_p4 ∈ [125..380], чтобы никогда не наезжать на подписи ворот.
 */
import type { ArtKey } from '../../art/assets';
import type { FoeAttack } from '../../engine/base/games/mini';

export const IW = 1920;
export const IH = 1072;
export const VIEW = '140 52 1640 976';

/** Вещи кольца вокруг газона по ступеням «Коробки». */
export const RING: readonly { art: ArtKey; at: readonly [number, number, number, number]; step: number }[] = [
  { art: 'baseRingBenches', at: [321, 905, 504, 147], step: 3 },
  { art: 'baseRingFence', at: [278, 16, 1360, 978], step: 4 },
  { art: 'baseRingStands', at: [510, 50, 898, 176], step: 5 },
  { art: 'baseRingBoard', at: [1542, 398, 150, 276], step: 6 },
  { art: 'baseRingLights', at: [268, 18, 1386, 204], step: 7 },
  { art: 'baseRingFlags', at: [190, 828, 1542, 214], step: 8 },
  { art: 'baseRingStand', at: [1096, 901, 430, 171], step: 9 },
];

/** Основа газона по ступеням (036-Р44). */
export const turfOf = (built: number): ArtKey => (built < 2 ? 'baseFieldBare' : built < 4 ? 'baseFieldWorn' : built < 5 ? 'baseFieldPatch' : 'baseFieldGoals');

/** Серые полосы под золотыми воротами (ТАБУ, 036-Р57). */
export const KERBS: readonly (readonly [number, number])[] = [[364, 402], [1518, 1556]];

export interface Pt { x: number; y: number }
type XY = readonly [number, number];

/** Координаты макета П4 (840×500, линии 40…800 × 40…460) → пиксели картинки поля. */
export const at = ([x, y]: XY): Pt => ({ x: Math.round(433 + ((x - 40) / 760) * 1054), y: Math.round(232 + ((y - 40) / 420) * 630) });

/** Базовая расстановка n×n (старт розыгрыша): защитники соперника стоят на перекрытых коридорах, оставляя открытый пас чистым. */
export const SPOTS: Record<number, { our: readonly XY[]; rv: readonly XY[] }> = {
  2: { our: [[260, 255], [665, 250]], rv: [[455, 160], [545, 345]] },
  3: { our: [[240, 260], [455, 145], [665, 260]], rv: [[465, 260], [565, 175], [565, 345]] },
  4: { our: [[230, 255], [435, 138], [435, 372], [665, 255]], rv: [[340, 315], [475, 255], [565, 170], [565, 340]] },
};

/** Продвинутая расстановка атаки (после паса в полузащиту / подготовки Фланга): все y строго внутри газона ниже подписей ворот. */
export const WING_SPOTS: Record<number, readonly XY[]> = {
  2: [[350, 185], [670, 235]],
  3: [[320, 245], [490, 150], [670, 260]],
  4: [[305, 255], [495, 145], [495, 365], [670, 255]],
};

const ADVANCE_RV: Record<number, readonly XY[]> = {
  2: [[505, 175], [565, 345]],
  3: [[435, 325], [565, 345], [600, 165]],
  4: [[405, 255], [525, 255], [595, 165], [595, 345]],
};

/** Фишка П4 (радиус 25) → радиус 35 в пикселях картинки. */
export const PIECE_SCALE = 1.4;
/** Зона удара: у ворот справа. */
export const ZONE = { x: 1210, y: 362, w: 214, h: 348 };
/** Мяч рядом с фишкой-владельцем. */
export const ballAt = (p: Pt, left = false): Pt => ({ x: p.x + (left ? -48 : 48), y: p.y + 24 });

/** Координаты створа правых и левых ворот и позиций вратарей. */
export const RIGHT_GOAL: Pt = { x: 1512, y: 536 };
export const LEFT_GOAL: Pt = { x: 404, y: 536 };
export const LEFT_GK: Pt = { x: 432, y: 536 };
export const RIGHT_GK: Pt = { x: 1474, y: 536 };

/** Отразить координату по вертикали относительно оси поля y = 255 (для зеркального блока верхнего края в 4×4). */
const mirrorY = ([x, y]: XY): XY => [x, 510 - y];

/** Динамическая расстановка наших и соперников в текущей фазе матча. */
export function layoutOf(opts: { size: number; holder: number; prepared?: boolean | undefined; blocked?: number | null | undefined; foe?: FoeAttack | null | undefined }): { our: Pt[]; foes: Pt[] } {
  const n = Math.max(2, Math.min(4, opts.size));
  const base = SPOTS[n] ?? SPOTS[2]!;

  // Фаза контратаки соперника: выделенные непересекающиеся слоты у наших левых ворот без свалки фишек и перекрытия стрелки угрозы.
  if (opts.foe != null) {
    const f = opts.foe;
    const close = f.stepsLeft <= 1;
    const foeHolderXY: XY = close ? [245, 260] : [410, 260];
    const foeSup: readonly XY[] = close
      ? [[395, 155], [395, 365], [515, 260]]
      : [[515, 155], [515, 365], [575, 260]];
    const ourGuardXY: XY = close ? [175, 175] : [335, 175];
    const ourSup: readonly XY[] =
      n === 2
        ? [[665, 260]]
        : n === 3
          ? (close ? [[175, 345], [655, 260]] : [[225, 345], [665, 260]])
          : (close ? [[175, 345], [295, 360], [655, 260]] : [[225, 345], [410, 365], [665, 260]]);
    let k = 0;
    const foesXY: XY[] = base.rv.map((_, i) => (i === f.holder ? foeHolderXY : foeSup[k++]!));
    let m = 0;
    const ourXY: XY[] = base.our.map((_, i) => (i === f.guard ? ourGuardXY : ourSup[m++]!));
    return { our: ourXY.map(at), foes: foesXY.map(at) };
  }

  // Фаза продвинутой атаки (пас в полузащиту / подготовка Фланга): вся группа плавно выдвигается вперёд.
  const advanced = opts.prepared === true || (n >= 3 && opts.holder > 0);
  const ourXY = advanced ? (WING_SPOTS[n] ?? base.our) : base.our;
  let rvXY = advanced ? (ADVANCE_RV[n] ?? base.rv) : base.rv;
  if (!advanced && n === 4 && opts.blocked === 1) rvXY = base.rv.map(mirrorY);
  return { our: ourXY.map(at), foes: rvXY.map(at) };
}

export interface ArrowShape { line: string; head: string }

/** Стрелка между двумя точками; если на прямой мешает фишка ближе 80 px, мягко огибает её квадратичной дугой Безье. */
export function buildArrow(from: Pt, to: Pt, obstacles: readonly Pt[], startPad = 50, endPad = 56): ArrowShape | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < startPad + endPad + 12) return null;
  const ux = dx / len;
  const uy = dy / len;
  let hitPerp: number | null = null;
  for (const o of obstacles) {
    const ox = o.x - from.x;
    const oy = o.y - from.y;
    const proj = (ox * ux + oy * uy) / len;
    if (proj <= 0.1 || proj >= 0.9) continue;
    const perp = ox * -uy + oy * ux;
    if (Math.abs(perp) < 80 && (hitPerp === null || Math.abs(perp) < Math.abs(hitPerp))) hitPerp = perp;
  }
  if (hitPerp === null) {
    const sx = from.x + ux * startPad;
    const sy = from.y + uy * startPad;
    const tx = to.x - ux * endPad;
    const ty = to.y - uy * endPad;
    const bx = tx - ux * 20;
    const by = ty - uy * 20;
    return {
      line: `M${sx.toFixed(1)} ${sy.toFixed(1)}L${(tx - ux * 8).toFixed(1)} ${(ty - uy * 8).toFixed(1)}`,
      head: `${tx.toFixed(1)},${ty.toFixed(1)} ${(bx - uy * 11).toFixed(1)},${(by + ux * 11).toFixed(1)} ${(bx + uy * 11).toFixed(1)},${(by - ux * 11).toFixed(1)}`,
    };
  }
  const side = hitPerp >= 0 ? -1 : 1;
  const cx = (from.x + to.x) / 2 + -uy * side * 120;
  const cy = Math.max(300, Math.min(790, (from.y + to.y) / 2 + ux * side * 120));
  const sl = Math.hypot(cx - from.x, cy - from.y) || 1;
  const sx = from.x + ((cx - from.x) / sl) * startPad;
  const sy = from.y + ((cy - from.y) / sl) * startPad;
  const el = Math.hypot(to.x - cx, to.y - cy) || 1;
  const eux = (to.x - cx) / el;
  const euy = (to.y - cy) / el;
  const tx = to.x - eux * endPad;
  const ty = to.y - euy * endPad;
  const bx = tx - eux * 20;
  const by = ty - euy * 20;
  return {
    line: `M${sx.toFixed(1)} ${sy.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${(tx - eux * 8).toFixed(1)} ${(ty - euy * 8).toFixed(1)}`,
    head: `${tx.toFixed(1)},${ty.toFixed(1)} ${(bx - euy * 11).toFixed(1)},${(by + eux * 11).toFixed(1)} ${(bx + euy * 11).toFixed(1)},${(by - eux * 11).toFixed(1)}`,
  };
}

/** Найти полосатого защитника, ближайшего к отрезку перекрытого паса `from → to`, чтобы упереть тусклую линию и крестик ✕ ровно в него. */
export function blockerOnLane(from: Pt, to: Pt, foes: readonly Pt[]): Pt {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  let best = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  let bestScore = Infinity;
  for (const f of foes) {
    const t = Math.max(0.15, Math.min(0.85, ((f.x - from.x) * dx + (f.y - from.y) * dy) / (len * len)));
    const px = from.x + dx * t;
    const py = from.y + dy * t;
    const d = Math.hypot(f.x - px, f.y - py);
    if (d < bestScore) {
      bestScore = d;
      best = f;
    }
  }
  return best;
}
