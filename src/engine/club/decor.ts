/**
 * Убранство Дома в цвет клуба (071 Т10, 1.12; 20.11 «серебро у синих»): флаги, растяжка, флажки, сиденья нарисованы в фирменном
 * зелёном с белым и золотом ступеней. Вид по форме клуба — одна функция `decorOf`: оттенок убранства, металл (золото или серебро) и звезда.
 * ТАБУ: золото не касается синего — у синего семейства (синий, бирюзовый, фиолетовый) золото слоёв → серебро; красное со звездой нельзя —
 * у красных и бордовых звезды на флагах нет. Чистые функции без DOM: байты картинки приходят снаружи (canvas экрана), поэтому проверяются тестом.
 */
import cfg from '../../content/decor-repaint.json';
import { hsv, rgbOf } from './crowd';
import { hasRed, isBluish } from './paint';
import type { ClubKit } from './section';

export interface DecorLook {
  /** Оттенок убранства вместо зелёного, 0…360; `null` — форма без цвета или зелёная: убранство как нарисовано. */
  hue: number | null;
  /** Металл слоёв: `silver` у синего семейства, иначе золото ступеней как есть. */
  metal: 'gold' | 'silver';
  /** Звезда на флагах: у красных и бордовых — нет (сцена не рисует золото ступеней 8–10 со звездой, `sceneOf`). */
  star: boolean;
}

/**
 * Пороги перекраски — в `content/decor-repaint.json` (диапазон зелёного и золота в слоях убранства; зелёный образца, 023-Р30): из того же файла
 * читает питоновский двойник `tools/mock-map/decor_repaint.py` для скана ТАБУ, чтобы порогов не было в двух копиях.
 */
const GREEN_FROM = cfg.green.from;
const GREEN_TO = cfg.green.to;
const GOLD_FROM = cfg.gold.from;
const GOLD_TO = cfg.gold.to;
const GOLD_MIN_SAT = cfg.gold.minSat;
const GOLD_MIN_VAL = cfg.gold.minVal;
const BRAND_GREEN = cfg.brandGreen.hue;
const BRAND_GREEN_EPS = cfg.brandGreen.eps;
const HEX = /^#[0-9a-f]{6}$/i;

/** Первый «цветной» оттенок формы (тело, второй цвет, рукава, окантовка); белое, серое и чёрное цвета не дают. */
function kitHue(kit: ClubKit): number | null {
  for (const c of [kit.body, kit.alt, kit.sleeves === 'split' ? undefined : kit.sleeves, kit.trim]) {
    if (c === undefined || !HEX.test(c)) continue;
    const n = parseInt(c.slice(1), 16);
    const [h, s, v] = hsv((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
    if (s >= 0.3 && v >= 0.25) return Math.round(h);
  }
  return null;
}

/** Вид убранства по форме клуба; формы нет (первый запуск, предпросмотр) — как нарисовано. */
export function decorOf(kit: ClubKit | null | undefined): DecorLook {
  if (!kit) return { hue: null, metal: 'gold', star: true };
  const h = kitHue(kit);
  return {
    hue: h === null || Math.abs(h - BRAND_GREEN) <= BRAND_GREEN_EPS ? null : h,
    metal: isBluish(kit) ? 'silver' : 'gold',
    star: !hasRed(kit),
  };
}

/** Слою убранства нужна перекраска (канвас), иначе картинка идёт как есть. */
export const needsRepaint = (look: DecorLook): boolean => look.hue !== null || look.metal === 'silver';

/** Строка для ключа кэша перекрашенной картинки. */
export const lookKey = (look: DecorLook): string => `${look.hue ?? '-'}|${look.metal}`;

/**
 * Перекраска слоя на месте (байты RGBA): зелёное → оттенок клуба (вес — насыщенность, белое и тени не трогаются), золото → серебро
 * (яркость сохраняется, цвет — холодный серый). Вне диапазонов пиксели не меняются.
 */
export function repaintDecor(data: Uint8ClampedArray, look: DecorLook): void {
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) === 0) continue;
    const r = data[i]! / 255;
    const g = data[i + 1]! / 255;
    const b = data[i + 2]! / 255;
    const [h, s, v] = hsv(r, g, b);
    let to: [number, number, number] | null = null;
    let w = 0;
    if (look.hue !== null && h >= GREEN_FROM && h <= GREEN_TO) {
      w = Math.max(0, Math.min(1, ((s * 255 - 50) * 4) / 255));
      to = rgbOf(look.hue, s * 0.92, Math.min(1, v * 1.05));
    } else if (look.metal === 'silver' && h >= GOLD_FROM && h <= GOLD_TO && s >= GOLD_MIN_SAT && v >= GOLD_MIN_VAL) {
      w = Math.min(1, (s - GOLD_MIN_SAT) * 6 + 0.4);
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      to = [y * 0.97, y * 0.99, Math.min(1, y * 1.05)];
    }
    if (to === null || w === 0) continue;
    data[i] = Math.round((r + (to[0] - r) * w) * 255);
    data[i + 1] = Math.round((g + (to[1] - g) * w) * 255);
    data[i + 2] = Math.round((b + (to[2] - b) * w) * 255);
  }
}
