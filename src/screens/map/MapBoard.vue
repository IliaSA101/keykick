<script lang="ts">
/** Память тумана по области карты между размонтированиями (Ц2.8): двор открывается после матча, когда Карта размонтирована. */
const lastFogByScope = new Map<string, Set<string>>();
</script>

<script setup lang="ts">
/**
 * Поле Карты Двора (065 Т8, спека 048/054): картинка района, путь по улицам, туман, ярлыки 10 дворов, «Наш двор», ворота в Район,
 * флаг клуба и «Ты здесь» у узла текущего урока. Ничего не считает: узлы даёт `mapView`; клики и наведение — наверх.
 * Наведение — подсказка, не выбор (054-Р1). Туман и «следующий» двор не нажимаются (К1).
 */
import { computed, onUnmounted, ref, useId, watch } from 'vue';
import StarIcon from '../../components/kit/StarIcon.vue';
import MapFestive from './MapFestive.vue';
import art from '../../content/home-art.json';
import cfg from '../../content/map-yard.json';
import { fill, regionAnnounceText } from '../../app/home/texts';
import YardGround from '../../components/home/YardGround.vue';
import YardShade from '../../components/home/YardShade.vue';
import YardClouds from '../../components/map/YardClouds.vue';
import KitChip from '../../components/kit/KitChip.vue';
import KitPanel from '../../components/kit/KitPanel.vue';
import PlaceTag from '../../components/league/PlaceTag.vue';
import { stepAfter } from '../../engine/home/yard';
import { rideAt, type BusView, type MapView, type YardNode } from '../../engine/map';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';
import { gateOf, gateX as gateXOf, H, IW, offOf, pointOf } from '../../components/home/yardGeometry';
import { joinRoute, routeTo, smooth, yardAt } from './geometry';
import { findNewlyClearedFog, fogIdsOf, fogScopeOf } from './fog';

/** `travel` — идёт переезд (Э2.08): двор-цель, кто едет (`away` — наш автобус к ним, `incoming` — соперника к нам) и где автобус: `t` мс от начала езды из `ms` (071-Р5). */
const props = defineProps<{
  view: MapView;
  width: number;
  built: number;
  end: boolean;
  region: boolean;
  festive?: boolean;
  kitBody: string;
  hover: number | null;
  /** Номер следующего двора в момент открытия из тумана (Э2.22); обычная Карта — null. */
  opening?: number | null;
  travel?: { stage: number; bus: 'away' | 'incoming'; t: number; ms: number } | null;
  /** Открыто окно: «Ты здесь» и флаг клуба скрыты (Э2.11, Э2.30, Э2.31). */
  hideHere?: boolean;
  /** Стенд кадров: без расхождения тумана (Ц2.8). */
  staticMotion?: boolean;
}>();
/** `home` — щелчок по «Нашему двору» (068-Р108, Г.45): экран ведёт на Дом. */
const emit = defineEmits<{ pick: [stage: number]; hover: [stage: number | null]; home: [] }>();
const t = ru.map;
const base = import.meta.env.BASE_URL;
const off = computed(() => offOf(props.width));
const archClipId = useId();
/** Контур каменного моста над проёмом арки (нормализованные доли картинки `art.map.base`, 078 М13). */
const ARCH_CLIP = '0.1875,0.5354 0.2708,0.5354 0.2708,0.7164 0.2490,0.7164 0.2443,0.6660 0.2385,0.6549 0.2313,0.6511 0.2260,0.6521 0.2219,0.6586 0.2203,0.6679 0.2219,0.7164 0.1875,0.7164';
/** Нормализованный коридор проезда автобуса в тени арки (независим от ширины окна 1024/1920). */
const ARCH_BOX = { x0: 0.205, x1: 0.26, y0: 0.555, y1: 0.715 } as const;

const yards = computed(() => cfg.yards.map((y) => ({ y, n: props.view.nodes[y.stage - 1]!, at: yardAt(props.width, y.stage) })));
const allDone = computed(() => props.view.nodes.every((n) => n.state === 'done'));
/** Двор текущего урока (11 — все пройдены): путь до него ясный, дальше — бледный (макет `leagueFrame`). */
const cur = computed(() => (allDone.value ? 11 : (props.view.nodes.find((n) => n.state === 'cur')?.stage ?? 11)));
const road = computed(() => smooth(joinRoute(props.width, 0, allDone.value ? 11 : cur.value + 1)));
const walked = computed(() => (allDone.value || cur.value > 1 ? smooth(joinRoute(props.width, 0, allDone.value ? 11 : cur.value - 1)) : ''));
const ahead = computed(() => (allDone.value || cur.value + 1 >= 11 ? '' : smooth(joinRoute(props.width, cur.value + 1, 11))));

