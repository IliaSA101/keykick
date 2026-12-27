<script setup lang="ts">
/**
 * Щит эмблемы «Школы» (067 Т14, Э3.09–14, Э3.20): герб клуба `iconCrest`, поделённый на 10 долей (сетка 2×5, как в макете `shield`).
 * Собранная доля — герб виден, пустая — крем с пунктиром; целый щит (10/10) — без сетки. Какая доля собрана — по виду тура, а не по счёту.
 * Щит всегда на светлой плашке: золото и синий на вещах не касаются (ТАБУ).
 */
import { computed, useId } from 'vue';
import { artUrl } from '../../art/assets';
import { ru } from '../../i18n/ru';

const props = withDefaults(defineProps<{ on: readonly boolean[]; height?: number; fresh?: number; animate?: boolean }>(), { height: 170, fresh: -1, animate: false });
const uid = `cs${useId()}`;
const VH = 118.5; // высота viewBox: герб 128×152 при ширине 100
const CH = VH / 5;
const cell = (i: number): { x: number; y: number } => ({ x: (i % 2) * 50, y: Math.floor(i / 2) * CH });
const full = computed(() => props.on.length >= 10 && props.on.every(Boolean));
const flyFresh = computed(() => props.animate && props.fresh >= 0 && props.on[props.fresh] === true);
const count = computed(() => props.on.filter(Boolean).length);
const w = computed(() => (props.height * 100) / VH);
const label = computed(() => ru.home.emblem.replace('{n}', String(count.value)));
const SPARKS = [
  [-16, -10, 'w'], [28, -20, 'm'], [76, -12, 'w'], [88, 36, 'm'],
  [76, 86, 'w'], [28, 96, 'm'], [-14, 84, 'w'], [-22, 38, 'm'],
] as const;
</script>

<template>
  <span
    class="plate"
    :class="{ 'm14-plate': flyFresh }"
  >
    <svg
      :class="{ 'm14-svg': flyFresh }"
      :width="w"
      :height="height"
      :viewBox="`0 0 100 ${VH}`"
      role="img"
      :aria-label="label"
    >
      <defs>
        <mask
          :id="`${uid}m`"
          mask-type="alpha"
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width="100"
          :height="VH"
        >
          <image
            :href="artUrl('iconCrest')"
            x="0"
            y="0"
            width="100"
            :height="VH"
            preserveAspectRatio="none"
          />
        </mask>
        <clipPath :id="`${uid}c`">
          <template
            v-for="(got, i) in on"
            :key="`c${i}`"
          >
            <rect
              v-if="got && (!flyFresh || i !== fresh)"
              :x="cell(i).x"
              :y="cell(i).y"
              width="50"
              :height="CH + 0.2"
            />
          </template>
        </clipPath>
        <template v-if="flyFresh">
          <clipPath :id="`${uid}f`">
            <rect
              :x="cell(fresh).x"
              :y="cell(fresh).y"
              width="50"
              :height="CH + 0.2"
            />
          </clipPath>
          <clipPath :id="`${uid}all`">
            <template
              v-for="(got, i) in on"
              :key="`a${i}`"
            >
              <rect
                v-if="got"
                :x="cell(i).x"
                :y="cell(i).y"
                width="50"
                :height="CH + 0.2"
              />
            </template>
          </clipPath>
          <linearGradient
            :id="`${uid}sg`"
            x1="0"
            y1="0"
            x2="1"
            y2="0.4"
          >
            <stop
              offset="32%"
              stop-color="#ffffff"
              stop-opacity="0"
            />
            <stop
              offset="48%"
              stop-color="#ffffff"
              stop-opacity="0.72"
            />
            <stop
              offset="53%"
              stop-color="#fff8e4"
              stop-opacity="0.88"
            />
            <stop
              offset="68%"
              stop-color="#ffffff"
              stop-opacity="0"
            />
          </linearGradient>
        </template>
      </defs>
      <g
        v-if="full && !flyFresh"
        :class="{ 'm14-full': animate }"
      >
        <image
          :href="artUrl('iconCrest')"
          x="0"
          y="0"
          width="100"
          :height="VH"
          preserveAspectRatio="none"
        />
      </g>
      <g
        v-else
        class="body"
      >
        <g :mask="`url(#${uid}m)`">
          <template
            v-for="(got, i) in on"
            :key="`o${i}`"
          >
            <rect
              v-if="!got"
              class="off"
              :x="cell(i).x + 0.8"
              :y="cell(i).y + 0.8"
              width="48.4"
              :height="CH - 1.6"
            />
          </template>
          <rect
            v-if="flyFresh"
            class="off m14-slot"
            :x="cell(fresh).x + 0.8"
            :y="cell(fresh).y + 0.8"
            width="48.4"
            :height="CH - 1.6"
          />
          <image
            :href="artUrl('iconCrest')"
            x="0"
            y="0"
            width="100"
            :height="VH"
            preserveAspectRatio="none"
            :clip-path="`url(#${uid}c)`"
          />
          <g
            v-if="flyFresh"
            :clip-path="`url(#${uid}all)`"
          >
            <rect
              class="m14-sheen"
              x="-110"
              y="0"
              width="320"
              :height="VH"
              :fill="`url(#${uid}sg)`"
            />
          </g>
        </g>
        <template
          v-for="(got, i) in on"
          :key="`l${i}`"
        >
          <rect
            v-if="got"
            :class="['line', { fresh: i === fresh, 'm14-burst': flyFresh && i === fresh }]"
            :x="cell(i).x"
            :y="cell(i).y"
            width="50"
            :height="CH"
          />
        </template>
      </g>
      <g
        v-if="flyFresh"
        class="m14-px"
        :style="{ '--dx0': `${208 - cell(fresh).x}px`, '--dx1': `${202 - cell(fresh).x}px` }"
      >
        <g
          class="m14-py"
          :style="{ '--dy': `${47.4 - cell(fresh).y}px`, transformOrigin: `${cell(fresh).x + 25}px ${(cell(fresh).y + CH / 2).toFixed(2)}px` }"
        >
          <g
            :mask="`url(#${uid}m)`"
            :clip-path="`url(#${uid}f)`"
          >
            <image
              :href="artUrl('iconCrest')"
              x="0"
              y="0"
              width="100"
              :height="VH"
              preserveAspectRatio="none"
            />
          </g>
          <rect
            class="m14-rim"
            :x="cell(fresh).x + 0.6"
            :y="cell(fresh).y + 0.6"
            width="48.8"
            :height="CH - 1.2"
            fill="none"
            stroke="#ffffff"
            stroke-width="2.4"
            rx="1.5"
          />
        </g>
      </g>
    </svg>
    <template v-if="flyFresh">
      <i
        v-for="([sx, sy, tone], idx) in SPARKS"
        :key="`s${idx}`"
        :class="['m14-sp', tone]"
        :style="{ left: `${sx}px`, top: `${sy}px`, '--i': idx }"
        aria-hidden="true"
      />
    </template>
  </span>
