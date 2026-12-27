/**
 * Перекраска формы клуба (спека 063 Т6а, К10): чистые функции без DOM — поэтому проверяются тестом.
 * Основа — два слоя одной картинки (`tools/kit_layers.py`, `public/art/kit`):
 *   zones — R = корпус, G = рукава, B = окантовка (доли 0…255);
 *   shade — R = затемнение, G = блик, B = непрозрачность.
 * Цвет пикселя: base = цвет зоны · затемнение; итог = base + (1 − base) · блик. Узор считается в долях рамки корпуса.
 * Знаки вех и цветовые правила ТАБУ вынесены в `milestones.ts` (073 Т3, Момент 5 и Момент 8 от 17.12).
 */
import type { ClubKit } from './section';
import {
  SUBPIXELS,
  blendMarkPixel,
  hexToRgb,
  hasRed,
  isBluish,
  kantTrim,
  kantVein,
  lightness,
  markStyle,
  milestoneMarks,
  patternAt,
  prepareMark,
  segDist,
  starCover,
  yellowWithBlue,
  type KitDeco,
  type PreparedMark,
  type Rgb,
  type StarSpot,
} from './milestones';

export {
  EMBROIDER_BRONZE,
  EMBROIDER_DARK,
  EMBROIDER_LIGHT,
  KANT_GOLD,
  KANT_GRAPHITE,
  KANT_SILVER,
  KANT_WHITE,
  STAR_PLATINUM,
  fabricAt,
  hasRed,
  hexToRgb,
  hue,
  inStar,
  isBluish,
  isBluishColor,
  kantTrim,
  kantVein,
  lightness,
  markStyle,
  milestoneMarks,
  milestoneTone,
  patternAt,
  starTrim,
  yellowWithBlue,
  type KitDeco,
  type MarkSpot,
  type MarkStyle,
  type Rgb,
  type StarSpot,
} from './milestones';

/** Пиксели слоёв в формате ImageData: 4 байта на пиксель, альфа слоя не используется. */
export interface KitLayers {
  width: number;
  height: number;
  zones: Uint8ClampedArray;
  shade: Uint8ClampedArray;
}

/** Буфер холста по фактическому экранному размеру; скрытый холст не рисуем, неизвестный DPR считаем единицей. */
export function canvasPixels(cssWidth: number, cssHeight: number, dpr: number): { w: number; h: number } | null {
  if (!Number.isFinite(cssWidth) || !Number.isFinite(cssHeight) || cssWidth <= 0 || cssHeight <= 0) return null;
  const scale = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  return { w: Math.max(1, Math.round(cssWidth * scale)), h: Math.max(1, Math.round(cssHeight * scale)) };
}

/** Рамка корпуса: узор считается в её долях (u — вправо, v — вниз). `mirror` — вид сзади: левая половина узора оказывается справа. */
export interface BodyBox {
  x0: number;
  y0: number;
  sx: number;
  sy: number;
  mirror?: boolean;
}

/** Сила блика: при 1 светлые места любой формы становились бы чисто белыми. */
export const GLOSS = 0.85;
/** Цвет пикселя без зон: почти чёрный (подошва и мелочи), с затемнением и бликом как у зон. */
export const NO_ZONE = '#1a1a1a';

/**
 * Рамка пикселей слоя, где канал `channel` (0…3) больше `min`; таких нет — null. Общий обход для рамки корпуса
 * (зона R > 128) и рамки предмета (непрозрачность B > 0).
 */
export function channelBounds(data: Uint8ClampedArray, w: number, h: number, channel: number, min: number): { x0: number; x1: number; y0: number; y1: number } | null {
  let x0 = w;
  let x1 = -1;
  let y0 = h;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((data[(y * w + x) * 4 + channel] ?? 0) > min) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
  }
  return x1 < 0 ? null : { x0, x1, y0, y1 };
}

/**
 * Цвет одного пикселя `i` (индекс в байтах): три зоны слоя `zones` смешиваются по весам R, G, B в цвета `colors`,
 * затем затемнение и блик слоя `shade`; в `out` пишутся RGB и непрозрачность. Нет зон — `none` (почти чёрный).
 * Пиксель с нулевой непрозрачностью вызывающий пропускает сам.
 */
