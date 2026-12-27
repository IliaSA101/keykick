<script setup lang="ts">
/**
 * Превью награды на экране «Награды Двора» `#/awards` (073 Т5, Моменты 4, 5 ч. 3, 6):
 * форма клуба (спереди или со спины с фамилией/номером и знаками вех) либо арт-превью (`520×274` в плитке 3×3,
 * квадрат `520×520` в инспекторе `1:1`). Карточки трибун болельщиков перекрашиваются в цвета клуба через `sceneThumbSprite` (без газона и сетки-рабицы).
 */
import { computed } from 'vue';
import { lookOf } from '../../app/album/locker';
import type { Thumb } from '../../app/head/rewards';
import { artUrl } from '../../art/assets';
import ShirtView from '../../components/club/ShirtView.vue';
import { useDecorSprite } from '../../components/home/crowdTint';
import { milestoneDeco } from '../../engine/album/locker';
import type { ClubKit } from '../../engine/club/section';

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
    :class="[thumb.kind, { big }]"
  >
    <ShirtView
      v-if="thumb.kind === 'shirt' && look"
      :kit="look.kit"
      :back="shirtBack"
      :deco="deco"
      crop
    />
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
.thumb.art img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center; }
</style>
