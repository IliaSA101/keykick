<script setup lang="ts">
/**
 * Двор и уровни Пути клуба (Э7.113, 174, 183, 184; М7а/б): при смене `level` удерживает в DOM уходящий и входящий
 * слои (`PathLevelLayer`) на время двустороннего зума (~580 мс) с отдалением (`out`) и приближением (`in`, включая
 * возврат на Двор). В режиме стенда (`instant`) переходы отключены; вход М8 с Дома (`zoom`/`walk`) работает как прежде; на слое Двора —
 * плашка ворот Района («строится» / «открыт» с анонсом, 067-Р12), «Ты здесь» с флагом клуба у стадиона. Камера = выбор = Двор (054-Р1).
 */
import { computed, onUnmounted, ref, watch } from 'vue';
import courseText from '../../content/courses/ru/text/ru.json';
import { artFiles } from '../../art/assets';
import { fill, regionAnnounceText } from '../../app/home/texts';
import { pathStatus } from '../../app/path/tip';
import YardShade from '../../components/home/YardShade.vue';
import KitTag from '../../components/kit/KitTag.vue';
import ClubFlag from '../../components/league/ClubFlag.vue';
import PlaceTag from '../../components/league/PlaceTag.vue';
import { isNarrowStage } from '../../components/shell/stageScale';
import { CITY_RECT, DISTRICT_RECT, FLIGHT_MS, flightSample, pathZoomDir, startFlagFlight, type FlagFlight, type PathView, type PathZoomDir } from '../../engine/path';
import type { League } from '../../engine/nav';
import { ru } from '../../i18n/ru';
import { gateOf, gateX as gateXOf, H, IW, offOf, pointOf, type Pt } from '../../components/home/yardGeometry';
import PathLevelLayer from './PathLevelLayer.vue';

const props = defineProps<{
  view: PathView;
  level: League;
  width: number;
  built: number;
  stars: string;
  album: number;
  albumOf: number;
  flag: string;
  gateOp: number;
  hereOp: number;
  zoom?: { k: number; origin: readonly [number, number] } | undefined;
  walk?: readonly [number, number] | undefined;
  /** Режим стенда кадров: переходы масштабов отключены, кадр всегда статичен. */
  instant?: boolean;
}>();

const t = ru.path;
const base = import.meta.env.BASE_URL;
const ZOOM_MS = FLIGHT_MS;

const CUPS: Record<League, string> = {
  yard: courseText.cups['cup-yard'],
  district: courseText.cups['cup-district'],
  city: courseText.cups['cup-city'],
  country: courseText.cups['cup-country'],
  europe: courseText.cups['cup-europe'],
  world: courseText.cups['cup-world'],
};

const prevLevel = ref<League | null>(null);
const zoomDir = ref<PathZoomDir | null>(null);
const zoomSeq = ref(0);
let zoomTimer: ReturnType<typeof globalThis.setTimeout> | undefined;

/** Активный 580-мс перелёт флага клуба и мягкое приглушение «Ты здесь» (072 Т41, Момент 8). */
const flight = ref<FlagFlight | null>(null);
const flightNow = ref(0);
let flightRaf = 0;

function stopFlight(): void {
  if (flightRaf) globalThis.cancelAnimationFrame?.(flightRaf);
  flightRaf = 0;
  flight.value = null;
}

function tickFlight(ts: number): void {
  flightNow.value = ts;
  const f = flight.value;
  if (!f || flightSample(f, props.level, ts).done) {
    flight.value = null;
    flightRaf = 0;
    return;
  }
  flightRaf = globalThis.requestAnimationFrame(tickFlight);
}

function clearZoom(): void {
  globalThis.clearTimeout(zoomTimer);
  zoomTimer = undefined;
  prevLevel.value = null;
  zoomDir.value = null;
  stopFlight();
}

