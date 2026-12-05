<script setup lang="ts">
/** Ряд ударов серии (Штрафной, Э4.35–36): гол — зелёная точка, мяч в стенку — красная, текущий удар — с белой каймой; на итоге у промаха — причина (067-Р286). */
import { ru } from '../../i18n/ru';

defineProps<{ pips: string[]; reasons?: ('letter' | 'time' | undefined)[]; big?: boolean }>();
</script>

<template>
  <div
    class="free-pips"
    :class="{ big }"
  >
    <span
      v-for="(c, i) in pips"
      :key="i"
      class="free-pip"
    >
      <i :class="c" />
      <small
        v-if="big && c === 'miss' && reasons?.[i]"
        class="why"
      >{{ reasons[i] === 'time' ? ru.learn.side.time : ru.base.free.missShort.letter }}</small>
    </span>
  </div>
</template>

<style scoped>
/* Собственные имена: глобальные `.pip`/`.pips` Карты задают ячейке 9 px и сжимали ряд итога. */
.free-pips { align-self: flex-start; display: flex; gap: 8px; margin: 2px 0 4px; }
.free-pips.big { width: 100%; display: grid; grid-template-columns: repeat(5, minmax(40px, 1fr)); gap: 0; }
.free-pip { min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 3px; }
.free-pips i { flex: none; display: block; width: 22px; height: 22px; border-radius: 50%; box-sizing: border-box; border: 2px solid #8d8cd6; }
.free-pips.big i { width: 32px; height: 32px; }
.why { font-size: 12px; line-height: 1.2; white-space: nowrap; color: var(--text-muted); }
.free-pips i.goal { background: #6fd89c; border-color: #fff; }
.free-pips i.miss { background: #ff6b6b; border-color: #fff; }
.free-pips i.now { border-color: #fff; border-width: 3px; }
</style>
