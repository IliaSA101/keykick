<script setup lang="ts">
/**
 * Карта Двора (065 Т8, спека 048/054): состояние и входы. Поле — `MapBoard`, правила и переходы — `engine/map`, строки — `ru.map`.
 * Управление (054): ← → дворы, ↑ ↓ уроки (окно уроков открывается само), Enter или «▶ играть» в окне — одно нажатие: езда
 * (автобус и плашка «Едем…», Э2.08) и сразу матч (`travelKey`, 065-Р188); в езде Esc — остаться на Карте, любая клавиша — в матч;
 * Esc вне езды — закрыть окно, потом на Дом. «Наш двор» — на Дом (068-Р108).
 * `?travel=1` — открыть сразу в езде (вход с Дома «На матч», 012-Р39) и убрать метку из адреса: F5 — Карта без езды. Наведение — подсказка, выбор — клик или стрелки (054-Р1). Колёсика нет (063-Р28, К4).
 * Выбранный урок уходит в матч через `?lesson=<id>`; без выбора — текущий (`course:ru.current`).
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { PREVIEW_KIT } from '../../app/home/preview';
import { fill } from '../../app/home/texts';
import { useHead } from '../../app/head/useHead';
import { windowOf, type HeadWindow } from '../../app/head/windows';
import { useNav } from '../../app/nav/useNav';
import { wornLook } from '../../app/album/locker';
import { preloadMatch } from '../../app/preload/browser';
import ShirtView from '../../components/club/ShirtView.vue';
import { stageScale } from '../../components/shell/stageScale';
import KeyButton from '../../components/kit/KeyButton.vue';
import ScreenHead from '../../components/league/ScreenHead.vue';
import EventPlate from '../../components/panel/EventPlate.vue';
import CoachBubble from '../../components/panel/CoachBubble.vue';
import GoCard from '../../components/panel/GoCard.vue';
import PickCard from '../../components/panel/PickCard.vue';
import { albumDef, type Album } from '../../engine/album/section';
import { starsTotal } from '../../engine/album/prizes';
import { rivalKitOf } from '../../engine/club/rival';
import { clubDef, type Club } from '../../engine/club/section';
import { ruCourseDef } from '../../engine/course/section';
import { rivalOf } from '../../engine/cup/teams';
import { easeRideBack, enterLesson, mapView, navigate, pickLesson, pickYard, rideMs, STAND_SHARE, travelKey, travelOf, type MapKey, type MapSel, type TravelPhase, type TravelPress } from '../../engine/map';
import { ru } from '../../i18n/ru';
import { pickCardBox, yardAt } from './geometry';
import { offOf as yardOffOf } from '../../components/home/yardGeometry';
import MapBoard from './MapBoard.vue';
import YardLegend from './YardLegend.vue';
import { useMapInput } from './useMapInput';
import type { PickRow } from '../../components/panel/pickRow';

const t = ru.map;
const router = useRouter();
const nav = useNav();
const route = useRoute();
const { session, stand, pack, player, home, map, club, lessonId, lessonName, data } = useMapInput();
/** Окно оболочки поверх Карты (`HeadWindows`: «Лист лиги» или «Клуб»); живёт в адресе `?win=`, стенд кадра ставит его сам. Пока открыто — ввод Карты молчит. */
const mapWin = computed<HeadWindow | null>(() => windowOf(stand?.win ?? route.query.win));

const win = ref({ w: globalThis.innerWidth, h: globalThis.innerHeight });
const onResize = (): void => void (win.value = { w: globalThis.innerWidth, h: globalThis.innerHeight });
const W = computed(() => stageScale(win.value.w, win.value.h).width);
/** Край основной картинки Двора: только на широком окне панели сдвигаются из боковых полос. */
const sceneInset = computed(() => Math.max(0, yardOffOf(W.value)));

