<script setup lang="ts">
/**
 * Полноэкранный интерактивный фотоальбом «Как строили „Коробку“» в Музее клуба (075 Т6, Момент 12):
 * монтирует строго ОДИН `<HomeScene photo>` и реактивно переключает кадры `0…built`
 * (Кадр 0 «День 1 · Пустырь» + открытые ступени), ленту вех, чипы купленных вещей Лавки `N из 11`
 * (клик открывает ступень появления вещи с подписью) и тумблер `Покупки Лавки: вкл / выкл`.
 * Навигация `← / →` и `Esc` (закрывает только фотоальбом, возвращая в Музей).
 */
import { computed, ref, watch } from 'vue';
import { headOf, NO_CLUB } from '../../app/head/useHead';
import { fill } from '../../app/home/texts';
import { albumInputOf, albumKey, albumSceneOf, albumShopChipsOf, albumStepsOf, type AlbumShopChip } from '../../app/museum/provide';
import HomeScene from '../../components/home/HomeScene.vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import { cycleFocus } from '../../components/panel/focusCycle';
import { useLayerKeys } from '../../components/panel/useLayerKeys';
import type { ClubKit } from '../../engine/club/section';
import type { HomeInput } from '../../engine/home';
import { ru } from '../../i18n/ru';

const PHOTO_W = 784;
const PHOTO_H = 438;
const SCENE_W = PHOTO_W - 6;
const SCENE_H = PHOTO_H - 6;

const props = defineProps<{
  input: HomeInput;
  built: number;
  boughtOf: number;
  seed: number;
  kit: ClubKit | null;
  teamKit?: ClubKit | null | undefined;
  clubCity?: string | undefined;
  clubName?: string | undefined;
}>();

const emit = defineEmits<{ close: [] }>();
const t = ru.museum;
const noop = (): void => {};
const rootEl = ref<HTMLElement | null>(null);

const steps = computed(() => albumStepsOf(props.built));
const maxStep = computed(() => Math.max(0, steps.value.length - 1));
const activeStep = ref(maxStep.value);
const withShop = ref(true);
const pickedId = ref<string | null>(null);

watch(maxStep, (top) => {
  if (activeStep.value > top) activeStep.value = top;
});

const shopChips = computed(() => albumShopChipsOf(props.input.bought));
const pickedChip = computed(() => shopChips.value.find((c) => c.id === pickedId.value) ?? null);
const currentMeta = computed(() => steps.value[activeStep.value] ?? steps.value[0]!);
const frameInput = computed(() => albumInputOf(activeStep.value, props.input, withShop.value));
const frameView = computed(() => headOf(frameInput.value, NO_CLUB).view);
const frameScene = computed(() => albumSceneOf(activeStep.value, props.input, props.kit, withShop.value, props.seed));
const closeLabel = fill(ru.story.close, { to: ru.story.museum });

function selectStep(step: number): void {
  const next = Math.max(0, Math.min(maxStep.value, step));
  if (next !== activeStep.value) pickedId.value = null;
  activeStep.value = next;
}

function pickShopChip(chip: AlbumShopChip): void {
  withShop.value = true;
  pickedId.value = chip.id;
  activeStep.value = Math.max(0, Math.min(maxStep.value, chip.step));
}

function toggleShop(): void {
  withShop.value = !withShop.value;
  if (!withShop.value) pickedId.value = null;
}

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Tab') {
    e.preventDefault();
    cycleFocus(rootEl.value, e);
    return;
  }
  const act = albumKey(e.key, activeStep.value, maxStep.value);
  if (act === null) return;
  if (act.kind === 'close' && e.repeat) return;
  e.preventDefault();
  e.stopPropagation();
  if (act.kind === 'close') emit('close');
  else selectStep(act.step);
}
useLayerKeys(onKey);
</script>

<template>
  <div
    ref="rootEl"
    class="album-modal"
    role="dialog"
    aria-modal="true"
    :aria-label="t.albumTitle"
  >
    <header class="top">
      <div class="titles">
        <h2>{{ t.albumTitle }}</h2>
        <span class="badge">{{ currentMeta.title }}</span>
        <span class="count">{{ fill(t.albumFrameCount, { n: String(activeStep + 1), of: String(steps.length) }) }}</span>
      </div>
      <div class="acts">
        <button
          type="button"
          role="switch"
          class="shop-toggle"
          :class="{ on: withShop }"
          :aria-checked="withShop"
          @click="toggleShop"
        >
          {{ withShop ? t.albumShopOn : t.albumShopOff }}
        </button>
        <KeyButton
          md
          @click="emit('close')"
        >
          {{ closeLabel }}
        </KeyButton>
      </div>
    </header>

    <div class="stage-row">
      <button
        type="button"
        class="nav-btn"
        :disabled="activeStep <= 0"
        :aria-label="t.albumPrev"
        @click="selectStep(activeStep - 1)"
      >
        ←
      </button>
      <div
        class="photo-frame"
        :style="{ width: `${PHOTO_W}px`, height: `${PHOTO_H}px` }"
      >
        <HomeScene
          photo
          photo-full
          :view="frameView"
          :input="frameInput"
          :scene="frameScene"
          :width="SCENE_W"
          :photo-height="SCENE_H"
          :kit="kit"
          :team-kit="teamKit ?? null"
          :club-city="clubCity"
          :club-name="clubName"
          @update:peek="noop"
          @grown="noop"
        />
        <p
          v-if="pickedChip"
          class="item-note"
        >
          {{ pickedChip.note }}
        </p>
      </div>
      <button
        type="button"
        class="nav-btn"
        :disabled="activeStep >= maxStep"
        :aria-label="t.albumNext"
        @click="selectStep(activeStep + 1)"
      >
        →
      </button>
    </div>

    <div
      class="milestones"
      role="tablist"
      :aria-label="t.albumTitle"
    >
      <button
        v-for="m in steps"
        :key="m.step"
        type="button"
        role="tab"
        class="step-pill"
        :class="{ on: activeStep === m.step }"
        :aria-selected="activeStep === m.step"
        @click="selectStep(m.step)"
      >
        {{ m.pill }}
      </button>
    </div>

    <footer class="shop-bar">
      <b class="shop-head">{{ fill(t.albumShopHead, { n: String(shopChips.length), of: String(boughtOf) }) }}</b>
      <div
        v-if="shopChips.length > 0"
        class="shop-chips"
      >
        <button
          v-for="c in shopChips"
          :key="c.id"
          type="button"
          class="shop-chip"
          :class="{ on: pickedId === c.id }"
          @click="pickShopChip(c)"
        >
          {{ c.short }}
        </button>
      </div>
      <span
        v-else
        class="shop-empty"
      >{{ t.albumShopEmpty }}</span>
    </footer>
  </div>