export function shadePixel(out: Uint8ClampedArray, i: number, zones: Uint8ClampedArray, shade: Uint8ClampedArray, colors: readonly [Rgb, Rgb, Rgb], none: Rgb): void {
  const wr = (zones[i] ?? 0) / 255;
  const wg = (zones[i + 1] ?? 0) / 255;
  const wb = (zones[i + 2] ?? 0) / 255;
  const sum = wr + wg + wb;
  const dark = (shade[i] ?? 0) / 255;
  const gloss = ((shade[i + 1] ?? 0) / 255) * GLOSS;
  for (let c = 0; c < 3; c++) {
    const mix = sum === 0 ? (none[c] ?? 0) : ((colors[0][c] ?? 0) * wr + (colors[1][c] ?? 0) * wg + (colors[2][c] ?? 0) * wb) / sum;
    const base = mix * dark;
    out[i + c] = Math.round(255 * (base + (1 - base) * gloss));
  }
  out[i + 3] = shade[i + 2] ?? 0;
}

/** Рамка корпуса по зоне R слоя; корпуса нет — ошибка (основа повреждена). */
export function bodyBox(layers: KitLayers, mirror = false): BodyBox {
  const bounds = channelBounds(layers.zones, layers.width, layers.height, 0, 128);
  if (!bounds) throw new Error('kit layers have no body');
  const { x0, x1, y0, y1 } = bounds;
  const box = { x0, y0, sx: 1 / (x1 - x0 + 1), sy: 1 / (y1 - y0 + 1) };
  return mirror ? { ...box, mirror } : box;
}

/** Готовая форма в формате ImageData (RGBA): корпус, рукава (`split` — в цвет своей половины), окантовка, узор и отделка призовой (`decorate`). */
export function paintKit(layers: KitLayers, kit: ClubKit, box: BodyBox = bodyBox(layers), deco: KitDeco = {}): Uint8ClampedArray<ArrayBuffer> {
  const { width: w, height: h, zones: z, shade: s } = layers;
  const out = new Uint8ClampedArray(w * h * 4);
  const split = kit.sleeves === 'split';
  const body = hexToRgb(kit.body);
  const sleeves = split ? body : hexToRgb(kit.sleeves);
  const band = deco.kant === true ? kantTrim(kit) : kit.trim;
  const trim = hexToRgb(band);
  const vein = deco.kant === true ? veinMask(layers, Math.max(2, Math.round(0.03 / box.sy))) : null;
  const veinRgb = hexToRgb(kantVein(kit, band));
  const alt = hexToRgb(kit.alt ?? kit.body);
  const none = hexToRgb(NO_ZONE);
  const tone: [number, number, number] = [0, 0, 0];
  const striped = kit.pattern !== 'plain' && kit.alt !== undefined;
  const across = (x: number): number => {
    const u = (x - box.x0) * box.sx;
    return box.mirror === true ? 1 - u : u;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const opacity = s[i + 2] ?? 0;
      if (opacity === 0) continue;

      const k = striped
        ? SUBPIXELS.reduce((acc, [dx, dy]) => acc + (patternAt(kit.pattern, across(x + dx), (y + dy - box.y0) * box.sy) ? 0.25 : 0), 0)
        : 0;
      const second = split ? (across(x + 0.5) < 0.5 ? body : alt) : sleeves;
      for (let c = 0; c < 3; c++) tone[c] = (body[c] ?? 0) + ((alt[c] ?? 0) - (body[c] ?? 0)) * k;
      shadePixel(out, i, z, s, [tone, second, trim], none);
      const cover = vein === null ? 0 : (vein[y * w + x] ?? 0) * ((z[i + 2] ?? 0) / 255);
      if (cover > 0) {
        const dim = (s[i] ?? 0) / 255;
        for (let c = 0; c < 3; c++) out[i + c] = Math.round((out[i + c] ?? 0) * (1 - cover) + 255 * (veinRgb[c] ?? 0) * dim * cover);
      }
    }
  }
  decorate(out, layers, kit, box, deco);
  return out;
}

// ---------- двойной наградной кант 20 ★ (074 Т3, Момент 12) ----------

/** Кэш масок прожилки по слою зон (слои общие на все формы): маска зависит от слоя и окна, а не от расцветки. */
const VEIN_CACHE = new WeakMap<Uint8ClampedArray, { reach: number; mask: Float32Array }>();

/**
 * Тонкая прожилка посередине полос канта (зона B слоя): расстояние `d` от каждого пикселя тесьмы до края зоны (фаска 1 / √2),
 * середина полосы — там, где `d` равно максимуму `M` в окне `reach` (окно шире полуширины полосы). Покрытие прожилки — `1…0` по
 * `M − d` (полуширина ~`reach/12` px, край без лесенки); у обрывков тоньше 6 px (стыки воротника) прожилки нет.
 */
