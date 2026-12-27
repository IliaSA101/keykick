<script setup lang="ts">
/**
 * Полка пересмотра открытых комиксов клуба в Музее (074-Р6, Момент 14, ТЗ-5.10): показывает уже увиденные
 * сюжетные комиксы из `story.comics` (`Завязка`, `Выход из группы`, `Финал Кубка`, `Серебро Кубка`).
 * Клик открывает штатный `ComicWindow.vue` в `MuseumScreen.vue` без сброса флага показа.
 */
import { computed } from 'vue';
import { COMIC_IDS, type ComicId, type Story } from '../../engine/story';
import { ru } from '../../i18n/ru';

const props = defineProps<{ comics: Story['comics'] }>();
const emit = defineEmits<{ open: [id: ComicId] }>();

const opened = computed<ComicId[]>(() => COMIC_IDS.filter((id) => props.comics[id] !== undefined));

function titleOf(id: ComicId): string {
  if (id === 'intro') return ru.museum.comicIntro;
  return ru.story.comic.title[id];
}
</script>

<template>
  <section
    v-if="opened.length > 0"
    class="comics-shelf"
    :aria-label="ru.museum.comics"
  >
    <b>{{ ru.museum.comics }}</b>
    <div class="comics-list">
      <button
        v-for="id in opened"
        :key="id"
        type="button"
        class="kb-chip sm comic-btn"
        @click="emit('open', id)"
      >
        {{ titleOf(id) }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.comics-shelf {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  border: 2px solid #dcd3bb;
  border-radius: 5px;
  background: #f3eddd;
  box-shadow: 6px 8px 14px #0006, inset 0 0 0 1px #fff;
  color: #2b2a26;
}
.comics-shelf > b {
  flex: none;
  font-size: 12px;
  line-height: 1.1;
  white-space: nowrap;
}
.comics-list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.comic-btn:focus-visible {
  outline: 2px solid #3c8a5c;
  outline-offset: 2px;
}
</style>
