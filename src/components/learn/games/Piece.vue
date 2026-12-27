<script setup lang="ts">
/**
 * Фишка игрока на арене (вид сверху, `piece` макета): наши — цвет формы клуба с клубным/контрастным кантом `pieceRim`
 * и контрастным номером/буквой `shirtInk` (Момент 6, 13.12), соперник — цвет соперника матча (`rival`, по умолчанию
 * оранжевый; `engine/club/rival.ts`) с полосами `RIVAL_TRIM`. Рисуется внутри SVG арены. `ring`: мяч у игрока или фокус
 * (сплошное кольцо), цель (пунктир).
 */
import { computed } from 'vue';
import { pieceRim, shirtInk } from '../../../engine/club/paint';
import { RIVAL_ORANGE, RIVAL_TRIM } from '../../../engine/club/rival';

const props = withDefaults(
  defineProps<{ x: number; y: number; s?: number; foe?: boolean; label?: string | number; ring?: '' | 'solid' | 'dash' | 'target' | 'ready'; body?: string; trim?: string | undefined; rival?: string | undefined }>(),
  { s: 0.7, foe: false, label: '', ring: '', body: '#2f9a27', trim: undefined, rival: RIVAL_ORANGE },
);
const ink = computed(() => shirtInk(props.body).fill);
const rim = computed(() => pieceRim(props.body, props.trim));
</script>

<template>
  <g :transform="`translate(${x} ${y}) scale(${s})`">
    <template v-if="ring === 'target'">
      <circle
        r="35.5"
        fill="none"
        stroke="#15143a"
        stroke-opacity=".55"
        stroke-width="8"
      />
      <circle
        r="33"
        fill="none"
        stroke="#fff"
        stroke-width="2.5"
      />
      <circle
        r="37.5"
        fill="none"
        stroke="#6ce39a"
        stroke-width="3.5"
        stroke-dasharray="8 5"
        stroke-linecap="round"
      />
    </template>
    <template v-else-if="ring === 'ready'">
      <circle
        r="40"
        fill="#239b56"
        fill-opacity=".34"
        stroke="#6ce39a"
        stroke-width="4"
      />
      <circle
        r="34"
        fill="none"
        stroke="#fff"
        stroke-width="4"
      />
    </template>
    <circle
      v-else-if="ring"
      r="34"
      fill="none"
      stroke="#fff"
      :stroke-width="ring === 'solid' ? 4 : 3"
      :stroke-dasharray="ring === 'dash' ? '6 5' : undefined"
    />
    <template v-if="foe">
      <circle
        r="25"
        :fill="rival"
        :stroke="RIVAL_TRIM"
        stroke-width="5"
      />
      <path
        d="M-9 -23V23M9 -23V23"
        :stroke="RIVAL_TRIM"
        stroke-width="7"
      />
    </template>
    <template v-else>
      <circle
        r="25"
        :fill="body"
        :stroke="rim"
        stroke-width="3.5"
      />
      <text
        y="10"
        text-anchor="middle"
        font-size="28"
        font-weight="800"
        :fill="ink"
      >
        {{ label }}
      </text>
    </template>
  </g>
</template>
