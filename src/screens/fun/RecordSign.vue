<script setup lang="ts">
/**
 * Знак рекорда игр на интерес (Р37, Р287): белая звезда в зелёном круге и широкая табличка «РЕКОРД · N · единица игры».
 * Общий у всех пяти игр; место и размер — снаружи (`class`/`style`), внутри только рисунок.
 */
import { recordSignText } from '../../app/base/run';
import type { FunId } from '../../engine/base/open';

defineProps<{ game: FunId; n: number }>();
</script>

<template>
  <svg
    width="460"
    height="222"
    viewBox="-230 -86 460 222"
  >
    <circle
      r="78"
      fill="#2fb360"
      stroke="#ffffff"
      stroke-width="8"
    />
    <circle
      r="62"
      fill="none"
      stroke="#ffffff"
      stroke-width="3"
      opacity=".6"
    />
    <polygon
      points="0,-48 11.8,-16.2 45.7,-14.8 19,6.2 28.2,38.8 0,20 -28.2,38.8 -19,6.2 -45.7,-14.8 -11.8,-16.2"
      fill="#ffffff"
    />
    <g transform="translate(0 104)">
      <rect
        x="-228"
        y="-26"
        width="456"
        height="52"
        rx="26"
        fill="#ffffff"
      />
      <text
        y="11"
        text-anchor="middle"
        font-size="24"
        font-weight="800"
        fill="#1d7a43"
      >{{ recordSignText(game, n) }}</text>
    </g>
  </svg>
</template>