watch(
  () => props.level,
  (next, prev) => {
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (props.instant || reduced || !prev || next === prev) {
      clearZoom();
      return;
    }
    const dir = pathZoomDir(prev, next);
    if (!dir) {
      clearZoom();
      return;
    }
    globalThis.clearTimeout(zoomTimer);
    prevLevel.value = prev;
    zoomDir.value = dir;
    zoomSeq.value += 1;
    const now = globalThis.performance?.now?.() ?? 0;
    flightNow.value = now;
    flight.value = startFlagFlight(flight.value, prev, next, now, false);
    if (flight.value && !flightRaf && globalThis.requestAnimationFrame) {
      flightRaf = globalThis.requestAnimationFrame(tickFlight);
    }
    zoomTimer = globalThis.setTimeout(() => {
      prevLevel.value = null;
      zoomDir.value = null;
      zoomTimer = undefined;
    }, ZOOM_MS);
  },
);

onUnmounted(() => {
  globalThis.clearTimeout(zoomTimer);
  stopFlight();
});

const yard = computed(() => (props.view.done ? 'full' : props.built === 0 ? 'empty' : null));
const gate = computed(() => gateOf(props.width));
const gateX = computed(() => gateXOf(props.width));
const sceneInset = computed(() => Math.max(0, offOf(props.width)));
const off = computed(() => offOf(props.width));
const open = computed(() => props.view.gate === 'open');
const ownRows = computed(() => {
  const status = props.level === 'yard' ? null : pathStatus(props.view, props.level);
  return [CUPS[props.level], ...(status ? [status] : [])];
});
/** Половина ярлыка из принятого `parts.mjs`: при обрезке картинки центр не даёт рамке уйти за поле 16 px сцены. */
const TAG_HALF = 105;
const nextAt = computed<Pt>(() => {
  const [px, py] = pointOf(props.width, [0.125, 0.752]);
  return [Math.max(px, 16 + TAG_HALF - off.value), py];
});
const nextTailDx = computed(() => {
  const [sx] = pointOf(props.width, [0.12, 0.735]);
  return Math.max(sx, 40 - off.value) - nextAt.value[0];
});
const nextRows = computed(() => {
  const status = pathStatus(props.view, 'district');
  return status ? [`${status} · ${CUPS.district}`] : [CUPS.district];
});
const sample = computed(() => flightSample(flight.value, props.level, flightNow.value));
const glowOpacity = computed(() => sample.value.glow);
const glowScale = computed(() => (isNarrowStage(props.width) ? 0.83 / 0.93 : 1 / 1.4));
/** Отъезд от Дома (М8): картинка приближена в `k` раз вокруг точки `origin` (доли кадра); ярлыки и обвязка стоят на местах. */
const zoomStyle = computed(() => (props.zoom ? { transform: `scale(${props.zoom.k})`, transformOrigin: `${offOf(props.width) + props.zoom.origin[0] * IW}px ${props.zoom.origin[1] * H}px` } : {}));
/** Точка зума М7а/б: для пар Двор ↔ Район и Район ↔ Город — центр окна вложения, для остальных уровней — центр кадра. */
const layerOrigin = computed(() => {
  const prev = prevLevel.value;
  if (!prev || !zoomDir.value) return '50% 50%';
  const cur = props.level;
  const pair = (a: League, b: League) => (prev === a && cur === b) || (prev === b && cur === a);
  const rect = pair('yard', 'district') ? DISTRICT_RECT : pair('district', 'city') ? CITY_RECT : null;
  if (!rect) return '50% 50%';
  return `${off.value + (rect.x + rect.w / 2) * IW}px ${(rect.y + rect.w / 2) * H}px`;
});
const layerOriginStyle = computed(() => ({ transformOrigin: layerOrigin.value }));
/** Основание флага клуба (плавно летит между уровнями за 580 мс); ярлык «Ты здесь» — над ним. */
const flagAt = computed(() => pointOf(props.width, sample.value.at));
const hereAt = computed(() => pointOf(props.width, sample.value.hereAt));
const effectiveGateOp = computed(() => props.gateOp * sample.value.localOpacity);
const effectiveHereOp = computed(() => props.hereOp * sample.value.hereOpacity);
const nextOp = computed(() => sample.value.localOpacity);
/** Размер флага в px сцены на единицу полотна 56×80: на 1920 сцена увеличена в 1,6875 раза, флаг крупнее в 1,4 (flagK), на 1024 — 0,93 (макет marks.mjs, scaleOf). */
const fk = computed(() => (isNarrowStage(props.width) ? 0.93 : 1.4 / 1.6875));
/** Сдвиг обвязки входа в px: на t = 0 флаг и «Ты здесь» стоят у стадиона на картинке Дома, к концу идут на место (054-Р10). */
const walkPx = computed<readonly [number, number]>(() => (props.walk ? [props.walk[0] * IW, props.walk[1] * H] : [0, 0]));
const flagStyle = computed(() => ({
  left: `${flagAt.value[0] - 6 * fk.value + walkPx.value[0]}px`,
  top: `${flagAt.value[1] - 78 * fk.value + walkPx.value[1]}px`,
}));
const rows = computed(() =>
  props.view.done
    ? [t.doneCup, fill(t.doneAlbum, { n: props.album, of: props.albumOf, stars: props.stars })]
    : [fill(t.hereRow, { n: props.view.lesson, of: props.view.of, stars: props.stars })],
);
</script>

