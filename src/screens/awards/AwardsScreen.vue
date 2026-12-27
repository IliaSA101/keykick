<script setup lang="ts">
/**
 * Полноэкранный зал «Награды Двора» `#/awards` (073 Т5, Моменты 4, 5 ч. 3, 6):
 * поверх `HomeBackdrop` со штатной шапкой `ScreenHead` и общим замороженным каркасом `ShowcaseLayout`.
 * Слева — инспектор `1:1` выбранной награды (с переключением «Спереди / Сзади» для форм `10 ★` и `80 ★`),
 * справа — интерактивная сетка `4×3` (074 Т3: 7 вех звёзд, `15 ★ · Золотой стадион` и 2 вехи болельщиков) с выбором кликом и стрелками `← → ↑ ↓`.
 */
import { computed, inject, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { awardsTabOf, rewardsOf, safeAwardsFrom, type AwardsStand, type RewardTab } from '../../app/head/rewards';
import { useHead } from '../../app/head/useHead';
import { headKey, useHeadWin } from '../../app/head/windows';
import { useHomeInput } from '../../app/home/useHomeInput';
import { artUrl } from '../../art/assets';
import HomeBackdrop from '../../components/home/HomeBackdrop.vue';
import { useStageWidth } from '../../components/home/useStageWidth';
import StarText from '../../components/kit/StarText.vue';
import ScreenHead from '../../components/league/ScreenHead.vue';
import { isNarrowStage } from '../../components/shell/stageScale';
import ShowcaseLayout from '../../components/showcase/ShowcaseLayout.vue';
import { clubDef, type Club } from '../../engine/club/section';
import type { HomeInput } from '../../engine/home';
import { milestonesView } from '../../engine/home/milestones';
import { ru } from '../../i18n/ru';
import RewardThumb from './RewardThumb.vue';
import RewardTile from './RewardTile.vue';

const t = ru.rewards;
const route = useRoute();
const router = useRouter();
const W = useStageWidth();
const narrow = computed(() => isNarrowStage(W.value));

const homeStand = inject<(() => { over?: Partial<HomeInput> } | null) | null>('kk-home-stand', null)?.() ?? null;
const stand = inject<(() => AwardsStand | null) | null>('kk-awards-stand', null)?.() ?? null;

const { input, data } = useHomeInput(homeStand?.over);
const head = useHead(input);
const { win } = useHeadWin();
const club = computed<Club>(() => data<Club>(clubDef.name, clubDef.empty()));
const shirtBack = computed(() => ({ name: club.value.backName, number: club.value.backNumber }));

const tab = computed<RewardTab>(() => stand?.tab ?? awardsTabOf(route.query.tab));
const backTo = computed(() => safeAwardsFrom(route.query.from));
const goBack = (): void => void router.push(backTo.value);

const vm = computed(() => {
  if (!input.value || !head.value) return null;
  const ms = milestonesView({ stars: head.value.view.stars.n, fans: head.value.fans, cupWon: input.value.end, golds: head.value.view.stadium.golds });
  return rewardsOf(ms, tab.value, head.value.club, (id) => ru.home.steps[id] ?? id);
});

const selectedIndex = ref(0);
const shirtSide = ref<'front' | 'back'>('front');

watch(
  [tab, () => vm.value?.defaultIndex],
  ([, defIdx]) => {
    if (defIdx === undefined) return;
    if (stand?.selected !== undefined && stand.selected >= 0 && stand.selected < (vm.value?.tiles.length ?? 0)) {
      selectedIndex.value = stand.selected;
    } else {
      selectedIndex.value = defIdx;
    }
  },
  { immediate: true },
);

const selected = computed(() => vm.value?.tiles[selectedIndex.value] ?? vm.value?.tiles[0] ?? null);
const flippable = computed(() => selected.value?.detail.thumb.kind === 'shirt' && selected.value.detail.thumb.flippable === true);

watch(
  () => selected.value?.detail.thumb,
  (thumb) => {
    shirtSide.value = thumb?.kind === 'shirt' ? (thumb.defaultView ?? 'front') : 'front';
  },
  { immediate: true },
);

function pick(index: number): void {
  if (!vm.value || index < 0 || index >= vm.value.tiles.length) return;
  selectedIndex.value = index;
}

function toggleSide(): void {
  if (!flippable.value) return;
  shirtSide.value = shirtSide.value === 'back' ? 'front' : 'back';
}

function onKey(e: KeyboardEvent): void {
  if (e.defaultPrevented) return;
  headKey(e, win.value, goBack);
}

onMounted(() => globalThis.addEventListener('keydown', onKey));
onUnmounted(() => globalThis.removeEventListener('keydown', onKey));
</script>

<template>
  <main class="awards">
    <HomeBackdrop
      v-if="input"
      mode="scene"
      :input="input"
      :kit="club.kit"
    />
    <ScreenHead
      :title="t.title"
      :chips="[`${ru.kit.back} · ${ru.kit.esc}`]"
      :input="input"
      sub="club"
      :active-award="tab"
      @chip="goBack"
    />
    <ShowcaseLayout
      v-if="vm && selected"
      :cols="4"
      :count="vm.tiles.length"
      :selected-index="selectedIndex"
      :narrow="narrow"
      :modal-open="win !== null"
      @select="pick"
      @activate="toggleSide"
    >
      <template
        v-if="vm.cup"
        #banner
      >
        <div class="cup">
          <img
            :src="artUrl('albumCupYardGold')"
            alt=""
          >
          <b>{{ t.cup.title }}</b>
          <span>{{ t.cup.sub }}</span>
        </div>
      </template>

      <template #lab>
        <span>{{ selected.detail.lab }}</span>
      </template>

      <template #preview>
        <RewardThumb
          :thumb="selected.detail.thumb"
          :kit="club.kit"
          :back="shirtBack"
          :view="shirtSide"
          big
        />
        <div
          v-if="flippable"
          class="side-switch"
          role="group"
          :aria-label="t.tabs.label"
        >
          <button
            type="button"
            class="side-btn"
            :class="{ on: shirtSide === 'front' }"
            @click="shirtSide = 'front'"
          >
            {{ ru.album.view.front }}
          </button>
          <button
            type="button"
            class="side-btn"
            :class="{ on: shirtSide === 'back' }"
            @click="shirtSide = 'back'"
          >
            {{ t.viewBack }}
          </button>
        </div>
      </template>

      <template #info>
        <h2 class="stitle">
          {{ selected.detail.title }}
        </h2>
        <p class="ssub">
          <StarText
            :text="selected.detail.sub"
            :size="12"
          />
        </p>
        <div class="track">
          <i
            :class="selected.detail.scale"
            :style="{ width: `${selected.detail.pct}%` }"
          />
        </div>
        <div class="snum">
          <StarText
            :text="selected.detail.num"
            :size="14"
          />
        </div>
        <div class="sleft">
          <StarText
            :text="selected.detail.left"
            :size="12"
          />
        </div>
        <ul
          v-if="selected.detail.list"
          class="glist"
        >
          <li
            v-for="(row, i) in selected.detail.list"
            :key="i"
            :class="{ on: row.done }"
          >
            <i aria-hidden="true">{{ row.done ? '✓' : '·' }}</i>{{ row.name }}
          </li>
        </ul>
        <p
          v-else
          class="note"
        >
          {{ selected.detail.note }}
        </p>
      </template>

      <template #action>
        <span class="nav-hint">{{ ru.showcase.navHint }}</span>
      </template>

      <div class="grid">
        <RewardTile
          v-for="(tile, i) in vm.tiles"
          :key="`${tile.scale}:${tile.id}`"
          :tile="tile"
          :kit="club.kit"
          :back="shirtBack"
          :selected="i === selectedIndex"
          @select="pick(i)"
        />
      </div>
    </ShowcaseLayout>
  </main>
</template>

<style scoped>
.awards { position: absolute; inset: 0; overflow: hidden; }
.cup {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 5px 14px;
  border-radius: 11px;
  box-sizing: border-box;
  background: linear-gradient(90deg, rgb(24 96 54 / 0.96), rgb(36 122 70 / 0.94));
  border: 1.5px solid #8ef0ae;
  font-size: 14px;
  color: #fff;
}
.cup img { width: 24px; height: 24px; object-fit: contain; }
.cup span { margin-left: auto; font-size: 12px; font-weight: 700; color: #d6fbe2; }
.side-switch {
  position: absolute;
  right: 8px;
  bottom: 8px;
  z-index: 2;
  display: inline-flex;
  padding: 2px;
  border-radius: 999px;
  background: rgb(14 16 44 / 0.88);
  border: 1px solid rgb(164 174 238 / 0.4);
}
.side-btn {
  padding: 3px 9px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #c8d0f2;
  font: inherit;
  font-size: 11px;
  font-weight: 800;
  white-space: nowrap;
  cursor: pointer;
}
.side-btn.on { background: #2d3380; color: #fff; }
.stitle { margin: 2px 0 0; font-size: 17px; font-weight: 800; color: #fff; line-height: 1.18; }
.ssub { margin: 0; font-size: 12px; color: #c8d0f2; line-height: 1.28; }
.track {
  height: 8px;
  margin: 4px 0 2px;
  border-radius: 999px;
  overflow: hidden;
  background: rgb(14 15 42 / 0.88);
  border: 1px solid rgb(164 174 238 / 0.34);
}
.track i { display: block; height: 100%; }
.track i.stars { background: linear-gradient(90deg, #df9c24, #ffd96a); }
.track i.fans { background: linear-gradient(90deg, #27b45f, #74e89b); }
.snum { font-size: 13.5px; font-weight: 800; color: var(--accent); }
.sleft { font-size: 11.5px; font-weight: 700; color: #9fe3b8; }
.note {
  margin: 4px 0 0;
  padding: 6px 9px;
  border-radius: 9px;
  background: rgb(18 20 54 / 0.88);
  border: 1px solid rgb(164 174 238 / 0.24);
  font-size: 11.5px;
  color: #d6dcf8;
  line-height: 1.32;
}
.nav-hint { font-size: 11px; font-weight: 700; color: var(--text-muted); text-align: center; }
/* живой список 10 ступеней «Золотого стадиона»: две колонки по 5 строк, позолоченные — золотым текстом на тёмной панели интерфейса */
.glist {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-flow: column;
  grid-template-rows: repeat(5, auto);
  gap: 1px 8px;
  margin: 4px 0 0;
  padding: 5px 8px;
  border-radius: 9px;
  background: rgb(18 20 54 / 0.88);
  border: 1px solid rgb(164 174 238 / 0.24);
  list-style: none;
  font-size: 11px;
  line-height: 1.25;
  color: #9aa2cf;
}
.glist li { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.glist li.on { color: var(--accent); font-weight: 800; }
.glist i { display: inline-block; width: 1.1em; font-style: normal; }
.grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-rows: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
</style>
