/**
 * Сцена-масштаб оболочки (006 по смыслу, 063 К7): вёрстка — в «базовых» px сцены 1024×640, окно любого размера
 * получает множитель `s = min(w/1024, h/640)`. Сцена шире окна по базовым px: ширина `w/s`, высота `h/s`, `zoom: s`.
 * На 1920×1080 — s = 1,6875, ширина 1137,78 (как в макетах ЭБ); на 1024×640 — единица.
 */
export const BASE_W = 1024;
export const BASE_H = 640;

export interface StageBox {
  scale: number;
  /** Ширина сцены в базовых px. */
  width: number;
  /** Высота сцены в базовых px. */
  height: number;
}

export function stageScale(w: number, h: number): StageBox {
  if (!(w > 0) || !(h > 0)) return { scale: 1, width: BASE_W, height: BASE_H };
  const scale = Math.min(w / BASE_W, h / BASE_H);
  return { scale, width: w / scale, height: h / scale };
}

/** Сцена уже этой ширины (базовых px) — «узкая»: кадры макета для 1024 отличаются от кадров для 1920 (ширина сцены 1138). */
export const NARROW_BELOW = 1100;

export const isNarrowStage = (width: number): boolean => width < NARROW_BELOW;

/** Максимальная рабочая ширина игровой сцены — точная пропорция 16:9 при высоте 640 (как на 1920×1080: 1137,78 базовых px). */
export const STAGE_WIDE_MAX = (1920 * 16) / 27;

/** Боковой отступ единой рабочей колонны 16:9 на окнах шире 16:9; меньше полпикселя — 0 (округление 1920×1080 не включает отступ). */
export const stageInsetOf = (width: number): number => ((width - STAGE_WIDE_MAX) / 2 < 0.5 ? 0 : (width - STAGE_WIDE_MAX) / 2);
