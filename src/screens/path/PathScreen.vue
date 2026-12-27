<script setup lang="ts">
/**
 * Путь клуба во Дворе (067 Т10, кадры Э7.113, 168, 174, 183, 184, 186, 189, 191): Двор на картинке, шкала шести лиг, главная карточка
 * как на Доме (`mainText`), подсказка клавиш. Камера = выбор = Двор (054-Р1); Район «строится» (П-З3). Ввод — через `useNav`:
 * Esc и главная кнопка — через `useNav`; колёсико, ← → и щелчок меняют уровень локальной камерой (054-Р3, Э7 П1–П3).
 * Состояние Двора и подсказки — `pathView`, шаг камеры — чистый `pathZoom`, очередь наплыва — `navigate`/`advance`.
 */
import { computed, inject, onMounted, onUnmounted, ref } from 'vue';
import { useGoMatch } from '../../app/home/useGoMatch';
import { useHead } from '../../app/head/useHead';
import { headKey, useHeadWin } from '../../app/head/windows';
import { useHomeInput } from '../../app/home/useHomeInput';
import { PREVIEW_KIT } from '../../app/home/preview';
import { sceneOf, seedOf } from '../../app/home/scene';
import { fill, mainText } from '../../app/home/texts';
import { takeEntering, useNav } from '../../app/nav/useNav';
import { pathTipText } from '../../app/path/tip';
import { isNarrowStage } from '../../components/shell/stageScale';
import { offOf as yardOffOf } from '../../components/home/yardGeometry';
import { useStageWidth } from '../../components/home/useStageWidth';
import KeyCap from '../../components/kit/KeyCap.vue';
import KitChip from '../../components/kit/KitChip.vue';
import ScreenHead from '../../components/league/ScreenHead.vue';
import GoCard from '../../components/panel/GoCard.vue';
import { decorOf } from '../../engine/club/decor';
import type { ClubKit } from '../../engine/club/section';
import type { HomeInput } from '../../engine/home';
import { advance, isLeague, LEAGUES, leagueIndex, navigate, openAt, type League, type NavCtx, type NavInput, type NavState } from '../../engine/nav';
import { PACKS_YARD } from '../../engine/album/order';
import { enterFrame, isPathLockedStep, pathView, pathWheel, pathZoom, type PathWheel } from '../../engine/path';
import { ru } from '../../i18n/ru';
import PathEntry from './PathEntry.vue';
import PathLevels from './PathLevels.vue';
import PathScale from './PathScale.vue';
import { PATH_STAND } from './stand';
import { useEnterRun } from './useEnterRun';

const t = ru.path;
const nav = useNav();
const stand = inject<(() => { over?: Partial<HomeInput>; seed?: number }) | null>('kk-home-stand', null)?.() ?? null;
const pathStand = inject(PATH_STAND, null)?.() ?? null;
const { plan, t: run } = useEnterRun(takeEntering(), pathStand); // вид входа забираем и забываем (адрес и F5 — без отъезда)
const W = useStageWidth();
const narrow = computed(() => isNarrowStage(W.value));
/** Обвязка Пути стоит над основной картинкой Двора, а не над размытыми боковыми полосами. */
const sceneInset = computed(() => Math.max(0, yardOffOf(W.value)));

const { session, pack, player, data, input, lessonName } = useHomeInput(stand?.over);
const headData = useHead(input);
const hv = computed(() => headData.value?.view ?? null);
const { win: headWin } = useHeadWin();
const club = computed(() => data<{ name: string; city: string; kit?: ClubKit }>('club', { name: '', city: '' }));
const album = computed(() => data<{ shown: number }>('album', { shown: 0 }).shown);
const view = computed(() => (input.value ? pathView({ cur: input.value.cur, regionOpen: input.value.region }) : null));
/** Камера живёт только на показанном экране: F5 и новый вход открывают текущую лигу Двора (054-Р7, Р9). */
const cameraCtx: NavCtx = {
  league: 'yard',
  leagueDone: false,
  homeSteps: 0,
  entries: 0,
  reduced: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
};
const camera = ref<NavState>(openAt(cameraCtx, { screen: 'path' }));
const level = computed(() => camera.value.pathLevel);
const NUDGE_MS = 450;
const nudgeAt = ref<League | null>(null);
let nudgeTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
let wheelGesture: PathWheel | null = null;
let motionTimer: ReturnType<typeof globalThis.setTimeout> | undefined;

