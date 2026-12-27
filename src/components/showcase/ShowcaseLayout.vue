<script setup lang="ts">
/**
 * Общий замороженный каркас двухколоночной витрины 1:1 (073, Моменты 3 и 4):
 * единая геометрия для «Лавки двора» (#/shop) и «Наград Двора» (#/awards) —
 * опциональный баннер сверху, левая панель-инспектор (280 px на 1920, 226 px на 1024)
 * с квадратным окном 1:1 и правая панель сетки с выбором стрелками и Enter.
 */
import { onMounted, onUnmounted } from 'vue';
import KitPanel from '../kit/KitPanel.vue';

const props = withDefaults(defineProps<{
  /** Число карточек в правой сетке. */
  count: number;
  /** Число колонок сетки (4 для #/awards и #/shop — 074 Т3; 3 оставлено для совместимости). */
  cols: 3 | 4;
  /** Индекс выбранной карточки (0..count-1). */
  selectedIndex: number;
  /** Узкая сцена 1024×640. */
  narrow?: boolean;
  /** Открыто модальное окно поверх витрины (клавиши стрелок/Enter игнорируются). */
  modalOpen?: boolean;
}>(), {
  narrow: false,
  modalOpen: false,
});

const emit = defineEmits<{
  select: [index: number];
  activate: [];
}>();

function move(delta: number): void {
  if (props.count <= 0) return;
  const next = Math.max(0, Math.min(props.count - 1, props.selectedIndex + delta));
  if (next !== props.selectedIndex) emit('select', next);
}

function onKey(e: KeyboardEvent): void {
  if (e.defaultPrevented || props.modalOpen || props.count <= 0) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
  if (e.key === 'ArrowRight') {
    e.preventDefault();
    move(1);
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    move(-1);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    move(props.cols);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    move(-props.cols);
  } else if (e.key === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault();
    emit('activate');
  }
}

onMounted(() => globalThis.addEventListener('keydown', onKey));
onUnmounted(() => globalThis.removeEventListener('keydown', onKey));
</script>

<template>
  <div
    class="sc-wrap"
    :class="{ narrow }"
  >
    <div
      v-if="$slots.banner"
      class="sc-banner"
    >
      <slot name="banner" />
    </div>
    <div class="sc-layout">
      <KitPanel
        soft
        class="sc-inspector"
      >
        <div
          v-if="$slots.lab"
          class="sc-lab"
        >
          <slot name="lab" />
        </div>
        <div class="sc-preview">
          <slot name="preview" />
        </div>
        <div class="sc-info">
          <slot name="info" />
        </div>
        <div
          v-if="$slots.action"
          class="sc-action"
        >
          <slot name="action" />
        </div>
      </KitPanel>
      <KitPanel
        soft
        class="sc-gridp"
      >
        <slot />
      </KitPanel>
    </div>
  </div>
</template>

<style scoped>
.sc-wrap {
  position: absolute;
  inset: 92px calc(var(--stage-inset, 0px) + 16px) 18px;
  z-index: 4;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sc-banner { flex: 0 0 auto; }
.sc-layout { flex: 1; min-height: 0; display: flex; gap: 12px; }
.sc-inspector {
  flex: 0 0 280px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  box-sizing: border-box;
  position: relative;
  overflow: hidden;
}
.sc-wrap.narrow .sc-inspector { flex-basis: 226px; padding: 9px 11px; gap: 4px; }
.sc-lab {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #9fe3b8;
}
/* квадрат 1:1 ограничен (074 Т3, Момент 13): двустрочные заголовки и `.note` влезают над подсказкой с зазором ≥ 16 px */
.sc-preview {
  width: min(100%, 212px);
  align-self: center;
  aspect-ratio: 1 / 1;
  border-radius: 12px;
  overflow: hidden;
  position: relative;
  flex: 0 0 auto;
  background: radial-gradient(ellipse at 50% 45%, #262a68, #11132e 78%);
  border: 1px solid rgb(164 174 238 / 0.24);
}
.sc-wrap.narrow .sc-preview { width: min(100%, 176px); }
.sc-info { display: flex; flex-direction: column; gap: 4px; min-height: 0; flex: 1; overflow: hidden; }
.sc-action { margin-top: auto; padding-top: 16px; display: flex; flex-direction: column; gap: 5px; }
.sc-gridp { flex: 1; min-width: 0; padding: 10px; box-sizing: border-box; position: relative; display: flex; flex-direction: column; }

/* Единый стиль интерактивной плитки витрины (.sc-tile): спокойная кромка, белая рамка выбранной (049-Р31), мягкий :hover. */
.sc-gridp :deep(.sc-tile) {
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
}
.sc-gridp :deep(.sc-tile.is-selected) {
  border-color: #fff;
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.55), 0 4px 14px rgb(8 10 34 / 0.45);
}
@media (hover: hover) {
  .sc-gridp :deep(.sc-tile:hover:not(.is-selected)) {
    border-color: rgb(255 255 255 / 0.65);
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.22);
  }
}
</style>
