<script setup lang="ts">
/** Общее оформление широкой сцены (4.20/4.22): размытая основа заполняет боковые полосы, а `scene-soft-edge` смягчает край основной картинки. */
withDefaults(defineProps<{ src: string; active?: boolean }>(), { active: true });
</script>

<template>
  <img
    v-if="active"
    class="fill"
    :src="src"
    alt=""
  >
</template>

<style scoped>
.fill {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: blur(24px) brightness(0.62) saturate(0.8);
  transform: scale(1.08);
  pointer-events: none;
}
</style>

<style>
/* Класс ставится только при положительном offOf: на обычных 1920/1024 маски нет. */
.scene-soft-edge {
  mask-image: linear-gradient(90deg, transparent, #000 48px, #000 calc(100% - 48px), transparent);
}
</style>
