<script setup lang="ts">
/**
 * Команда на поле Дома — живые игроки (071 Т9, 1.10, Г.39): над каждым игроком и контуром следующей группы — прозрачная кнопка в группе
 * «Команда». Наведение и Tab — подпись (пришедший: позиция и клавиша; контур: «придёт с буквами …», урок), щелчок и Enter — карточки игроков
 * в Раздевалке (страница «Игроки»). Кнопки идут после шапки и ярлыков зданий (монтируются в `HomeScreen` после `HomeHouses`) в порядке клавиатуры Ф Ы В А | О Л Д Ж. Кто на поле — `placedOf`, подписи — `mateTag`;
 * компонент ничего не считает. Подпись не анимируется («меньше движения» — нечему отключаться), у края окна прижата `placeX`.
 */
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { mateTag, placedOf } from '../../app/home/team';
import { placeX } from '../../engine/home';
import { ru } from '../../i18n/ru';
import PlaceTag from '../league/PlaceTag.vue';
import { K, sxOf, syOf } from './geometry';

const props = defineProps<{ cur: number; width: number }>();
const router = useRouter();

const mates = computed(() => placedOf(props.cur).map((p) => ({ p, tag: mateTag(p) })));
/** Номер игрока, на котором мышь или фокус; подпись одна. */
const who = ref<number | null>(null);
const shown = computed(() => mates.value.find((m) => m.p.n === who.value) ?? null);

/** Высота подписи по числу строк (замер ярлыка: поля 9, имя 18, строка 14,4) и зазор над головой игрока. */
const tagTop = (top: number, rows: number): number => syOf(top) - (9 + 18 + 14.4 * rows) - 6;
const centre = (p: { x: number; w: number }): number => sxOf(props.width, p.x + p.w / 2);
const open = (): void => void router.push({ path: '/locker', query: { view: 'players' } });
</script>

<template>
  <div
    class="team"
    role="group"
    :aria-label="ru.cup.screen.colTeam"
  >
    <button
      v-for="{ p, tag } in mates"
      :key="p.n"
      type="button"
      class="mate"
      :class="{ soon: p.soon }"
      :aria-label="`${tag.name}, ${tag.rows.join(', ')}`"
      :style="{ left: `${centre(p) - Math.max(p.w * K, 28) / 2}px`, top: `${syOf(p.y)}px`, width: `${Math.max(p.w * K, 28)}px`, height: `${p.h * K}px` }"
      @mouseenter="who = p.n"
      @mouseleave="who = null"
      @focus="who = p.n"
      @blur="who = null"
      @click="open"
    />
    <PlaceTag
      v-if="shown"
      class="tip"
      :x="placeX(centre(shown.p), width, { name: shown.tag.name, rows: shown.tag.rows })"
      :y="tagTop(shown.p.y, shown.tag.rows.length)"
      :name="shown.tag.name"
      :rows="shown.tag.rows"
    />
  </div>
</template>

<style scoped>
.team {
  position: absolute;
  inset: 0;
  pointer-events: none; /* кнопки — только по игрокам, остальное поле не перекрыто (призрак ступени под ним ловит наведение) */
}
.mate {
  position: absolute;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
}
.mate:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}
.tip {
  z-index: 4;
  pointer-events: none;
}
</style>
