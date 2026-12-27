<script setup lang="ts">
/**
 * Окно ролика Двора (068 Т9/Т11, 074-Р6, Моменты 14 и 25): 5 серий видеохроники (`yard-{1..4,title}.mp4`, грузятся по запросу).
 * Общее для автопремьеры на Доме, титула Кубка и телевизора Музея (с переключателем кассет `1–5`).
 * Esc и Enter закрывают («пропустить»); при отказе `video.play()` (холодный F5 без жеста) показывается кнопка-фолбэк
 * «▶ Смотреть (Enter)», и Enter запускает воспроизведение. Под `staticMotion` тег `<video>` не монтируется.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { yardVideoUrl } from '../../app/art/storyArt';
import { fill } from '../../app/home/texts';
import { VIDEO_IDS, videoTitleOf, type VideoId } from '../../engine/story';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';
import { useLayerKeys } from '../panel/useLayerKeys';

const props = withDefaults(defineProps<{
  label: string;
  aria: string;
  /** Ролик кончился — окно закрывается само (автопремьера / титул Кубка); телевизор Музея ждёт кнопку. */
  autoClose?: boolean;
  /** Какую серию показать при открытии (по умолчанию — 5, титул Кубка). */
  videoId?: VideoId;
  /** Открытые серии для переключателя кассет 1–5 (Музей); пусто — одиночный показ (автопремьера / финал). */
  openIds?: readonly VideoId[];
  /** Стенд кадров: не монтировать `<video>`. */
  staticMotion?: boolean;
}>(), { videoId: '5', autoClose: false, openIds: () => [], staticMotion: false });

const emit = defineEmits<{ close: [] }>();
const activeId = ref<VideoId>(props.videoId);
watch(() => props.videoId, (id) => { activeId.value = id; });

const openSet = computed(() => new Set(props.openIds));
const hasSwitcher = computed(() => props.openIds.length > 0);
const src = computed(() => yardVideoUrl(activeId.value));
const title = computed(() => videoTitleOf(activeId.value));

const videoEl = ref<HTMLVideoElement | null>(null);
const blocked = ref(false);

function startPlayback(el: HTMLVideoElement | null): void {
  if (!el) return;
  blocked.value = false;
  const p = el.play();
  if (p !== undefined && typeof p.catch === 'function') {
    p.catch(() => { blocked.value = true; });
  }
}

function tryPlay(): void {
  if (props.staticMotion) return;
  startPlayback(videoEl.value);
}

function playManual(): void {
  startPlayback(videoEl.value);
}

function pick(id: VideoId): void {
  if (!openSet.value.has(id) || activeId.value === id) return;
  activeId.value = id;
  void nextTick(tryPlay);
}

onMounted(tryPlay);

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    emit('close');
    return;
  }
  if (e.key === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault();
    e.stopPropagation();
    if (blocked.value) playManual();
    else emit('close');
  }
}
useLayerKeys(onKey);
</script>

<template>
  <div
    class="mv"
    role="dialog"
    aria-modal="true"
    :aria-label="aria"
  >
    <p
      v-if="title"
      class="mv-title"
    >
      {{ title }}
    </p>
    <div
      v-if="hasSwitcher"
      class="mv-tapes"
      role="group"
      :aria-label="aria"
    >
      <button
        v-for="id in VIDEO_IDS"
        :key="id"
        type="button"
        class="mv-tape"
        :class="{ on: activeId === id, lock: !openSet.has(id) }"
        :disabled="!openSet.has(id)"
        :aria-label="fill(ru.museum.videoSeries, { n: id })"
        :title="openSet.has(id) ? videoTitleOf(id) : undefined"
        @click="pick(id)"
      >
        {{ id }}
      </button>
    </div>
    <div class="mv-box">
      <video
        v-if="!staticMotion"
        ref="videoEl"
        :key="activeId"
        :src="src"
        controls
        autoplay
        playsinline
        @play="blocked = false"
        @ended="props.autoClose && emit('close')"
      />
      <KeyButton
        v-if="blocked && !staticMotion"
        class="mv-play"
        primary
        md
        @click="playManual"
      >
        {{ ru.museum.videoPlay }}
      </KeyButton>
    </div>
    <KeyButton
      md
      @click="emit('close')"
    >
      {{ label }}
    </KeyButton>
  </div>
</template>

<style scoped>
.mv {
  position: absolute;
  inset: 41px 0 0;
  z-index: 11;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 12px 24px;
  background: #000d;
}
.mv-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: #fff;
  text-align: center;
}
.mv-tapes {
  display: flex;
  gap: 8px;
}
.mv-tape {
  min-width: 36px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid #ffffff44;
  border-radius: 8px;
  background: #1b1d44;
  color: #fff;
  font: 700 13px / 1 var(--font);
  cursor: pointer;
}
.mv-tape:hover:not(:disabled) {
  background: #2b2e64;
}
.mv-tape.on {
  border-color: #6ce39a;
  background: #235c3b;
}
.mv-tape.lock {
  opacity: 0.35;
  cursor: default;
}
.mv-box {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  max-width: 80%;
  max-height: 70%;
}
video {
  max-width: 100%;
  max-height: 100%;
  border-radius: 6px;
  background: #000;
}
.mv-play {
  position: absolute;
  z-index: 2;
}
</style>
