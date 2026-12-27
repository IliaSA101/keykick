<script setup lang="ts">
/**
 * Живая витрина стадиона «Коробка» на стене Музея клуба (075 Т6, Момент 12; Э2К.26–31, 39–40):
 * кликабельная рамка с чистым снимком текущего Двора (`HomeScene photo`, оба ворота симметрично вокруг `x = 960`),
 * счётчиком покупок Лавки `куплено N из 11` и чипом «Фотоальбом ›».
 */
import { PHOTO_CROP, type Scene } from '../../app/home/scene';
import { fill } from '../../app/home/texts';
import HomeScene from '../../components/home/HomeScene.vue';
import type { ClubKit } from '../../engine/club/section';
import type { HomeInput } from '../../engine/home';
import type { HomeView } from '../../engine/home/view';
import { ru } from '../../i18n/ru';

const props = defineProps<{
  box: Record<string, string>;
  /** Внутренняя ширина фото-врезки `.yard` в базовых px сцены. */
  yardWidth: number;
  bought: number;
  boughtOf: number;
  view: HomeView;
  input: HomeInput;
  scene: Scene;
  kit: ClubKit | null;
  teamKit?: ClubKit | null | undefined;
  clubCity?: string | undefined;
  clubName?: string | undefined;
}>();

const emit = defineEmits<{ open: [] }>();
const noop = (): void => {};
const yardHeight = (): number => (props.yardWidth * PHOTO_CROP.h) / PHOTO_CROP.w;
</script>

<template>
  <button
    type="button"
    class="stadium-card"
    :style="box"
    :aria-label="`${ru.home.stadium} · ${ru.museum.albumTitle}`"
    @click="emit('open')"
  >
    <span class="bh">
      <b>{{ ru.home.stadium }}</b>
      <span class="kb-chip sm chip">{{ ru.museum.albumChip }}</span>
    </span>
    <span class="sub">{{ fill(ru.museum.bought, { n: String(bought), of: String(boughtOf) }) }}</span>
    <span class="yard">
      <HomeScene
        photo
        :view="view"
        :input="input"
        :scene="scene"
        :width="yardWidth"
        :photo-height="yardHeight()"
        :kit="kit"
        :team-kit="teamKit ?? null"
        :club-city="clubCity"
        :club-name="clubName"
        @update:peek="noop"
        @grown="noop"
      />
    </span>
  </button>
</template>

<style scoped>
/* Наследует доску `.board` от MuseumScreen; кольцо фокуса зелёное, как у MuseumPapers (без золота рядом с синим чипом — ТАБУ) */
.stadium-card {
  margin: 0;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: transform 140ms ease, box-shadow 140ms ease;
}
.stadium-card:hover {
  transform: translateY(-1px);
  box-shadow: 8px 12px 18px #0009, inset 0 0 0 1px #fff;
}
.stadium-card:focus-visible {
  outline: 2px solid #3c8a5c;
  outline-offset: 2px;
}
.bh {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  min-height: 18px;
  width: 100%;
}
.bh b {
  font-size: 12px;
  line-height: 1.1;
  letter-spacing: -0.2px;
  white-space: nowrap;
}
.chip {
  flex-shrink: 0;
  padding: 2px 6px;
  font-size: 11px;
}
.sub {
  display: block;
  margin-top: -3px;
  font-size: 12px;
  line-height: 1.2;
  color: #6b6652;
  white-space: nowrap;
}
.yard {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 1120 / 644;
  border-radius: 2px;
  overflow: hidden;
  background: #15143a;
  box-shadow: 0 0 0 1px #cfc6ad;
}
</style>
