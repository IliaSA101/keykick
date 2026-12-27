<script setup lang="ts">
/**
 * Окно справки «Как держать руки» (072 Т25, Ц2.5): 5 шагов с иллюстрациями, живой клавиатурой с руками РГ1
 * и навигацией кнопками, стрелками и Esc. Совместимо с тестом 4.7 (`tests/e2e/path.spec.ts`): точные
 * заголовок, подзаголовок шага и заголовки пяти шагов из `ru.handsHelp`.
 */
import { computed, ref, watch } from 'vue';
import { artUrl } from '../../art/assets';
import type { Layout } from '../../engine/typing/keymap';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';
import KitModal from '../panel/KitModal.vue';
import KeyboardHands from './KeyboardHands.vue';
import { LEFT_INDEX_KEYS, SPLIT_STEPS, ZONE_PILLS, nextHelpStep, type SplitVisual } from './handsHelpSteps';

const props = withDefaults(
  defineProps<{
    /** Начальный шаг (стенд передаёт кадр; в игре начинается с шага 1). */
    initialStep?: 0 | 1 | 2 | 3 | 4 | undefined;
    /** Раскладка клавиатуры для живой схемы. */
    layout?: Layout;
    /** Возврат фокуса при закрытии цепочки окон матча. */
    focusOnClose?: (() => HTMLElement | null) | undefined;
  }>(),
  { initialStep: 0, layout: 'jcuken-win', focusOnClose: undefined },
);
const emit = defineEmits<{ close: [] }>();

const h = ru.handsHelp;
const steps = h.steps;
const stepIndex = ref<number>(props.initialStep ?? 0);
watch(
  () => props.initialStep,
  (next) => {
    if (next !== undefined) stepIndex.value = next;
  },
);

const step = computed(() => steps[stepIndex.value] ?? steps[0]);
const lead = computed(() => `${h.step} ${stepIndex.value + 1} ${h.of} ${steps.length} · ${h.matchPause}`);
const split = computed<SplitVisual | null>(() => SPLIT_STEPS[stepIndex.value] ?? null);

function go(delta: number): void {
  stepIndex.value = Math.max(0, Math.min(steps.length - 1, stepIndex.value + delta));
}

function onPrimary(): void {
  if (stepIndex.value < steps.length - 1) go(1);
  else emit('close');
}

function onHelpKey(e: KeyboardEvent): void {
  const next = nextHelpStep(stepIndex.value, e.key, steps.length);
  if (next === null) return;
  e.preventDefault();
  stepIndex.value = next;
}
</script>

<template>
  <div class="hh-wrap">
    <KitModal
      :title="h.title"
      :lead="lead"
      left
      :width="820"
      :top="46"
      :key-handler="onHelpKey"
      :focus-on-close="focusOnClose"
      @close="emit('close')"
    >
      <template #head>
        <KeyButton
          quiet
          :sub="ru.kit.esc"
          @click="emit('close')"
        >
          {{ ru.kit.close }}
        </KeyButton>
      </template>

      <div
        class="bars"
        role="group"
        :aria-label="h.title"
      >
        <button
          v-for="(item, i) in steps"
          :key="item.title"
          type="button"
          class="seg"
          :class="{ on: i <= stepIndex, cur: i === stepIndex }"
          :aria-label="`${h.step} ${i + 1}: ${item.title}`"
          :aria-current="i === stepIndex ? 'step' : undefined"
          @click="stepIndex = i"
        />
      </div>

      <div class="copy">
        <p class="stitle">
          {{ step.title }}
        </p>
        <p class="stext">
          {{ step.text }}
        </p>
      </div>

      <div
        v-if="stepIndex === 0"
        class="visual posture"
      >
        <div class="ill-card posture-ill">
          <img
            :src="artUrl('handsStep5')"
            alt=""
          >
        </div>
        <ol class="points">
          <li
            v-for="(point, i) in h.posturePoints"
            :key="point.title"
            class="point"
          >
            <span class="num">{{ i + 1 }}</span>
            <div>
              <b class="ptitle">{{ point.title }}</b>
              <p class="ptext">
                {{ point.text }}
              </p>
            </div>
          </li>
        </ol>
      </div>

      <div
        v-else-if="split !== null"
        class="visual split"
      >
        <div class="ill-card split-ill">
          <img
            :src="artUrl(split.art)"
            alt=""
          >
        </div>
        <div class="kb-tray">
          <KeyboardHands
            typing
            :layout="layout"
            :lit="split.lit"
            :target="split.target ?? null"
            :hands-opacity="0.46"
          />
        </div>
      </div>

      <div
        v-else
        class="visual zones"
      >
        <div class="kb-tray wide">
          <KeyboardHands
            typing
            :layout="layout"
            :lit="LEFT_INDEX_KEYS"
            :hands-opacity="0.34"
          />
        </div>
        <div class="zones-row">
          <span class="zlabel">{{ h.legend }}:</span>
          <span
            v-for="pill in ZONE_PILLS"
            :key="pill.key"
            class="zpill"
            :style="{ background: pill.color }"
          >{{ h.zones[pill.key] }}</span>
        </div>
      </div>

      <template #buttons>
        <KeyButton
          quiet
          :disabled="stepIndex === 0"
          @click="go(-1)"
        >
          {{ ru.kit.back }}
        </KeyButton>
        <span class="keys-hint">{{ h.keys }}</span>
        <KeyButton
          primary
          :sub="stepIndex < steps.length - 1 ? '→' : ''"
          @click="onPrimary"
        >
          {{ stepIndex < steps.length - 1 ? h.next : h.done }}
        </KeyButton>
      </template>
    </KitModal>
  </div>
