<script setup lang="ts">
/**
 * Флаг клуба (052-Р15 б, макет `tools/mock-path/scale/marks.mjs`): полотно цвета формы клуба с белой каймой, на нём герб клуба в белом круге,
 * древко белое, без навершия (ТАБУ: ни жёлтого, ни золотого). Две меры: полный (на картинке Двора, 56×80 единиц, с тенью у основания)
 * и малый (флажок на шкале Пути, 20×18, короткое древко). Размер — `scale` (px сцены на единицу полотна).
 */
import { computed } from 'vue';
import { artFiles } from '../../art/assets';
import { lightness, pieceRim } from '../../engine/club/paint';

const props = withDefaults(
  defineProps<{ fill: string; mini?: boolean; scale?: number; glow?: boolean; glowScale?: number; glowOpacity?: number | undefined }>(),
  { mini: false, scale: 1, glow: false, glowScale: 1, glowOpacity: undefined },
);
const base = import.meta.env.BASE_URL;
const crest = `${base}${artFiles.iconCrest}`;
/** Прозрачность свечения у основания (0..1): поддерживает плавный кроссфейд с тенью при перелёте флага. */
const glowAlpha = computed(() => Math.min(1, Math.max(0, props.glowOpacity ?? (props.glow ? 1 : 0))));
/** Контрастный кант полотна: на белой/светлой форме — графитовый, на тёмной — белый (Момент 6). */
const flagRim = computed(() => pieceRim(props.fill));
const isLight = computed(() => lightness(props.fill) > 0.55);
</script>

<template>
  <svg
    v-if="!mini"
    :width="56 * props.scale"
    :height="80 * props.scale"
    viewBox="0 0 56 80"
    aria-hidden="true"
    :overflow="glowAlpha > 0 ? 'visible' : undefined"
  >
    <defs v-if="glowAlpha > 0">
      <radialGradient id="club-flag-glow">
        <stop
          offset="0"
          stop-color="rgb(255 214 160)"
          stop-opacity=".7"
        />
        <stop
          offset=".45"
          stop-color="rgb(255 214 160)"
          stop-opacity=".35"
        />
        <stop
          offset="1"
          stop-color="rgb(255 214 160)"
          stop-opacity="0"
        />
      </radialGradient>
    </defs>
    <g
      v-if="glowAlpha > 0"
      class="club-glow"
      :style="glowAlpha < 1 ? { opacity: glowAlpha } : undefined"
    >
      <circle
        cx="6"
        cy="78"
        :r="34 * glowScale"
        fill="url(#club-flag-glow)"
      />
      <circle
        cx="6"
        cy="78"
        :r="5 * glowScale"
        fill="#fff4e2"
      />
    </g>
    <ellipse
      v-if="glowAlpha < 1"
      cx="6"
      cy="78"
      rx="11"
      ry="3"
      fill="rgb(0 0 0 / 0.5)"
      :style="glowAlpha > 0 ? { opacity: 1 - glowAlpha } : undefined"
    />
    <rect
      x="4.5"
      y="5"
      width="3"
      height="73"
      rx="1.5"
      fill="#fff"
    />
    <path
      d="M7.5 9C20 5.5 33 13.5 52 9V38C33 42.5 20 34.5 7.5 38Z"
      :fill="fill"
      :stroke="flagRim"
      stroke-width="2"
      stroke-linejoin="round"
    />
    <circle
      cx="29.75"
      cy="23.5"
      r="8.8"
      fill="#fff"
      :stroke="isLight ? '#1f1f1f' : undefined"
      :stroke-width="isLight ? 1.2 : undefined"
    />
    <image
      :href="crest"
      x="24.75"
      y="17.4"
      width="10"
      height="11.8"
      preserveAspectRatio="xMidYMid meet"
    />
  </svg>
  <svg
    v-else
    :width="20 * props.scale"
    :height="18 * props.scale"
    viewBox="0 0 20 18"
    aria-hidden="true"
  >
    <rect
      width="2.4"
      height="18"
      rx="1.2"
      fill="#fff"
    />
    <path
      d="M2.4 .6C7 -.4 12 2 19.4 .6V12.4C12 13.8 7 11.4 2.4 12.4Z"
      :fill="fill"
      :stroke="flagRim"
      stroke-width="1"
      stroke-linejoin="round"
    />
    <circle
      cx="10.9"
      cy="6.5"
      r="3.9"
      fill="#fff"
      :stroke="isLight ? '#1f1f1f' : undefined"
      :stroke-width="isLight ? 0.6 : undefined"
    />
    <image
      :href="crest"
      x="8.6"
      y="3.8"
      width="4.6"
      height="5.4"
      preserveAspectRatio="xMidYMid meet"
    />
  </svg>
</template>