</template>

<style scoped>
.plate { display: inline-block; padding: 6px; border-radius: 8px; background: var(--award-plate); line-height: 0; }
.plate.m14-plate { position: relative; overflow: visible; z-index: 7; transform-origin: center; animation: m14-recoil 540ms ease-in-out 1700ms both; }
.m14-svg { overflow: visible; position: relative; z-index: 8; }
.body { filter: drop-shadow(0 0 0.8px #766e60); }
.off { fill: #f8f5ec; stroke: var(--paper-border); stroke-width: 1.3; stroke-dasharray: 3 2.5; }
.line { fill: none; stroke: #fff; stroke-width: 1.1; }
.line.fresh { stroke: #14683a; stroke-width: 2.2; }
/* М.М14 (лист М R25, ~2,4 с): непрерывная C∞-дуга X/Y без остановок → посадка, эмалевый блик, 8 бело-мятных искр (0 золота на синем) */
.m14-slot { animation: m14-slot-wait 1700ms ease-in-out 0ms both; }
.m14-px { animation: m14-x 1700ms linear 0ms both; }
.m14-py { animation: m14-y 1700ms linear 0ms both; }
.m14-rim { opacity: 0; animation: m14-rim 1700ms ease-out 0ms both; }
.m14-sheen { opacity: 0; mix-blend-mode: screen; animation: m14-sheen 600ms ease-in-out 1700ms both; }
.line.m14-burst { animation: m14-burst 640ms ease-out 1700ms both; }
.m14-full { transform-box: fill-box; transform-origin: center; animation: m14-full 2400ms var(--motion-ease-back, cubic-bezier(0.34, 1.56, 0.64, 1)) both; }
.m14-sp { position: absolute; z-index: 9; width: 12px; height: 12px; pointer-events: none; opacity: 0; clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%); animation: m14-spark 440ms ease-in-out calc(1700ms + 28ms * var(--i)) both; }
.m14-sp.w { background: #fff; filter: drop-shadow(0 0 5px rgb(255 255 255 / 0.95)); }
.m14-sp.m { background: #9fe3b8; filter: drop-shadow(0 0 6px rgb(159 227 184 / 0.95)); }
@keyframes m14-slot-wait {
  0%, 100% { fill: #f8f5ec; }
  35%, 80% { fill: #dff6e8; stroke: #1f8a4c; }
}
@keyframes m14-x {
  0% { transform: translateX(calc(var(--dx0, 208px) * var(--motion-k, 1))); animation-timing-function: ease-in-out; }
  61.8% { transform: translateX(calc(var(--dx1, 202px) * var(--motion-k, 1))); animation-timing-function: cubic-bezier(0.2, 0.9, 0.32, 1); }
  100% { transform: translateX(0); }
}
@keyframes m14-y {
  0% { opacity: calc(1 - var(--motion-k, 1)); transform: translateY(calc((-142px + var(--dy, 0px)) * var(--motion-k, 1))) scale(calc(1 - 0.45 * var(--motion-k, 1))) rotate(calc(-8deg * var(--motion-k, 1))); animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1); }
  24.7% { opacity: 1; transform: translateY(calc((-170px + var(--dy, 0px)) * var(--motion-k, 1))) scale(calc(1 + 1.85 * var(--motion-k, 1))) rotate(0deg); animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1); }
  61.8% { opacity: 1; transform: translateY(calc((-178px + var(--dy, 0px)) * var(--motion-k, 1))) scale(calc(1 + 1.92 * var(--motion-k, 1))) rotate(calc(-3deg * var(--motion-k, 1))); animation-timing-function: cubic-bezier(0.52, 0, 0.18, 1); }
  100% { opacity: 1; transform: translateY(0) scale(1) rotate(0deg); }
}
@keyframes m14-rim { 0%, 100% { opacity: 0; } 14%, 88% { opacity: var(--motion-k, 1); } }
@keyframes m14-recoil {
  0% { transform: scale(1); animation-timing-function: ease-out; }
  24% { transform: scale(calc(1 - 0.04 * var(--motion-k, 1))); animation-timing-function: ease-in-out; }
  58% { transform: scale(calc(1 + 0.07 * var(--motion-k, 1))); animation-timing-function: ease-in-out; }
  100% { transform: scale(1); }
}
@keyframes m14-sheen {
  0% { opacity: 0; transform: translateX(-110px); }
  22%, 82% { opacity: var(--motion-k, 1); }
  100% { opacity: 0; transform: translateX(120px); }
}
@keyframes m14-burst {
  0% { stroke: #f4c24a; stroke-width: 2.2; filter: drop-shadow(0 0 0 rgb(244 194 74 / 0)); }
  38% { stroke: #f4c24a; stroke-width: calc(2.2 + 2 * var(--motion-k, 1)); filter: drop-shadow(0 0 calc(6px * var(--motion-k, 1)) rgb(244 194 74 / 0.88)); }
  100% { stroke: #14683a; stroke-width: 2.2; filter: drop-shadow(0 0 0 rgb(244 194 74 / 0)); }
}
@keyframes m14-spark {
  0% { opacity: 0; transform: scale(0.3) rotate(0deg); }
  42% { opacity: var(--motion-k, 1); transform: scale(calc(1 + 0.4 * var(--motion-k, 1))) rotate(calc(45deg * var(--motion-k, 1))); }
  100% { opacity: 0; transform: scale(0.2) rotate(calc(90deg * var(--motion-k, 1))); }
}
@keyframes m14-full {
  0% { transform: scale(calc(1 - 0.1 * var(--motion-k, 1))); filter: drop-shadow(0 0 0 rgb(244 194 74 / 0)); }
  55% { transform: scale(calc(1 + 0.06 * var(--motion-k, 1))); filter: drop-shadow(0 0 8px rgb(244 194 74 / 0.85)); }
  100% { transform: scale(1); filter: drop-shadow(0 0 0 rgb(244 194 74 / 0)); }
}
@media (prefers-reduced-motion: reduce) {
  .plate.m14-plate, .m14-slot, .m14-px, .m14-py, .m14-rim, .m14-sheen, .line.m14-burst, .m14-full { animation: none; }
  .m14-rim, .m14-slot, .m14-sp { display: none; }
}
</style>