/** Этот переезд: полный путь от Нашего двора до выбранного золотым тем же пунктиром, без второй линии (макет `leg`). */
const route = computed(() => (props.travel ? routeTo(props.width, props.travel.stage) : null));
/** Низ спрайта автобуса — на линии пути чуть ниже точки (как у кадра: спрайт 62 px, верх на 44 px выше точки). */
const BUS_FOOT = 14;
const BUS_VIEWS = Object.keys(cfg.busWidth) as BusView[];
/** Автобус едет по полному маршруту (`rideAt`): в гости — от нас к ним, к нам — от них к нам; ракурс и зеркало — по направлению пути (Э2.42). */
const bus = computed(() => {
  const r = route.value;
  if (!r || !props.travel) return null;
  const incoming = props.travel.bus === 'incoming';
  const at = rideAt(incoming ? [...r].reverse() : r, props.travel.t, props.travel.ms);
  const nx = (at.x - off.value) / IW;
  const ny = at.y / H;
  const inArch = nx >= ARCH_BOX.x0 && nx <= ARCH_BOX.x1 && ny >= ARCH_BOX.y0 && ny <= ARCH_BOX.y1;
  return { view: at.view, style: { left: `${at.x}px`, top: `${at.y + BUS_FOOT}px`, width: `${cfg.busWidth[at.view]}px` }, flip: at.flip, incoming, inArch };
});

/** Расхождение тумана при открытии двора (Ц2.8, 460 мс): один раз при смене fog → открыт (в т. ч. при возврате после матча), не блокирует ввод, отключено в стенде. */
const clearing = ref<number[]>([]);
const cleared = new Set<number>();
const clearTimers: ReturnType<typeof globalThis.setTimeout>[] = [];
watch(
  () => props.view.nodes.map((n) => `${n.stage}:${n.state}`).join('|'),
  () => {
    if (props.staticMotion) return;
    const nodes = props.view.nodes;
    const scope = fogScopeOf(nodes);
    const newly = findNewlyClearedFog(lastFogByScope.get(scope), nodes);
    lastFogByScope.set(scope, fogIdsOf(nodes));
    for (const stage of newly) {
      if (cleared.has(stage)) continue;
      cleared.add(stage);
      clearing.value = [...clearing.value, stage];
      clearTimers.push(globalThis.setTimeout(() => void (clearing.value = clearing.value.filter((s) => s !== stage)), 480));
    }
  },
  { immediate: true },
);
onUnmounted(() => clearTimers.forEach((id) => globalThis.clearTimeout(id)));

const fogStages = computed(() => yards.value
  .filter((q) => q.n.state === 'fog' || (q.n.state === 'near' && q.n.stage === props.opening) || clearing.value.includes(q.n.stage))
  .map((q) => ({ stage: q.n.stage, part: q.n.state === 'near' && q.n.stage === props.opening, clear: clearing.value.includes(q.n.stage) })));
const gate = computed(() => gateOf(props.width));
const gateX = computed(() => gateXOf(props.width));
const homeAt = computed(() => pointOf(props.width, cfg.home.at));
const yard = computed(() => (props.end ? 'full' : props.built === 0 ? 'empty' : null));

const name = (n: YardNode): string => fill(t.yard, { street: n.street });
const open = (n: YardNode): boolean => n.state === 'done' || n.state === 'cur';
/** Наведение на «Наш двор»: подсказка, куда ведёт щелчок (как у дворов, 054-Р1); не выбор. */
const homeHover = ref(false);
const hovered = computed(() => yards.value.find((v) => v.n.stage === props.hover) ?? null);
const GOLD_W = 240;
/** Общее состояние наведения на золотой пройденный двор, не особый текст DEV-кадра. */
const goldCard = computed(() => {
  const q = hovered.value;
  if (homeHover.value || !q?.n.gold) return null;
  const last = q.n.lessons.at(-1)?.n ?? 0;
  const step = stepAfter(last);
  const cardLeft = props.width - 12 - (props.width > 1100 ? 360 : 300);
  const left = Math.min(q.at[0], cardLeft - 12 - GOLD_W / 2) - GOLD_W / 2;
  return {
    style: { left: `${left}px`, bottom: `${H - q.at[1] + 35}px`, width: `${GOLD_W}px`, '--tail-x': `${q.at[0] - left}px` },
    sum: fill(t.pickSum, { stars: '★★★', k: q.n.full, n: q.n.lessons.length, unit: ru.path.lessonForms.many }),
    name: step === null ? t.goldOpening : fill(t.goldStep, { name: ru.home.steps[step] ?? '' }),
    src: `${base}art/map/e2b-gold-${q.n.stage}.webp`,
  };
});
const tip = computed(() => {
  if (props.hideHere) return null;
  if (homeHover.value) return { at: [homeAt.value[0], homeAt.value[1] - cfg.home.labelDy], lines: [t.hover[0], t.homeHover] };
  const q = hovered.value;
  if (!q || !open(q.n) || goldCard.value) return null;
  return { at: q.at, lines: [...(q.n.passed ? [fill(t.hoverStars, { k: q.n.full, n: q.n.lessons.length })] : []), ...t.hover] };
});
const hereAt = computed(() => (props.hideHere ? null : (yards.value.find((q) => q.n.here)?.at ?? null)));
</script>

