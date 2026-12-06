<script setup lang="ts">
/** Меню звука у кнопки шапки (071-Р16): общий и раздельные переключатели, одна громкость устройства (071-Р8). */
import { computed } from 'vue';
import KitToggle from '../kit/KitToggle.vue';
import { ru } from '../../i18n/ru';
import { setSound, soundSettings } from './sound';

const rows = [
  { key: 'on', label: ru.sound.all },
  { key: 'sfx', label: ru.sound.sfx },
  { key: 'keyClick', label: ru.sound.keyClick },
  { key: 'music', label: ru.sound.music },
  { key: 'voice', label: ru.sound.voice },
] as const;
const percent = computed(() => Math.round(soundSettings.value.vol * 100));
const percentText = computed(() => ru.sound.percent.replace('{n}', String(percent.value)));

function toggle(key: (typeof rows)[number]['key']): void {
  setSound({ [key]: !soundSettings.value[key] });
}
function volume(e: Event): void {
  const input = e.currentTarget as HTMLInputElement;
  setSound({ vol: Number(input.value) / 100 });
}
</script>

<template>
  <section
    class="sound-menu"
    :aria-label="ru.sound.title"
  >
    <strong>{{ ru.sound.title }}</strong>
    <KitToggle
      v-for="row in rows"
      :key="row.key"
      :on="soundSettings[row.key]"
      @toggle="toggle(row.key)"
    >
      {{ row.label }}
    </KitToggle>
    <label class="volume">
      <span>{{ ru.sound.volume }}</span>
      <span class="slider">
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          :value="percent"
          :aria-valuetext="percentText"
          @input="volume"
        >
        <output>{{ percentText }}</output>
      </span>
    </label>
  </section>
</template>

<style scoped>
.sound-menu {
  position: absolute;
  z-index: 40;
  top: 36px;
  right: 0;
  min-width: 230px;
  width: max-content;
  box-sizing: border-box;
  padding: 12px;
  display: grid;
  gap: 12px;
  border-radius: 10px;
  background: rgb(21 20 58 / 0.97);
  border: 1.5px solid var(--border);
  box-shadow: 0 6px 16px rgb(0 0 0 / 0.45);
  color: var(--text);
  font-size: 14px;
  white-space: nowrap;
}
.sound-menu strong {
  font-size: 16px;
}
.volume {
  display: grid;
  gap: 7px;
  padding-top: 8px;
  border-top: 1px solid var(--border);
  font-weight: 700;
}
.slider {
  display: flex;
  align-items: center;
  gap: 9px;
}
input {
  min-width: 0;
  width: 100%;
  accent-color: var(--accent);
  cursor: pointer;
}
input:focus-visible {
  outline: 3px solid var(--text);
  outline-offset: 3px;
}
output {
  min-width: 38px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
