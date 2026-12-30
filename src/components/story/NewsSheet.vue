<script setup lang="ts">
/**
 * Лист газеты клуба на стенде (068 Т7, 050-Р46/Р48, вариант В2): шапка, заголовок, «фото», две заметки, рубрика «Знаток Двора», «Дальше».
 * Всё содержимое — готовый вид выпуска (`paperView`), здесь только вёрстка; украшения выпуска 8 — по `view.deco`. Лист кладётся на стенд
 * окном `NewsWindow` (стенд и полочка кнопок — там). Размеры — `news.css`, украшения — `news-decor.css`.
 */
import { computed } from 'vue';
import { storyArtUrl, type StoryArtKey } from '../../app/art/storyArt';
import { fill } from '../../app/home/texts';
import type { PaperView } from '../../app/story/paperView';
import { ru } from '../../i18n/ru';
import { headWithoutClub, isLongClub, nbText, photoUrl } from './news';
import './news.css';
import './news-decor.css';

const props = withDefaults(defineProps<{ view: PaperView; wide: boolean; color: string; pins?: boolean }>(), { pins: true });
const t = ru.story.paper;
const art = (k: StoryArtKey): string => storyArtUrl(k);
const long = computed(() => isLongClub(props.view.club));
/** Длинное или двухстрочное имя клуба (> 12 знаков): шапка может перенестись на 2 строки, уплотняем вертикальный ритм (078 М1). */
const dense = computed(() => long.value || props.view.club.length > 12);
const head = computed(() => nbText(long.value ? headWithoutClub(props.view.head, props.view.club) : props.view.head));
const vars = computed(() => {
  const u = (k: StoryArtKey): string => `url(${storyArtUrl(k)})`;
  return { '--c1': props.color, '--u-paper': u('storyPaperSheet1920'), '--u-ink6': u('storyPaperInk6'), '--u-ink7': u('storyPaperInk7'), '--u-ink9': u('storyPaperInk9'), '--u-ink11': u('storyPaperInk11'), '--u-print': u('storyPaperStationery10') };
});
const icons = [art('storyPaperInk3'), art('storyPaperInk2')];
const photo = computed(() => (props.view.pic === 'title' ? '' : photoUrl(props.view.pic, props.wide)));
</script>

<template>
  <article
    class="nw-sheet"
    :class="[{ wide, narrow: !wide, long, dense }, view.deco ? `deco-${view.deco}` : '']"
    :style="vars"
  >
    <img
      v-if="view.deco === 'champ'"
      class="nw-stat nw-rosette"
      :src="art('storyPaperStationery9')"
      alt=""
    >
    <template v-else-if="pins">
      <img
        class="nw-stat nw-pin l"
        :src="art('storyPaperStationery1')"
        alt=""
      >
      <img
        class="nw-stat nw-pin r"
        :src="art('storyPaperStationery1')"
        alt=""
      >
    </template>
    <div class="nw-mast">
      <img
        class="nw-ink nw-crest"
        :src="art('storyPaperInk8')"
        alt=""
      >
      <b class="nw-no">{{ fill(t.no, { n: view.n }) }}</b>
      <h2 v-if="long">
        <span class="nw-kick">{{ t.kick }}</span><span class="nw-club">{{ view.club }}</span>
      </h2>
      <h2 v-else>
        {{ fill(t.mast, { club: view.club }) }}
      </h2>
      <p>{{ fill(t.meta, { city: view.city, day: view.day }) }}</p>
    </div>
    <h3 class="nw-head">
      {{ head }}
    </h3>
    <div class="nw-body">
      <section class="nw-p">
        <figure class="nw-pp">
          <div
            v-if="view.pic === 'title'"
            class="nw-print"
          >
            <div class="nw-ph">
              <img
                :src="art('cupTitleKey')"
                alt=""
              >
            </div>
            <img
              class="nw-stat nw-tape a"
              :src="art('storyPaperStationery4')"
              alt=""
            >
            <img
              class="nw-stat nw-tape b"
              :src="art('storyPaperStationery4')"
              alt=""
            >
            <img
              class="nw-patch"
              :src="art('cupPatch')"
              alt=""
            >
            <img
              class="nw-stat nw-patch-pin"
              :src="art('storyPaperStationery1')"
              alt=""
            >
          </div>
          <div
            v-else
            class="nw-ph"
          >
            <img
              :src="photo"
              alt=""
            >
          </div>
          <figcaption>{{ view.caption }}</figcaption>
        </figure>
      </section>
      <section class="nw-n">
        <template
          v-for="([h, b], i) in view.notes"
          :key="i"
        >
          <h4>
            <img
              class="nw-ink nw-ico"
              :src="icons[i]"
              alt=""
            >{{ nbText(h) }}
          </h4>
          <p>{{ nbText(b) }}</p>
        </template>
      </section>
      <section class="nw-r">
        <aside
          class="nw-rub"
          :class="{ big: view.rubric.big !== '' }"
        >
          <h4>
            <img
              class="nw-ink nw-ico"
              :src="art('storyPaperInk4')"
              alt=""
            >{{ view.rubric.title }}
          </h4>
          <p
            v-if="view.rubric.big"
            class="nw-rub-t"
          >
            {{ view.rubric.big }}
          </p>
          <p>{{ nbText(view.rubric.text) }}</p>
        </aside>
      </section>
    </div>
    <footer class="nw-foot">
      <span>{{ nbText(view.next) }}</span>
    </footer>
  </article>
</template>

