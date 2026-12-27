<script lang="ts">
import { newsKey, type NewsContext } from './news';

/** Фаза анимации открытия газеты М16 (076-Р2): 3D-разворот во Дворе (1,45 с), отклик 0,4 с в Музее/Стенгазете или плоский лист. */
export type NewsMotionPhase = 'fold3d' | 'quick' | 'flat';

/** Начальная фаза М16 по контексту, режиму стенда и «меньше движения». */
export function newsInitialPhase(o: { context: NewsContext; staticMotion?: boolean | undefined; reduced?: boolean | undefined }): NewsMotionPhase {
  if (o.staticMotion === true || o.reduced === true) return 'flat';
  return o.context === 'yard' ? 'fold3d' : 'quick';
}

/** Исход нажатия клавиши в окне газеты: Enter в ходе 3D-разворота (после ENTER_DELAY) доводит лист до плоского, следующий Enter закрывает. */
export function newsKeyOutcome(
  press: { key: string; repeat: boolean; openedAt: number; now: number },
  unfolding3d: boolean,
): 'ignore' | 'finish' | 'close' {
  if (newsKey(press) === null) return 'ignore';
  if (press.key === 'Enter' && unfolding3d) return 'finish';
  return 'close';
}

function isReducedMotion(): boolean {
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true) return true;
  const root = globalThis.document?.documentElement;
  if (root && typeof globalThis.getComputedStyle === 'function') {
    if (globalThis.getComputedStyle(root).getPropertyValue('--motion-k').trim() === '0') return true;
  }
  return false;
}
</script>

<script setup lang="ts">
/**
 * Окно выпуска газеты (068 Т7, Э6.01–Э6.11): стенд под строкой меню, на нём лист (`NewsSheet`), кнопка закрытия — на полочке под листом.
 * Enter и Esc закрывают окно (`close`); `foot="home"` — выпуск вместо полосы в итоге дня (Э6.12): рядом с «В Дом · Enter» кнопка «Ещё матч» (`more`; подпись можно заменить `moreLabel` — «На карту» у Кубка); Enter — не раньше паузы после открытия (двойной Enter прошлого окна не пролетает). `back` — куда ведёт
 * закрытие: на подписи «Дом · Esc» или «Музей · Esc»; `archive` — выпуск из архива Музея: внизу листа строка про архив вместо «Дальше».
 * Показывает хозяин (Дом — по очереди входа, Музей — по полке, стенд кадров — из фикстуры); сам ничего не читает и не пишет.
 */
import { computed, onMounted, ref, watch } from 'vue';
import { storyArtUrl } from '../../app/art/storyArt';
import { playSynth } from '../../app/sound/play';
import type { PaperView } from '../../app/story/paperView';
import { ru } from '../../i18n/ru';
import { useStageWidth } from '../home/useStageWidth';
import { isNarrowStage } from '../shell/stageScale';
import KeyButton from '../kit/KeyButton.vue';
import NewsSheet from './NewsSheet.vue';
import { useLayerKeys } from '../panel/useLayerKeys';
import { newsFoot, newsPinsShown, newsStandArt } from './news';

const props = defineProps<{
  view: PaperView;
  back: 'home' | 'museum';
  context: NewsContext;
  color: string;
  archive?: boolean;
  foot?: 'close' | 'home';
  moreLabel?: string;
  /** Приглушённая основа Двора `baseOf(built)` для контекста `'yard'` на экране итога матча (вместо табло итога). */
  yardBg?: string | undefined;
  /** Стенд кадров: без разворота М16 и звука. */
  staticMotion?: boolean;
}>();
const emit = defineEmits<{ close: []; more: [] }>();
/** Разворот газеты М16 (076-Р2): во Дворе — 3D-разворот 1,45 с, в Музее/на Стенгазете — отклик 0,4 с + шелест `sfx-paper`; отключён только на стенде кадров. */
const unfold = computed(() => props.staticMotion !== true);
const phase = ref<NewsMotionPhase>(newsInitialPhase({ context: props.context, staticMotion: props.staticMotion, reduced: isReducedMotion() }));
const unfolding3d = computed(() => phase.value === 'fold3d');
const quickUnfold = computed(() => phase.value === 'quick');
const finishUnfold = (): void => {
  if (phase.value === 'fold3d') phase.value = 'flat';
};
watch(
  () => [props.context, props.staticMotion] as const,
  ([context, staticMotion]) => {
    if (staticMotion === true || context !== 'yard' || isReducedMotion()) finishUnfold();
  },
);
onMounted(() => {
  if (phase.value === 'fold3d' && isReducedMotion()) phase.value = 'flat';
  if (unfold.value) playSynth('window');
});

