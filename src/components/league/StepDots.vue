<script setup lang="ts">
/**
 * Точки ступеней стадиона на ярлыке места (048 §3): построено — `ok`, следующая — `nx`, остальные — пустые.
 * Позолоченные ступени (`golds`, 074 Т3, Момент 13) — золотые точки `gd`; `shine` — пружинная вспышка `М13` один раз за вход.
 * Вид точек — `styles/kit/places.css` (`.kb-place .dots`).
 */
withDefaults(defineProps<{ built: number; of: number; golds?: readonly number[]; shine?: boolean }>(), { golds: () => [], shine: false });
</script>

<template>
  <span
    class="sub dots"
    :class="{ shine }"
  ><i
    v-for="k in of"
    :key="k"
    :class="[k <= built ? 'ok' : k === built + 1 ? 'nx' : '', { gd: k <= built && golds.includes(k) }]"
    :style="{ '--i': k }"
  /></span>
</template>

<style scoped>
/* золотая точка на тёмной плашке интерфейса (золото в UI — цвет «открыто», ТАБУ не касается) */
.dots i.gd {
  background: linear-gradient(135deg, #fff1b8, #f4c24a 55%, #c98d1c);
  border-color: #ffe08a;
  box-shadow: 0 0 4px rgb(244 194 74 / 0.75);
}
/* М13: пружинная вспышка золотых точек вслед за солнечной волной по стадиону (~1,8 с, --motion-k: 0 — без движения) */
.dots.shine i.gd {
  animation: gd-pop 520ms var(--motion-ease-back, cubic-bezier(0.34, 1.56, 0.64, 1)) both;
  animation-delay: calc(900ms + 60ms * var(--i));
}
@keyframes gd-pop {
  0% { transform: scale(1); }
  45% { transform: scale(calc(1 + 0.7 * var(--motion-k, 1))); box-shadow: 0 0 calc(10px * var(--motion-k, 1)) rgb(255 230 150 / 0.95); }
  100% { transform: scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .dots.shine i.gd { animation: none; }
}
</style>