<style scoped>
/* 078 М1: защита от наезда 2-й заметки на штамп «Знаток Двора» при длинном/двухстрочном названии клуба (1920 и 1024).
   Специфичность article.nw-sheet.{wide,narrow}:is(.long, .dense) + [data-v] строго перебивает news.css (0,5,1). */
.nw-n { min-height: 0; }

article.nw-sheet.wide:is(.long, .dense) > .nw-mast { margin-top: 12px; padding: 4px 96px 4px; }
article.nw-sheet.wide.dense:not(.long) > .nw-mast { padding: 5px 118px 4px; }
article.nw-sheet.wide.dense:not(.long) > .nw-mast h2 { font-size: 27px; line-height: 1.06; }
article.nw-sheet.wide.long .nw-club { font-size: 22px; line-height: 1.08; }
article.nw-sheet.wide:is(.long, .dense) > .nw-mast p { margin-top: 2px; font-size: 12px; }
article.nw-sheet.wide:is(.long, .dense):not(.deco-champ) .nw-crest { top: 7px; height: 50px; }
article.nw-sheet.wide:is(.long, .dense) .nw-no { top: 7px; width: 66px; height: 50px; font-size: 16px; }
article.nw-sheet.wide:is(.long, .dense) > .nw-head { margin-top: 7px; font-size: 21px; line-height: 1.06; }
article.nw-sheet.wide:is(.long, .dense) > .nw-body { margin-top: 5px; padding: 6px 0 4px; }
article.nw-sheet.wide:is(.long, .dense) .nw-body .nw-n { min-height: 0; }
article.nw-sheet.wide:is(.long, .dense) .nw-body .nw-n h4 { margin: 0 0 2px; font-size: 14.5px; line-height: 1.12; }
article.nw-sheet.wide:is(.long, .dense) .nw-body .nw-n p { margin: 0 0 4px; font-size: 12.5px; line-height: 1.22; }
article.nw-sheet.wide:is(.long, .dense) .nw-body .nw-n p:last-child { margin-bottom: 0; }
article.nw-sheet.wide:is(.long, .dense) .nw-body .nw-r { padding: 2px 0 12px 22px; }
article.nw-sheet.wide:is(.long, .dense) .nw-body .nw-rub { padding: 5px 0 6px; }
article.nw-sheet.wide:is(.long, .dense) .nw-body .nw-rub h4 { margin-bottom: 4px; padding-bottom: 3px; font-size: 13px; }
article.nw-sheet.wide:is(.long, .dense) .nw-body .nw-rub p { font-size: 13px; line-height: 1.22; }
article.nw-sheet.wide:is(.long, .dense) .nw-body .nw-rub.big .nw-rub-t { margin-bottom: 2px; font-size: 15.5px; line-height: 1.12; }
article.nw-sheet.wide:is(.long, .dense) > .nw-foot { padding: 4px 0 10px; font-size: 14px; }

article.nw-sheet.narrow:is(.long, .dense) > .nw-mast { margin-top: 10px; padding: 3px 90px 3px; }
article.nw-sheet.narrow.dense:not(.long) > .nw-mast { padding: 4px 108px 3px; }
article.nw-sheet.narrow.dense:not(.long) > .nw-mast h2 { font-size: 22px; line-height: 1.06; }
article.nw-sheet.narrow.long .nw-club { font-size: 19px; line-height: 1.08; }
article.nw-sheet.narrow:is(.long, .dense) > .nw-mast p { margin-top: 1px; font-size: 12px; }
article.nw-sheet.narrow:is(.long, .dense):not(.deco-champ) .nw-crest { top: 6px; height: 46px; }
article.nw-sheet.narrow:is(.long, .dense) .nw-no { top: 6px; width: 62px; height: 46px; font-size: 15px; }
article.nw-sheet.narrow:is(.long, .dense) > .nw-head { margin-top: 5px; font-size: 18.5px; line-height: 1.06; }
article.nw-sheet.narrow:is(.long, .dense) > .nw-body { margin-top: 4px; padding: 5px 0 4px; }
article.nw-sheet.narrow:is(.long, .dense) .nw-body .nw-n { min-height: 0; }
article.nw-sheet.narrow:is(.long, .dense) .nw-body .nw-n h4 { margin: 0 0 2px; font-size: 13.5px; line-height: 1.12; }
article.nw-sheet.narrow:is(.long, .dense) .nw-body .nw-n p { margin: 0 0 3px; font-size: 12px; line-height: 1.2; }
article.nw-sheet.narrow:is(.long, .dense) .nw-body .nw-n p:last-child { margin-bottom: 0; }
article.nw-sheet.narrow:is(.long, .dense) .nw-body .nw-ico { flex: 0 0 24px; width: 24px; height: 18px; margin-right: 6px; }
article.nw-sheet.narrow:is(.long, .dense) .nw-body .nw-r { padding: 2px 0 10px 16px; }
article.nw-sheet.narrow:is(.long, .dense) .nw-body .nw-rub { padding: 4px 0 5px; }
article.nw-sheet.narrow:is(.long, .dense) .nw-body .nw-rub h4 { margin-bottom: 3px; padding-bottom: 2px; font-size: 12.5px; }
article.nw-sheet.narrow:is(.long, .dense) .nw-body .nw-rub p { font-size: 12px; line-height: 1.2; }
article.nw-sheet.narrow:is(.long, .dense) .nw-body .nw-rub.big .nw-rub-t { margin-bottom: 2px; font-size: 14.5px; line-height: 1.12; }
article.nw-sheet.narrow:is(.long, .dense) > .nw-foot { padding: 3px 0 8px; font-size: 13px; }
</style>
