<script setup lang="ts">
/**
 * Кнопки итога игры на интерес (067-Р221; 074 Момент 21; 077-Р1): «Ещё раз · Enter» и «На Базу · Esc» равной ширины
 * (полная ширина в узких боковых панелях, аккуратная колонка `280 px` по центру в широких модалках при `wide`).
 */
import KeyButton from '../../components/kit/KeyButton.vue';
import { ru } from '../../i18n/ru';

defineProps<{ wide?: boolean }>();
defineEmits<{ again: []; out: [] }>();
</script>

<template>
  <div
    class="fun-end-btns"
    :class="['btns', { wide }]"
  >
    <KeyButton
      primary
      md
      :sub="ru.kit.enter"
      @click="$emit('again')"
    >
      {{ ru.match.again }}
    </KeyButton>
    <KeyButton
      quiet
      md
      :sub="ru.kit.esc"
      @click="$emit('out')"
    >
      {{ ru.learn.end.base }}
    </KeyButton>
  </div>
</template>

<style scoped>
.fun-end-btns { align-self: stretch; display: flex; flex-direction: column; align-items: stretch; gap: 10px; margin-top: 6px; }
.fun-end-btns.wide { align-self: center; width: 280px; }
.fun-end-btns :deep(.key-btn) { width: 100%; min-width: 0; }
</style>