<template>
  <div class="board">
    <YardGround
      :width="width"
      :yard="yard"
      shade="none"
    />
    <svg
      class="arch-defs"
      width="0"
      height="0"
      aria-hidden="true"
    >
      <defs>
        <clipPath
          :id="archClipId"
          clipPathUnits="objectBoundingBox"
        >
          <polygon :points="ARCH_CLIP" />
        </clipPath>
      </defs>
    </svg>
    <svg
      class="road"
      :width="width"
      :height="H"
    >
      <path
        :d="road"
        class="shadow"
      />
      <path
        :d="road"
        class="line"
      />
      <path
        v-if="ahead"
        :d="ahead"
        class="line ahead"
      />
      <path
        v-if="walked"
        :d="walked"
        class="walked"
      />
      <path
        v-if="route"
        :d="smooth(route)"
        class="leg"
      />
    </svg>

    <template v-if="bus">
      <!-- пять ракурсов лежат в разметке сразу, виден один: смена ракурса на ходу без подгрузки и мигания -->
      <img
        v-for="v in BUS_VIEWS"
        v-show="v === bus.view"
        :key="v"
        class="bus"
        :class="{ flip: bus.flip, rival: bus.incoming, 'in-arch': bus.inArch }"
        :src="`${base}art/map/bus-${v}.webp`"
        :style="bus.style"
        :alt="t.busAlt"
      >
    </template>

    <img
      class="arch-bridge"
      :src="`${base}${art.map.base}`"
      :style="{ left: `${off}px`, width: `${IW}px`, clipPath: `url(#${archClipId})` }"
      alt=""
    >
    <MapFestive
      v-if="festive"
      class="map-fest"
      :width="width"
    />
    <YardShade
      kind="map"
      class="map-shade"
    />

    <YardClouds
      :width="width"
      :stages="fogStages"
      :gate-fog="!region && !end"
    />

    <PlaceTag
      kind="home"
      class="mid"
      go
      no-arrow
      :x="homeAt[0]"
      :y="homeAt[1] - cfg.home.labelDy"
      :name="t.homeName"
      :rows="[fill(t.homeBuilt, { n: built })]"
      @click="emit('home')"
      @mouseenter="homeHover = true"
      @mouseleave="homeHover = false"
    />

    <template
      v-for="q in yards"
      :key="q.n.stage"
    >
      <div
        v-if="q.n.state === 'fog'"
        class="fogname"
        :style="{ left: `${q.at[0]}px`, top: `${q.at[1]}px` }"
        :title="fill(t.fogTitle, { n: q.n.stage })"
      >
        {{ t.fogName }}
      </div>
      <PlaceTag
        v-else
        class="mid"
        :class="{ picked: view.sel.stage === q.n.stage || hover === q.n.stage, gold: hover === q.n.stage && q.n.gold, fest: festive && q.n.state === 'done' }"
        :kind="q.n.state"
        :go="open(q.n)"
        no-arrow
        :x="q.at[0]"
        :y="q.at[1]"
        :name="name(q.n)"
        :mark="q.n.state === 'near' && q.n.stage === opening ? ru.home.markNew : q.n.here && !hideHere ? t.here : ''"
        @click="emit('pick', q.n.stage)"
        @mouseenter="emit('hover', q.n.stage)"
        @mouseleave="emit('hover', null)"
      >
        <span
          v-if="q.n.state === 'done'"
          class="ysummary"
        ><StarIcon :size="14" />{{ q.n.stars }}/{{ q.n.maxStars }}</span>
        <span
          v-else-if="q.n.state === 'cur'"
          class="pips"
        ><i
          v-for="l in q.n.lessons"
          :key="l.n"
          class="pip"
          :class="l.state"
          :title="fill(t.lessonShort, { n: l.n })"
        ><StarIcon
          v-if="l.state === 'ring'"
          :size="11"
          :mark="false"
        /></i></span>
        <span
          v-else
          class="ycount"
        >{{ q.n.lessons.length }}&nbsp;{{ plural(q.n.lessons.length, ru.path.lessonForms) }}</span>
        <b
          v-if="q.n.flag !== 'none'"
          class="nflag"
          :class="{ big: q.n.flag === 'next' }"
          :title="t.cupFlag"
        ><svg
          class="flag"
          viewBox="0 0 12 14"
          aria-hidden="true"
        ><path
          d="M1.5 1v12"
          stroke="currentColor"
          stroke-width="1.6"
        /><path
          d="M2.5 1.5h8l-2 3 2 3h-8z"
          fill="var(--map-flag)"
        /></svg></b>
      </PlaceTag>
    </template>

    <svg
      v-if="hereAt"
      class="clubflag"
      viewBox="0 0 14 20"
      aria-hidden="true"
      :style="{ left: `${hereAt[0] + 26}px`, top: `${hereAt[1] - 52}px` }"
    ><path
      d="M2 1v18"
      stroke="#fff"
      stroke-width="2"
    /><path
      d="M3 1.5h10l-3 4.5 3 4.5H3z"
      :fill="kitBody"
      stroke="#fff"
      stroke-width="1"
    /></svg>

    <div
      class="kb-gate left"
      :class="{ open: region || end }"
      :style="{ left: `${gateX}px`, top: `${gate[1] - 84}px` }"
    >
      <b><i v-if="region || end">←</i> {{ region || end ? t.gateOpen : t.gateBuilding }}</b><span>{{ regionAnnounceText() }}</span>
    </div>

    <KitPanel
      v-if="goldCard"
      soft
      class="pop tail goldcard"
      :style="goldCard.style"
    >
      <p class="lk">
        <span class="ysum">{{ goldCard.sum }}</span>
      </p>
      <img
        class="peek"
        :src="goldCard.src"
        width="216"
        height="122"
        alt=""
      >
      <b class="nm">{{ goldCard.name }}</b>
      <p class="where">
        {{ t.hover.join(' ') }}
      </p>
    </KitPanel>
    <div
      v-if="tip"
      class="tip"
      :style="{ left: `${tip.at[0]}px`, bottom: `${H - tip.at[1] + 40}px` }"
    >
      <KitChip :tip="tip.lines" />
    </div>
  </div>
