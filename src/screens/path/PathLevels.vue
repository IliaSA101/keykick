<script setup lang="ts">
/**
 * Двор на Пути клуба (Э7.113, 174, 183, 184): та же картинка, что у Карты Двора, затемнение, ярлык уровня «Двор · Кубок двора»,
 * плашка ворот Района («строится» / «открыт» с анонсом, 067-Р12), «Ты здесь» с флагом клуба у стадиона. Камера = выбор = Двор (054-Р1).
 * Двор пройден (Э7.184): строки «Ты здесь» — кубок и альбом, рядом плитка кубка, картинка — «Двор достроен».
 * Колёсико/стрелки/щелчок выбирают `level`: остальные пять принятых картинок Э7 показываются тем же слоем сцены и SceneFill.
 */
import { computed } from 'vue';
import cfg from '../../content/map-yard.json';
import courseText from '../../content/courses/ru/text/ru.json';
import { artFiles } from '../../art/assets';
import { fill } from '../../app/home/texts';
import { pathStatus } from '../../app/path/tip';
import YardGround from '../../components/home/YardGround.vue';
import YardShade from '../../components/home/YardShade.vue';
import SceneFill from '../../components/home/SceneFill.vue';
import KitTag from '../../components/kit/KitTag.vue';
import ClubFlag from '../../components/league/ClubFlag.vue';
import PlaceTag from '../../components/league/PlaceTag.vue';
import { isNarrowStage } from '../../components/shell/stageScale';
import type { PathView } from '../../engine/path';
import type { League } from '../../engine/nav';
import { ru } from '../../i18n/ru';
import { gateOf, gateX as gateXOf, H, IW, offOf, pointOf, type Pt } from '../../components/home/yardGeometry';

const props = defineProps<{ view: PathView; level: League; width: number; built: number; stars: string; album: number; albumOf: number; flag: string; gateOp: number; hereOp: number; zoom?: { k: number; origin: readonly [number, number] } | undefined; walk?: readonly [number, number] | undefined }>();
const t = ru.path;
const base = import.meta.env.BASE_URL;

/** Принятые картинки Э7 и точки флага из `tools/mock-path/scale/marks.mjs` (MARK_AT_E); новых артов и компоновки нет. */
const LEVEL_ART: Record<Exclude<League, 'yard'>, string> = {
  district: artFiles.pathDistrict,
  city: artFiles.pathCity,
  country: artFiles.pathP2CountryEve,
  europe: artFiles.pathP2EuropeEve,
  world: artFiles.pathP3GlobeEve,
};
const LEVEL_MARK: Record<Exclude<League, 'yard'>, readonly [number, number]> = {
  district: [0.765, 0.49],
  city: [0.805, 300 / 1072 + 0.49 / 3],
  country: [0.5094, 0.4964],
  europe: [0.72, 0.3755],
  world: [0.3775, 0.3837],
};
const CUPS: Record<League, string> = {
  yard: courseText.cups['cup-yard'],
  district: courseText.cups['cup-district'],
  city: courseText.cups['cup-city'],
  country: courseText.cups['cup-country'],
  europe: courseText.cups['cup-europe'],
  world: courseText.cups['cup-world'],
};