const sel = ref<MapSel | undefined>(undefined);
const opened = ref(false);
const hover = ref<number | null>(stand?.hover ?? null);
const going = ref(false);
/** Езда идёт: автобус на пути, вместо карточки «На матч» — плашка «Едем…» (Э2.08). Вход — Enter на Карте, `?travel=1` или стенд кадра. */
const fromHome = route.query.travel === '1';
const phase = ref<TravelPhase>(stand?.travel === true || fromHome ? 'ride' : 'idle');
/** «Меньше движения» (ТЗ-1.4): езды нет — Enter ведёт в матч сразу. */
const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
// F5 в езде — Карта без езды: метка входа живёт один показ
if (fromHome) void router.replace({ path: route.path, query: { ...route.query, travel: undefined } });

const view = computed(() => (map.value ? mapView(map.value, sel.value) : null));
/** Открытие — отдельное состояние Карты, а не следствие near-узла: обычный кадр той же ступени его не повторяет. */
const opening = computed(() => (stand?.open === true ? view.value?.nodes.find((n) => n.state === 'near') ?? null : null));
// стенд кадра (065-Р187): двор выбран и окно уроков открыто с первого кадра — один раз, когда вход собрался
const standPick = stand?.pick;
let standDone = standPick === undefined;
watch(
  [map, view],
  ([m, v]) => {
    if (standDone || !m || !v || standPick === undefined) return;
    standDone = true;
    sel.value = pickYard(m, v.sel, standPick);
    opened.value = true;
  },
  { immediate: true },
);
const headData = useHead(home);
const hv = computed(() => headData.value?.view ?? null);
/** Итог пройденного двора в шапке окна уроков: «на ★★★: k из n уроков» (ТЗ-1.4). */
const pickSum = computed(() => {
  const node = view.value?.nodes[(view.value?.sel.stage ?? 1) - 1];
  return node?.passed ? fill(t.pickSum, { stars: '★★★', k: node.full, n: node.lessons.length, unit: ru.path.lessonForms.many }) : '';
});
const canPlay = computed(() => session.status.value === 'ok' && !going.value);
const trip = computed(() => (view.value ? travelOf(view.value.selLesson.n) : null));
/** Одна длительность для автобуса, кадров и таймера. Стенд стоит на доле полного маршрута даже при «меньше движения». */
const rideDuration = computed(() => rideMs(stand?.travel === true ? false : reduced, trip.value?.stage ?? 1));
/** Сколько мс автобус уже едет: часы кадров ведёт `rideTick`; кадр стенда стоит на доле пути Э2.08 (60 % в гости, 35 % к нам). */
const rideT = ref(0);
const busOn = computed(() => {
  if (phase.value === 'idle' || !trip.value) return null;
  // кадр стенда снимают и при «меньше движения»: автобус на нём стоит на своей доле пути, а не у двора
  const frame = stand?.travel === true;
  const ms = rideDuration.value;
  const t = frame ? easeRideBack(STAND_SHARE[trip.value.bus]) * ms : rideT.value;
  return { stage: trip.value.stage, bus: trip.value.bus, t, ms };
});
const tripWho = computed(() => (trip.value ? fill(t.travelWho, { street: trip.value.street }) : ''));
const tripLesson = computed(() => (view.value ? fill(t.travelLesson, { n: view.value.selLesson.n, name: lessonName(view.value.selLesson.n) }) : ''));
const coach = computed(() => (home.value?.day === 1 && home.value.cur === 1 ? t.coachDay1 : ''));
const coachOpen = ref(true);
/** Щелчок по портрету тренера: реплика о карте снова, и когда день 1 уже прошёл (Г.43). */
const coachAsk = ref(false);
function coachClose(): void {
  coachOpen.value = false;
  coachAsk.value = false;
}
const coachShown = computed(() => (coachOpen.value ? coach.value || (coachAsk.value ? t.coachAgain : '') : ''));

