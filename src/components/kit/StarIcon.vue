<script setup lang="ts">
/**
 * Единая 3D-звезда игры (`art/icons/star-{full,new,empty}.webp`, Момент 15, Ц4.0c).
 * Визуально показывает объёмную иконку, а для чтения текста страницы и e2e держит скрытый символ ★ / ☆.
 */
import { computed } from 'vue';
import { artUrl, type ArtKey } from '../../art/assets';

const props = withDefaults(defineProps<{ kind?: 'full' | 'new' | 'empty'; size?: number; mark?: boolean }>(), {
  kind: 'full',
  size: 20,
  mark: true,
});

const KEY: Record<'full' | 'new' | 'empty', ArtKey> = {
  full: 'iconStarFull',
  new: 'iconStarNew',
  empty: 'iconStarEmpty',
};

const src = computed(() => artUrl(KEY[props.kind]));
</script>

<template>
  <span class="star-wrap">
    <img
      class="star-ic"
      :src="src"
      :width="size"
      :height="size"
      alt=""
      aria-hidden="true"
    >
    <span
      v-if="mark"
      class="sr-star"
    >{{ kind === 'empty' ? '☆' : '★' }}</span>
  </span>
</template>

<style scoped>
.star-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  vertical-align: -0.18em;
}
.star-ic {
  display: block;
  object-fit: contain;
}
.sr-star {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
</style>
