<script setup lang="ts">
/**
 * Слой конфетти победы на <canvas> (061 Т10, решение 24.11 п. 4 / 05.12):
 * плавный 60 fps полёт 160 обрывков с непрерывной интенсивностью sin² (≈ 4,15 с),
 * физикой бумаги (вылет, маятник, 3D-переворот с бликом, 3 формы и 2 плана глубины)
 * и статичным кадром при prefers-reduced-motion: reduce или флаге staticFrame.
 * pointer-events: none — не блокирует Enter, Esc и клики.
 */
import { onMounted, onUnmounted, ref, watch } from 'vue';
import {
  confettiCycleEnd,
  confettiParticles,
  sampleConfettiPiece,
  type ConfettiPiece,
  type ConfettiShape,
} from '../../app/result/confetti';

const props = defineProps<{
  /** Статичный кадр стенда (без запуска анимации). */
  staticFrame?: boolean;
  /** Зерно детерминированной раскладки. */
  seed?: number;
}>();

const PAD_X = 56;
const PAD_Y = 24;
const CANVAS_W = 852;
const CANVAS_H = 274;

/** Приглушённые оттенки тыльной стороны бумажек для читаемого 3D-переворота (без синего и красного). */
const BACKSIDE_COLOR: Record<string, string> = {
  '#f4c24a': '#c89b32',
  '#ffffff': '#d4d8dc',
  '#3cb85a': '#2c8f44',
  '#e8e8e8': '#bec3c8',
  '#7ad67f': '#5aad5f',
  '#d9a63a': '#ae8227',
};

const canvasRef = ref<HTMLCanvasElement | null>(null);
let rafId = 0;
let motionQuery: MediaQueryList | null = null;

function orderedParticles(seed: number | undefined): ConfettiPiece[] {
  const list = confettiParticles(undefined, seed);
  // Сначала дальний план (depth 0), поверх него ближний (depth 1).
  return [...list].sort((a, b) => a.depth - b.depth);
}

function traceShape(ctx: CanvasRenderingContext2D, shape: ConfettiShape, w: number, h: number): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  ctx.beginPath();
  if (shape === 'diamond') {
    ctx.moveTo(0, -hh);
    ctx.lineTo(hw, 0);
    ctx.lineTo(0, hh);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    return;
  }
  if (shape === 'ribbon') {
    // Короткая волнистая серпантин-лента.
    const band = Math.max(2, w * 0.42);
    ctx.moveTo(-band * 0.5, -hh);
    ctx.quadraticCurveTo(hw, -hh * 0.35, -band * 0.5, 0);
    ctx.quadraticCurveTo(-hw, hh * 0.35, band * 0.5, hh);
    ctx.lineTo(band * 1.1, hh);
    ctx.quadraticCurveTo(-hw + band, hh * 0.35, band * 0.5, 0);
    ctx.quadraticCurveTo(hw + band, -hh * 0.35, band * 0.5, -hh);
    ctx.closePath();
    return;
  }
  ctx.rect(-hw, -hh, w, h);
}

function drawPiece(
  ctx: CanvasRenderingContext2D,
  piece: ConfettiPiece,
  x: number,
  y: number,
  angle: number,
  scaleY: number,
  alpha: number,
  glint: number,
  backside: boolean,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(1, scaleY);
  ctx.fillStyle = backside ? (BACKSIDE_COLOR[piece.color] ?? piece.color) : piece.color;
  traceShape(ctx, piece.shape, piece.width, piece.height);
  ctx.fill();
  if (glint > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${glint.toFixed(2)})`;
    ctx.fill();
  }
  ctx.restore();
}

function setupContext(): CanvasRenderingContext2D | null {
  const canvas = canvasRef.value;
  if (!canvas) return null;
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const w = Math.round(CANVAS_W * dpr);
  const h = Math.round(CANVAS_H * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, PAD_X * dpr, PAD_Y * dpr);
  return ctx;
}

function clearCanvas(ctx: CanvasRenderingContext2D): void {
  ctx.clearRect(-PAD_X, -PAD_Y, CANVAS_W, CANVAS_H);
}

function renderStatic(ctx: CanvasRenderingContext2D, particles: readonly ConfettiPiece[]): void {
  clearCanvas(ctx);
  for (const p of particles) {
    const alpha = p.depth === 1 ? 1 : 0.8;
    drawPiece(ctx, p, p.left, p.top, (p.rot * Math.PI) / 180, 1, alpha, 0, false);
  }
}

function renderAt(ctx: CanvasRenderingContext2D, particles: readonly ConfettiPiece[], elapsedMs: number): void {
  clearCanvas(ctx);
  for (const p of particles) {
    const s = sampleConfettiPiece(p, elapsedMs);
    if (!s.visible) continue;
    drawPiece(ctx, p, s.x, s.y, s.angle, s.scaleY, s.alpha, s.glint, s.backside);
  }
}

function stopLoop(): void {
  if (rafId !== 0) {
    globalThis.cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function start(): void {
  stopLoop();
  const ctx = setupContext();
  if (!ctx) return;
  const particles = orderedParticles(props.seed);
  const reduced = Boolean(props.staticFrame || motionQuery?.matches);
  if (reduced) {
    renderStatic(ctx, particles);
    return;
  }
  const cycleEnd = confettiCycleEnd(particles);
  let startTs: number | null = null;
  const tick = (ts: number): void => {
    if (startTs === null) startTs = ts;
    const elapsed = ts - startTs;
    if (elapsed >= cycleEnd) {
      clearCanvas(ctx);
      rafId = 0;
      return;
    }
    renderAt(ctx, particles, elapsed);
    rafId = globalThis.requestAnimationFrame(tick);
  };
  rafId = globalThis.requestAnimationFrame(tick);
}

const onMotionChange = (): void => start();

onMounted(() => {
  if (typeof globalThis.matchMedia === 'function') {
    motionQuery = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
    motionQuery.addEventListener('change', onMotionChange);
  }
  start();
});

watch(() => [props.staticFrame, props.seed] as const, () => start());

onUnmounted(() => {
  stopLoop();
  motionQuery?.removeEventListener('change', onMotionChange);
  motionQuery = null;
});
</script>

<template>
  <canvas
    ref="canvasRef"
    class="confetti-canvas"
    aria-hidden="true"
  />
</template>

<style scoped>
.confetti-canvas {
  position: absolute;
  left: -56px;
  top: -24px;
  width: 852px;
  height: 274px;
  pointer-events: none;
}
</style>