const width = useStageWidth();
const wide = computed(() => !isNarrowStage(width.value));
const sheet = computed<PaperView>(() => (props.archive === true ? { ...props.view, next: ru.story.paper.next.archive } : props.view));
const standStyle = computed(() => {
  const key = newsStandArt(props.context);
  return key === null ? undefined : { '--u-stand': `url(${storyArtUrl(key)})` };
});
const paperBackStyle = computed(() => ({ '--u-paper': `url(${storyArtUrl('storyPaperSheet1920')})` }));
const pinsShown = computed(() => newsPinsShown(props.context, sheet.value.deco));
const btns = computed(() => {
  const f = newsFoot(props.foot ?? 'close', props.back);
  return f.more !== null && props.moreLabel !== undefined ? { ...f, more: props.moreLabel } : f;
});
const openedAt = globalThis.performance.now();

function onKey(e: KeyboardEvent): void {
  const outcome = newsKeyOutcome({ key: e.key, repeat: e.repeat, openedAt, now: e.timeStamp }, unfolding3d.value);
  if (outcome === 'ignore') {
    if (e.key === 'Enter') e.preventDefault(); // слишком рано или удержание: и кнопка Enter не получает
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  if (outcome === 'finish') {
    finishUnfold();
    return;
  }
  emit('close');
}
useLayerKeys(onKey);
</script>

<template>
  <div
    class="nw"
    :class="[wide ? 'wide' : 'narrow', `ctx-${context}`]"
    role="dialog"
    aria-modal="true"
    :aria-label="view.head"
  >
    <div
      v-if="context === 'yard' && yardBg"
      class="nw-yard-bg"
      :style="{ '--u-yard': `url(${yardBg})` }"
    />
    <div
      class="nw-stand"
      :style="standStyle"
    >
      <div
        v-if="unfolding3d"
        class="nw-book"
        @animationend.self="finishUnfold"
      >
        <div class="nw-book-top">
          <NewsSheet
            :view="sheet"
            :wide="wide"
            :color="color"
            :pins="pinsShown"
          />
          <i
            class="nw-book-top-shade"
            aria-hidden="true"
          />
        </div>
        <div class="nw-book-flap">
          <div
            class="nw-book-front"
            aria-hidden="true"
          >
            <NewsSheet
              :view="sheet"
              :wide="wide"
              :color="color"
              :pins="pinsShown"
              aria-hidden="true"
            />
            <i
              class="nw-book-front-shade"
              aria-hidden="true"
            />
          </div>
          <div
            class="nw-book-back"
            :style="paperBackStyle"
            aria-hidden="true"
          >
            <i class="nw-book-back-tex" />
            <i class="nw-book-back-shade" />
            <div class="nw-book-back-ghost">
              <span /><span /><span />
            </div>
          </div>
        </div>
        <i
          class="nw-book-crease"
          aria-hidden="true"
        />
      </div>
      <NewsSheet
        v-else
        :class="{ 'nw-unfold': quickUnfold }"
        :view="sheet"
        :wide="wide"
        :color="color"
        :pins="pinsShown"
      />
    </div>
    <div class="nw-shelf">
      <KeyButton
        v-if="btns.more !== null"
        md
        @click="emit('more')"
      >
        {{ btns.more }}
      </KeyButton>
      <KeyButton
        md
        :primary="btns.sub !== null"
        v-bind="btns.sub === null ? {} : { sub: btns.sub }"
        @click="emit('close')"
      >
        {{ btns.main }}
      </KeyButton>
    </div>
  </div>
</template>
