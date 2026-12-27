<script setup lang="ts">
/**
 * Пиро-фонтаны М12 при выходе на матч (60 ★, 074-Р3 Момент 7 ч. 2, макет docs/mockups/motion/m12-sparks.html):
 * 4 сопла Sparkular (`m12-nozzle.webp`) + 2 видеоснопа (`m12-jet-{a,b}.webm`, `mix-blend-mode: screen`) + тихий треск искр.
 * Монтируется лениво ТОЛЬКО при `stars >= 60` и `!staticMotion`; при `active: true → false` (Начать / Пробел / Enter)
 * плавно гаснет за 150 мс и размонтирует видео; при `prefers-reduced-motion: reduce` видеоснопы скрыты.
 */
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { artUrl } from '../../art/assets';
import { startSparksSound } from '../../app/sound/match';

const props = defineProps<{
  /** Пока `true` — идёт вступление и залп играет; `false` — гасим слой и звук за 150 мс. */
  active: boolean;
  /** Звук матча выключен. */
  muted?: boolean;
}>();

interface JetDef {
  key: string;
  dx: number;
  top: number;
  w: number;
  h: number;
  turfW: number;
  turfH: number;
  shadW: number;
  shadH: number;
  delay: number;
  turfDelay: number;
  vid: 'm12-jet-a.webm' | 'm12-jet-b.webm';
  vidTop: number;
  vw: number;
  vh: number;
  fx: 1 | -1;
  flareW: number;
  flareH: number;
}

const JETS: readonly JetDef[] = [
  { key: 'l1', dx: -453, top: 504, w: 26, h: 39, turfW: 138, turfH: 42, shadW: 34, shadH: 12, delay: 0, turfDelay: 80, vid: 'm12-jet-a.webm', vidTop: 472.5, vw: 196, vh: 286, fx: 1, flareW: 46, flareH: 30 },
  { key: 'l2', dx: -295, top: 324, w: 22.4, h: 33.5, turfW: 119, turfH: 36, shadW: 29, shadH: 10, delay: 85, turfDelay: 165, vid: 'm12-jet-b.webm', vidTop: 296.9, vw: 169, vh: 246, fx: -1, flareW: 40, flareH: 26 },
  { key: 'r2', dx: 295, top: 324, w: 22.4, h: 33.5, turfW: 119, turfH: 36, shadW: 29, shadH: 10, delay: 85, turfDelay: 165, vid: 'm12-jet-b.webm', vidTop: 296.9, vw: 169, vh: 246, fx: 1, flareW: 40, flareH: 26 },
  { key: 'r1', dx: 453, top: 504, w: 26, h: 39, turfW: 138, turfH: 42, shadW: 34, shadH: 12, delay: 0, turfDelay: 80, vid: 'm12-jet-a.webm', vidTop: 472.5, vw: 196, vh: 286, fx: -1, flareW: 46, flareH: 30 },
];

const videoUrl = (file: JetDef['vid']): string => `${import.meta.env.BASE_URL}video/${file}`;
const leftOf = (dx: number): string => `calc(50% + ${dx}px)`;

const fading = ref(false);
const gone = ref(!props.active);
const videos = ref<HTMLVideoElement[]>([]);
let stopSound: (fadeMs?: number) => void = () => {};
let fadeTimer: ReturnType<typeof globalThis.setTimeout> | undefined;

const isReduced = (): boolean => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

onMounted(() => {
  if (!props.active || isReduced()) return;
  for (const v of videos.value) {
    try {
      v.currentTime = 0;
      void v.play().catch(() => {});
    } catch {
      // Игнорируем отказ автоплея в среде без декодера.
    }
  }
  stopSound = startSparksSound(props.muted === true);
});

watch(() => props.muted, (m) => {
  if (m === true) stopSound(80);
});

watch(() => props.active, (on) => {
  if (on || gone.value) return;
  fading.value = true;
  stopSound(150);
  globalThis.clearTimeout(fadeTimer);
  fadeTimer = globalThis.setTimeout(() => {
    for (const v of videos.value) v.pause();
    gone.value = true;
  }, 160);
});

onUnmounted(() => {
  globalThis.clearTimeout(fadeTimer);
  stopSound(0);
  for (const v of videos.value) v.pause();
});
</script>

