/**
 * Конфетти на победе (065 Т10в, кадры Э1.22/.32; 061 Т10, решение 24.11 п. 4 / 05.12):
 * 160 детерминированных от зерна обрывков с непрерывной интенсивностью `sin²` (цикл ≈ 4,15 с),
 * физикой бумаги (вылет с торможением воздухом, боковой маятник, 3D-переворот с бликом,
 * 3 формы и 2 плана глубины) и плавным исчезновением за плашкой «Победа».
 * Первые 38 базовых координат сохраняют принятую статичную раскладку (зерно 7).
 * Палитра без нарушения ТАБУ цвета: только золото, белый и фирменный зелёный (синего и красного нет).
 */

export interface Piece {
  /** Слева, px сцены (полоса 740 px). */
  left: number;
  /** Сверху, px полосы (высота 160) — используется для статичного кадра и reduced motion. */
  top: number;
  /** Цвет обрывка. */
  color: string;
  /** Начальный поворот, градусы. */
  rot: number;
}

export const CONFETTI_COLORS = ['#f4c24a', '#ffffff', '#3cb85a', '#e8e8e8', '#7ad67f', '#d9a63a'] as const;
export const CONFETTI_COUNT = 160;
export const CONFETTI_EMIT_MS = 2820;
export const CONFETTI_SHAPES = ['rect', 'diamond', 'ribbon'] as const;

export type ConfettiShape = (typeof CONFETTI_SHAPES)[number];
export type ConfettiDepth = 0 | 1;

export interface ConfettiPiece extends Piece {
  /** Момент старта, мс (непрерывное распределение sin²). */
  delay: number;
  /** Длительность полёта обрывка, мс. */
  duration: number;
  /** Целевая координата y внизу ворот, px (210…230, за плашкой «Победа»). */
  fallTo: number;
  /** Форма обрывка: прямоугольник, ромб или короткая серпантин-лента. */
  shape: ConfettiShape;
  /** План глубины: 0 — дальний (меньше и мягче), 1 — ближний (крупнее и быстрее). */
  depth: ConfettiDepth;
  /** Базовая ширина обрывка, px. */
  width: number;
  /** Базовая высота обрывка, px. */
  height: number;
  /** Начальная горизонтальная скорость вылета, px/с. */
  vx0: number;
  /** Начальная вертикальная скорость вылета, px/с (тормозится воздухом). */
  vy0: number;
  /** Установившаяся скорость планирования, px/с. */
  vt: number;
  /** Коэффициент сопротивления воздуха, 1/с. */
  drag: number;
  /** Амплитуда бокового маятника, px. */
  swayAmp: number;
  /** Угловая частота маятника, рад/с. */
  swayFreq: number;
  /** Начальная фаза маятника, рад. */
  swayPhase: number;
  /** Скорость вращения в плоскости, рад/с. */
  spin: number;
  /** Скорость 3D-переворота бумажки, рад/с. */
  flipSpeed: number;
  /** Начальная фаза 3D-переворота, рад. */
  flipPhase: number;
}

/** Состояние одного обрывка в момент времени `t` (мс) для 60 fps отрисовки и тестов. */
export interface ConfettiSample {
  visible: boolean;
  x: number;
  y: number;
  angle: number;
  scaleY: number;
  alpha: number;
  /** Интенсивность мягкого блика (0…1) на развороте бумажки к свету. */
  glint: number;
  /** Признак оборота тыльной стороной (слегка приглушается для читаемого 3D). */
  backside: boolean;
}

const START_Y = -16;
const TWO_PI = Math.PI * 2;

