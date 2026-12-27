<script setup lang="ts">
/**
 * Ярлыки зданий и мест Дома (065 Т7, 048 §3; 071 Т6 — каждое открытое здание ведёт на свой экран, закрытое не нажимается): Школа, Раздевалка, База, Музей, ярлык места урока, дверь Района, «Стадион» с точками
 * ступеней, окно «что построят» и заглушка здания. Ничего не считает: ключи и числа — из `homeView`, строки — `app/home/texts.ts`.
 */
import { computed } from 'vue';
import yard from '../../content/home-yard.json';
import { artUrl } from '../../art/assets';
import { fill, houseText, regionAnnounceText, stadiumText } from '../../app/home/texts';
import type { Scene } from '../../app/home/scene';
import { plural } from '../../i18n/plural';
import KeyButton from '../../components/kit/KeyButton.vue';
import KitPanel from '../../components/kit/KitPanel.vue';
import PlaceTag from '../../components/league/PlaceTag.vue';
import StepDots from '../../components/league/StepDots.vue';
import { paperFresh, placeX, regionSignShown, stageOf, standTop, standX, type HomeInput, type HouseId } from '../../engine/home';
import type { HomeView } from '../../engine/home/view';
import { ru } from '../../i18n/ru';
import { STAGE_WIDE_MAX, isNarrowStage, stageInsetOf } from '../shell/stageScale';
import { stepCropOf, sxOf, syOf } from './geometry';

const props = defineProps<{ view: HomeView; input: HomeInput; scene: Scene; width: number; peek: boolean; building: boolean; newStep: string | null; standOpen?: boolean; shine?: boolean }>();
const emit = defineEmits<{ stand: []; closeBuilding: []; open: [house: HouseId]; 'update:peek': [v: boolean] }>();
const t = ru.home;
const base = import.meta.env.BASE_URL;

const HOUSES = ['school', 'locker', 'base', 'museum'] as const satisfies readonly HouseId[];
const sx = (x: number): number => sxOf(props.width, x);
/** x ярлыка, прижатый внутрь рабочей колонны 16:9: поле у края — `placeX` (068 Т9-5, Ц2.1). */
const fit = (x: number, name: string, go: boolean, rows: readonly string[] = []): number => {
  const inset = stageInsetOf(props.width);
  return inset + placeX(x - inset, Math.min(props.width, STAGE_WIDE_MAX), { name, go, rows });
};
const note = computed(() => stadiumText(props.view, props.input));
const place = computed(() => yard.places.find((p) => p.stage === stageOf(Math.min(props.input.cur, 32))));
const showArch = computed(() => regionSignShown(props.input, props.view.main));
/** Ярлык стенда; пока открыто его окно «Стенгазета», ярлык не дублируется (макет, Р38 п.2). */
const showStand = computed(() => (props.input.cur >= 31 || props.input.end) && !props.standOpen);
/** Ярлык стенда: x по макету (0.69 кадра) в поле окна, верх — над главной карточкой при 96/96 (068-Р98). */
const standPos = computed(() => {
  const narrow = isNarrowStage(props.width);
  const tag = { name: t.stand, go: true };
  const x = standX(sx(0.69 * 1920), props.width, narrow, props.view.main.kind, tag);
  return { x, y: standTop(syOf(0.72 * 1072), x, props.width, narrow, props.view.main.kind, tag) };
});

/** «Что построят»: вырезка следующей основы по рамке заготовки, окно — над ней, хвост в её верх (048 §3, макет peekCard). */
const PEEK_W = 268;
const box = computed(() => stepCropOf(props.view.stadium.built) ?? ([608, 554, 1312, 653] as [number, number, number, number]));
/** Вырезка шире рамки заготовки вверх: пропорция окна ≈ 4,6 : 1, как в макете (в рамку влезал один борт). */
const crop = computed<[number, number, number, number]>(() => [box.value[0], Math.min(box.value[1], box.value[3] - (box.value[2] - box.value[0]) / 4.6), box.value[2], box.value[3]]);
const peekImg = computed(() => {
  const [x0, y0, x1, y1] = crop.value;
  const sc = PEEK_W / (x1 - x0);
  return { height: `${Math.round((y1 - y0) * sc)}px`, backgroundImage: `url(${base}${props.scene.base.replace(/base-\d+/, `base-${props.view.stadium.built + 1}`)})`, backgroundSize: `${1920 * sc}px auto`, backgroundPosition: `${-x0 * sc}px ${-y0 * sc}px` };
});
const peekStyle = computed(() => ({ left: `${sx((box.value[0] + box.value[2]) / 2) - (PEEK_W + 24) / 2}px`, bottom: `${Math.min(440, 640 - syOf(box.value[1]) + 6)}px`, width: `${PEEK_W + 24}px` }));
</script>

