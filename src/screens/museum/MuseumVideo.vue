<script setup lang="ts">
/**
 * Видеохроника Двора на телевизоре Музея (068 Т11, 074-Р6, Моменты 14 и 25): открывается с `videos > 0`,
 * переключатель кассет `1–5` в общем окне `components/story/TitleVideo.vue`; кнопка закрытия — «Музей · Esc».
 */
import { computed } from 'vue';
import { fill } from '../../app/home/texts';
import TitleVideo from '../../components/story/TitleVideo.vue';
import type { VideoId } from '../../engine/story';
import { ru } from '../../i18n/ru';

const props = defineProps<{ openIds: readonly VideoId[]; staticMotion?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const label = fill(ru.story.close, { to: ru.story.museum });
const initial = computed<VideoId>(() => props.openIds.at(-1) ?? '5');
</script>

<template>
  <TitleVideo
    :label="label"
    :aria="ru.museum.videoTitle"
    :video-id="initial"
    :open-ids="openIds"
    :static-motion="staticMotion"
    @close="emit('close')"
  />
</template>
