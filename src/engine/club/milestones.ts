/**
 * Знаки звёздных вех (10 ★ грудь/спина, 20 ★ кант, 80 ★ спина, мини-щит на красных формах) и цветовые правила ТАБУ (071-Р91,
 * Момент 5 и Момент 8 от 17.12). Вынесено из `paint.ts` (073 Т3): чистые функции без Vue и DOM, 0 runtime-циклов.
 */
import cfg from '../../content/decor-repaint.json';
import type { ClubKit } from './section';

export type Rgb = readonly [number, number, number];

/**
 * Что добавляют веха и призовая поверх расцветки (067 Т13 ш6, Р158; 076-Р4b): `kant` — кант в цвет вехи (`kantTrim`), `sheen` — двойной шёлковый луч
 * по корпусу на всех ракурсах (`front`, `back`, `hang`), `stars` — звёзды вехи (`1` над именем на спине, `2` у «Звёздной II» над именем на спине и парой
 * на груди спереди; на красных/бордовых для `2` — два мини-щита); `chest` — знак первой вехи 10 ★ (Момент 19): звезда на груди спереди и над фамилией на спине (если нет своих `stars`).
 */
export interface KitDeco {
  kant?: boolean;
  sheen?: boolean;
  stars?: 1 | 2;
  chest?: boolean;
}

/** Место звезды на корпусе: центр в долях рамки корпуса и радиус в долях её высоты. */
export interface StarSpot {
  u: number;
  v: number;
  r: number;
}

/** Знак вехи на корпусе: место и фигура (`shield` — мини-щит вместо звезды). */
export interface MarkSpot extends StarSpot {
  shield: boolean;
}

/** Стиль вышитого знака вехи: цвет заливки и цвет контрастного ободка `~1.5 px` (Момент 5, 17.12). */
export interface MarkStyle {
  fill: string;
  rim: string;
}

const HEX = /^#[0-9a-f]{6}$/i;
/** Доля узора/фигуры в пикселе — по четырём точкам, чтобы края не шли лесенкой. */
export const SUBPIXELS = [
  [0.25, 0.25],
  [0.75, 0.25],
  [0.25, 0.75],
  [0.75, 0.75],
] as const;

/** Кант и звёзды вех: тёплое золото, белый, серебро, платиново-белый, графит и цвета вышитого ободка (Момент 5, 17.12). */
export const KANT_GOLD = '#eab92f';
export const KANT_WHITE = '#ffffff';
export const KANT_SILVER = '#c3c9d4';
export const KANT_GRAPHITE = '#3a4152';
export const STAR_PLATINUM = '#eef2f7';
export const EMBROIDER_BRONZE = '#6e4b10';
export const EMBROIDER_DARK = '#1c2540';
export const EMBROIDER_LIGHT = '#fff3c4';