/** Упор в закрытую лигу (М7-stop): шкала покачивается и подсвечивает следующее закрытое деление на ~450 мс. */
function triggerNudge(): void {
  if (pathStand !== null) return;
  const next = LEAGUES[leagueIndex(level.value) + 1] ?? null;
  if (!next) return;
  globalThis.clearTimeout(nudgeTimer);
  nudgeAt.value = next;
  nudgeTimer = globalThis.setTimeout(() => {
    nudgeAt.value = null;
    nudgeTimer = undefined;
  }, NUDGE_MS);
}

/** Конец наплыва запускает не больше одного отложенного шага; следующие повторы отброшены моделью `navigate`. */
function scheduleQueue(): void {
  globalThis.clearTimeout(motionTimer);
  const st = camera.value;
  if (!st.queued) return;
  motionTimer = globalThis.setTimeout(() => {
    camera.value = advance(cameraCtx, camera.value, globalThis.performance.now()).state;
    scheduleQueue();
  }, Math.max(0, st.busyUntil - globalThis.performance.now()));
}

function moveCamera(input: NavInput): void {
  if (entering.value) return; // П13: вход кончается покоем на L; жесты во время него не копим
  const stepDir = input.t === 'wheel' ? input.dir : input.t === 'arrow' ? (input.dir === 'right' ? 'out' : 'in') : null;
  if (stepDir && view.value && isPathLockedStep(level.value, view.value.gate, stepDir)) triggerNudge();
  camera.value = navigate(cameraCtx, camera.value, input, globalThis.performance.now()).state;
  scheduleQueue();
}

function select(next: League): void {
  if (entering.value) return;
  globalThis.clearTimeout(motionTimer);
  wheelGesture = null;
  camera.value = { ...camera.value, pathLevel: pathZoom(level.value, { t: 'select', league: next }), queued: null, busyUntil: 0 };
}
// --- отъезд от Дома (М8): слой Дома над Двором, Двор приближен; без движения — только прозрачность
const frame = computed(() => enterFrame(run.value));
const move = computed(() => plan?.move === true);
const entering = computed(() => plan !== null && run.value < 1);
const scene = computed(() => (input.value && hv.value && entering.value && plan?.home ? sceneOf(input.value, hv.value, stand?.seed ?? seedOf(player.value?.pid), decorOf(club.value.kit)) : null));
const zoom = computed(() => (entering.value && move.value ? { k: frame.value.k, origin: frame.value.origin } : undefined));
const gateOp = computed(() => (!entering.value ? 1 : move.value ? frame.value.gateOpacity : run.value));
const hereOp = computed(() => (!entering.value ? 1 : move.value ? frame.value.hereOpacity : run.value));
const walk = computed(() => (entering.value && move.value ? ([frame.value.hereDx, frame.value.hereDy] as const) : undefined));
const main = computed(() => (hv.value ? mainText(hv.value, lessonName) : null));
const { go } = useGoMatch(session);
const kitBody = computed(() => club.value.kit?.body ?? PREVIEW_KIT.body);

// подсказка у деления: мышь (в кадрах — из стенда), не выбор (Z1)
const hover = ref<string | null>(pathStand?.hover ?? null);
const tip = computed(() => {
  const v = view.value;
  const h = hover.value;
  if (!v || h === null || !isLeague(h)) return null;
  return pathTipText(v, h);
});

