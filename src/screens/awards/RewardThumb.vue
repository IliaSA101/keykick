<script setup lang="ts">
/**
 * Превью награды на экране «Награды Двора» `#/awards` (073 Т5, Моменты 4, 5 ч. 3, 6; 077-Р3, Момент 13):
 * форма клуба (спереди или со спины с фамилией/номером и знаками вех) либо арт-превью (`520×274` в плитке 3×3,
 * квадрат `520×520` в инспекторе `1:1`). Для `96 ★` (`plaque: true`) зум `×2.4` на центральную тумбу с `albumCupYardGold` и CSS-латунной табличкой внутри обёртки `aspect-ratio: 1920 / 1072`.
 * Карточки трибун болельщиков перекрашиваются в цвета клуба через `sceneThumbSprite` (без газона и сетки-рабицы).
 */
import { computed } from 'vue';
import { lookOf } from '../../app/album/locker';
import type { Thumb } from '../../app/head/rewards';
import { fill } from '../../app/home/texts';
import { artUrl } from '../../art/assets';
import ShirtView from '../../components/club/ShirtView.vue';
import { useDecorSprite } from '../../components/home/crowdTint';
import { milestoneDeco } from '../../engine/album/locker';
import type { ClubKit } from '../../engine/club/section';
import { ru } from '../../i18n/ru';

const props = defineProps<{
  thumb: Thumb;
  kit: ClubKit;
  /** Фамилия и номер на спине формы (для ракурса спины `10 ★`, `80 ★`). */
  back?: { name: string; number: number } | undefined;
  /** Принудительный ракурс формы (`'front' | 'back'`); без него берётся `thumb.defaultView ?? 'front'`. */
  view?: 'front' | 'back' | undefined;
  /** Крупный квадрат `1:1` в левом инспекторе (использует `thumb.sq`, если есть). */
  big?: boolean;
}>();

const look = computed(() => (props.thumb.kind === 'shirt' ? lookOf(props.thumb.prize, props.kit) : null));
const deco = computed(() => (props.thumb.kind === 'shirt' && look.value ? { ...milestoneDeco(props.thumb.stars), ...look.value.deco } : {}));
const shirtBack = computed(() => {
  if (props.thumb.kind !== 'shirt') return null;
  const side = props.view ?? props.thumb.defaultView ?? 'front';
  return side === 'back' ? (props.back ?? { name: '', number: 0 }) : null;
});

const rawArt = computed(() => {
  if (props.thumb.kind !== 'art') return '';
  return artUrl(props.big && props.thumb.sq ? props.thumb.sq : props.thumb.art);
});
const hasPlaque = computed(() => props.thumb.kind === 'art' && props.thumb.plaque === true);
const plaqueSub = fill(ru.kit.of, { n: 96, of: 96 });
const artSrc = useDecorSprite(
  () => rawArt.value,
  () => props.kit,
  () => props.thumb.kind === 'art' && props.thumb.repaint === true,
  'scene',
);
</script>

<template>
  <span
    class="thumb"
    :class="[thumb.kind, { big, 'has-plaque': hasPlaque }]"
  >
    <ShirtView
      v-if="thumb.kind === 'shirt' && look"
      :kit="look.kit"
      :back="shirtBack"
      :deco="deco"
      crop
    />
    <span
      v-else-if="hasPlaque"
      class="plaque-scene"
    >
      <img
        class="plaque-bg"
        :src="artSrc"
        alt=""
      >
      <img
        class="plaque-cup"
        :src="artUrl('albumCupYardGold')"
        alt=""
      >
      <span class="plaque-plate">
        <template v-if="big">
          <b>{{ ru.home.plaque }}</b>
          <span>{{ plaqueSub }}</span>
        </template>
      </span>
    </span>
    <img
      v-else-if="thumb.kind === 'art'"
      :src="artSrc"
      alt=""
    >
  </span>
</template>

<style scoped>
.thumb { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; min-height: 0; }
.thumb.shirt { padding: 5px 0; box-sizing: border-box; }
.thumb.shirt.big { padding: 10px 0; }
.thumb :deep(.shirt) { width: auto; height: 100%; max-width: 100%; }
.thumb.art > img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center; }
.thumb.has-plaque { position: relative; overflow: hidden; container-type: size; }
.plaque-scene {
  position: relative;
  flex: none;
  width: calc(max(100cqw, calc(100cqh * 1920 / 1072)) * 2.4);
  aspect-ratio: 1920 / 1072;
  transform: translateY(-6%);
}
.plaque-bg {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.plaque-cup {
  position: absolute;
  left: 50%;
  top: 35.6%;
  height: 19.4%;
  width: auto;
  transform: translateX(-50%);
  filter: drop-shadow(0 3px 5px rgb(0 0 0 / 0.45));
}
.plaque-plate {
  position: absolute;
  left: 50%;
  top: 63.4%;
  width: 6.8%;
  min-height: 6.4%;
  box-sizing: border-box;
  padding: 2px;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  border-radius: 3px;
  border: 1.5px solid #7a5012;
  background: linear-gradient(180deg, #f6d98a 0%, #d9a441 54%, #b37d22 100%);
  box-shadow: inset 0 1px 0 rgb(255 245 210 / 0.7), 0 2px 4px rgb(40 20 8 / 0.48);
  text-align: center;
}
.plaque-plate::before,
.plaque-plate::after {
  content: '';
  position: absolute;
  top: 2px;
  width: 2.5px;
  height: 2.5px;
  border-radius: 50%;
  background: #7a5012;
  box-shadow: 0 1px 0 rgb(255 240 196 / 0.55);
}
.plaque-plate::before { left: 2px; }
.plaque-plate::after { right: 2px; }
.thumb.big .plaque-plate {
  width: 7.4%;
  padding: 3px 4px;
  border-radius: 4px;
}
.thumb.big .plaque-plate::before,
.thumb.big .plaque-plate::after {
  top: 3px;
  width: 3px;
  height: 3px;
}
.thumb.big .plaque-plate::before { left: 3px; }
.thumb.big .plaque-plate::after { right: 3px; }
.plaque-plate > b,
.plaque-plate > span {
  position: relative;
  line-height: 1.08;
  color: #3a2410;
  text-shadow: 0 1px 0 rgb(255 240 196 / 0.55);
}
.plaque-plate > b {
  font-size: clamp(7.5px, 4.3cqw, 9.5px);
  font-weight: 800;
  letter-spacing: -0.2px;
}
.plaque-plate > span {
  font-size: clamp(7px, 4cqw, 8.5px);
  font-weight: 700;
  white-space: nowrap;
}
</style>