export function hexToRgb(hex: string): Rgb {
  if (!HEX.test(hex)) throw new Error(`bad color: ${hex}`);
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Яркость цвета по-простому (0…1). */
export function lightness(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Оттенок цвета 0…360; у серого, белого и почти чёрного оттенка нет — null. */
export function hue(hex: string): number | null {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const c = max - Math.min(r, g, b);
  if (c < 0.25 || max < 0.35) return null;
  const h = max === r ? ((g - b) / c) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return (h * 60 + 360) % 360;
}

/** Относится ли один цвет к голубому/синему диапазону ТАБУ (`195..255°`, Момент 8, 17.12; бирюза и фиолет не входят). */
export function isBluishColor(hex: string | undefined): boolean {
  const h = hex === undefined ? null : hue(hex);
  return h !== null && h >= cfg.bluish.from && h <= cfg.bluish.to;
}

/** Красный или бордо (340…12°) в форме — со звездой ТАБУ (ассоциации): вместо звезды рисуется мини-щит. */
export function hasRed(kit: ClubKit): boolean {
  return [kit.body, kit.alt, kit.sleeves === 'split' ? undefined : kit.sleeves, kit.trim].some((c) => {
    const h = c === undefined ? null : hue(c);
    return h !== null && (h >= 340 || h <= 12);
  });
}

/** Синее семейство формы (`195..255°`, Момент 8, 17.12): хотя бы один цвет формы голубой/синий (без бирюзы и фиолета). */
export function isBluish(kit: ClubKit): boolean {
  return [kit.body, kit.alt, kit.sleeves === 'split' ? undefined : kit.sleeves, kit.trim].some(isBluishColor);
}

/** ТАБУ (В1): жёлтое или золотое рядом с синим на форме — нельзя. Истина, если в форме есть и то, и другое. */
export function yellowWithBlue(kit: ClubKit): boolean {
  const colors = [kit.body, kit.alt, kit.sleeves === 'split' ? undefined : kit.sleeves, kit.trim].filter((c): c is string => c !== undefined);
  const hues = colors.map(hue);
  const yellow = hues.some((h) => h !== null && h >= 38 && h <= 62);
  const blue = hues.some((h) => h !== null && h >= cfg.bluish.from && h <= cfg.bluish.to);
  return yellow && blue;
}

/** Попадает ли точка корпуса (u, v) во второй цвет узора; незнакомый узор — однотонный. */
export function patternAt(pattern: string, u: number, v: number): boolean {
  switch (pattern) {
    case 'stripes':
      return Math.floor(u * 7) % 2 === 1;
    case 'hoops':
      return Math.floor(v * 6.5) % 2 === 1;
    case 'halves':
      return u >= 0.5;
    case 'sash':
      return Math.abs(u - 0.95 * v - 0.02) < 0.11;
    case 'checks':
      return (Math.floor(u * 6) + Math.floor(v * 7)) % 2 === 1;
    default:
      return false;
  }
}

/** Цвет ткани корпуса в точке (u, v) с учётом узора и зеркала на спине. */
export function fabricAt(kit: ClubKit, u: number, v: number, mirror = false): string {
  if (kit.pattern === 'plain' || kit.alt === undefined) return kit.body;
  return patternAt(kit.pattern, mirror ? 1 - u : u, v) ? kit.alt : kit.body;
}

/** Тон вех по расцветке: `white` — золото канта коснулось бы синего (`yellowWithBlue`), форма синего семейства или в ней есть красный/бордо. */
export function milestoneTone(kit: ClubKit): 'gold' | 'white' {
  return yellowWithBlue({ ...kit, trim: KANT_GOLD }) || isBluish(kit) || hasRed(kit) ? 'white' : 'gold';
}

/** Цвет звезды вехи по форме в целом (071-Р15): золото — на не-синих, серебро — на синем семействе `195..255°`. */
export function starTrim(kit: ClubKit): string {
  return isBluish(kit) ? KANT_SILVER : milestoneTone(kit) === 'gold' ? KANT_GOLD : KANT_WHITE;
}

/**
 * Цвет канта вехи 20 ★ (Момент 5, 17.12):
 * - на обычных формах — тёплое золото;
 * - на светлых/белых не-синих рукавах и не-синем корпусе (включая № 5 «Гром», «Комету») — тёплое золото вместо невидимого белого по белому;
 * - на светло-голубом рукаве (`195..255°`, `lightness > 0.6`) — контрастный платиново-графитовый кант;
 * - на остальных синих/красных формах с тёмной тканью — чистый белый.
 */
export function kantTrim(kit: ClubKit): string {
  if (milestoneTone(kit) === 'gold') return KANT_GOLD;
  const sleeves = kit.sleeves === 'split' ? [kit.body, kit.alt ?? kit.body] : [kit.sleeves];
  const sleeveBlue = sleeves.some(isBluishColor);
  const bodyBlue = isBluishColor(kit.body);
  const lightSleeves = sleeves.every((c) => lightness(c) > 0.6);
  if (!sleeveBlue && !bodyBlue && lightSleeves) return KANT_GOLD;
  if (sleeveBlue && lightSleeves) return KANT_GRAPHITE;
  return KANT_WHITE;
}

/**
 * Прожилка двойного наградного канта 20 ★ и звёзд каймы подола (074 Т3, Момент 12, 20.12): контраст к цвету тесьмы `band`.
 * Золотой кант — тёмно-бронзовая; светлый кант на синем семействе `195..255°` — глубокая тёмно-синяя (читается и на белых рукавах № 1),
 * прочий светлый — графитовая; тёмный (графитовый) кант — платиново-белая. Золото сюда не попадает никогда (ТАБУ).
 */
export function kantVein(kit: ClubKit, band: string = kantTrim(kit)): string {
  if (band === KANT_GOLD) return EMBROIDER_BRONZE;
  if (lightness(band) < 0.5) return STAR_PLATINUM;
  return isBluish(kit) ? EMBROIDER_DARK : KANT_GRAPHITE;
}

/**
 * Локальный стиль вышитого знака вехи в точке `(spot.u, spot.v)` (Момент 5, 17.12):
 * проверяет ткань под знаком (центр и края), а не форму целиком. На белом/светлом не-синем полотне (вкл. № 5 «Гром») —
 * тёпло-золотой знак с тёмно-бронзовым ободком; прямо на синем (`195..255°`, палитра № 1) — платиново-белый с глубоким тёмным ободком;
 * на тёмной не-синей ткани — тёплое золото со светлым ободком (на тёмно-красной — белый мини-щит с тёмным ободком).
 */
export function markStyle(kit: ClubKit, spot: MarkSpot, mirror = false): MarkStyle {
  const center = fabricAt(kit, spot.u, spot.v, mirror);
  const r = spot.r;
  const pts: ReadonlyArray<readonly [number, number]> = [
    [spot.u, spot.v],
    [spot.u + r, spot.v],
    [spot.u - r, spot.v],
    [spot.u, spot.v + r],
    [spot.u, spot.v - r],
  ];
  const localBlue = pts.some(([u, v]) => isBluishColor(fabricAt(kit, u, v, mirror)));
  const light = lightness(center) > 0.6;
  if (spot.shield) return { fill: localBlue ? STAR_PLATINUM : KANT_WHITE, rim: EMBROIDER_DARK };
  if (localBlue) return { fill: STAR_PLATINUM, rim: EMBROIDER_DARK };
  return { fill: KANT_GOLD, rim: light ? EMBROIDER_BRONZE : EMBROIDER_LIGHT };
}

/**
 * Знаки вех на корпусе (071-Р15, Момент 19, 076-Р4b):
 * - спереди: при `deco.stars === 2` («Звёздная II») — пара знаков на груди; иначе при `deco.chest` — один знак 10 ★ (у «champ» — слева от своей звезды);
 * - на спине: при `deco.stars === 2` — два знака над фамилией (у красных/бордовых по ТАБУ — два мини-щита); при `deco.stars === 1` — одна звезда
 *   (на красных/бордовых не рисуется); без `deco.stars` — один знак вехи 10 ★ (`shield: red`).
 */
export function milestoneMarks(kit: ClubKit, deco: KitDeco, front: boolean): MarkSpot[] {
  const red = hasRed(kit);
  if (front) {
    if (deco.stars === 2) {
      const baseU = kit.pattern === 'champ' ? 0.32 : 0.68;
      return [baseU - 0.065, baseU + 0.065].map((u) => ({ u, v: 0.24, r: 0.045, shield: red }));
    }
    return deco.chest === true ? [{ u: kit.pattern === 'champ' ? 0.32 : 0.68, v: 0.24, r: 0.055, shield: red }] : [];
  }
  if (deco.stars !== undefined) {
    if (deco.stars === 2) return [0.4, 0.6].map((u) => ({ u, v: 0.07, r: 0.05, shield: red }));
    if (red) return [];
    return [{ u: 0.5, v: 0.07, r: 0.05, shield: false }];
  }
  return deco.chest === true ? [{ u: 0.5, v: 0.07, r: 0.05, shield: red }] : [];
}

/** Расстояние от точки до отрезка. */
export function segDist(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** Вершины пятиконечной звезды радиуса r (вершина вверх, внутренний радиус 0,45 r). */
function starPts(r: number): readonly (readonly [number, number])[] {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 1 ? r * 0.45 : r;
    pts.push([rr * Math.cos(a), rr * Math.sin(a)]);
  }
  return pts;
}

/** Вершины мини-щита радиуса r: плоский верх, острый низ. */
function shieldPts(r: number): readonly (readonly [number, number])[] {
  return [[-0.8 * r, -r], [0.8 * r, -r], [0.8 * r, 0.1 * r], [0, r], [-0.8 * r, 0.1 * r]];
}

/** Лежит ли точка (dx, dy) внутри многоугольника `pts` (чётность пересечений луча). */
function inPoly(pts: readonly (readonly [number, number])[], dx: number, dy: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i] ?? [0, 0];
    const [xj, yj] = pts[j] ?? [0, 0];
    if (yi > dy !== yj > dy && dx < ((xj - xi) * (dy - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Минимальное расстояние от точки (dx, dy) до контура многоугольника `pts`. */
function polyEdgeDist(pts: readonly (readonly [number, number])[], dx: number, dy: number): number {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i] ?? [0, 0];
    const [xj, yj] = pts[j] ?? [0, 0];
    const d = segDist(dx, dy, xi, yi, xj, yj);
    if (d < best) best = d;
  }
  return best;
}

/** Лежит ли точка (dx, dy) от центра в пятиконечной звезде радиуса r (вершина вверх, внутренний радиус 0,45 r). */
export function inStar(dx: number, dy: number, r: number): boolean {
  return inPoly(starPts(r), dx, dy);
}

/** Доля пикселя (x, y) внутри звезды/щита с центром (cx, cy) и радиусом rad; далёкие пиксели отбрасываются сразу. */
export function starCover(x: number, y: number, cx: number, cy: number, rad: number, shield = false): number {
  if (Math.abs(x - cx) > rad + 1 || Math.abs(y - cy) > rad + 1) return 0;
  const pts = shield ? shieldPts(rad) : starPts(rad);
  let k = 0;
  for (const [dx, dy] of SUBPIXELS) if (inPoly(pts, x + dx - cx, y + dy - cy)) k += 0.25;
  return k;
}

/** Предрассчитанный знак вехи для быстрого попиксельного рендера с равномерным вышитым ободком `~1.5 px`. */
export interface PreparedMark {
  cx: number;
  cy: number;
  rad: number;
  rimPx: number;
  pts: readonly (readonly [number, number])[];
  fill: Rgb;
  rim: Rgb;
}

/** Подготовить знак вехи к попиксельной отрисовке (вершины многоугольника и RGB-цвета считаются один раз на знак). */
export function prepareMark(cx: number, cy: number, rad: number, rimPx: number, shield: boolean, style: MarkStyle): PreparedMark {
  return {
    cx,
    cy,
    rad,
    rimPx,
    pts: shield ? shieldPts(rad) : starPts(rad),
    fill: hexToRgb(style.fill),
    rim: hexToRgb(style.rim),
  };
}

/**
 * Отрисовка знака вехи с равномерным контрастным вышитым ободком `~1.5 px` в пиксель `i` буфера `out` (Момент 5, 17.12).
 * Складки ткани (`shade`) передаются через `dim`.
 */
export function blendMarkPixel(out: Uint8ClampedArray, i: number, x: number, y: number, m: PreparedMark, dim: number): void {
  const bound = m.rad + m.rimPx + 1;
  if (Math.abs(x - m.cx) > bound || Math.abs(y - m.cy) > bound) return;
  let inner = 0;
  let outer = 0;
  for (const [dx, dy] of SUBPIXELS) {
    const px = x + dx - m.cx;
    const py = y + dy - m.cy;
    if (inPoly(m.pts, px, py)) {
      inner += 0.25;
      outer += 0.25;
    } else if (polyEdgeDist(m.pts, px, py) <= m.rimPx) {
      outer += 0.25;
    }
  }
  if (outer <= 0) return;
  const edge = outer - inner;
  for (let c = 0; c < 3; c++) {
    const bg = (out[i + c] ?? 0) * (1 - outer);
    out[i + c] = Math.round(bg + 255 * dim * ((m.rim[c] ?? 0) * edge + (m.fill[c] ?? 0) * inner));
  }
}