</template>

<style scoped>
/* Ночной индиго с изумрудно-зелёным акцентом выбранных вех и покупок (0 нарушений ТАБУ: без золотых рамок на синих плашках) */
.album-modal {
  position: absolute;
  inset: 41px 0 0;
  z-index: 11;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 5px 16px 6px;
  background: rgb(12 13 34 / 0.94);
  color: #fff;
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  max-width: 1040px;
}
.titles { display: flex; align-items: center; gap: 10px; min-width: 0; }
.titles h2 { margin: 0; font-size: 20px; line-height: 1.15; white-space: nowrap; }
.badge {
  padding: 3px 10px;
  border-radius: 999px;
  background: #f3eddd;
  color: #2b2a26;
  font-size: 13px;
  font-weight: 800;
  white-space: nowrap;
}
.count { font-size: 13px; color: #b7c2e0; white-space: nowrap; }
.acts { display: flex; align-items: center; gap: 10px; flex: none; }
.shop-toggle {
  height: 36px;
  padding: 0 12px;
  border: 1.5px solid #53608d;
  border-radius: 10px;
  background: #1b1d44;
  color: #dce4ff;
  font: 700 13px / 1 var(--font);
  white-space: nowrap;
  cursor: pointer;
}
.shop-toggle.on { border-color: #6ce39a; background: #1f5c3a; color: #fff; }
.stage-row { display: flex; align-items: center; justify-content: center; gap: 14px; }
.nav-btn {
  width: 42px;
  height: 42px;
  border: 1.5px solid #53608d;
  border-radius: 50%;
  background: #1b1d44;
  color: #fff;
  font: 800 18px / 1 var(--font);
  cursor: pointer;
}
.nav-btn:hover:not(:disabled),
.step-pill:hover,
.shop-chip:hover,
.shop-toggle:hover { filter: brightness(1.12); }
.nav-btn:disabled { opacity: 0.35; cursor: default; }
.photo-frame {
  position: relative;
  box-sizing: border-box;
  border: 3px solid #dcd3bb;
  border-radius: 8px;
  overflow: hidden;
  background: #15143a;
  box-shadow: 0 10px 28px #000a;
}
.item-note {
  position: absolute;
  left: 10px;
  bottom: 10px;
  z-index: 3;
  margin: 0;
  padding: 4px 10px;
  border-radius: 8px;
  background: rgb(15 44 28 / 0.92);
  border: 1px solid #6ce39a;
  color: #fff;
  font-size: 12.5px;
  font-weight: 700;
}
.milestones {
  box-sizing: border-box;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 5px;
  width: 100%;
  max-width: 1040px;
}
.step-pill {
  padding: 3px 6px;
  border: 1px solid #48527d;
  border-radius: 8px;
  background: #1b1d44;
  color: #d6def7;
  font: 700 11.5px / 1.15 var(--font);
  white-space: nowrap;
  cursor: pointer;
}
.step-pill.on { border-color: #6ce39a; background: #235c3b; color: #fff; }
.shop-bar {
  box-sizing: border-box;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 3px 5px;
  width: 100%;
  max-width: 1040px;
  padding: 4px 10px;
  border: 1px solid #353b68;
  border-radius: 10px;
  background: rgb(24 26 62 / 0.85);
}
.shop-head { flex: none; font-size: 12.5px; color: #dce4ff; white-space: nowrap; }
.shop-chips { display: contents; }
.shop-chip {
  padding: 3px 8px;
  border: 1px solid #556291;
  border-radius: 999px;
  background: #232756;
  color: #fff;
  font: 700 12px / 1.15 var(--font);
  white-space: nowrap;
  cursor: pointer;
}
.shop-chip.on { border-color: #6ce39a; background: #235c3b; }
.shop-empty { font-size: 12.5px; color: #9faad0; }
.nav-btn:focus-visible,
.step-pill:focus-visible,
.shop-chip:focus-visible,
.shop-toggle:focus-visible { outline: 2px solid #6ce39a; outline-offset: 2px; }
</style>
