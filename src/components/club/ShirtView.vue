<script lang="ts">
/**
 * Часть формы клуба на холсте (лист Э2К.36; 065 Т9д — шорты и гетры): футболка — общая основа из `public/art/kit` + перекраска движком `paintKit`; шорты и гетры (`part`) — свои слои, цвета из `outfitFor`.
 * `crop` — холст по рамке самого предмета (поля слоя убраны): ширина компонента — ширина предмета, как в раскладке кадров Э1.
 * Спереди или сзади (с именем и номером на спине, цвет надписи выбирает `shirtInk`). Основа грузится один раз на всё приложение.
 * Картинка берётся через `Image` и `createImageBitmap` без пересчёта цвета: слои без альфы, доли зон не должны сдвигаться.
 */
import { artUrl, type ArtKey } from '../../art/assets';
import { bodyBox, paintKit, type BodyBox, type KitDeco, type KitLayers } from '../../engine/club/paint';
import { opaqueBox, outfitFor, paintZones, type OpaqueBox } from '../../engine/club/outfit';
import type { ClubKit } from '../../engine/club/section';

interface Base {
  layers: KitLayers;
  box: BodyBox | null;
  frame: OpaqueBox | null;
}
type View = 'front' | 'back' | 'shorts' | 'socks' | 'hang' | 'shortsHang' | 'socksBar';
const KEYS: Record<View, [ArtKey, ArtKey]> = {
  front: ['kitZones', 'kitShade'],
  back: ['kitBackZones', 'kitBackShade'],
  shorts: ['shortsZones', 'shortsShade'],
  socks: ['socksZones', 'socksShade'],
  hang: ['albumKitHangZones', 'albumKitHangShade'],
  shortsHang: ['albumKitShortsHangZones', 'albumKitShortsHangShade'],
  socksBar: ['albumKitSocksBarZones', 'albumKitSocksBarShade'],
};
const pending: Partial<Record<View, Promise<Base>>> = {};
const painted = new Map<string, OffscreenCanvas>();
const PAINT_CACHE_LIMIT = 64;
let paintChain: Promise<void> = Promise.resolve();

/** Очередь перекраски: даёт циклу событий браузера (сеть, клики, кадр) шаг между тяжёлыми расчётами слоёв. */
function withPaintSlot<T>(fn: () => T): Promise<T> {
  const next = paintChain.then(
    () => new Promise<void>((resolve) => globalThis.setTimeout(resolve, 0)).then(fn),
  );
  paintChain = next.then(() => undefined, () => undefined);
  return next;
}

function paintCached(
  key: string,
  layers: KitLayers,
  box: BodyBox | null,
  c: { x: number; y: number; w: number; h: number },
  view: View,
  isShirt: boolean,
  kit: ClubKit,
  deco: KitDeco,
): OffscreenCanvas {
  const hit = painted.get(key);
  if (hit) return hit;
  let rgba: Uint8ClampedArray<ArrayBuffer>;
  if (isShirt && box) rgba = paintKit(layers, kit, box, deco);
  else {
    const o = outfitFor(kit);
    const shorts = view === 'shorts' || view === 'shortsHang';
    rgba = paintZones(layers, shorts ? [o.shorts.body, o.shorts.stripe, o.shorts.waist] : [o.socks.leg, o.socks.top, o.socks.foot]);
  }
  const source = new OffscreenCanvas(c.w, c.h);
  const sg = source.getContext('2d');
  if (sg) sg.putImageData(new ImageData(rgba, layers.width, layers.height), -c.x, -c.y, c.x, c.y, c.w, c.h);
  if (painted.size >= PAINT_CACHE_LIMIT) {
    const first = painted.keys().next().value;
    if (first !== undefined) painted.delete(first);
  }
  painted.set(key, source);
  return source;
}