</template>

<style scoped>
.board {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--map-ground);
}
.road {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
}
.road path {
  fill: none;
  stroke-linecap: round;
  stroke-dasharray: 1 13;
}
.road .shadow {
  stroke: rgb(0 0 0 / 0.45);
  stroke-width: 9;
  transform: translateY(2px);
}
.road .line {
  stroke: var(--map-path);
  stroke-width: 7;
}
.road .line.ahead {
  stroke-width: 6;
  opacity: 0.25;
}
.road .walked {
  stroke: var(--map-point-done);
  stroke-width: 7;
}
.road .leg {
  stroke: var(--accent);
  stroke-width: 8;
}
/* наш автобус — зелёный (цвета образца клуба, 023-Р30), соперника — оранжевый, как его форма; без синего и жёлтого на вещи (ТАБУ) */
.bus {
  position: absolute;
  z-index: 2;
  transform: translate(-50%, -100%); /* left/top — низ-центр спрайта: ракурсы разной высоты стоят колёсами на пути */
  pointer-events: none;
  filter: hue-rotate(118deg) saturate(1.1) drop-shadow(0 4px 6px rgb(0 0 0 / 0.5));
}
.bus.flip {
  transform: translate(-50%, -100%) scaleX(-1);
}
.bus.in-arch {
  filter: hue-rotate(118deg) saturate(1.1) brightness(0.75) drop-shadow(0 4px 6px rgb(0 0 0 / 0.5));
}
.bus.rival {
  filter: hue-rotate(28deg) saturate(1.15) drop-shadow(0 4px 6px rgb(0 0 0 / 0.5));
}
.bus.rival.in-arch {
  filter: hue-rotate(28deg) saturate(1.15) brightness(0.75) drop-shadow(0 4px 6px rgb(0 0 0 / 0.5));
}
.arch-defs {
  position: absolute;
  width: 0;
  height: 0;
  pointer-events: none;
}
.arch-bridge {
  position: absolute;
  top: 0;
  height: 640px;
  z-index: 3;
  pointer-events: none;
}
.board :deep(.map-fest) {
  z-index: 3;
}
.map-shade {
  z-index: 3;
}
.board :deep(.cloud),
.mid,
.kb-gate {
  z-index: 4;
}
.fogname {
  position: absolute;
  transform: translate(-50%, -50%);
  z-index: 4;
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  /* «?» на облаке — тихий знак, не кнопка: без плашки (`.ynode.fog` макета) */
  font-size: 22px;
  font-weight: 800;
  color: rgb(236 240 255 / 0.85);
  text-shadow: 0 1px 4px rgb(10 9 32 / 0.8);
  pointer-events: none;
}
.clubflag {
  position: absolute;
  z-index: 4;
  width: 18px;
  height: 26px;
  pointer-events: none;
}
.tip {
  position: absolute;
  transform: translateX(-50%);
  pointer-events: none;
  z-index: 5;
}
.goldcard {
  z-index: 5;
  pointer-events: none;
}
.goldcard .peek {
  display: block;
}
</style>
