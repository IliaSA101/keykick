<script setup lang="ts">
/**
 * Двухрежимное меню звука у кнопки шапки (071-Р16; 073 Т6, Момент 9):
 * — Быстрый режим (по умолчанию при каждом открытии): заголовок «Настройки звука» + чип «Уровни»,
 *   ровный столбец из 6 тумблеров по одной правой вертикали.
 * — Режим «Уровни» (`SoundLevels.vue`): «‹ Назад» + «Уровни» и 6 полноширинных бегунков 0–100 %.
 * Esc в любом режиме закрывает всё меню через `usePopover` в `SoundButton.vue`.
 */
import { computed, nextTick, ref } from 'vue';
import { setChannelLevel, shownLevel, toggleChannel, type SoundControl } from '../../engine/sound/settings';
import { ru } from '../../i18n/ru';
import KitChip from '../kit/KitChip.vue';
import KitToggle from '../kit/KitToggle.vue';
import SoundLevels, { type SoundLevelRow } from '../sound/SoundLevels.vue';
import { setSound, soundSettings } from './sound';

const master = { key: 'on', label: ru.sound.all } as const;

const channels = [
  { key: 'sfx', label: ru.sound.sfx },
  { key: 'stands', label: ru.sound.stands },
  { key: 'music', label: ru.sound.music },
  { key: 'keyClick', label: ru.sound.keyClick },
  { key: 'voice', label: ru.sound.voice },
] as const;

const mode = ref<'quick' | 'levels'>('quick');
const panel = ref<HTMLElement | null>(null);

function percentOf(key: SoundControl): number {
  return Math.round(shownLevel(soundSettings.value, key) * 100);
}
function percentText(key: SoundControl): string {
  return ru.sound.percent.replace('{n}', String(percentOf(key)));
}

const levelRows = computed<SoundLevelRow[]>(() => [
  {
    key: master.key,
    label: master.label,
    on: soundSettings.value.on,
    percent: percentOf(master.key),
    percentText: percentText(master.key),
    ariaLabel: ru.sound.volume,
    master: true,
  },
  ...channels.map((row) => ({
    key: row.key,
    label: row.label,
    on: soundSettings.value[row.key],
    percent: percentOf(row.key),
    percentText: percentText(row.key),
    ariaLabel: row.label,
    muted: !soundSettings.value.on,
  })),
]);

function toggle(key: SoundControl): void {
  setSound(toggleChannel(soundSettings.value, key));
}
function onSlide(key: SoundControl, level: number): void {
  setSound(setChannelLevel(soundSettings.value, key, level));
}
async function switchMode(next: 'quick' | 'levels'): Promise<void> {
  mode.value = next;
  await nextTick();
  panel.value?.querySelector<HTMLButtonElement>('button.kb-chip')?.focus();
}
</script>

<template>
  <section
    ref="panel"
    class="sound-menu"
    :aria-label="ru.sound.title"
  >
    <template v-if="mode === 'quick'">
      <div class="menu-head">
        <strong>{{ ru.sound.title }}</strong>
        <KitChip
          sm
          @click="switchMode('levels')"
        >
          {{ ru.sound.levels }}
        </KitChip>
      </div>
      <div class="row master">
        <KitToggle
          full
          :on="soundSettings.on"
          @toggle="toggle(master.key)"
        >
          {{ master.label }}
        </KitToggle>
      </div>
      <div
        v-for="row in channels"
        :key="row.key"
        class="row"
        :class="{ muted: !soundSettings.on }"
      >
        <KitToggle
          full
          :on="soundSettings[row.key]"
          @toggle="toggle(row.key)"
        >
          {{ row.label }}
        </KitToggle>
      </div>
    </template>
    <SoundLevels
      v-else
      :rows="levelRows"
      @back="switchMode('quick')"
      @slide="onSlide"
    />
  </section>
</template>

<style scoped>
.sound-menu {
  position: absolute;
  z-index: 40;
  top: 36px;
  right: 0;
  width: 300px;
  box-sizing: border-box;
  padding: 12px 14px;
  display: grid;
  gap: 9px;
  border-radius: 12px;
  background: rgb(21 20 58 / 0.97);
  border: 1.5px solid var(--border);
  box-shadow: 0 8px 22px rgb(0 0 0 / 0.5);
  color: var(--text);
  font-size: 14px;
  white-space: nowrap;
}
.menu-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 28px;
}
.menu-head strong {
  font-size: 15px;
}
.row {
  display: flex;
  align-items: center;
}
.row.master {
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}
.row.muted {
  opacity: 0.55;
}
.row :deep(.toggle) {
  font-size: 14px;
}
</style>