function key(e: KeyboardEvent): void {
  if (headKey(e, headWin.value, () => nav.send({ t: 'esc' }))) return;
  if (e.key === 'ArrowLeft') moveCamera({ t: 'arrow', dir: 'left' });
  else if (e.key === 'ArrowRight') moveCamera({ t: 'arrow', dir: 'right' });
  else if (e.key === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) go();
}
function wheel(e: WheelEvent): void {
  if (headWin.value || entering.value || e.deltaY === 0) return;
  const step = pathWheel(wheelGesture, e.deltaY, globalThis.performance.now());
  wheelGesture = step.state;
  if (step.dir !== null) moveCamera({ t: 'wheel', dir: step.dir > 0 ? 'out' : 'in' });
}
onMounted(() => {
  globalThis.addEventListener('keydown', key);
  globalThis.addEventListener('wheel', wheel, { passive: true });
});
onUnmounted(() => {
  globalThis.clearTimeout(motionTimer);
  globalThis.clearTimeout(nudgeTimer);
  globalThis.removeEventListener('keydown', key);
  globalThis.removeEventListener('wheel', wheel);
});
</script>

<template>
  <main
    v-if="view && hv && main"
    class="path"
    :class="{ narrow }"
  >
    <PathLevels
      :view="view"
      :level="level"
      :width="W"
      :built="hv.stadium.built"
      :stars="`${hv.stars.n}/${hv.stars.of}`"
      :album="album"
      :album-of="PACKS_YARD"
      :flag="kitBody"
      :gate-op="gateOp"
      :here-op="hereOp"
      :zoom="zoom"
      :walk="walk"
      :instant="pathStand !== null"
    />
    <PathEntry
      v-if="scene && hv && input && entering"
      :view="hv"
      :input="input"
      :scene="scene"
      :width="W"
      :kit="club.kit ?? null"
      :frame="frame"
      :move="move"
      :fade="1 - run"
    />
    <ScreenHead
      class="head"
      :title="fill(t.title, { club: club.name || ru.home.defaultClub })"
      :input="input"
      league
    />
    <GoCard
      class="go"
      :style="{ right: `${12 + sceneInset}px`, bottom: '100px', width: narrow ? '340px' : '400px' }"
      :lead="main.lead"
      :chip="main.tag?.text ?? ''"
      :chip-kind="main.tag?.kind ?? ''"
      :action="main.action"
      :where="main.where"
      :record="main.record"
      @go="go"
    />
    <div
      class="kb-chip tip hint"
      :style="{ left: `${16 + sceneInset}px` }"
    >
      <span class="ln">{{ t.hintWheel }} <KeyCap arrow="left" /><KeyCap arrow="right" /> {{ t.hintScale }} <KeyCap>Esc</KeyCap> {{ t.hintHome }}</span>
    </div>
    <div
      v-if="tip"
      class="tipbox"
      :style="{ right: `${440 + sceneInset}px` }"
    >
      <KitChip :tip="[tip]" />
    </div>
    <PathScale
      :scale="view.scale"
      :level="level"
      :nudge-at="nudgeAt"
      :hover="hover"
      :flag="kitBody"
      :style="{ right: `${16 + sceneInset}px` }"
      @hover="hover = $event"
      @select="select"
    />
  </main>
  <main
    v-else
    class="path wait"
  >
    <p v-if="pack.state.value === 'loading' || !player">
      {{ ru.home.loading }}
    </p>
  </main>
</template>

<style scoped>
.path {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.head {
  z-index: 2; /* над слоем Дома `PathEntry` (z-index 1): строка экрана видна с t = 0 (054-Р10) */
}
.go {
  position: absolute;
  z-index: 3;
}
.hint {
  position: absolute;
  left: 16px;
  bottom: 34px; /* над строкой подвала («Игрок: … · Старая версия»), как .kb-coach Дома */
  z-index: 3;
}
.tipbox {
  position: absolute;
  right: 440px;
  bottom: 14px;
  z-index: 4;
  pointer-events: none;
}
.narrow .hint {
  bottom: 48px; /* на узкой сцене подвал — две строки */
}
.wait {
  display: grid;
  place-content: center;
  text-align: center;
}
</style>