</template>

<style scoped>
.hh-wrap :deep(.kb-modal) {
  gap: 10px;
  padding: 16px 24px 16px;
}
.hh-wrap :deep(.kb-modal h2) {
  font-size: 28px;
  line-height: 1.15;
}
.hh-wrap :deep(.kb-modal .lead) {
  font-size: 16px;
}
.bars {
  display: flex;
  gap: 6px;
}
.seg {
  position: relative;
  flex: 1;
  height: 8px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: rgb(255 255 255 / 0.2);
  cursor: pointer;
  transition: background var(--motion-fast) ease;
}
.seg::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 44px;
  transform: translateY(-50%);
}
.seg:hover {
  background: rgb(255 255 255 / 0.42);
}
.seg.on {
  background: rgb(255 255 255 / 0.85);
}
.seg.cur {
  background: var(--accent);
}
.copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.stitle {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.25;
}
.stext {
  margin: 0;
  font-size: 15.5px;
  line-height: 1.38;
  color: var(--text-muted);
}
.visual {
  min-height: 220px;
  display: flex;
  align-items: center;
  gap: 16px;
}
.ill-card {
  flex: none;
  border-radius: 14px;
  overflow: hidden;
  background: #ebecef;
  border: 1px solid rgb(255 255 255 / 0.22);
  box-shadow: 0 6px 16px rgb(0 0 0 / 0.28);
}
.ill-card img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.posture-ill {
  width: 284px;
  height: 210px;
}
.points {
  flex: 1;
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.point {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 7px 10px;
  border-radius: 12px;
  background: rgb(255 255 255 / 0.08);
  border: 1px solid rgb(255 255 255 / 0.14);
}
.num {
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--zone-middle);
  color: var(--on-zone);
  font-size: 14px;
  font-weight: 900;
}
.ptitle {
  display: block;
  font-size: 15.5px;
  font-weight: 800;
  line-height: 1.2;
}
.ptext {
  margin: 2px 0 0;
  font-size: 14px;
  line-height: 1.3;
  color: var(--text-muted);
}
.split-ill {
  width: 236px;
  height: 178px;
}
.kb-tray {
  flex: 1;
  height: 178px;
  padding: 6px 8px 0;
  box-sizing: border-box;
  border-radius: 14px;
  overflow: hidden;
  background: rgb(16 16 48 / 0.86);
  border: 1px solid rgb(255 255 255 / 0.16);
  box-shadow: inset 0 2px 8px rgb(0 0 0 / 0.35);
}
.zones {
  flex-direction: column;
  justify-content: center;
  gap: 10px;
}
.kb-tray.wide {
  flex: none;
  width: 520px;
  height: 176px;
}
.zones-row {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
}
.zlabel {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--text-muted);
}
.zpill {
  padding: 3px 11px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 800;
  color: var(--on-zone);
  line-height: 1.35;
}
.keys-hint {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--text-muted);
}
</style>
