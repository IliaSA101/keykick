/**
 * Цвета клуба у людей на трибуне (065 Т7в, Р80) и перекраска спрайтов игроков в надетую форму `wornLook.kit` (06.12):
 * болельщики и команда Дома (`team-k*`, `team-p*`) запечены в синем (~205°), фигуры игроков (`albumPlayer01..08`) и позы Саши (`baseSasha*`) — в зелёном (~120°).
 * Чистые функции без DOM: байты картинки приходят снаружи (экран рисует их через canvas), поэтому проверяются тестом.
 */
import decorCfg from '../../content/decor-repaint.json';
import type { ClubKit } from './section';

/** Диапазон синего в спрайтах (HSV-оттенок в градусах): то, что перекрашиваем; кожа, волосы, белое — вне его. */
const BLUE_FROM = 176;
const BLUE_TO = 268;
const BASE_BLUE = 205;
const BASE_BLUE_EPS = 14;
/** Диапазон зелёного и фирменный зелёный — из общего `content/decor-repaint.json` (без второй копии порогов). */
const GREEN_FROM = decorCfg.green.from;
const GREEN_TO = decorCfg.green.to;
const BRAND_GREEN = decorCfg.brandGreen.hue;
const BRAND_GREEN_EPS = decorCfg.brandGreen.eps;
/** Минимальная насыщенность и яркость цвета формы, чтобы считать его «цветом клуба» (белое, серое, чёрное — нейтральные). */
const MIN_SAT = 0.3;
const MIN_VAL = 0.25;

const HEX = /^#[0-9a-f]{6}$/i;

/** Исходный цвет формы на базовом спрайте: синий (`team-k*`, `team-p*`) или зелёный (`albumPlayer01..08`, `baseSasha*`). */
export type SpriteSource = 'blue' | 'green';

/** Целевой тон перекраски спрайта: цветной оттенок 0…360 или нейтральный (белая, серая, чёрная форма — обесцвечивание с сохранением складок). */
export type SpriteTint = { kind: 'hue'; hue: number } | { kind: 'neutral'; value: number };

const hexHsv = (c: string): [number, number, number] => {
  const n = parseInt(c.slice(1), 16);
  return hsv((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** HSV: оттенок в градусах 0…360, насыщенность и яркость 0…1. */
export function hsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return [h * 60, max === 0 ? 0 : d / max, max];
}

export function rgbOf(h: number, s: number, v: number): [number, number, number] {
  const f = (n: number): number => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

/**
 * Оттенок людей на трибуне по форме клуба: первый «цветной» из тела, второго цвета, рукавов, окантовки.
 * `null` — перекрашивать не надо: цвет клуба — синий (спрайты уже такие) или формы без цвета (белое, серое, чёрное).
 */
export function crowdHue(kit: ClubKit | null | undefined): number | null {
  if (!kit) return null;
  for (const c of [kit.body, kit.alt, kit.sleeves, kit.trim]) {
    if (c === undefined || !HEX.test(c)) continue;
    const [h, s, v] = hexHsv(c);
    if (s < MIN_SAT || v < MIN_VAL) continue;
    return h >= BLUE_FROM && h <= BLUE_TO ? null : Math.round(h);
  }
  return null;
}

/**
 * Цель перекраски спрайта игрока из `source` (синий или зелёный исходник) в форму `kit`:
 * - нейтральный `kit.body` (белая, серая, чёрная: `s < 0.3` или `v < 0.25`) → `{ kind: 'neutral', value }` (синий/зелёный исходник не остаётся цветным);
 * - цветной `kit.body` того же оттенка, что и исходник (±14°) → `null` (перекрашивать не надо);
 * - иной цветной `kit.body` → `{ kind: 'hue', hue }`.
 */
export function kitTint(kit: ClubKit | null | undefined, source: SpriteSource): SpriteTint | null {
  if (!kit || !HEX.test(kit.body)) return null;
  const [h, s, v] = hexHsv(kit.body);
  if (s < MIN_SAT || v < MIN_VAL) return { kind: 'neutral', value: Math.round(v * 100) / 100 };
  const hue = Math.round(h);
  if (source === 'blue' && Math.abs(hue - BASE_BLUE) <= BASE_BLUE_EPS) return null;
  if (source === 'green' && Math.abs(hue - BRAND_GREEN) <= BRAND_GREEN_EPS) return null;
  return { kind: 'hue', hue };
}

/** Короткий ключ цели перекраски для кэша картинок. */
export const tintKey = (tint: SpriteTint): string => (tint.kind === 'hue' ? `h${tint.hue}` : `n${Math.round(tint.value * 100)}`);

/** Общий цикл перекраски пикселей RGBA на месте: `pick` возвращает `[nr, ng, nb, w]` или `null`, если пиксель не трогаем. */
export function repaintPixels(
  data: Uint8ClampedArray,
  pick: (r: number, g: number, b: number, h: number, s: number, v: number, index: number) => [number, number, number, number] | null,
): void {
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) === 0) continue;
    const r = data[i]! / 255;
    const g = data[i + 1]! / 255;
    const b = data[i + 2]! / 255;
    const [h, s, v] = hsv(r, g, b);
    const out = pick(r, g, b, h, s, v, i >> 2);
    if (out === null || out[3] === 0) continue;
    const [nr, ng, nb, w] = out;
    data[i] = Math.round((r + (nr - r) * w) * 255);
    data[i + 1] = Math.round((g + (ng - g) * w) * 255);
    data[i + 2] = Math.round((b + (nb - b) * w) * 255);
  }
}

/** Перекраска пикселей формы спрайта из `source` в `tint` на месте (байты RGBA). Белое, кожа и тени (низкая насыщенность) не трогаются. */
export function recolorSprite(data: Uint8ClampedArray, source: SpriteSource, tint: SpriteTint): void {
  const from = source === 'blue' ? BLUE_FROM : GREEN_FROM;
  const to = source === 'blue' ? BLUE_TO : GREEN_TO;
  repaintPixels(data, (_r, _g, _b, h, s, v) => {
    if (h < from || h > to) return null;
    const w = Math.max(0, Math.min(1, (s * 255 - 50) * 4 / 255));
    if (w === 0) return null;
    if (tint.kind === 'hue') {
      const [nr, ng, nb] = rgbOf(tint.hue, s * 0.92, Math.min(1, v * 1.05));
      return [nr, ng, nb, w];
    }
    // нейтральная форма: обесцвечиваем и масштабируем яркость к kit.body, сохраняя объём складок
    const nv = Math.min(1, Math.max(0, tint.value * (0.4 + 0.7 * v) + (1 - tint.value) * 0.06 * v));
    return [nv, nv, nv, w];
  });
}

/** Перекраска синего в `hue` на месте: байты RGBA (формат ImageData). Вес — насыщенность синего: белое и тени не трогаются. */
export const recolorCrowd = (data: Uint8ClampedArray, hue: number): void => recolorSprite(data, 'blue', { kind: 'hue', hue });
