<script setup lang="ts">
/**
 * Арена «Tab по защитникам» (Э8.07–09; Момент 18, 13.12; 074 Момент 8): шесть фишек с номерами по замкнутому овалу
 * с пунктирной дорожкой кольца передач; фокус — белое кольцо; вдоль двух соседних дуг от фокуса — касательные
 * стрелки-метки `Tab ↻` (по часовой) и `↺ Shift+Tab` (против часовой), без подсказки кратчайшего пути;
 * щелчок мышью — промах (клавиши — окно).
 */
import { computed } from 'vue';
import { artUrl } from '../../../art/assets';
import type { TabState } from '../../../engine/learn/games/tab';
import type { Miss } from '../../../app/learn/view';
import Piece from './Piece.vue';

const props = defineProps<{ s: TabState; miss: Miss | null; body: string; trim?: string | undefined }>();
const emit = defineEmits<{ click: [] }>();
const CX = 281;
const CY = 160;
const RX = 188;
const RY = 98;
const angleOf = (i: number, n: number): number => -Math.PI * (5 / 6) + (i * 2 * Math.PI) / n;
const pts = computed(() => {
  const n = props.s.numbers.length || 1;
  return props.s.numbers.map((num, i) => {
    const a = angleOf(i, n);
    return { n: num, x: Math.round(CX + RX * Math.cos(a)), y: Math.round(CY + RY * Math.sin(a)) };
  });
});

interface HintArc {
  dir: 1 | -1;
  label: string;
  w: number;
  arc: string;
  head: string;
  lx: number;
  ly: number;
}

/** Две касательные стрелки-метки вдоль соседних дуг от текущей фишки: по часовой (`Tab ↻`) и против (`↺ Shift+Tab`). */
const hints = computed<HintArc[]>(() => {
  const n = props.s.numbers.length || 1;
  const step = (2 * Math.PI) / n;
  const a0 = angleOf(props.s.focus, n);
  return ([{ dir: 1 as const, label: 'Tab ↻', w: 46 }, { dir: -1 as const, label: '↺ Shift+Tab', w: 72 }]).map(({ dir, label, w }) => {
    const a1 = a0 + dir * 0.28 * step;
    const a2 = a0 + dir * 0.56 * step;
    const x1 = CX + RX * Math.cos(a1);
    const y1 = CY + RY * Math.sin(a1);
    const x2 = CX + RX * Math.cos(a2);
    const y2 = CY + RY * Math.sin(a2);
    const tx = -RX * Math.sin(a2) * dir;
    const ty = RY * Math.cos(a2) * dir;
    const tl = Math.hypot(tx, ty) || 1;
    const ux = tx / tl;
    const uy = ty / tl;
    const nx = -uy;
    const ny = ux;
    const tipX = x2 + ux * 4;
    const tipY = y2 + uy * 4;
    const b1x = x2 - ux * 6 + nx * 4.5;
    const b1y = y2 - uy * 6 + ny * 4.5;
    const b2x = x2 - ux * 6 - nx * 4.5;
    const b2y = y2 - uy * 6 - ny * 4.5;
    const am = a0 + dir * 0.44 * step;
    const rawX = CX + (RX + 28) * Math.cos(am);
    const rawY = CY + (RY + 24) * Math.sin(am);
    const lx = Math.round(Math.max(w / 2 + 8, Math.min(562 - w / 2 - 8, rawX)));
    const ly = Math.round(Math.max(16, Math.min(304, rawY)));
    return {
      dir,
      label,
      w,
      arc: `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${RX} ${RY} 0 0 ${dir > 0 ? 1 : 0} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
      head: `${tipX.toFixed(1)},${tipY.toFixed(1)} ${b1x.toFixed(1)},${b1y.toFixed(1)} ${b2x.toFixed(1)},${b2y.toFixed(1)}`,
      lx,
      ly,
    };
  });
});
const K = 562 / 1160;
</script>

<template>
  <svg
    class="art"
    viewBox="0 0 562 320"
    aria-hidden="true"
    @click="(e) => e.detail <= 1 && emit('click')"
  >
    <image
      :href="artUrl('baseFieldGoals')"
      :x="-380 * K"
      :y="-215 * K"
      :width="1920 * K"
      :height="1072 * K"
    />
    <ellipse
      :cx="CX"
      :cy="CY"
      :rx="RX"
      :ry="RY"
      fill="none"
      stroke="#ffffff"
      stroke-opacity=".55"
      stroke-width="3"
      stroke-dasharray="10 8"
    />
    <g
      v-for="h in hints"
      :key="h.dir"
      class="dir-hint"
    >
      <path
        :d="h.arc"
        fill="none"
        stroke="#ffffff"
        stroke-opacity=".92"
        stroke-width="3"
        stroke-linecap="round"
      />
      <polygon
        :points="h.head"
        fill="#ffffff"
        fill-opacity=".95"
      />
      <rect
        :x="h.lx - h.w / 2"
        :y="h.ly - 10"
        :width="h.w"
        height="20"
        rx="7"
        fill="#15143a"
        fill-opacity=".9"
        stroke="#ffffff"
        stroke-opacity=".6"
        stroke-width="1.2"
      />
      <text
        :x="h.lx"
        :y="h.ly + 4"
        text-anchor="middle"
        font-size="11"
        font-weight="800"
        fill="#ffffff"
      >{{ h.label }}</text>
    </g>
    <g
      v-for="(p, i) in pts"
      :key="i"
    >
      <circle
        v-if="i === s.focus && miss"
        :cx="p.x"
        :cy="p.y"
        r="34"
        fill="#e5484d"
        fill-opacity=".45"
        stroke="#ff4d4f"
        stroke-width="3"
      />
      <Piece
        :x="p.x"
        :y="p.y"
        :s="0.86"
        :label="p.n"
        :body="body"
        :trim="trim"
        :ring="i === s.focus && i === s.target ? 'ready' : i === s.focus ? 'solid' : i === s.target ? 'target' : ''"
      />
    </g>
  </svg>
</template>

<style scoped>
.art { display: block; width: 100%; height: 100%; }
.dir-hint { pointer-events: none; }
</style>
