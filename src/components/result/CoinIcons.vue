<script setup lang="ts">
/** Наши монеты на итоге: одна иконка или ряд до трёх на светлой плашке, как на Э5.26–.28 и Э5.43. */
import { computed } from 'vue';
import CoinIcon from '../kit/CoinIcon.vue';

const props = withDefaults(defineProps<{ count?: number; plate?: boolean; size?: number }>(), { count: 1, plate: false, size: 22 });
const icons = computed(() => Array.from({ length: Math.max(0, Math.min(3, props.count)) }, (_, i) => i));
</script>

<template>
  <span
    class="coin-icons"
    :class="{ plate }"
  ><CoinIcon
    v-for="i in icons"
    :key="i"
    :size="size"
  /></span>
</template>

<style scoped>
.coin-icons { display: inline-flex; align-items: center; gap: 4px; flex: none; }
.plate { box-sizing: border-box; padding: 3px 9px; border-radius: 14px; background: #fff; box-shadow: 0 2px 5px rgb(0 0 0 / 0.25); }
</style>