<template>
  <div
    v-if="!gone"
    class="sparks-root"
    :class="{ fading }"
    aria-hidden="true"
  >
    <div class="sparks-boxes">
      <template
        v-for="j in JETS"
        :key="j.key"
      >
        <i
          class="sparks-turf"
          :style="{ left: leftOf(j.dx), top: `${j.top - 3}px`, width: `${j.turfW}px`, height: `${j.turfH}px`, '--d': `${j.turfDelay}ms` }"
        />
        <i
          class="sparks-shad"
          :style="{ left: leftOf(j.dx), top: `${j.top}px`, width: `${j.shadW}px`, height: `${j.shadH}px`, '--d': `${j.delay}ms` }"
        />
        <img
          class="sparks-box"
          :src="artUrl('m12Nozzle')"
          alt=""
          :style="{ left: leftOf(j.dx), top: `${j.top}px`, width: `${j.w}px`, height: `${j.h}px`, '--d': `${j.delay}ms` }"
        >
      </template>
    </div>
    <div class="sparks-screen">
      <template
        v-for="j in JETS"
        :key="j.key"
      >
        <video
          ref="videos"
          class="sparks-vid"
          :src="videoUrl(j.vid)"
          muted
          playsinline
          preload="auto"
          :style="{ left: leftOf(j.dx), top: `${j.vidTop}px`, width: `${j.vw}px`, height: `${j.vh}px`, '--fx': String(j.fx) }"
        />
        <i
          class="sparks-flare"
          :style="{ left: leftOf(j.dx), top: `${j.vidTop}px`, width: `${j.flareW}px`, height: `${j.flareH}px`, '--d': `${j.turfDelay}ms` }"
        />
      </template>
    </div>
  </div>
</template>

<style scoped>
.sparks-root {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  opacity: 1;
  transition: opacity 150ms ease-out;
}
.sparks-root.fading {
  opacity: 0;
}
.sparks-boxes,
.sparks-screen {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}
.sparks-screen {
  mix-blend-mode: screen;
}
.sparks-shad {
  position: absolute;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgb(0 0 0 / 0.58) 0%, rgb(0 0 0 / 0) 72%);
  animation: sparks-box 2940ms var(--motion-ease-out, cubic-bezier(0.2, 0.8, 0.2, 1)) var(--d, 0ms) both;
}
.sparks-box {
  position: absolute;
  transform: translate(-50%, -95%);
  object-fit: contain;
  animation: sparks-box 2940ms var(--motion-ease-out, cubic-bezier(0.2, 0.8, 0.2, 1)) var(--d, 0ms) both;
}
.sparks-turf {
  position: absolute;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgb(255 224 128 / 0.56) 0%, rgb(255 174 52 / 0.24) 48%, rgb(255 148 24 / 0) 76%);
  filter: blur(4px);
  animation: sparks-turf 2650ms var(--motion-ease-out, cubic-bezier(0.2, 0.8, 0.2, 1)) var(--d, 80ms) both;
}
.sparks-flare {
  position: absolute;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(ellipse at center, #ffffff 0%, rgb(255 230 132 / 0.85) 35%, rgb(255 168 42 / 0) 74%);
  filter: blur(3px);
  animation: sparks-flare 1800ms var(--motion-ease-out, cubic-bezier(0.2, 0.8, 0.2, 1)) var(--d, 80ms) both;
}
.sparks-vid {
  position: absolute;
  transform: translate(-50%, -100%) scaleX(var(--fx, 1));
  object-fit: fill;
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 6%, #000 94%, transparent 100%), linear-gradient(180deg, transparent 0%, #000 6%, #000 100%);
  -webkit-mask-composite: source-in;
  mask-image: linear-gradient(90deg, transparent 0%, #000 6%, #000 94%, transparent 100%), linear-gradient(180deg, transparent 0%, #000 6%, #000 100%);
  mask-composite: intersect;
  animation: sparks-vid 3000ms linear 0ms both;
}
@keyframes sparks-box {
  0%, 100% { opacity: 0; }
  4%, 90% { opacity: 0.96; }
}
@keyframes sparks-turf {
  0%, 100% { opacity: 0; transform: translate(-50%, -50%) scale(0.65); }
  12% { opacity: 0.92; transform: translate(-50%, -50%) scale(1); }
  52% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
  80% { opacity: 0.55; transform: translate(-50%, -50%) scale(0.9); }
}
@keyframes sparks-flare {
  0%, 100% { opacity: 0; transform: translate(-50%, -50%) scale(0.3); }
  10% { opacity: 1; transform: translate(-50%, -50%) scale(1.15); }
  60% { opacity: 0.92; transform: translate(-50%, -50%) scale(1.05); }
  86% { opacity: 0.3; transform: translate(-50%, -50%) scale(0.55); }
}
@keyframes sparks-vid {
  0%, 93% { opacity: 1; }
  100% { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .sparks-vid,
  .sparks-flare,
  .sparks-turf,
  .sparks-box,
  .sparks-shad {
    display: none;
  }
}
</style>