const stars = (k: number): string => (k ? '★'.repeat(k) + '☆'.repeat(3 - k) : '');
const rows = computed<PickRow[]>(() => {
  const v = view.value;
  if (!v) return [];
  return v.nodes[v.sel.stage - 1]!.lessons
    .filter((l) => l.reach)
    .map((l): PickRow => ({
      n: l.n,
      name: fill(t.lesson, { n: l.n, name: lessonName(l.n) }),
      sub: l.away ? t.away : t.home,
      stars: stars(l.stars),
      state: l.state === 'near' ? 'cur' : l.state,
      sel: l.n === v.sel.lesson,
      ...(l.control || l.friendly ? { tag: l.control ? t.control : t.friendly } : {}),
      ...(l.state === 'ring' && l.n === v.sel.lesson ? { mode: ru.kit.sheet.pick.rows[1].mode } : {}),
      ...(l.state === 'cur' ? { today: t.today } : {}),
      ...(l.n === v.sel.lesson ? { play: t.play } : {}),
    }));
});
const pick = computed(() => {
  const v = view.value;
  if (!v || !opened.value) return null;
  const box = pickCardBox(W.value, sceneInset.value, yardAt(W.value, v.sel.stage));
  return {
    style: { left: `${box.left}px`, bottom: `${box.bottom}px`, width: `${box.width}px`, '--tail-x': `${box.tailX}px` },
    street: v.nodes[v.sel.stage - 1]!.street,
    stage: v.sel.stage,
  };
});
/** Прогрев перекраски форм матча (OffscreenCanvas в ShirtView) и банка задач уже при открытии PickCard или в езде автобуса (075 Т4). */
const warmKits = computed(() => {
  const v = view.value;
  if (stand || !v || (!opened.value && phase.value !== 'ride')) return null;
  const fullClub = data<Club>(clubDef.name, clubDef.empty());
  const worn = wornLook(data<Album>(albumDef.name, albumDef.empty()), fullClub.kit, starsTotal(data(ruCourseDef.name, ruCourseDef.empty())));
  return {
    usKit: worn.kit,
    usDeco: worn.deco,
    usBack: { name: fullClub.backName, number: fullClub.backNumber },
    rivalKit: rivalKitOf(rivalOf(v.selLesson.n), worn.kit),
  };
});
watch(
  opened,
  (on) => {
    if (on && !stand) void preloadMatch({ immediate: true, tasks: true });
  },
  { immediate: true },
);
const goLead = computed(() => (view.value ? fill(t.lead, { n: view.value.selLesson.n, where: view.value.selLesson.away ? t.away : t.home }) : ''));
const goRival = computed(() => (view.value ? fill(t.rival, { street: view.value.nodes[view.value.sel.stage - 1]!.street }) : ''));
/** Вид урока — чипом в конце ленты (как в кадре): контрольный — белый, товарищеский — тихий. */
const goKind = computed(() => (view.value?.selLesson.control ? t.control : view.value?.selLesson.friendly ? t.friendly : ''));
/** «Кубок — после урока N»: в день первого запуска (реплика тренера) строки нет, как в кадре Э2.07. */
const goCup = computed(() => {
  const n = view.value?.cupAfter;
  return n != null && !coach.value ? fill(t.cupAfter, { n }) : '';
});

function onPick(stage: number): void {
  if (!map.value || !view.value || phase.value !== 'idle') return;
  sel.value = pickYard(map.value, view.value.sel, stage);
  opened.value = true;
}
/** Выбор по щелчку на строку урока в окне двора (Г.48): то же, что ↑ ↓. */
function onPickLesson(n: number): void {
  if (!map.value || !view.value || phase.value !== 'idle') return;
  sel.value = pickLesson(map.value, view.value.sel, n);
}
let rideTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
let rideFrame: number | undefined;
const rideStop = (): void => {
  globalThis.clearTimeout(rideTimer);
  rideTimer = undefined;
  if (rideFrame !== undefined) globalThis.cancelAnimationFrame(rideFrame);
  rideFrame = undefined;
};
/** Часы езды: кадр за кадром до конца езды. Вкладка в фоне — кадры стоят, а таймер матча идёт: по возврату сразу матч, не повтор езды (071 Т5). */
function rideTick(from: number): void {
  rideFrame = globalThis.requestAnimationFrame((now) => {
    rideT.value = Math.max(0, now - from);
    if (phase.value === 'ride' && rideT.value < rideDuration.value) rideTick(from);
    else rideFrame = undefined;
  });
}
/**
 * Нажатие в езде и вне её (`travelKey`): Enter, «На матч» и «▶ играть» — вход, Esc — остаться, `end` — таймер езды. Холостое
 * (урок недоступен, чужая вкладка, повтор после перехода) ничего не делает (К1, К3): двойной Enter — один матч.
 */
