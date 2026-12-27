<script setup lang="ts">
/**
 * 3D-медаль ступени учебных игр (`d-games-r1`, 072 Т39 Момент 6): без цифр 1/2/3.
 * По умолчанию — круглый 3D-диск с мячом (`size × size`), для `tier 0` — пустой диск `medal-empty`;
 * при `full` — медаль целиком с зелёно-белой лентой (`size` — высота), как `MedalMark full`.
 */
import { computed } from 'vue';
import { artUrl, type ArtKey } from '../../art/assets';
import { ru } from '../../i18n/ru';

const props = defineProps<{ tier: 0 | 1 | 2 | 3; size?: number; full?: boolean }>();
const KEYS: Record<0 | 1 | 2 | 3, ArtKey> = {
  0: 'learnMedalEmpty',
  1: 'learnMedalBronze',
  2: 'learnMedalSilver',
  3: 'learnMedalGold',
};
/** Соотношение сторон 156×256 у медалей с лентой: нижний круглый диск занимает 156×156. */
const ASPECT = 156 / 256;
const INV = 256 / 156;
const s = computed(() => props.size ?? 26);
const showFull = computed(() => props.full === true && props.tier > 0);
const label = computed(() => (props.tier > 0 ? ru.school.medal[props.tier] : ru.learn.brk.noTier));
const boxStyle = computed(() => (showFull.value
  ? { width: `${Math.round(s.value * ASPECT)}px`, height: `${s.value}px` }
  : { width: `${s.value}px`, height: `${s.value}px` }));
const imgStyle = computed(() => {
  if (props.tier === 0 || showFull.value) return { width: '100%', height: '100%', top: '0' };
  return { width: `${s.value}px`, height: `${(s.value * INV).toFixed(2)}px`, top: `${(-s.value * (INV - 1)).toFixed(2)}px` };
});
</script>

<template>
  <span
    role="img"
    :aria-label="label"
    class="medal"
    :class="{ disc: !showFull }"
    :style="boxStyle"
  >
    <img
      :src="artUrl(KEYS[tier])"
      alt=""
      :style="imgStyle"
    >
  </span>
</template>

<style scoped>
.medal { position: relative; display: inline-block; flex: none; overflow: hidden; vertical-align: middle; }
.medal.disc { border-radius: 50%; }
.medal img { position: absolute; left: 0; display: block; pointer-events: none; }
</style>
