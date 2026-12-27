<script setup lang="ts">
/**
 * Кубок двора на тумбе Музея (068 Т11, Э2К.26/.28; 077-Р3, Момент 13): золотой после титула, до него — силуэт (SVG-фильтр: тонкая белая линия по контуру и
 * лёгкая заливка), тень-пятно на столешнице, латунная табличка «Идеальный двор» при `96/96 ★` на белой лицевой грани тумбы и подпись под тумбой.
 * Места — в пикселях сцены 1920×1072 через `geometry` Дома; ширину сцены (`width`) даёт экран.
 */
import { computed } from 'vue';
import { fill } from '../../app/home/texts';
import { artUrl } from '../../art/assets';
import { K, sxOf, syOf } from '../../components/home/geometry';
import { ru } from '../../i18n/ru';

const props = defineProps<{ won: boolean; stage: string; width: number; perfect?: boolean; stars?: { n: number; of: number } | undefined }>();
const t = ru.museum;
const stageText = computed(() => props.stage.replace(/(\S+)\s+(\d+)/g, '$1\u00a0$2'));
const sx = (x: number): number => sxOf(props.width, x);
/** Центр x 960, высота 124 px, тень-пятно на столешнице; латунная табличка «Идеальный двор» — в габарите белой грани тумбы (68 px, y 680), подпись — под подножием (y 872). */
const box = computed(() => ({ left: `${sx(960) - 47}px`, top: `${syOf(590) - 124}px` }));
const shadow = computed(() => ({ left: `${sx(960) - 55 * K}px`, top: `${syOf(599) - 5 * K}px`, width: `${110 * K}px`, height: `${Math.max(4, 10 * K)}px` }));
const PLAQUE_W = 68;
const plaque = computed(() => ({ left: `${sx(960)}px`, top: `${syOf(680)}px`, width: `${PLAQUE_W}px` }));
const plaqueSub = computed(() => fill(ru.kit.of, { n: props.stars?.n ?? 96, of: props.stars?.of ?? 96 }));
const plate = computed(() => ({ left: `${sx(960)}px`, top: `${syOf(872)}px` }));
</script>

<template>
  <svg
    class="defs"
    width="0"
    height="0"
    aria-hidden="true"
  >
    <filter
      id="mu-cup-line"
      color-interpolation-filters="sRGB"
    >
      <feMorphology
        in="SourceAlpha"
        operator="dilate"
        radius="2"
        result="d"
      />
      <feComposite
        in="d"
        in2="SourceAlpha"
        operator="out"
        result="ring"
      />
      <feFlood
        flood-color="#fff"
        flood-opacity="0.9"
      />
      <feComposite
        in2="ring"
        operator="in"
        result="rc"
      />
      <feFlood
        flood-color="#fff"
        flood-opacity="0.1"
      />
      <feComposite
        in2="SourceAlpha"
        operator="in"
        result="fl"
      />
      <feMerge>
        <feMergeNode in="fl" />
        <feMergeNode in="rc" />
      </feMerge>
    </filter>
  </svg>
  <i
    class="cupsh"
    :style="shadow"
  />
  <img
    class="cupimg"
    :class="{ sil: !won }"
    :style="box"
    :src="artUrl('albumCupYardGold')"
    alt=""
  >
  <div
    v-if="perfect"
    class="plaque"
    :style="plaque"
  >
    <b>{{ ru.home.plaque }}</b>
    <span>{{ plaqueSub }}</span>
  </div>
  <div
    class="cupcap"
    :style="plate"
  >
    <template v-if="won">
      <b>{{ ru.home.cup.name }}</b><span>{{ t.cupWon }}</span>
    </template>
    <template v-else>
      <b>{{ t.cupWaits }}</b><span>{{ stageText }}</span>
    </template>
  </div>
</template>

<style scoped>
.defs {
  position: absolute;
}
.cupimg {
  position: absolute;
  z-index: 3;
  height: 124px;
  width: auto;
  filter: drop-shadow(0 6px 8px #0007);
}
.cupimg.sil {
  filter: url(#mu-cup-line);
}
.cupsh {
  position: absolute;
  z-index: 2;
  border-radius: 50%;
  background: rgb(40 20 8 / 0.6);
  filter: blur(1.5px);
}
.plaque {
  position: absolute;
  z-index: 5;
  box-sizing: border-box;
  padding: 4px 5px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  transform: translateX(-50%);
  border-radius: 4px;
  border: 1.5px solid #7a5012;
  background: linear-gradient(180deg, #f6d98a 0%, #d9a441 54%, #b37d22 100%);
  box-shadow: inset 0 1px 0 rgb(255 245 210 / 0.7), 0 2px 4px rgb(40 20 8 / 0.45);
  text-align: center;
  pointer-events: none;
}
.plaque::before,
.plaque::after {
  content: '';
  position: absolute;
  top: 3px;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: #7a5012;
  box-shadow: 0 1px 0 rgb(255 240 196 / 0.55);
}
.plaque::before {
  left: 3px;
}
.plaque::after {
  right: 3px;
}
.plaque b,
.plaque span {
  position: relative;
  line-height: 1.08;
  color: #3a2410;
  text-shadow: 0 1px 0 rgb(255 240 196 / 0.55);
}
.plaque b {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: -0.2px;
}
.plaque span {
  font-size: 9px;
  font-weight: 700;
  white-space: nowrap;
}
.cupcap {
  position: absolute;
  z-index: 6;
  min-width: 148px;
  width: max-content;
  max-width: 180px;
  box-sizing: border-box;
  padding: 5px 10px;
  border-radius: 10px;
  background: var(--surface);
  transform: translateX(-50%);
  text-align: center;
  white-space: normal;
}
.cupcap b,
.cupcap span {
  display: block;
}
.cupcap b {
  font-size: 12px;
}
.cupcap span {
  font-size: 12px;
  color: var(--text-muted);
}
</style>