async function pixels(key: ArtKey): Promise<ImageData> {
  const img = new globalThis.Image();
  img.src = artUrl(key);
  await img.decode();
  const bitmap = await globalThis.createImageBitmap(img, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(bitmap.width, bitmap.height);
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('2d context is not available');
  g.drawImage(bitmap, 0, 0);
  bitmap.close();
  return g.getImageData(0, 0, c.width, c.height);
}

function loadBase(view: View): Promise<Base> {
  pending[view] ??= Promise.all([pixels(KEYS[view][0]), pixels(KEYS[view][1])])
    .then(([zones, shade]) => {
      const layers: KitLayers = { width: zones.width, height: zones.height, zones: zones.data, shade: shade.data };
      return { layers, box: view === 'front' || view === 'back' || view === 'hang' ? bodyBox(layers, view !== 'front') : null, frame: opaqueBox(layers) };
    })
    .catch((e: unknown) => {
      delete pending[view]; // сбой сети не оставляет форму пустой навсегда: следующий показ пробует снова
      throw e;
    });
  return pending[view];
}

function text(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: string, x: number, y: number, size: number, maxWidth: number, family: string): void {
  let px = size;
  g.font = `900 ${px}px ${family}`;
  const w = g.measureText(s).width;
  if (w > maxWidth) {
    px = Math.floor((px * maxWidth) / w);
    g.font = `900 ${px}px ${family}`;
  }
  g.lineWidth = Math.max(4, px * 0.14);
  g.strokeText(s, x, y);
  g.fillText(s, x, y);
}
</script>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { canvasPixels, shirtInk } from '../../engine/club/paint';

/** Виды: футболка спереди и сзади, шорты и гетры; «на вешалке» (067 Т13 ш6) — футболка с опущенными рукавами спиной, шорты под вешалкой, гетры парой через штангу. */
type Part = 'shirt' | 'shorts' | 'socks' | 'hang' | 'shortsHang' | 'socksBar';
const props = withDefaults(defineProps<{ kit: ClubKit; back?: { name: string; number: number } | null; label?: string; part?: Part; crop?: boolean; deco?: KitDeco }>(), { back: null, label: '', part: 'shirt', crop: false, deco: () => ({}) });

const canvas = ref<HTMLCanvasElement | null>(null);
let drawing = 0;
const size = ref({ w: 640, h: 640 });
const aspect = ref<string | undefined>(undefined);
let lastBox = { w: 0, h: 0, dpr: 0 };

async function draw(): Promise<void> {
  const mine = ++drawing;
  const view: View = props.part === 'shirt' ? (props.back ? 'back' : 'front') : props.part;
  const isShirt = view === 'front' || view === 'back' || view === 'hang';
  const { layers, box, frame } = await loadBase(view);
  if (mine !== drawing) return;
  // обрезка по рамке предмета: задаём пропорцию через aspect-ratio, не сбрасывая буфер холста в исходный размер (иначе ResizeObserver зацикливается)
  const c = props.crop && frame ? { x: Math.round(frame.x * layers.width), y: Math.round(frame.y * layers.height), w: Math.round(frame.w * layers.width), h: Math.round(frame.h * layers.height) } : { x: 0, y: 0, w: layers.width, h: layers.height };
  const nextAspect = props.crop && frame ? `${c.w} / ${c.h}` : undefined;
  if (aspect.value !== nextAspect) {
    aspect.value = nextAspect;
    await nextTick();
  }
  let el = canvas.value;
  if (!el || mine !== drawing) return;
  const rect = el.getBoundingClientRect();
  lastBox = { w: rect.width, h: rect.height, dpr: globalThis.devicePixelRatio };
  const target = canvasPixels(rect.width, rect.height, globalThis.devicePixelRatio);
  if (!target) return;
  if (size.value.w !== target.w || size.value.h !== target.h) {
    size.value = target;
    await nextTick();
  }
  el = canvas.value;
  const g = el?.getContext('2d');
  if (!el || !g || mine !== drawing) return;
  // Слой и надписи остаются в исходных координатах; браузер один раз качественно уменьшает готовый предмет, а не CSS — уже выведенные крупные пиксели.
  const cacheKey = `${view}|${c.x},${c.y},${c.w},${c.h}|${JSON.stringify(props.kit)}|${JSON.stringify(props.deco)}`;
  const baseCanvas = painted.get(cacheKey)
    ?? (await withPaintSlot(() => (mine === drawing ? paintCached(cacheKey, layers, box, c, view, isShirt, props.kit, props.deco) : null)));
  if (!baseCanvas || mine !== drawing) return;
  let source: OffscreenCanvas = baseCanvas;
  if (isShirt && props.back && box) {
    source = new OffscreenCanvas(c.w, c.h);
    const sg = source.getContext('2d');
    if (!sg) return;
    sg.drawImage(baseCanvas, 0, 0);
    sg.setTransform(1, 0, 0, 1, -c.x, -c.y); // надпись в координатах слоя, холст обрезан
    const family = globalThis.getComputedStyle(el).fontFamily;
    await el.ownerDocument.fonts.ready;
    if (mine !== drawing) return;
    const w = 1 / box.sx;
    const h = 1 / box.sy;
    const cx = box.x0 + w / 2;
    const ink = shirtInk(props.kit);
    sg.fillStyle = ink.fill;
    sg.strokeStyle = ink.outline;
    sg.lineJoin = 'round';
    sg.textAlign = 'center';
    sg.textBaseline = 'middle';
    if (props.back.name !== '') text(sg, props.back.name.toUpperCase(), cx, box.y0 + h * 0.24, h * 0.11, w * 0.72, family);
    if (props.back.number > 0) text(sg, String(props.back.number), cx, box.y0 + h * 0.56, h * 0.4, w * 0.7, family);
  }
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.clearRect(0, 0, el.width, el.height);
  g.drawImage(source, 0, 0, el.width, el.height);
}

// сбой загрузки основы не роняет экран: форма просто не рисуется
const safe = (): void => void draw().catch(() => undefined);
const onResize = (): void => {
  const el = canvas.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  if (Math.abs(rect.width - lastBox.w) < 0.5 && Math.abs(rect.height - lastBox.h) < 0.5 && globalThis.devicePixelRatio === lastBox.dpr) return;
  safe();
};
let observer: ResizeObserver | null = null;
onMounted(() => {
  if (canvas.value) {
    const r = canvas.value.getBoundingClientRect();
    lastBox = { w: r.width, h: r.height, dpr: globalThis.devicePixelRatio };
    observer = new ResizeObserver(onResize);
    observer.observe(canvas.value);
  }
  globalThis.addEventListener('resize', onResize); // DPR может смениться вместе с окном без изменения CSS-размера холста
  safe();
});
onUnmounted(() => {
  drawing++;
  observer?.disconnect();
  globalThis.removeEventListener('resize', onResize);
});
watch(() => [props.kit, props.back?.name, props.back?.number, props.part, props.crop, JSON.stringify(props.deco)], safe);
</script>

<template>
  <canvas
    ref="canvas"
    class="shirt"
    :class="{ crop }"
    role="img"
    :aria-label="label"
    :width="size.w"
    :height="size.h"
    :style="aspect ? { aspectRatio: aspect } : undefined"
  />
</template>

<style scoped>
.shirt {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 1;
  filter: drop-shadow(0 8px 12px rgb(0 0 0 / 0.55));
}

/* по рамке предмета: пропорции — от холста, а не квадрат */
.shirt.crop {
  aspect-ratio: auto;
}
</style>