function press(k: TravelPress): void {
  if (!map.value || !view.value || !canPlay.value) return;
  const n = enterLesson(map.value, view.value.sel);
  const id = n === null ? undefined : lessonId(n);
  if (id === undefined) return;
  const step = travelKey(phase.value, k, reduced);
  phase.value = step.phase;
  if (step.phase !== 'ride') rideStop();
  if (step.go !== 'match') {
    opened.value = false;
    return;
  }
  going.value = true;
  void preloadMatch({ immediate: true, tasks: true });
  void router.push({ path: '/match', query: { lesson: id } }).catch(() => {
    going.value = false;
  });
}
const go = (): void => press('enter');
// таймер езды: со входа «На матч» (`?travel=1`) идёт, когда Карта собрана; на стенде кадра езда стоит
watch([phase, view], ([p, v]) => {
  if (p !== 'ride' || !v || stand?.travel === true || rideTimer !== undefined) return;
  void preloadMatch({ immediate: true, tasks: true });
  rideT.value = 0;
  rideTick(globalThis.performance.now());
  rideTimer = globalThis.setTimeout(() => {
    rideTimer = undefined;
    press('end');
    if (phase.value === 'ride') phase.value = 'idle'; // вход не вышел (чужая вкладка, нет урока): езды без матча не оставляем
  }, rideDuration.value);
}, { immediate: true });
/** Клавиши, которые не «любая клавиша» езды: модификаторы и Tab (фокус кнопок). */
const NOT_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab']);
const ARROWS: Record<string, MapKey> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
function key(e: KeyboardEvent): void {
  if (e.defaultPrevented || mapWin.value) return; // окно держит Esc, Tab и Enter само (KitModal)
  const arrow = ARROWS[e.key];
  if (going.value) return;
  if (phase.value === 'ride') {
    // в езде стрелок нет: выбор уже сделан; Esc — остаться, любая другая клавиша (не повтор, не Shift/Tab) — в матч (065-Р188)
    if (e.repeat || NOT_KEYS.has(e.key) || (e.key === 'Enter' && e.target instanceof HTMLButtonElement)) return;
    press(e.key === 'Escape' ? 'escape' : 'other');
    return;
  }
  if (arrow !== undefined && map.value && view.value) {
    e.preventDefault();
    sel.value = navigate(map.value, view.value.sel, arrow);
    opened.value = true;
  } else if (e.key === 'Escape') {
    if (opened.value) opened.value = false;
    else if (coachShown.value) coachClose();
    else nav.send({ t: 'esc' });
  } else if (e.key === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) go();
}
onMounted(() => {
  globalThis.addEventListener('keydown', key);
  globalThis.addEventListener('resize', onResize);
  if (!stand) void preloadMatch();
});
onUnmounted(() => {
  rideStop();
  globalThis.removeEventListener('keydown', key);
  globalThis.removeEventListener('resize', onResize);
});
</script>

