<script setup lang="ts">
/**
 * Общие облака тумана Двора для Карты (`MapBoard`) и уровня 1 «Двор» Пути клуба (`PathLevelLayer`) (072 Т41, Момент 9):
 * рисует пары облаков над закрытыми дворами и (при `gateFog`) у ворот Района в координатах `map-yard.json`.
 * Интерактивные знаки `?` и пунктирная дорожка остаются на Карте; на Пути клуба компонент работает в обзорном режиме.
 */
import { computed } from 'vue';
import cfg from '../../content/map-yard.json';
import { cloudVariant, type YardCloudStage } from '../../engine/map';
import { gateOf, pointOf } from '../home/yardGeometry';

const props = withDefaults(defineProps<{
  width: number;
  stages: readonly YardCloudStage[];
  /** Показывать пару облаков у ворот Района (когда Двор не пройден и Район ещё закрыт). */
  gateFog?: boolean;
}>(), { gateFog: false });

const base = import.meta.env.BASE_URL;
const cloudSrc = (index: number, pair: 0 | 1): string => `${base}art/map/cloud-${cloudVariant(index, pair)}.webp`;

const items = computed(() => {
  const byStage = new Map(cfg.yards.map((y) => [y.stage, y]));
  return props.stages.flatMap((s) => {
    const y = byStage.get(s.stage);
    if (!y) return [];
    return [{ stage: s.stage, c: pointOf(props.width, y.pic), part: Boolean(s.part), clear: Boolean(s.clear) }];
  });
});

const gate = computed(() => gateOf(props.width));
</script>

<template>
  <template
    v-for="f in items"
    :key="`fog${f.stage}`"
  >
    <img
      v-for="j in 2"
      :key="j"
      class="cloud"
      :class="{ part: f.part, 'clear-l': f.clear && j === 1, 'clear-r': f.clear && j === 2 }"
      :src="cloudSrc(f.stage - 1, j === 1 ? 0 : 1)"
      :style="{ left: `${f.c[0] + (j - 1 ? 34 : -40) + (f.part ? (j - 1 ? 70 : -70) : 0)}px`, top: `${f.c[1] + (j - 1 ? 12 : -16)}px`, width: `${150 - (j - 1) * 30}px` }"
      alt=""
    >
  </template>
  <template v-if="gateFog">
    <img
      v-for="j in 2"
      :key="`g${j}`"
      class="cloud"
      :src="cloudSrc(3, j === 1 ? 0 : 1)"
      :style="{ left: `${gate[0] + 40 + (j - 1 ? 34 : -40)}px`, top: `${gate[1] - 10 + (j - 1 ? 12 : -16)}px`, width: `${190 - (j - 1) * 30}px` }"
      alt=""
    >
  </template>
</template>

<style scoped>
.cloud {
  position: absolute;
  transform: translate(-50%, -50%); /* left/top — центр облака, как `.ycloud` макета */
  /* туман — самое яркое пятно Карты; приглушён ниже ярлыков (макет Р38): прозрачность, яркость и тень — из `.ycloud` */
  opacity: 0.9;
  filter: brightness(0.68) saturate(0.85) drop-shadow(0 6px 10px rgb(10 9 32 / 0.45));
  pointer-events: none;
}
@media (prefers-reduced-motion: no-preference) {
  .cloud.clear-l { animation: fog-part-l 460ms var(--motion-ease-out, cubic-bezier(0.2, 0.8, 0.2, 1)) forwards; }
  .cloud.clear-r { animation: fog-part-r 460ms var(--motion-ease-out, cubic-bezier(0.2, 0.8, 0.2, 1)) forwards; }
}
@keyframes fog-part-l { to { transform: translate(calc(-50% - 76px * var(--motion-k, 1)), -50%); opacity: 0; } }
@keyframes fog-part-r { to { transform: translate(calc(-50% + 76px * var(--motion-k, 1)), -50%); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .cloud.clear-l, .cloud.clear-r { animation: none; opacity: 0; }
}
</style>
