<script setup lang="ts">
/**
 * Общий фон вечерней дворовой заставки (`art/splash/bg.webp`) с кнопкой звука для `#/` (П17) и `#/who` (П16).
 * Вынесен в `components/players/`, чтобы убрать дубль вёрстки и стилей между экранами без межэкранных импортов.
 */
import { artUrl } from '../../art/assets';
import SoundButton from '../shell/SoundButton.vue';

withDefaults(defineProps<{ blur?: boolean; shade?: 'scrim' | 'vignette' }>(), {
  blur: false,
  shade: 'scrim',
});
</script>

<template>
  <main class="sp-root">
    <img
      class="sp-bg"
      :class="{ 'sp-blur': blur }"
      :src="artUrl('splashBg')"
      alt=""
    >
    <div :class="shade === 'vignette' ? 'sp-vignette' : 'sp-scrim'" />
    <div class="sp-sound-pos">
      <SoundButton />
    </div>
    <slot />
  </main>
</template>

<style scoped>
.sp-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font);
  color: var(--text);
}
.sp-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: filter 180ms ease-out;
}
.sp-blur {
  filter: blur(6px) brightness(0.56) saturate(0.95);
  transform: scale(1.04);
}
.sp-scrim {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(96deg, rgb(14 15 42 / 0.56) 0%, rgb(16 17 48 / 0.24) 44%, rgb(16 17 48 / 0.04) 72%, rgb(14 14 38 / 0.22) 100%),
    linear-gradient(180deg, rgb(14 14 40 / 0.22) 0%, transparent 24%, transparent 78%, rgb(12 12 34 / 0.54) 100%);
}
.sp-vignette {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse at 50% 44%, rgb(28 22 54 / 0.24) 0%, rgb(16 14 38 / 0.68) 76%, rgb(10 9 26 / 0.86) 100%),
    linear-gradient(180deg, rgb(40 26 48 / 0.22) 0%, rgb(14 15 42 / 0.42) 100%);
}
.sp-sound-pos {
  position: absolute;
  top: 14px;
  right: 16px;
  z-index: 6;
}
</style>
