/**
 * Координаты Дома (048): кадр печи 1920×1072 → сцена, картинка «cover» по высоте 640. Чистые функции, общие для слоёв сцены,
 * ярлыков и окон. Ширина сцены `W` — в базовых px (1138 на 1920, 1024 на узком окне).
 */
import yard from '../../content/home-yard.json';
import { STAGE_H } from '../../engine/home';
import type { Box, Piece } from '../../app/home/scene';
import { stageInsetOf } from '../shell/stageScale';

export const K = STAGE_H / 1072;
/** Сдвиг картинки по ширине сцены: она по центру. */
export const offOf = (W: number): number => (W - 1920 * K) / 2;
/** Сдвиг сцены 1920×1072 внутри `.stagebox` с боковым отступом `stageInsetOf(W)` (без двойного сдвига). */
export const sceneLeftOf = (W: number): number => offOf(W) - stageInsetOf(W);
/** Видимый край основной картинки на широкой сцене; при обычном cover по высоте — без отступа. */
export const sceneInsetOf = (W: number): number => Math.max(0, offOf(W));
/** Боковая полоса картинки шириной `imgW` (базовые px) на сцене шириной `W`: меньше полпикселя — 0 (ошибка округления на 1920×1080 не включает размытие). */
export const insetOf = (W: number, imgW: number): number => ((W - imgW) / 2 < 0.5 ? 0 : (W - imgW) / 2);
export const sxOf = (W: number, x: number): number => offOf(W) + x * K;
export const syOf = (y: number): number => y * K;
export const pieceStyle = (p: Piece): Record<string, string> => ({ left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.clip !== undefined && p.clip < p.h ? p.clip : p.h}px`, transform: p.flip ? 'scaleX(-1)' : '', ...(p.filter === undefined ? {} : { filter: p.filter }) });

/** Компактные зоны наведения на призрак следующей ступени (`built = 0..8`, Момент 16). */
export function stepHitsOf(built: number): Box[] {
  const s = yard.steps.find((x) => x.n === built);
  return s ? (s.hits as Box[]) : [];
}

/** Рамка вырезки превью следующей ступени для карточки «Что построят» (`built = 0..8`, Момент 16). */
export function stepCropOf(built: number): Box | null {
  const s = yard.steps.find((x) => x.n === built);
  return s ? (s.crop as Box) : null;
}
