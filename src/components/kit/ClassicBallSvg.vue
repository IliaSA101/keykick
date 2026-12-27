<script setup lang="ts">
/**
 * Единый классический чёрно-белый футбольный SVG-мяч для арен вида сверху (Момент 6, 13.12):
 * центральный пятиугольник, 5 швов, 5 боковых клиньев по ободу и мягкая тень на газоне.
 * Рисуется внутри родительского `<svg>` в точке `(x, y)` с радиусом `r`.
 */
import { useId } from 'vue';

withDefaults(defineProps<{ x: number; y: number; r?: number; shadow?: boolean }>(), { r: 12, shadow: true });
const clipId = `ball-${useId()}`;
</script>

<template>
  <g :transform="`translate(${x} ${y}) scale(${r / 24})`">
    <ellipse
      v-if="shadow"
      cx="3"
      cy="22"
      rx="18"
      ry="5.5"
      fill="#000"
      opacity=".28"
    />
    <defs>
      <clipPath :id="clipId">
        <circle r="23" />
      </clipPath>
    </defs>
    <circle
      r="24"
      fill="#ffffff"
      stroke="#1f1f1f"
      stroke-width="2.2"
    />
    <g :clip-path="`url(#${clipId})`">
      <path
        d="M0 -9.5V-20M9 -3L18.5 -6M5.6 7.7L11.5 16.5M-5.6 7.7L-11.5 16.5M-9 -3L-18.5 -6"
        stroke="#1f1f1f"
        stroke-width="1.6"
        stroke-linecap="round"
        fill="none"
      />
      <polygon
        points="0,-9.5 9,-3 5.6,7.7 -5.6,7.7 -9,-3"
        fill="#1f1f1f"
      />
      <polygon
        points="-6.5,-24.5 6.5,-24.5 5,-18.5 0,-16.5 -5,-18.5"
        fill="#1f1f1f"
      />
      <polygon
        points="21,-13.5 25,-1.5 19.5,1 16,-4.5 17.5,-10"
        fill="#1f1f1f"
      />
      <polygon
        points="19,14.5 9.5,23.5 6,18 9.5,13 15.5,12"
        fill="#1f1f1f"
      />
      <polygon
        points="-19,14.5 -9.5,23.5 -6,18 -9.5,13 -15.5,12"
        fill="#1f1f1f"
      />
      <polygon
        points="-21,-13.5 -25,-1.5 -19.5,1 -16,-4.5 -17.5,-10"
        fill="#1f1f1f"
      />
      <circle
        cx="-7"
        cy="-9"
        r="5"
        fill="#ffffff"
        opacity=".45"
      />
    </g>
    <circle
      r="24"
      fill="none"
      stroke="#1f1f1f"
      stroke-width="2.2"
    />
  </g>
</template>