export function veinMask(layers: KitLayers, reach: number): Float32Array {
  const hit = VEIN_CACHE.get(layers.zones);
  if (hit && hit.reach === reach) return hit.mask;
  const { width: w, height: h, zones } = layers;
  const dist = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) dist[p] = (zones[p * 4 + 2] ?? 0) > 128 ? 1e6 : 0;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : (dist[y * w + x] ?? 0));
  const SQ = Math.SQRT2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if ((dist[p] ?? 0) === 0) continue;
      dist[p] = Math.min(dist[p] ?? 0, at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + SQ, at(x + 1, y - 1) + SQ);
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const p = y * w + x;
      if ((dist[p] ?? 0) === 0) continue;
      dist[p] = Math.min(dist[p] ?? 0, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + SQ, at(x - 1, y + 1) + SQ);
    }
  }
  const peak = maxFilter(maxFilter(dist, w, h, reach, true), w, h, reach, false);
  const half = Math.max(0.75, reach / 12);
  const mask = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const d = dist[p] ?? 0;
    const m = peak[p] ?? 0;
    if (d > 0 && m >= 3) mask[p] = Math.max(0, Math.min(1, half + 0.5 - (m - d)));
  }
  VEIN_CACHE.set(layers.zones, { reach, mask });
  return mask;
}

/** Максимум в окне радиуса `r` вдоль строк (`horizontal`) или столбцов — один из двух проходов квадратного окна. */
function maxFilter(src: Float32Array, w: number, h: number, r: number, horizontal: boolean): Float32Array {
  const out = new Float32Array(w * h);
  const [outer, inner] = horizontal ? [h, w] : [w, h];
  for (let a = 0; a < outer; a++) {
    for (let b = 0; b < inner; b++) {
      let best = 0;
      for (let k = Math.max(0, b - r); k <= Math.min(inner - 1, b + r); k++) best = Math.max(best, src[horizontal ? a * w + k : k * w + a] ?? 0);
      out[horizontal ? a * w + b : b * w + a] = best;
    }
  }
  return out;
}

/** Число и места звёзд окантовки подола: по `u` от 0.15 до 0.85, центр на `v = 0.98`. */
export const HEM_STARS = Array.from({ length: 8 }, (_, k) => 0.15 + (0.7 * k) / 7);

/** Звёзды окантовки подола (`v ∈ [0.96…1.0]`, `HEM_STARS`): стиль каждой звезды считается локально по ткани под ней (`markStyle`), чтобы на синей ленте `sash` звезда была платиновой (ТАБУ); на красном/бордовом — нет. */
function hemStars(kit: ClubKit, deco: KitDeco, box: BodyBox, rimPx: number, front: boolean): PreparedMark[] {
  if (deco.kant !== true || hasRed(kit)) return [];
  const bw = 1 / box.sx;
  const bh = 1 / box.sy;
  return HEM_STARS.map((u) => prepareMark(box.x0 + bw * u, box.y0 + bh * 0.98, bh * 0.016, rimPx, false, markStyle(kit, { u, v: 0.98, r: 0.016, shield: false }, !front)));
}

// ---------- отделка призовых и вех (Э2К.16, 18, 19; код макета tools/mock-collection/kits.mjs) ----------

/** Узоры, которых нет в `patternAt`: рисуются поверх ткани `decorate`. */
export const OVERLAY_PATTERNS = ['stars', 'champ', 'chevron'] as const;
/** Цвета шеврона «Бирюзовый»: белая «V» и тонкий кант (050-Р48). */
export const CHEVRON = { fill: '#f4f6f6', kant: '#0d3b4f' } as const;

/** Звёзды узора: «stars» — семь вразброс, «champ» — одна у плеча; прочие узоры звёзд не имеют. */
export function starSpots(pattern: string): StarSpot[] {
  if (pattern === 'stars') {
    return [[0.28, 0.3], [0.66, 0.22], [0.5, 0.48], [0.24, 0.66], [0.74, 0.62], [0.46, 0.84], [0.8, 0.88]].map(([u, v]) => ({ u: u ?? 0, v: v ?? 0, r: 0.065 }));
  }
  return pattern === 'champ' ? [{ u: 0.68, v: 0.24, r: 0.07 }] : [];
}

/** Доля 0…1 для края радиуса r на расстоянии d: край без лесенки. */
const edge = (d: number, r: number): number => Math.max(0, Math.min(1, r - d + 0.5));

