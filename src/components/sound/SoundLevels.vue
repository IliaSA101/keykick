<script setup lang="ts">
/**
 * Режим «Уровни» двухрежимного меню звука (073 Т6, Момент 9): шапка «‹ Назад» + «Уровни»
 * и 6 полноширинных кастомных бегунков громкости (~272 px) с иконкой, названием и процентом.
 */
import type { SoundControl } from '../../engine/sound/settings';
import { ru } from '../../i18n/ru';
import KitChip from '../kit/KitChip.vue';
import SoundIcon from '../kit/SoundIcon.vue';

export interface SoundLevelRow {
  readonly key: SoundControl;
  readonly label: string;
  readonly on: boolean;
  readonly percent: number;
  readonly percentText: string;
  readonly ariaLabel: string;
  readonly master?: boolean;
  readonly muted?: boolean;
}

defineProps<{ rows: readonly SoundLevelRow[] }>();
const emit = defineEmits<{
  back: [];
  slide: [key: SoundControl, level: number];
}>();

function onInput(key: SoundControl, e: Event): void {
  const input = e.currentTarget as HTMLInputElement;
  emit('slide', key, Number(input.value) / 100);
}
</script>

<template>
  <div class="sound-levels">
    <div class="lvl-head">
      <KitChip
        sm
        @click="$emit('back')"
      >
        ‹ {{ ru.kit.back }}
      </KitChip>
      <strong>{{ ru.sound.levels }}</strong>
    </div>
    <div
      v-for="row in rows"
      :key="row.key"
      class="lvl-row"
      :class="{ master: row.master, muted: row.muted }"
    >
      <div class="lvl-top">
        <span class="lvl-name">
          <span class="lvl-ic"><SoundIcon :on="row.on" /></span>
          <span>{{ row.label }}</span>
        </span>
        <output>{{ row.percentText }}</output>
      </div>
      <input
        class="lvl-range"
        type="range"
        min="0"
        max="100"
        step="5"
        :value="row.percent"
        :style="{ '--pct': `${row.percent}%` }"
        :aria-label="row.ariaLabel"
        :aria-valuetext="row.percentText"
        @input="onInput(row.key, $event)"
      >
    </div>
  </div>
</template>

<style scoped>
.sound-levels {
  display: grid;
  gap: 8px;
}
.lvl-head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 28px;
}
.lvl-head strong {
  font-size: 15px;
}
.lvl-row {
  display: grid;
  gap: 4px;
}
.lvl-row.master {
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
  font-weight: 700;
}
.lvl-row.muted {
  opacity: 0.55;
}
.lvl-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
}
.lvl-name {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}
.lvl-ic {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  flex: none;
}
.lvl-ic :deep(svg) {
  width: 18px;
  height: 18px;
  fill: var(--text);
}
output {
  min-width: 36px;
  text-align: right;
  font-size: 12px;
  font-weight: 800;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.lvl-range {
  --thumb-bg: #fff;
  --thumb-edge: 2px solid #15143a;
  --thumb-shadow: 0 2px 6px rgb(0 0 0 / 0.45);
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 18px;
  margin: 0;
  background: transparent;
  cursor: pointer;
}
.lvl-range::-webkit-slider-runnable-track {
  height: 8px;
  border-radius: 999px;
  background: linear-gradient(
    to right,
    var(--accent) 0%,
    var(--accent) var(--pct, 0%),
    rgb(255 255 255 / 0.16) var(--pct, 0%),
    rgb(255 255 255 / 0.16) 100%
  );
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.14);
}
.lvl-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 16px;
  height: 16px;
  margin-top: -4px;
  border-radius: 50%;
  background: var(--thumb-bg);
  border: var(--thumb-edge);
  box-shadow: var(--thumb-shadow);
}
.lvl-range::-moz-range-track { height: 8px; border-radius: 999px; background: rgb(255 255 255 / 0.16); }
.lvl-range::-moz-range-progress { height: 8px; border-radius: 999px; background: var(--accent); }
.lvl-range::-moz-range-thumb { box-shadow: var(--thumb-shadow); border: var(--thumb-edge); background: var(--thumb-bg); border-radius: 50%; width: 16px; height: 16px; }
.lvl-range:focus-visible {
  outline: 3px solid var(--text);
  outline-offset: 2px;
  border-radius: 8px;
}
@media (hover: hover) {
  .lvl-range:hover {
    --thumb-shadow: 0 0 0 3px rgb(255 246 224 / 0.35), 0 2px 6px rgb(0 0 0 / 0.45);
  }
}
</style>
