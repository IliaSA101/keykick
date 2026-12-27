<script setup lang="ts">
/**
 * Стартовый мяч на точке удара (36 px + контактная тень), дуга полёта ~280 мс и живой вратарь Кубка (074-Р3 Моменты 9 ч. 2, 26).
 * Перекраска формы соперника идёт через SVG-фильтр multiply по маске `-kit` (без импорта из `src/screens/`).
 * На стендах кадров (`staticMotion`) и при `prefers-reduced-motion: reduce` анимация полёта отключена, вратарь стоит в `ready`.
 */
import { computed, onUnmounted, ref, useId, watch } from 'vue';
import { artUrl } from '../../art/assets';
import { storyArtUrl } from '../../app/art/storyArt';
import { cupKeeperPose, cupKeeperSprite } from '../../app/cup/resultScene';
import type { Shown } from '../../app/match/effects';

const props = defineProps<{
  /** Ширина сцены (px). */
  width: number;
  /** Показывать стартовый мяч на точке удара. */
  ball?: boolean;
  /** Текущий возглас атаки (`goal` / `save` / `concede` / `warm` / `null`). */
  shout: Shown['shout'];
  /** Живой вратарь Кубка (только во время игры Кубка, не в серии и не на итоге). */
  cupKeeper?: boolean;
  /** Цвет формы соперника (`rivalKit.body`). */
  rivalColor?: string;
  /** Статический режим стенда кадров. */
  staticMotion?: boolean;
}>();

const uid = useId();
const settled = ref(false);
const shotSeq = ref(0);
let settleTimer: ReturnType<typeof globalThis.setTimeout> | undefined;

watch(
  () => props.shout,
  (s) => {
    globalThis.clearTimeout(settleTimer);
    settled.value = false;
    if (s === null || props.staticMotion === true) return;
    shotSeq.value += 1;
    if (s === 'goal' || s === 'save') {
      settleTimer = globalThis.setTimeout(() => {
        settled.value = true;
      }, 280);
    }
  },
  { immediate: true },
);

onUnmounted(() => globalThis.clearTimeout(settleTimer));

const pose = computed(() => cupKeeperPose(props.shout, settled.value, props.staticMotion === true, shotSeq.value % 2 === 0));
const sprite = computed(() => (props.cupKeeper === true ? cupKeeperSprite(pose.value) : null));
const spriteBox = computed(() => {
  const sp = sprite.value;
  if (!sp) return null;
  const w = (sp.height * sp.w) / sp.h;
  const left = +(props.width / 2 + sp.dx - w / 2).toFixed(1);
  const top = +(sp.bottom - sp.height).toFixed(1);
  return { ...sp, renderW: w, left, top };
});

/** Дуга полёта ~280 мс в Кубке на `save` (в руки вратаря); `goal` и `warm` анимирует сама сцена (`MatchScene`). */
const flightKind = computed<'save' | null>(() => {
  if (props.staticMotion === true) return null;
  return props.shout === 'save' && props.cupKeeper === true ? 'save' : null;
});
/** Стартовый мяч на точке удара скрыт, пока идёт любой активный полёт мяча. */
const showStandingBall = computed(() =>
  props.ball === true && props.shout !== 'goal' && props.shout !== 'warm' && !(props.shout === 'save' && props.cupKeeper === true),
);
</script>

<template>
  <svg
    v-if="spriteBox"
    class="kb-keeper"
    :width="spriteBox.renderW.toFixed(1)"
    :height="spriteBox.height"
    :viewBox="`0 0 ${spriteBox.w} ${spriteBox.h}`"
    :style="{ left: `${spriteBox.left}px`, top: `${spriteBox.top}px` }"
    aria-hidden="true"
  >
    <defs>
      <filter
        :id="`${uid}f`"
        filterUnits="userSpaceOnUse"
        x="0"
        y="0"
        :width="spriteBox.w"
        :height="spriteBox.h"
        color-interpolation-filters="sRGB"
      >
        <feImage
          :href="storyArtUrl(spriteBox.kit)"
          x="0"
          y="0"
          :width="spriteBox.w"
          :height="spriteBox.h"
          preserveAspectRatio="none"
          result="M"
        />
        <feColorMatrix
          in="M"
          type="matrix"
          values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .2126 .7152 .0722 0 0"
          result="A"
        />
        <feFlood
          :flood-color="rivalColor ?? '#d9483b'"
          result="C"
        />
        <feComposite
          in="C"
          in2="A"
          operator="in"
          result="T"
        />
        <feBlend
          in="T"
          in2="SourceGraphic"
          mode="multiply"
        />
      </filter>
    </defs>
    <image
      :href="storyArtUrl(spriteBox.art)"
      x="0"
      y="0"
      :width="spriteBox.w"
      :height="spriteBox.h"
      :filter="`url(#${uid}f)`"
    />
  </svg>

  <template v-if="showStandingBall">
    <i
      class="kb-shadow"
      aria-hidden="true"
    />
    <img
      class="kb-ball"
      :src="artUrl('ball')"
      alt=""
    >
  </template>

  <img
    v-if="flightKind"
    :key="`${flightKind}-${shotSeq}`"
    class="kb-flight"
    :class="flightKind"
    :src="artUrl('ball')"
    alt=""
    aria-hidden="true"
  >
</template>

<style scoped>
.kb-keeper {
  position: absolute;
  display: block;
  overflow: visible;
  pointer-events: none;
}
.kb-shadow {
  position: absolute;
  left: 50%;
  margin-left: -20px;
  top: 314px;
  width: 40px;
  height: 10px;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgb(0 0 0 / 0.52) 0%, rgb(0 0 0 / 0) 74%);
  pointer-events: none;
}
.kb-ball {
  position: absolute;
  left: 50%;
  margin-left: -18px;
  top: 284px;
  width: 36px;
  height: 36px;
  filter: drop-shadow(0 3px 4px rgb(0 0 0 / 0.45));
  pointer-events: none;
}
.kb-flight {
  position: absolute;
  left: 50%;
  margin-left: -18px;
  top: 284px;
  width: 36px;
  height: 36px;
  pointer-events: none;
  filter: drop-shadow(0 3px 4px rgb(0 0 0 / 0.45));
}
@media (prefers-reduced-motion: no-preference) {
  .kb-flight.save {
    animation: kb-arc-save 280ms cubic-bezier(0.22, 0.72, 0.36, 1) forwards;
  }
}
@media (prefers-reduced-motion: reduce) {
  .kb-flight {
    display: none;
  }
}
@keyframes kb-arc-save {
  0% { opacity: 1; transform: translate(0, 0) scale(1); }
  55% { opacity: 1; transform: translate(18px, -74px) scale(0.84); }
  92% { opacity: 0.95; transform: translate(12px, -56px) scale(0.76); }
  100% { opacity: 0; transform: translate(10px, -54px) scale(0.74); }
}
</style>