<template>
  <main
    v-if="view && home && hv"
    class="mapscreen"
  >
    <MapBoard
      :view="view"
      :width="W"
      :built="hv.stadium.built"
      :end="home.end"
      :region="home.region"
      :festive="home.festive === true"
      :kit-body="club.kit?.body ?? PREVIEW_KIT.body"
      :hover="hover"
      :opening="opening?.stage ?? null"
      :travel="busOn"
      :hide-here="opened || mapWin !== null"
      :static-motion="stand !== null"
      @pick="onPick"
      @hover="hover = $event"
      @home="nav.send({ t: 'menu', item: 'home' })"
    />

    <ScreenHead
      :title="t.title"
      :input="home"
      league
    />

    <PickCard
      v-if="pick"
      class="abs pickwin"
      :style="pick.style"
      :title="fill(t.pickTitle, { street: pick.street })"
      :sub="fill(t.pickStep, { n: pick.stage })"
      :rows="rows"
      :hint="t.pickHint"
      :sum="pickSum"
      :loading="going"
      @close="opened = false"
      @pick="onPickLesson"
      @play="go"
    />

    <CoachBubble
      :style="{ position: 'absolute', zIndex: 3, bottom: '46px' }"
      :text="coachShown"
      :width="W > 1100 ? 430 : 400"
      @close="coachClose"
      @again="coachAsk = true; coachOpen = true"
    />

    <EventPlate
      v-if="opening"
      class="open-event"
      :style="{ left: `${330 + sceneInset}px`, top: '96px', width: '420px' }"
    >
      {{ fill(t.openEvent, { street: opening.street }) }}
    </EventPlate>

    <EventPlate
      v-if="phase !== 'idle' && trip"
      :style="{ right: `${12 + sceneInset}px`, bottom: '12px', width: W > 1100 ? '375px' : '300px' }"
      :sub="t.travelBack"
    >
      <span class="gc-line">{{ trip.away ? t.travelAway : t.travelIncoming }} <b>{{ tripWho }}</b></span>
      <span class="gc-line">{{ tripLesson }}</span>
      <template #action>
        <KeyButton
          primary
          md
          :sub="ru.kit.enter"
          :loading="going"
          @click="go"
        >
          {{ going ? ru.kit.going : t.travelGo }}
        </KeyButton>
      </template>
    </EventPlate>
    <GoCard
      v-else-if="!opened"
      :style="{ position: 'absolute', zIndex: 3, right: `${12 + sceneInset}px`, bottom: '12px', width: W > 1100 ? '360px' : '300px' }"
      variant="map"
      :lead="home.festive === true ? ru.cup.champion.head : goLead"
      :lead2="home.festive === true ? t.festiveSub : goRival"
      :chip="home.festive === true ? '' : goKind"
      :no-action="home.festive === true"
      :chip-kind="view.selLesson.control ? '' : 'nt'"
      :where="goCup"
      :loading="going"
      cup
      @go="go"
    />
    <YardLegend
      v-if="opened && !mapWin"
      :style="{ left: `${68 + sceneInset}px` }"
    />
    <div
      v-if="warmKits"
      class="warm-kits"
      aria-hidden="true"
    >
      <ShirtView
        :kit="warmKits.usKit"
        :deco="warmKits.usDeco"
      />
      <ShirtView
        :kit="warmKits.usKit"
        :deco="warmKits.usDeco"
        :back="warmKits.usBack"
        crop
      />
      <ShirtView
        :kit="warmKits.usKit"
        part="shorts"
        crop
      />
      <ShirtView
        :kit="warmKits.usKit"
        part="socks"
        crop
      />
      <ShirtView
        :kit="warmKits.rivalKit"
      />
      <ShirtView
        :kit="warmKits.rivalKit"
        crop
      />
      <ShirtView
        :kit="warmKits.rivalKit"
        part="shorts"
        crop
      />
      <ShirtView
        :kit="warmKits.rivalKit"
        part="socks"
        crop
      />
    </div>
  </main>
  <main
    v-else
    class="mapscreen wait"
  >
    <p v-if="pack.state.value === 'loading' || !player">
      {{ t.loading }}
    </p>
    <template v-else>
      <p>{{ t.packFail }}</p>
      <KeyButton
        primary
        md
        @click="pack.retry()"
      >
        {{ t.packRetry }}
      </KeyButton>
    </template>
  </main>
</template>

<style scoped>
.mapscreen {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.abs {
  position: absolute;
}
.gc-line {
  display: block;
  white-space: nowrap;
}
.pickwin {
  z-index: 5;
}
.open-event {
  z-index: 4;
}
.warm-kits {
  position: absolute;
  left: -9999px;
  top: 0;
  width: 32px;
  height: 32px;
  opacity: 0;
  pointer-events: none;
  overflow: hidden;
}
.wait {
  display: grid;
  place-content: center;
  gap: 12px;
  text-align: center;
}
</style>