<template>
  <PlaceTag
    v-for="h in HOUSES"
    :key="h"
    :kind="view.houses[h].lock ? 'lock' : 'go'"
    :go="!view.houses[h].lock"
    :x="fit(sx(yard.houses[h].label[0]!), t.houses[h], !view.houses[h].lock, houseText(view.houses[h]).rows)"
    :y="syOf(yard.houses[h].label[1]!)"
    :name="t.houses[h]"
    :rows="houseText(view.houses[h]).rows"
    :mark="houseText(view.houses[h]).mark"
    :dot="h !== 'school'"
    @click="emit('open', h)"
  >
    <template
      v-if="view.houses[h].lock"
      #icon
    >
      <img
        class="lk-ic"
        :src="artUrl('iconLock')"
        alt=""
      >
    </template>
  </PlaceTag>
  <PlaceTag
    v-if="place && !peek"
    kind="ref"
    :x="fit(sx(place.at[0]!), t.places[place.id] ?? place.id, false)"
    :y="syOf(place.at[1]!)"
    :name="t.places[place.id] ?? place.id"
    :mark="place.id === 'arch' ? t.placeOpen : t.markPlace"
  />
  <div
    v-if="showArch"
    class="kb-gate right"
    :class="{ open: input.cur > 32 && input.region }"
    :style="{ left: `${sx(1277) + 64}px`, top: `${syOf(272) + 4}px` }"
  >
    <b>{{ input.region ? t.regionOpen : t.regionBuilding }}</b><span>{{ regionAnnounceText() }}</span>
  </div>
  <PlaceTag
    v-if="showStand"
    kind="go"
    go
    :x="standPos.x"
    :y="standPos.y"
    :name="t.stand"
    :mark="paperFresh(input) ? t.markFresh : ''"
    @click="emit('stand')"
  />
  <PlaceTag
    kind="ref"
    :x="width / 2"
    :y="104"
    :name="t.stadium"
    :head="input.festive ? t.festive : shine ? t.shine : newStep ? fill(t.newStep, { name: t.steps[newStep] ?? '' }) : ''"
    :rows="[note.line, note.note].filter(Boolean)"
    @mouseenter="view.stadium.ghost && emit('update:peek', true)"
    @mouseleave="view.stadium.ghost && emit('update:peek', false)"
  >
    <template #dots>
      <StepDots
        :built="view.stadium.built"
        :of="view.stadium.of"
        :golds="view.stadium.golds"
        :shine="shine"
      />
    </template>
  </PlaceTag>

  <KitPanel
    v-if="peek && view.stadium.ghost"
    soft
    class="pop tail peekcard"
    :style="peekStyle"
  >
    <p class="lk">
      {{ fill(t.peek.lead, { n: view.stadium.built + 1 }) }}
    </p>
    <div
      class="peek"
      :style="peekImg"
    />
    <b class="nm">{{ (t.steps[view.stadium.ghost.id] ?? '').replace(/^./, (c) => c.toUpperCase()) }}</b>
    <p class="where">
      {{ fill(t.peek.where, { lesson: view.stadium.ghost.lesson, left: fill(plural(view.stadium.ghost.left, t.peek.left), { n: view.stadium.ghost.left }) }) }}
    </p>
    <p
      v-if="view.stadium.golds.length > 0"
      class="where gold"
    >
      {{ fill(t.peekGold, { k: view.stadium.golds.length, of: view.stadium.of }) }}
    </p>
  </KitPanel>

  <div
    v-if="building"
    class="modal-shade"
  >
    <KitPanel class="building">
      <p>{{ t.building }}</p>
      <KeyButton
        primary
        md
        :sub="ru.kit.esc"
        @click="emit('closeBuilding')"
      >
        {{ t.buildingClose }}
      </KeyButton>
    </KitPanel>
  </div>
</template>

<style scoped>
.peekcard {
  position: absolute;
  z-index: 5;
  pointer-events: none;
}
.peekcard .gold {
  color: var(--accent);
  font-weight: 800;
}
.modal-shade {
  position: absolute;
  inset: 0;
  z-index: 8;
  display: grid;
  place-items: center;
  background: rgb(10 9 30 / 0.55);
}
.building {
  display: grid;
  gap: 12px;
  padding: 18px 24px;
  text-align: center;
}
</style>