/**
 * Отделка поверх готовой ткани `out` (меняет её на месте): звёзды «stars» и «champ» (цвет `alt` умножается на ткань — складки остаются)
 * и золотая полоса «champ»; шеврон «chevron» — белая «V» с тонким кантом, только спереди; двойной шёлковый луч `deco.sheen` на всех
 * ракурсах (`front`, `back`, `hang`, 076-Р4b: на синих формах — строго белый/платиновый, на светлой ткани — с мягкой оттеняющей кромкой);
 * у шеврона без `deco.sheen` — мягкий блик только спереди; знаки вех (`milestoneMarks`, Момент 5 от 17.12, 076-Р4b).
 */
export function decorate(out: Uint8ClampedArray, layers: KitLayers, kit: ClubKit, box: BodyBox, deco: KitDeco): void {
  const { width: w, height: h, zones, shade } = layers;
  const bw = 1 / box.sx;
  const bh = 1 / box.sy;
  const front = box.mirror !== true;
  const spots = starSpots(kit.pattern);
  const fill = hexToRgb(kit.alt ?? kit.trim);
  const chevron = front && kit.pattern === 'chevron';
  const plain = { ...kit, pattern: 'plain' };
  const white = chevron ? paintKit(layers, { ...plain, body: CHEVRON.fill }, box) : null;
  const dark = chevron ? paintKit(layers, { ...plain, body: CHEVRON.kant }, box) : null;
  const tip = [box.x0 + bw * 0.5, box.y0 + bh * 0.47] as const;
  const arms = [[box.x0 + bw * 0.1, box.y0], [box.x0 + bw * 0.9, box.y0]] as const;
  const half = bw * 0.1;
  const rim = Math.max(2, bw * 0.022);
  const gain = kit.pattern === 'chevron' ? 0.6 : 1;
  const bluish = isBluish(kit);
  const rimPx = Math.max(1.5, bh * 0.006);
  const marks = [
    ...milestoneMarks(kit, deco, front).map((s) => prepareMark(box.x0 + bw * s.u, box.y0 + bh * s.v, bh * s.r, rimPx, s.shield, markStyle(kit, s, !front))),
    ...hemStars(kit, deco, box, rimPx, front),
  ];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if ((out[i + 3] ?? 0) === 0) continue;
      const body = (zones[i] ?? 0) / 255;
      for (const s of spots) {
        const k = starCover(x, y, box.x0 + bw * s.u, box.y0 + bh * s.v, bh * s.r);
        for (let c = 0; c < 3; c++) out[i + c] = Math.round((out[i + c] ?? 0) * (1 - k + k * (fill[c] ?? 0)));
      }
      if (kit.pattern === 'champ' && y >= box.y0 + bh * 0.9 && y < box.y0 + bh * 0.935) {
        for (let c = 0; c < 3; c++) out[i + c] = Math.round((out[i + c] ?? 0) * (fill[c] ?? 0));
      }
      if (white !== null && dark !== null && body > 0) {
        const d = Math.min(segDist(x + 0.5, y + 0.5, arms[0][0], arms[0][1], tip[0], tip[1]), segDist(x + 0.5, y + 0.5, arms[1][0], arms[1][1], tip[0], tip[1]));
        blendChevron(out, i, edge(d, half + rim) * body, edge(d, half) * body, dark, white);
      }
      if ((deco.sheen === true || chevron) && body > 0) {
        const t = ((x - 0.25 * w) * 0.5 * w + y * h) / ((0.5 * w) ** 2 + h * h);
        if (deco.sheen === true) blendSheen(out, i, t, gain, body, bluish);
        else blendChevronSheen(out, i, t, gain, body);
      }
      const dim = (shade[i] ?? 0) / 255;
      for (const m of marks) blendMarkPixel(out, i, x, y, m, dim);
    }
  }
}

/** Прежний мягкий косой блик только спереди для шеврона без `deco.sheen` (вынесено под max-depth: 4). */
function blendChevronSheen(out: Uint8ClampedArray, i: number, t: number, gain: number, body: number): void {
  const a = (t < 0.3 || t > 0.7 ? 0 : t < 0.46 ? ((t - 0.3) / 0.16) * 0.55 : t < 0.5 ? 0.55 + ((t - 0.46) / 0.04) * 0.25 : t < 0.54 ? 0.8 - ((t - 0.5) / 0.04) * 0.25 : 0.55 - ((t - 0.54) / 0.16) * 0.55) * gain * body;
  for (let c = 0; c < 3; c++) out[i + c] = Math.round((out[i + c] ?? 0) * (1 - a) + 255 * a);
}