/** Обратная функция распределения для плотности 2·sin²(πu) на [0, 1]: F(u) = u − sin(2πu)/(2π) = q. */
function invertSin2Cdf(q: number): number {
  let lo = 0;
  let hi = 1;
  for (let iter = 0; iter < 28; iter++) {
    const mid = (lo + hi) * 0.5;
    const cdf = mid - Math.sin(TWO_PI * mid) / TWO_PI;
    if (cdf < q) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

/** Непрерывная задержка старта обрывка по плотности sin², мс: спокойное начало → пик к середине → мягкий спад (061 Т10). */
export function confettiDelay(index: number, count = CONFETTI_COUNT): number {
  if (count <= 1) return 0;
  const clamped = Math.max(0, Math.min(count - 1, index));
  const u0 = invertSin2Cdf(0.5 / count);
  const u1 = invertSin2Cdf((count - 0.5) / count);
  const u = invertSin2Cdf((clamped + 0.5) / count);
  return Math.round(((u - u0) / (u1 - u0)) * CONFETTI_EMIT_MS);
}

/** Вертикальный сдвиг к низу ворот: итоговый local top детерминированно лежит в 210…230, за карточкой «Победа». */
export function confettiFall(piece: Piece, index: number): number {
  return 210 + ((index * 7) % 21) - piece.top;
}

/** Детерминированный генератор [0, 1) без Math.random(). */
function createRng(initialSeed: number): () => number {
  let seed = initialSeed;
  return () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
}

/** Базовая раскладка обрывков (первые 38 совпадают с принятым статичным кадром Э1.22/.32). */
export function confetti(count = CONFETTI_COUNT, seed = 7): Piece[] {
  const rnd = createRng(seed);
  const out: Piece[] = [];
  for (let i = 0; i < count; i++) {
    const left = Math.round(rnd() * 720);
    const top = Math.round(4 + rnd() * 140);
    out.push({ left, top, color: CONFETTI_COLORS[i % CONFETTI_COLORS.length] ?? '#ffffff', rot: Math.round(rnd() * 180) });
  }
  return out;
}

/** Полные физические параметры 160 обрывков для плавного 60 fps полёта. */
export function confettiParticles(count = CONFETTI_COUNT, seed = 7): ConfettiPiece[] {
  const base = confetti(count, seed);
  const rnd = createRng((seed * 7919 + 104729) % 233280);
  return base.map((piece, i) => {
    const depth: ConfettiDepth = rnd() < 0.42 ? 0 : 1;
    const shape = CONFETTI_SHAPES[i % CONFETTI_SHAPES.length] ?? 'rect';
    const scale = depth === 1 ? 1 + rnd() * 0.22 : 0.72 + rnd() * 0.14;
    const [baseW, baseH] = shape === 'ribbon' ? [5, 17] : shape === 'diamond' ? [9.5, 11.5] : [7.5, 12.5];
    const duration = depth === 1 ? 1100 + Math.round(rnd() * 220) : 1220 + Math.round(rnd() * 160);
    return {
      ...piece,
      delay: confettiDelay(i, count),
      duration,
      fallTo: piece.top + confettiFall(piece, i),
      shape,
      depth,
      width: Number((baseW * scale).toFixed(2)),
      height: Number((baseH * scale).toFixed(2)),
      vx0: (rnd() - 0.5) * 140,
      vy0: 240 + rnd() * 180,
      vt: depth === 1 ? 115 + rnd() * 35 : 85 + rnd() * 30,
      drag: 3.8 + rnd() * 2.2,
      swayAmp: (depth === 1 ? 14 : 9) + rnd() * 14,
      swayFreq: 3.2 + rnd() * 3.4,
      swayPhase: rnd() * TWO_PI,
      spin: (rnd() - 0.5) * 3.2,
      flipSpeed: 5.5 + rnd() * 5.5,
      flipPhase: rnd() * TWO_PI,
    };
  });
}

/** Момент полного завершения цикла конфетти, мс (после него в кадре нет висячих обрывков). */
export function confettiCycleEnd(pieces: readonly ConfettiPiece[]): number {
  let end = 0;
  for (const p of pieces) {
    const finish = p.delay + p.duration;
    if (finish > end) end = finish;
  }
  return end;
}

/** Вычисляет положение, поворот, 3D-переворот и прозрачность обрывка в момент `timeMs`. */
export function sampleConfettiPiece(piece: ConfettiPiece, timeMs: number): ConfettiSample {
  if (timeMs < piece.delay || timeMs >= piece.delay + piece.duration) {
    return { visible: false, x: piece.left, y: START_Y, angle: 0, scaleY: 1, alpha: 0, glint: 0, backside: false };
  }
  const tau = (timeMs - piece.delay) / 1000;
  const durSec = piece.duration / 1000;
  const p = tau / durSec;

  // Вертикальный полёт: начальный вылет с быстрым торможением воздухом и планированием до fallTo.
  const rawY = (tSec: number): number =>
    piece.vt * tSec + ((piece.vy0 - piece.vt) / piece.drag) * (1 - Math.exp(-piece.drag * tSec));
  const totalRaw = rawY(durSec);
  const progressY = totalRaw > 0 ? rawY(tau) / totalRaw : p;
  const y = START_Y + (piece.fallTo - START_Y) * progressY;

  // Горизонталь: вылет с сопротивлением воздуха + маятниковое планирование sin(t * freq + phase).
  const burstX = (piece.vx0 / piece.drag) * (1 - Math.exp(-piece.drag * tau));
  const swayRamp = Math.min(1, tau / 0.25);
  const swayArg = tau * piece.swayFreq + piece.swayPhase;
  const x = piece.left + burstX + piece.swayAmp * Math.sin(swayArg) * swayRamp;

  // Поворот бумажки в плоскости и наклон по ходу маятника.
  const tilt = Math.cos(swayArg) * 0.35 * swayRamp;
  const angle = (piece.rot * Math.PI) / 180 + piece.spin * tau + tilt;

  // 3D-переворот (видимая высота + мягкий блик на развороте к свету).
  const flipCos = Math.cos(piece.flipPhase + piece.flipSpeed * tau);
  const backside = flipCos < 0;
  const absCos = Math.abs(flipCos);
  const scaleY = 0.14 + 0.86 * absCos;
  const glint = absCos > 0.78 ? ((absCos - 0.78) / 0.22) * 0.45 : 0;

  // Плавное появление у верха ворот и мягкое исчезновение за плашкой «Победа».
  const maxAlpha = piece.depth === 1 ? 1 : 0.8;
  let env = 1;
  if (p < 0.1) env = p / 0.1;
  else if (p > 0.72) env = Math.max(0, (1 - p) / 0.28);
  const alpha = maxAlpha * env;

  return { visible: alpha > 0.005, x, y, angle, scaleY, alpha, glint, backside };
}
