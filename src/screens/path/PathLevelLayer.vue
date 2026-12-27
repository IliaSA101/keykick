<script setup lang="ts">
/**
 * Один слой картинки уровня Пути клуба (Двор или принятая карта лиги Э7 с окном открытого вложения П9).
 * Вынесен из `PathLevels.vue`, чтобы во время двустороннего зума М7а/М7б в DOM без дублей и конфликта SVG-масок
 * одновременно удерживались уходящий и входящий слои.
 */
import { computed } from 'vue';
import { artFiles } from '../../art/assets';
import SceneFill from '../../components/home/SceneFill.vue';
import YardGround from '../../components/home/YardGround.vue';
import YardClouds from '../../components/map/YardClouds.vue';
import { H, IW, offOf } from '../../components/home/yardGeometry';
import { yardFogStages } from '../../engine/map';
import type { League } from '../../engine/nav';
import { CITY_RECT, DISTRICT_RECT, districtHoleMask } from '../../engine/path';

const props = defineProps<{
  level: League;
  width: number;
  yard: 'full' | 'empty' | null;
  lesson: number;
  done: boolean;
  open: boolean;
  uid: string;
  leaving?: boolean;
}>();

const base = import.meta.env.BASE_URL;

/** Принятые картинки Э7 для уровней выше Двора. */
const LEVEL_ART: Record<Exclude<League, 'yard'>, string> = {
  district: artFiles.pathDistrict,
  city: artFiles.pathCity,
  country: artFiles.pathP2CountryEve,
  europe: artFiles.pathP2EuropeEve,
  world: artFiles.pathP3GlobeEve,
};

const off = computed(() => offOf(props.width));
const levelSrc = computed(() => (props.level === 'yard' ? null : `${base}${LEVEL_ART[props.level]}`));
const muted = computed(() => props.level !== 'yard' && !(props.level === 'district' && props.open));
const hole = computed(() => {
  if (!muted.value) return null;
  if (props.level === 'district') return DISTRICT_RECT;
  if (props.level !== 'city') return null;
  if (props.open) return CITY_RECT;
  return {
    x: CITY_RECT.x + DISTRICT_RECT.x * CITY_RECT.w,
    y: CITY_RECT.y + DISTRICT_RECT.y * CITY_RECT.w,
    w: DISTRICT_RECT.w * CITY_RECT.w,
  };
});
const yardFog = computed(() => yardFogStages(props.lesson, props.done).map((stage) => ({ stage })));
const holeMask = computed(() => {
  const h = hole.value;
  if (!h || (props.level === 'city' && props.open)) return { hide: [], reveal: [] };
  return districtHoleMask(h, props.lesson, props.done, props.open);
});
const blurId = computed(() => `path-hole-blur-${props.uid}`);
const maskId = computed(() => `path-hole-mask-${props.uid}`);
</script>

<template>
  <div
    class="level-layer"
    :data-layer-level="level"
  >
    <template v-if="level === 'yard'">
      <YardGround
        :width="width"
        :yard="yard"
        shade="none"
        :leaving="leaving"
      />
      <YardClouds
        :width="width"
        :stages="yardFog"
        :gate-fog="!open && !done"
      />
    </template>
    <template v-else-if="levelSrc">
      <SceneFill
        :active="off > 0 && !leaving"
        :src="levelSrc"
      />
      <img
        class="league-bg"
        :class="[leaving ? 'bg-leave' : 'bg', { 'scene-soft-edge': off > 0, muted }]"
        :src="levelSrc"
        :style="{ left: `${off}px`, width: `${IW}px` }"
        alt=""
      >
      <svg
        v-if="hole"
        class="league-bg"
        :class="leaving ? 'bg-leave open-hole-leave' : 'bg open-hole'"
        :style="{ left: `${off}px`, width: `${IW}px` }"
        :viewBox="`0 0 ${IW} ${H}`"
        aria-hidden="true"
      >
        <defs>
          <filter
            :id="blurId"
            x="-5%"
            y="-5%"
            width="110%"
            height="110%"
          ><feGaussianBlur stdDeviation="5" /></filter>
          <mask
            :id="maskId"
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            :width="IW"
            :height="H"
          >
            <g :filter="`url(#${blurId})`">
              <rect
                :x="hole.x * IW + 3"
                :y="hole.y * H + 3"
                :width="hole.w * IW - 6"
                :height="hole.w * H - 6"
                rx="8"
                fill="#fff"
              />
              <ellipse
                v-for="(e, idx) in holeMask.hide"
                :key="`h-${idx}`"
                class="hole-hide"
                :cx="e.cx * IW"
                :cy="e.cy * H"
                :rx="e.rx * IW"
                :ry="e.ry * H"
                fill="#000"
              />
              <ellipse
                v-for="(e, idx) in holeMask.reveal"
                :key="`r-${idx}`"
                class="hole-reveal"
                :cx="e.cx * IW"
                :cy="e.cy * H"
                :rx="e.rx * IW"
                :ry="e.ry * H"
                fill="#fff"
              />
            </g>
          </mask>
        </defs>
        <image
          :href="levelSrc"
          x="0"
          y="0"
          :width="IW"
          :height="H"
          preserveAspectRatio="none"
          :mask="`url(#${maskId})`"
        />
      </svg>
    </template>
  </div>
</template>

<style scoped>
.level-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transform-origin: 50% 50%;
}
.league-bg {
  position: absolute;
  top: 0;
  height: 640px;
  pointer-events: none;
}
.open-hole {
  /* П9: та же картинка поверх приглушённой, цветной остаётся только открытая вложенная лига. */
  pointer-events: none;
}
.league-bg.muted {
  /* Э7 П9: ещё не открытая лига приглушена; «Ты здесь» и интерфейс остаются в цвете. */
  filter: grayscale(0.55) sepia(0.3) brightness(0.62);
}
</style>
