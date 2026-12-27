/**
 * Убранство Дома в цвет клуба (071 Т10, 1.12; Момент 8 от 17.12): флаги, растяжка, флажки, сиденья нарисованы в фирменном
 * зелёном с белым и золотом ступеней. Вид по форме клуба — одна функция `decorOf`: оттенок убранства, металл (золото или серебро) и звезда.
 * ТАБУ: золото не касается синего (`195..255°`, без бирюзы и фиолета) — у синего семейства плоское золото флагов и звезда флага (`gold-*-8`) →
 * серебро, а 3D-позолота железа стадиона (`gold-*-1..7,9,10`) остаётся золотой у всех клубов; у красных и бордовых звезды на флагах нет.
 */
import cfg from '../../content/decor-repaint.json';
import { hsv, repaintPixels, rgbOf } from './crowd';
import { hasRed, isBluish } from './milestones';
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
const GREEN_MIN_SAT = cfg.green.minSat;
const GREEN_SLOPE = cfg.green.slope;
const GOLD_FROM = cfg.gold.from;
const GOLD_TO = cfg.gold.to;
const GOLD_MIN_SAT = cfg.gold.minSat;
const GOLD_MIN_VAL = cfg.gold.minVal;
const GL_TO = cfg.goldLayer.to;
const GL_WRAP = cfg.goldLayer.wrapFrom;
const GL_MIN_SAT = cfg.goldLayer.minSat;
const GL_MIN_VAL = cfg.goldLayer.minVal;
const GL_CUTOFF = cfg.goldLayer.cutoff;
const BRAND_GREEN = cfg.brandGreen.hue;
const BRAND_GREEN_EPS = cfg.brandGreen.eps;
/** Узкий диапазон зелёного и золота для непрозрачных сцен стадиона (`shopYardWhole*`, `awardFullStand*`, 076 Т4a, R1): пороги в `content/decor-repaint.json` (`scene`, `sceneGold`), не трогают газон, деревянные борта и сетку-рабицу. */
const SCENE_GREEN_FROM = cfg.scene.from;
const SCENE_GREEN_TO = cfg.scene.to;
const SCENE_GREEN_MIN_SAT = cfg.scene.minSat;
const DECOR_GOLD = { from: GOLD_FROM, to: GOLD_TO, minSat: GOLD_MIN_SAT, minVal: GOLD_MIN_VAL } as const;
const SCENE_GOLD = { from: cfg.sceneGold.from, to: cfg.sceneGold.to, minSat: cfg.sceneGold.minSat, minVal: cfg.sceneGold.minVal } as const;
const HEX = /^#[0-9a-f]{6}$/i;

interface GoldRange {
  readonly from: number;
  readonly to: number;
  readonly minSat: number;
  readonly minVal: number;
}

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

/** Общая перекраска RGBA на месте по заданным окнам зелёного и золота (`gold`) и опциональной маске пропуска пикселей (`skip`). */
function repaintWith(
  data: Uint8ClampedArray,
  look: DecorLook,
  gFrom: number,
  gTo: number,
  gMinSat: number,
  gold: GoldRange,
  skip?: (idx: number) => boolean,
): void {
  repaintPixels(data, (r, g, b, h, s, v, idx) => {
    if (skip !== undefined && skip(idx)) return null;
    if (look.hue !== null && h >= gFrom && h <= gTo && s >= gMinSat) {
      const w = Math.max(0, Math.min(1, (s - gMinSat) * GREEN_SLOPE));
      const [nr, ng, nb] = rgbOf(look.hue, s * 0.92, Math.min(1, v * 1.05));
      return [nr, ng, nb, w];
    }
    if (look.metal === 'silver' && h >= gold.from && h <= gold.to && s >= gold.minSat && v >= gold.minVal) {
      const w = Math.min(1, (s - gold.minSat) * 6 + 0.4);
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      return [y * 0.97, y * 0.99, Math.min(1, y * 1.05), w];
    }
    return null;
  });
}

/**
 * Перекраска слоя на месте (байты RGBA): зелёное → оттенок клуба (вес — насыщенность, белое и тени не трогаются), золото → серебро
 * (яркость сохраняется, цвет — холодный серый). Вне диапазонов пиксели не меняются.
 */
export function repaintDecor(data: Uint8ClampedArray, look: DecorLook): void {
  repaintWith(data, look, GREEN_FROM, GREEN_TO, GREEN_MIN_SAT, DECOR_GOLD);
}

/**
 * Перекраска непрозрачных сцен стадиона (`shopYardWhole*`, `awardFullStand*`, 076 Т4a, R1):
 * узкий зелёный (`scene`) и узкое золото (`sceneGold`) перекрашивают формы болельщиков, сиденья и флажки,
 * не трогая жёлто-зелёный/солнечный газон (`h 57..68°`), деревянные борта (`h < 28°`) и серую сетку-рабицу;
 * при `skipBanner = true` сохраняет фирменный зелёный впечённого баннера `★★★` (`071-Р93`: без красного со звездой и синего с золотом).
 */
export function repaintSceneThumb(data: Uint8ClampedArray, look: DecorLook, width = 0, height = 0, skipBanner = false): void {
  const skip = skipBanner && width > 0 && height > 0
    ? (() => {
        const [u0, u1] = width > height * 1.2 ? [0.36, 0.47] : [0.26, 0.44];
        return (idx: number): boolean => {
          const u = ((idx % width) + 0.5) / width;
          const v = (Math.floor(idx / width) + 0.5) / height;
          return u >= u0 && u <= u1 && v >= 0.44 && v <= 0.55;
        };
      })()
    : undefined;
  repaintWith(data, look, SCENE_GREEN_FROM, SCENE_GREEN_TO, SCENE_GREEN_MIN_SAT, SCENE_GOLD, skip);
}

/**
 * Сплошное серебрение слоя звезды поверх полотна флага (`gold-*-8.webp`) для синих клубов (`195..255°`, Момент 21; уточнено Момент 8, 17.12):
 * переводит в объёмное холодное серебро весь тёплый золотой/медный диапазон `h ∈ [0..70°] ∪ [345..360°]` при `s ≥ 0.12`, `v ≥ 0.18`,
 * отсекая только зелёную кромку травы (`h > 72°`). 3D-позолота железа (`gold-*-1..7,9,10`) не серебрится.
 */
export function repaintGoldLayer(data: Uint8ClampedArray): void {
  repaintPixels(data, (r, g, b, h, s, v) => {
    if (h > GL_CUTOFF && h < GL_WRAP) return null;
    if ((h <= GL_TO || h >= GL_WRAP) && s >= GL_MIN_SAT && v >= GL_MIN_VAL) {
      const w = Math.min(1, (s - GL_MIN_SAT) * 5 + 0.65);
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      return [y * 0.96, y * 0.99, Math.min(1, y * 1.06), w];
    }
    return null;
  });
}
