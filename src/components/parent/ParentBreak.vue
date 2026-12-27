<script setup lang="ts">
/**
 * «Перерыв по таймеру» (Э6.47, 071-Т65-Р3): общий для всех игроков компьютера; выключен по умолчанию.
 * Блок только показывает выбор и сообщает новые настройки целиком — запись `device.parent.break` на странице.
 */
import { BREAK_MINUTES, PLAY_MINUTES, type BreakSettings } from '../../engine/break/model';
import { ru } from '../../i18n/ru';

const props = defineProps<{ settings: BreakSettings; busy?: boolean }>();
const emit = defineEmits<{ change: [next: BreakSettings] }>();
const t = ru.parent.rest;
</script>

<template>
  <section
    id="pa-break"
    class="pa-blk"
  >
    <h2>{{ t.title }}</h2>
    <label class="pa-tgl">
      <input
        type="checkbox"
        :checked="settings.enabled"
        :disabled="busy"
        @change="emit('change', { ...props.settings, enabled: !props.settings.enabled })"
      >
      {{ t.toggle }} <small v-if="!settings.enabled">{{ t.off }}</small>
    </label>
    <div class="pa-off">
      <span>{{ t.play }}</span>
      <span
        class="pa-chs"
        role="radiogroup"
        :aria-label="t.play"
      >
        <button
          v-for="m in PLAY_MINUTES"
          :key="m"
          type="button"
          role="radio"
          :aria-checked="settings.playMinutes === m"
          :class="{ on: settings.playMinutes === m }"
          :disabled="busy"
          @click="settings.playMinutes === m || emit('change', { ...props.settings, playMinutes: m })"
        >{{ m }} {{ ru.parent.time.min }}</button>
      </span>
    </div>
    <div class="pa-off">
      <span>{{ t.length }}</span>
      <span
        class="pa-chs"
        role="radiogroup"
        :aria-label="t.length"
      >
        <button
          v-for="m in BREAK_MINUTES"
          :key="m"
          type="button"
          role="radio"
          :aria-checked="settings.breakMinutes === m"
          :class="{ on: settings.breakMinutes === m }"
          :disabled="busy"
          @click="settings.breakMinutes === m || emit('change', { ...props.settings, breakMinutes: m })"
        >{{ m }} {{ ru.parent.time.min }}</button>
      </span>
    </div>
    <p class="pa-hint">
      {{ t.hint }}
    </p>
  </section>
</template>
