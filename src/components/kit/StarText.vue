<script setup lang="ts">
/**
 * Строка с вкраплёнными звёздами: каждый символ ★ рисует `StarIcon` (скрытый символ остаётся для чтения экрана и e2e). Звёзд нет — просто текст.
 * Серия звёзд — `span.sp`: в итоге двора (`.ysum`) глобальный стиль кладёт её на светлую плашку (ТАБУ 11.11), в остальных местах класс ничего не меняет.
 */
import { computed } from 'vue';
import { starParts } from '../../i18n/starParts';
import StarIcon from './StarIcon.vue';

const props = withDefaults(defineProps<{ text: string; size?: number }>(), { size: 14 });
const parts = computed(() => starParts(props.text));
</script>

<template>
  <span class="star-text"><template
    v-for="(p, i) in parts"
    :key="i"
  ><template v-if="p.kind === 'text'">{{ p.text }}</template><span
    v-else
    class="run sp"
  ><StarIcon
    v-for="k in p.n"
    :key="k"
    :size="size"
  /></span></template></span>
</template>

<style scoped>
.run { display: inline-flex; vertical-align: baseline; }
</style>