/** Сила полосы с плавными краями вокруг центра `center` полуширины `half`. */
const sheenBand = (u: number, center: number, half: number, peak: number): number => {
  const d = Math.abs(u - center);
  return d >= half ? 0 : (1 - d / half) ** 1.4 * peak;
};

/** Профиль двойного шёлкового луча `deco.sheen` (076-Р4b): основной и тонкий спутник с зазором + кромка для светлой ткани. */
function sheenProfile(t: number): { ray: number; edge: number } {
  const ray = Math.max(sheenBand(t, 0.44, 0.085, 0.78), sheenBand(t, 0.61, 0.048, 0.56));
  const trough = Math.max(sheenBand(t, 0.34, 0.045, 0.34), sheenBand(t, 0.535, 0.038, 0.36), sheenBand(t, 0.675, 0.04, 0.28));
  return { ray, edge: trough };
}

/** Смешивание двойного луча `deco.sheen`: на синих (ТАБУ) — строго белый/платиновый свет и холодная серебристая кромка. */
function blendSheen(out: Uint8ClampedArray, i: number, t: number, gain: number, body: number, bluish: boolean): void {
  const { ray, edge: edgeA } = sheenProfile(t);
  if (ray <= 0 && edgeA <= 0) return;
  const lum = (0.2126 * (out[i] ?? 0) + 0.7152 * (out[i + 1] ?? 0) + 0.0722 * (out[i + 2] ?? 0)) / 255;
  const lightK = Math.max(0, Math.min(1, (lum - 0.55) / 0.35));
  const sa = edgeA * lightK * gain * body;
  const ra = ray * gain * body;
  const edgeRgb: readonly [number, number, number] = bluish ? [146, 164, 196] : [170, 176, 188];
  const rayRgb: readonly [number, number, number] = bluish ? [250, 253, 255] : [255, 255, 255];
  for (let c = 0; c < 3; c++) {
    const shaded = (out[i + c] ?? 0) * (1 - sa) + (edgeRgb[c] ?? 0) * sa;
    out[i + c] = Math.round(shaded * (1 - ra) + (rayRgb[c] ?? 0) * ra);
  }
}

/** Смешивание пикселя шеврона с кантом поверх корпуса (вынесено из decorate под max-depth: 4, Ц4.0b). */
function blendChevron(out: Uint8ClampedArray, i: number, outer: number, inner: number, dark: Uint8ClampedArray, white: Uint8ClampedArray): void {
  if (outer <= 0) return;
  for (let c = 0; c < 3; c++) {
    out[i + c] = Math.round((out[i + c] ?? 0) * (1 - outer) + (dark[i + c] ?? 0) * (outer - inner) + (white[i + c] ?? 0) * inner);
  }
}

/**
 * Цвет имени и номера на форме или фишке: по светлой форме — тёмно-графитовый `#1f1f1f` с белой обводкой,
 * по тёмной — белый. Принимает как полный `ClubKit`, так и цвет полотна `body` (Момент 6, 13.12).
 */
export function shirtInk(kit: ClubKit | string): { fill: string; outline: string } {
  const l = typeof kit === 'string'
    ? lightness(kit)
    : kit.pattern === 'plain' ? lightness(kit.body) : (lightness(kit.body) + lightness(kit.alt ?? kit.body)) / 2;
  return l > 0.55 ? { fill: '#1f1f1f', outline: '#ffffff' } : { fill: '#ffffff', outline: '#1f1f1f' };
}

/**
 * Ободок фишки / кант плашки цвета клуба (Момент 6, 13.12): второй цвет формы `trim`, если он контрастен
 * к `body` по светлоте (`≥ 0.22`) и не нарушает ТАБУ `071-Р91` (жёлтое/золотое с синим). Иначе — контрастный
 * тёмно-графитовый `#1f1f1f` на светлом или белый `#ffffff` на тёмном.
 */
export function pieceRim(body: string, trim?: string): string {
  const fallback = lightness(body) > 0.55 ? '#1f1f1f' : '#ffffff';
  if (!trim) return fallback;
  if (Math.abs(lightness(body) - lightness(trim)) < 0.22) return fallback;
  if (yellowWithBlue({ pattern: 'plain', body, sleeves: body, trim })) return fallback;
  return trim;
}