<template>
  <div
    class="levels"
    :data-level="level"
    :data-zoom-dir="zoomDir ?? undefined"
  >
    <div
      class="zoom"
      :style="zoomStyle"
    >
      <PathLevelLayer
        v-if="prevLevel && zoomDir"
        :key="`leave-${zoomSeq}`"
        class="layer layer-leave"
        :class="`dir-${zoomDir}`"
        :style="layerOriginStyle"
        :data-layer-role="'leave'"
        :level="prevLevel"
        :width="width"
        :yard="yard"
        :lesson="view.lesson"
        :done="view.done"
        :open="open"
        :uid="`leave-${zoomSeq}-${prevLevel}`"
        leaving
      />
      <PathLevelLayer
        :key="level"
        class="layer"
        :class="zoomDir ? ['layer-enter', `dir-${zoomDir}`] : undefined"
        :style="layerOriginStyle"
        :data-layer-role="zoomDir ? 'enter' : 'idle'"
        :level="level"
        :width="width"
        :yard="yard"
        :lesson="view.lesson"
        :done="view.done"
        :open="open"
        :uid="`cur-${level}`"
      />
    </div>
    <!-- флаг — обвязка входа: тот же слой Двора (тот же масштаб), но над слоем Дома `PathEntry` (054-Р10, Э7.192–195) -->
    <div class="zoom over">
      <ClubFlag
        class="flag"
        :style="flagStyle"
        :fill="flag"
        :scale="fk"
        :glow="glowOpacity > 0"
        :glow-opacity="glowOpacity"
        :glow-scale="glowScale"
      />
    </div>
    <YardShade kind="path" />
    <PlaceTag
      kind="ref"
      class="own"
      :x="16 + sceneInset"
      :y="89"
      :name="ru.league.names[level]"
      :rows="ownRows"
    />
    <PlaceTag
      v-if="level === 'yard'"
      kind="ref"
      class="own"
      :style="{ opacity: effectiveGateOp }"
      :x="gateX"
      :y="gate[1] - 84"
      :name="ru.league.names.district"
      :rows="[regionAnnounceText()]"
    >
      <template #head>
        <KitTag :kind="open ? 'ok' : 'nt'">
          {{ open ? t.gate.open : t.gate.building }}
        </KitTag>
      </template>
    </PlaceTag>
    <PlaceTag
      v-if="level === 'district'"
      kind="near"
      class="next"
      :style="{ opacity: nextOp }"
      :x="nextAt[0]"
      :y="nextAt[1]"
      :name="ru.league.names.district"
      :rows="nextRows"
    >
      <template #head>
        <KitTag>{{ t.next }}</KitTag>
      </template>
      <i
        class="arr up"
        :style="{ left: `calc(50% + ${nextTailDx}px)` }"
      />
    </PlaceTag>
    <div
      class="here"
      :style="{ left: `${hereAt[0] + walkPx[0]}px`, top: `${hereAt[1] + walkPx[1] - 80 * fk - 4}px`, opacity: effectiveHereOp }"
    >
      <PlaceTag
        kind="cur"
        class="flow"
        :x="0"
        :y="0"
        :name="ru.league.names.yard"
        :rows="rows"
      >
        <template #head>
          <KitTag kind="solid">
            {{ ru.map.here }}
          </KitTag>
        </template>
      </PlaceTag>
      <span
        v-if="view.done"
        class="plate"
      ><img
        :src="`${base}${artFiles.iconTrophy}`"
        alt=""
      ></span>
      <i class="arr" />
    </div>
  </div>
