<script setup lang="ts">
/**
 * Окно газеты на стенде кадров (068 Т7): отдельный компонент, чтобы `useNewsView` (через `useHomeInput` — сеанс) брал сеанс
 * фикстуры. В setup стенда он брал сеанс браузера до `setSession` — кадры Э6 падали на «Ой, что-то сломалось».
 */
import { computed } from 'vue';
import { useHead } from '../../app/head/useHead';
import { baseOf } from '../../app/home/scene';
import { useHomeInput } from '../../app/home/useHomeInput';
import NewsWindow from '../../components/story/NewsWindow.vue';
import { newsContextOf, standNewsUsesYardBg, type NewsContext } from '../../components/story/news';
import { useNewsView } from '../../app/story/useNewsView';
import type { FrameFixture } from '../frame/frameSession';

const p = defineProps<{ story: NonNullable<FrameFixture['story']>; route?: string | undefined }>();
const { input } = useHomeInput();
const headData = useHead(input);

const news = useNewsView(() => {
  const w = p.story.window;
  return w?.paper === undefined ? null : { n: w.paper, longName: p.story.longName, longCity: p.story.longCity, ...(w.archive === true ? { archive: true } : {}) };
});
const back = computed<'home' | 'museum'>(() => (p.story.window?.archive ? 'museum' : 'home'));
const context = computed<NewsContext>(() => p.story.window?.context ?? newsContextOf(back.value, input.value?.cur ?? 1));
const yardBg = computed(() =>
  standNewsUsesYardBg(context.value, p.route, p.story.window?.foot)
    ? `${import.meta.env.BASE_URL}${baseOf(headData.value?.view.stadium.built ?? 0)}`
    : undefined,
);
</script>

<template>
  <NewsWindow
    v-if="news"
    :view="news.view"
    :color="news.color"
    :back="back"
    :context="context"
    :yard-bg="yardBg"
    :archive="story.window?.archive === true"
    :foot="story.window?.foot === 'home' ? 'home' : 'close'"
    static-motion
  />
</template>