const yard = computed(() => (props.view.done ? 'full' : props.built === 0 ? 'empty' : null));
const gate = computed(() => gateOf(props.width));
const gateX = computed(() => gateXOf(props.width));
const sceneInset = computed(() => Math.max(0, offOf(props.width)));
const off = computed(() => offOf(props.width));
const levelSrc = computed(() => (props.level === 'yard' ? null : `${base}${LEVEL_ART[props.level]}`));
const muted = computed(() => props.level !== 'yard' && !(props.level === 'district' && props.view.gate === 'open'));
const open = computed(() => props.view.gate === 'open');
/** Окна открытых вложений — из принятого `levels.mjs`; на 4–6 окно меньше точки, цветной маски нет (П9). */
const DISTRICT_RECT = { x: 0.6, y: 0.3, w: 0.33 };
const CITY_RECT = { x: 0.55, y: 300 / 1072, w: 1 / 3 };
const hole = computed(() => {
  if (!muted.value) return null;
  if (props.level === 'district') return DISTRICT_RECT;
  if (props.level !== 'city') return null;
  if (open.value) return CITY_RECT;
  return {
    x: CITY_RECT.x + DISTRICT_RECT.x * CITY_RECT.w,
    y: CITY_RECT.y + DISTRICT_RECT.y * CITY_RECT.w,
    w: DISTRICT_RECT.w * CITY_RECT.w,
  };
});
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
const glow = computed(() => props.level === 'country' || props.level === 'europe' || props.level === 'world');
const glowScale = computed(() => (isNarrowStage(props.width) ? 0.83 / 0.93 : 1 / 1.4));
/** Отъезд от Дома (М8): картинка приближена в `k` раз вокруг точки `origin` (доли кадра); ярлыки и обвязка стоят на местах. */
const zoomStyle = computed(() => (props.zoom ? { transform: `scale(${props.zoom.k})`, transformOrigin: `${offOf(props.width) + props.zoom.origin[0] * IW}px ${props.zoom.origin[1] * H}px` } : {}));
/** Основание флага клуба (содержание карты Двора); ярлык «Ты здесь» — над ним. */
const flagAt = computed(() => pointOf(props.width, props.level === 'yard' ? cfg.clubAt : LEVEL_MARK[props.level]));
/** Размер флага в px сцены на единицу полотна 56×80: на 1920 сцена увеличена в 1,6875 раза, флаг крупнее в 1,4 (flagK), на 1024 — 0,93 (макет marks.mjs, scaleOf). */
const fk = computed(() => (isNarrowStage(props.width) ? 0.93 : 1.4 / 1.6875));
/** Флаг стоит на картинке: едет с ней при отъезде от Дома (М8), но размера не меняет — обратный масштаб вокруг основания древка (макет marks.mjs, flagAt, k). */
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
  >
    <div
      class="zoom"
      :style="zoomStyle"
    >
      <YardGround
        v-if="level === 'yard'"
        :width="width"
        :yard="yard"
        shade="none"
      />
      <template v-else-if="levelSrc">
        <SceneFill
          :active="off > 0"
          :src="levelSrc"
        />
        <img
          :key="level"
          class="bg league-bg"
          :class="{ 'scene-soft-edge': off > 0, muted }"
          :src="levelSrc"
          :style="{ left: `${off}px`, width: `${IW}px` }"
          alt=""
        >
        <svg
          v-if="hole"
          class="bg league-bg open-hole"
          :style="{ left: `${off}px`, width: `${IW}px` }"
          :viewBox="`0 0 ${IW} ${H}`"
          aria-hidden="true"
        >
          <defs>
            <filter
              id="path-hole-blur"
              x="-5%"
              y="-5%"
              width="110%"
              height="110%"
            ><feGaussianBlur stdDeviation="5" /></filter>
            <mask
              id="path-hole-mask"
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              :width="IW"
              :height="H"
            >
              <rect
                :x="hole.x * IW + 3"
                :y="hole.y * H + 3"
                :width="hole.w * IW - 6"
                :height="hole.w * H - 6"
                rx="8"
                fill="#fff"
                filter="url(#path-hole-blur)"
              />
            </mask>
          </defs>
          <image
            :href="levelSrc"
            x="0"
            y="0"
            :width="IW"
            :height="H"
            preserveAspectRatio="none"
            mask="url(#path-hole-mask)"
          />
        </svg>
      </template>
    </div>
    <!-- флаг — обвязка входа: тот же слой Двора (тот же масштаб), но над слоем Дома `PathEntry` (054-Р10, Э7.192–195) -->
    <div class="zoom over">
      <ClubFlag
        class="flag"
        :style="flagStyle"
        :fill="flag"
        :scale="fk"
        :glow="glow"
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
      :style="{ opacity: gateOp }"
      :x="gateX"
      :y="gate[1] - 84"
      :name="ru.league.names.district"
      :rows="[ru.home.regionAnnounce]"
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
      :style="{ left: `${flagAt[0] + walkPx[0]}px`, top: `${flagAt[1] + walkPx[1] - 80 * fk - 4}px`, opacity: hereOp }"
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
.league-bg {
  position: absolute;
  top: 0;
  height: 640px;
  pointer-events: none;
  animation: league-in var(--motion-zoom-short) var(--motion-ease-out) both;
}
.open-hole {
  /* П9: та же картинка поверх приглушённой, цветной остаётся только открытая вложенная лига. */
  pointer-events: none;
}
.next {
  z-index: 2;
  transform: translateX(-50%);
  text-align: left;
  pointer-events: none;
}
.league-bg.muted {
  /* Э7 П9: ещё не открытая лига приглушена; «Ты здесь» и интерфейс остаются в цвете. */
  filter: grayscale(0.55) sepia(0.3) brightness(0.62);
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
@keyframes league-in {
  from {
    opacity: 0;
    transform: scale(calc(1 + 0.08 * var(--motion-k)));
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .league-bg {
    animation-duration: 200ms;
  }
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
