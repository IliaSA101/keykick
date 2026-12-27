<script lang="ts">
import type { ComicId, Story } from '../../engine/story';
import { ru } from '../../i18n/ru';

export interface ComicShelfItem {
  key: string;
  id: ComicId | null;
  label: string;
  open: boolean;
}

export interface ComicsShelf {
  have: number;
  of: 3;
  items: ComicShelfItem[];
}

function comicTitleOf(id: ComicId): string {
  if (id === 'intro') return ru.museum.comicIntro;
  return ru.story.comic.title[id];
}

/**
 * Полка комиксов по 3 сюжетным вехам (`intro`, `group`, `final || silver`, 077-Р3, Момент 10):
 * счётчик строго `0..3 из 3` (даже если открыты и серебро, и золото), закрытые вехи — силуэты.
 */
export function comicsShelfOf(comics: Story['comics']): ComicsShelf {
  const hasIntro = comics.intro !== undefined;
  const hasGroup = comics.group !== undefined;
  const hasFinal = comics.final !== undefined;
  const hasSilver = comics.silver !== undefined;
  const items: ComicShelfItem[] = [
    { key: 'intro', id: hasIntro ? 'intro' : null, label: comicTitleOf('intro'), open: hasIntro },
    { key: 'group', id: hasGroup ? 'group' : null, label: comicTitleOf('group'), open: hasGroup },
  ];
  if (hasSilver && hasFinal) {
    items.push(
      { key: 'silver', id: 'silver', label: comicTitleOf('silver'), open: true },
      { key: 'final', id: 'final', label: comicTitleOf('final'), open: true },
    );
  } else if (hasFinal) {
    items.push({ key: 'final', id: 'final', label: comicTitleOf('final'), open: true });
  } else if (hasSilver) {
    items.push({ key: 'silver', id: 'silver', label: comicTitleOf('silver'), open: true });
  } else {
    items.push({ key: 'final-lock', id: null, label: comicTitleOf('final'), open: false });
  }
  const have = Number(hasIntro) + Number(hasGroup) + Number(hasFinal || hasSilver);
  return { have, of: 3, items };
}
</script>

<script setup lang="ts">
/**
 * Полка пересмотра открытых комиксов клуба в Музее (074-Р6, Момент 14; 077-Р3, Момент 10, ТЗ-5.10): показывает счётчик `Комиксы · N из 3`,
 * открытые сюжетные комиксы из `story.comics` и именные вехи-силуэты закрытых.
 * Клик открывает штатный `ComicWindow.vue` в `MuseumScreen.vue` без сброса флага показа.
 */
import { computed } from 'vue';
import { fill } from '../../app/home/texts';

const props = defineProps<{ comics: Story['comics'] }>();
const emit = defineEmits<{ open: [id: ComicId] }>();

const shelf = computed(() => comicsShelfOf(props.comics));
const heading = computed(() => fill(ru.museum.comicsCount, { n: String(shelf.value.have), of: String(shelf.value.of) }));
</script>

<template>
  <section
    class="comics-shelf"
    :aria-label="ru.museum.comics"
  >
    <b>{{ heading }}</b>
    <div class="comics-list">
      <template
        v-for="item in shelf.items"
        :key="item.key"
      >
        <button
          v-if="item.open && item.id !== null"
          type="button"
          class="kb-chip sm comic-btn"
          @click="emit('open', item.id)"
        >
          {{ item.label }}
        </button>
        <span
          v-else
          class="comic-lock"
        >{{ item.label }}</span>
      </template>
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
  align-items: center;
  gap: 5px;
}
.comic-btn:focus-visible {
  outline: 2px solid #3c8a5c;
  outline-offset: 2px;
}
.comic-lock {
  padding: 2px 7px;
  border-radius: 999px;
  border: 1.5px dashed #b4ab92;
  background: #ebe5d2;
  color: #6b6350;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
  white-space: nowrap;
  cursor: default;
}
</style>