</template>

<style scoped>
.levels {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--map-ground);
}
.zoom {
  position: absolute;
  inset: 0;
}
.layer {
  will-change: transform, opacity;
}
.layer-leave {
  z-index: 1;
}
.layer-enter {
  z-index: 0;
}
/* М7а/М7б: двусторонний зум «лестницы масштабов» (~580 мс, с учётом --motion-k) */
.layer-leave.dir-out {
  animation: zoom-out-leave 580ms var(--motion-ease-in-out) both;
}
.layer-enter.dir-out {
  animation: zoom-out-enter 580ms var(--motion-ease-in-out) both;
}
.layer-leave.dir-in {
  animation: zoom-in-leave 580ms var(--motion-ease-in-out) both;
}
.layer-enter.dir-in {
  animation: zoom-in-enter 580ms var(--motion-ease-in-out) both;
}
@keyframes zoom-out-leave {
  from {
    opacity: 1;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(calc(1 - 0.58 * var(--motion-k, 1)));
  }
}
@keyframes zoom-out-enter {
  from {
    opacity: 0;
    transform: scale(calc(1 + 0.32 * var(--motion-k, 1)));
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes zoom-in-leave {
  from {
    opacity: 1;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(calc(1 + 0.38 * var(--motion-k, 1)));
  }
}
@keyframes zoom-in-enter {
  from {
    opacity: 0;
    transform: scale(calc(1 - 0.38 * var(--motion-k, 1)));
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .layer-leave.dir-out,
  .layer-enter.dir-out,
  .layer-leave.dir-in,
  .layer-enter.dir-in {
    animation-duration: 200ms;
  }
}
.next {
  z-index: 2;
  transform: translateX(-50%);
  text-align: left;
  pointer-events: none;
}
.over {
  z-index: 2;
  pointer-events: none;
}
.own {
  transform: none;
  text-align: left;
}
.flag {
  position: absolute;
  z-index: 2;
  pointer-events: none;
}
/* «Ты здесь» (Э7.174): плашка и плитка кубка над флагом, носик вниз — как .sc-row.up макета; низ плашки — над полотном флага */
.here {
  position: absolute;
  z-index: 3;
  display: flex;
  gap: 8px;
  align-items: flex-start;
  transform: translate(-50%, -100%);
  pointer-events: none;
}
.plate {
  flex: none;
  padding: 5px 7px;
  border-radius: 12px;
  background: var(--award-plate);
  box-shadow: 0 0 0 1.5px var(--award-plate-edge);
  line-height: 0;
}
.plate img {
  height: 44px;
  width: auto;
}
.arr {
  position: absolute;
  left: 50%;
  bottom: -8px;
  margin-left: -9px;
  width: 0;
  height: 0;
  border: 9px solid transparent;
  border-bottom: 0;
  border-top-color: #fff;
}
.next .arr {
  top: -9px;
  bottom: auto;
  border-top: 0;
  border-bottom: 9px solid var(--map-point);
}
.next .arr::after {
  content: '';
  position: absolute;
  left: -7px;
  top: 2px;
  border: 7px solid transparent;
  border-top: 0;
  border-bottom-color: color-mix(in srgb, var(--map-point) 14%, rgb(21 20 58));
}
</style>
