<script setup lang="ts">
/**
 * Музей клуба (067 Т11, 068 Т11, 074 Т5; ТЗ-5.10; Э2К.26–30, .39/.40): белый павильон изнутри — стенд газет 2×4 (`MuseumPapers`), полка комиксов (`MuseumComics`), кубок на тумбе (`MuseumCup`), стенд «Стадион
 * «Коробка»» с Двором целиком, «Кубки лиг» и на скамье телевизор «Видео · N из 5». Места — по картинке сцены 1920×1072 через `geometry` Дома.
 * Выпуск с полки открывает окно архива (`NewsWindow`, Э6.11): Esc или Enter возвращают в Музей, при открытии непомеченного выпуска ставим флаг «показан» (078 М6). Телевизор и капсула открываются
 * сразу с `shelves.videos > 0` (переключатель кассет `1–5`). Esc или «Дом · Esc» — домой. Данные — разделы `story`, `cup`, `stadium` через вход Дома (`app/museum/provide.ts`).
 */
import { computed, inject, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { artUrl } from '../../art/assets';
import { useHead } from '../../app/head/useHead';
import { useHomeInput } from '../../app/home/useHomeInput';
import { cupText, fill } from '../../app/home/texts';
import { seedOf } from '../../app/home/scene';
import { albumSceneOf, cupWonOf, museumClubLookOf, museumDataOf, museumEscAction } from '../../app/museum/provide';
import { useComicView } from '../../app/story/useComicView';
import { useNewsView, useNewsViews } from '../../app/story/useNewsView';
import { K, sceneLeftOf, sxOf, syOf } from '../../components/home/geometry';
import HomeScene from '../../components/home/HomeScene.vue';
import { useStageWidth } from '../../components/home/useStageWidth';
import { stageInsetOf } from '../../components/shell/stageScale';
import ScreenHead from '../../components/league/ScreenHead.vue';
import SceneFill from '../../components/home/SceneFill.vue';
import ComicWindow from '../../components/story/ComicWindow.vue';
import NewsWindow from '../../components/story/NewsWindow.vue';
import { emptyCup, type Cup } from '../../engine/cup';
import { paperFreshMark, paperMarkOnHome } from '../../engine/home';
import { museumView, papersShelf } from '../../engine/museum';
import { emptyStory, markPaperShown, openVideos, releasedPapers, type ComicId, type Story } from '../../engine/story';
import MuseumAlbumModal from './MuseumAlbumModal.vue';
import MuseumComics from './MuseumComics.vue';
import MuseumCup from './MuseumCup.vue';
import MuseumPapers from './MuseumPapers.vue';
import MuseumStadium from './MuseumStadium.vue';
import MuseumVideo from './MuseumVideo.vue';
import { ru } from '../../i18n/ru';

const t = ru.museum;
const router = useRouter();
const noop = (): void => {};
/** Стенд кадров: покупки кадра; в игре — null. */
const stand = inject<(() => { bought?: string[] }) | null>('kk-museum-stand', null)?.() ?? null;
const { session, player, input, data } = useHomeInput();
const width = useStageWidth();
const headData = useHead(input);
const view = computed(() => headData.value?.view ?? null);
const clubLook = computed(() => museumClubLookOf(data, view.value?.stars.n ?? 0));
const seed = computed(() => seedOf(player.value?.pid));
const story = computed(() => data<Story>('story', emptyStory()));
const cup = computed(() => data<Cup>('cup', emptyCup()));
const cupWon = computed(() => cupWonOf(cup.value));
const perfect = computed(() => (view.value ? view.value.stars.of > 0 && view.value.stars.n >= view.value.stars.of : false));
const openVideoIds = computed(() => openVideos(input.value?.cur ?? 0, cupWon.value));
const museumInput = computed(() => (input.value ? (stand?.bought ? { ...input.value, bought: stand.bought } : input.value) : null));
const shelves = computed(() => museumView(museumInput.value?.bought ?? [], museumDataOf(cup.value, input.value?.cur ?? 0)));
const videoLabel = computed(() => fill(t.video, { n: String(shelves.value.videos), of: String(shelves.value.videosOf) }));
const released = computed(() => releasedPapers(story.value));
/** Свежий — последний вышедший выпуск, пока он день выхода и до урока 31 (с 31 — метка на Стенгазете Дома, 049-Р37). */
const fresh = computed(() => (input.value && paperFreshMark(input.value) ? (released.value.at(-1) ?? null) : null));
const papers = computed(() => papersShelf(released.value, fresh.value));
const minis = useNewsViews(() => released.value);
const openN = ref<number | null>(null);
/** Открытие свежего выпуска со стенда Музея (и листание `:on-select`) помечает его прочитанным (078 М6). */
watch(openN, (n) => {
  if (n === null || stand !== null || session.status.value !== 'ok') return;
  const next = markPaperShown(story.value, n);
  if (next !== story.value) void session.save({ story: next });
});
const news = useNewsView(() => (openN.value === null ? null : { n: openN.value, archive: true }));
const openComic = ref<ComicId | null>(null);
const comic = useComicView(() => openComic.value);
const videoOn = ref(false);
const albumOn = ref(false);
/** Живой снимок текущего Двора с `decorOf(kit)` и без призраков (`showSoon = false`) для витрины стены и экрана телевизора `.tvs`. */
const liveScene = computed(() => (museumInput.value && view.value ? albumSceneOf(view.value.stadium.built, museumInput.value, clubLook.value.kit, true, seed.value) : null));

const sx = (x: number): number => sxOf(width.value, x);
/** Низ балки над точкой x (px сцены): задняя перемычка — 288, косые балки по краям выше (измерено по кадру макета). */
const beamY = (x: number): number => (x < 452 ? 240 - (452 - x) * 0.26 : x > 1472 ? 288 - (x - 1472) * 0.25 : 288);
/** Доска на двух шнурах к балкам: рамка в px сцены (x0, y0, x1) → стили доски и шнуров. */
function board(x0: number, y0: number, x1: number): { box: Record<string, string>; ropes: Record<string, string>[] } {
  return {
    box: { left: `${sx(x0)}px`, top: `${syOf(y0)}px`, width: `${sx(x1) - sx(x0)}px` },
    ropes: [x0 + 14, x1 - 14].map((x) => ({ left: `${sx(x) - 1}px`, top: `${syOf(beamY(x))}px`, height: `${syOf(y0) - syOf(beamY(x))}px` })),
  };
}
const stadium = computed(() => board(1106, 316, 1522));
/** Внутренняя ширина фото-врезки витрины стадиона (доска минус поля `2×9` и рамка `2×2`). */
const stadiumYardW = computed(() => sx(1522) - sx(1106) - 22);
const paperBoard = computed(() => board(150, 316, 780));
/** Ширина миниатюры: доска минус поля 2×9, рамка 2×2 и три зазора по 4 — на четыре колонки. */
const cell = computed(() => (sx(780) - sx(150) - 18 - 4 - 12) / 4);
const cupStage = computed(() => (view.value ? cupText(view.value).state : ''));
const leagues = computed(() => board(1546, 286, 1808));
/** Телевизор: ширина 150 px сцены, ножки на верху скамьи (низ — y 792, центр x 1600); картинка 360×317, экран — тёмный прямоугольник в долях. */
const TV = { w: 360, h: 317, screen: [9.2, 14.5, 65.8, 57.1] as const };
const tv = computed(() => {
  const w = 150 * K;
  return { left: `${sx(1600) - w / 2}px`, top: `${syOf(792) - (w * TV.h) / TV.w}px`, width: `${w}px`, aspectRatio: `${TV.w} / ${TV.h}` };
});
const tvScreenSize = { w: 150 * K * (TV.screen[2] / 100), h: ((150 * K * TV.h) / TV.w) * (TV.screen[3] / 100) };
const screenBox = { left: `${TV.screen[0]}%`, top: `${TV.screen[1]}%`, width: `${TV.screen[2]}%`, height: `${TV.screen[3]}%` };
const caption = computed(() => ({ left: `${sx(1600)}px`, top: `${syOf(814)}px` }));
const comicsBox = computed(() => ({ left: `${sx(150)}px`, top: `${syOf(912)}px`, width: `${sx(780) - sx(150)}px` }));
const sceneInset = computed(() => stageInsetOf(width.value));
const sceneBox = computed(() => ({ left: `${sceneLeftOf(width.value)}px`, width: `${1920 * K}px` }));
const sceneSrc = computed(() => artUrl(cupWon.value ? 'albumMuseumGold' : 'albumMuseumIn'));

function onKey(e: KeyboardEvent): void {
  if (
    e.key === 'Escape' &&
    !e.repeat &&
    !albumOn.value &&
    museumEscAction({ paperOpen: openN.value !== null, comicOpen: openComic.value !== null, videoOpen: videoOn.value, albumOpen: albumOn.value }) === 'home'
  ) {
    void router.push('/home');
  }
}
onMounted(() => globalThis.addEventListener('keydown', onKey));
onUnmounted(() => globalThis.removeEventListener('keydown', onKey));
</script>

<template>
  <main class="museum">
    <SceneFill
      :active="sceneInset > 0"
      :src="sceneSrc"
    />
    <div
      class="stagebox"
      :class="{ 'scene-soft-edge': sceneInset > 0 }"
      :style="{ left: `${sceneInset}px`, right: `${sceneInset}px` }"
    >
      <img
        class="scene"
        :style="sceneBox"
        :src="sceneSrc"
        alt=""
      >
    </div>
    <div class="scrim" />
    <ScreenHead
      :title="ru.home.houses.museum"
      :chips="[`${ru.kit.back} · ${ru.kit.esc}`]"
      :input="input"
      sub="club"
      @chip="router.push('/home')"
    />

    <template v-if="input">
      <i
        v-for="(r, i) in paperBoard.ropes"
        :key="`p${i}`"
        class="rope"
        :style="r"
      />
      <section
        class="board papers"
        :style="paperBoard.box"
      >
        <MuseumPapers
          v-if="minis"
          :shelf="papers"
          :views="minis.views"
          :color="minis.color"
          :cell="cell"
          :note="paperMarkOnHome(input)"
          @open="openN = $event"
        />
      </section>

      <MuseumCup
        :won="cupWon"
        :stage="cupStage"
        :width="width"
        :perfect="perfect"
        :stars="view?.stars"
      />

      <i
        v-for="(r, i) in stadium.ropes"
        :key="`s${i}`"
        class="rope"
        :style="r"
      />
      <MuseumStadium
        v-if="museumInput && view && liveScene"
        class="board"
        :box="stadium.box"
        :yard-width="stadiumYardW"
        :bought="shelves.bought"
        :bought-of="shelves.boughtOf"
        :view="view"
        :input="museumInput"
        :scene="liveScene"
        :kit="clubLook.kit"
        :team-kit="clubLook.teamKit"
        :club-city="clubLook.city"
        :club-name="clubLook.name"
        @open="albumOn = true"
      />

      <i
        v-for="(r, i) in leagues.ropes"
        :key="`l${i}`"
        class="rope"
        :style="r"
      />
      <section
        class="board"
        :style="leagues.box"
      >
        <div class="bh">
          <b>{{ t.leagues }}</b>
        </div>
        <div class="lg">
          <span
            v-for="l in shelves.leagues"
            :key="l.id"
            class="lc"
            :class="{ gold: l.won }"
          >
            <img
              :src="artUrl('albumCupYardGold')"
              alt=""
            ><i>{{ ru.league.names[l.id] }}</i>
          </span>
        </div>
      </section>

      <MuseumComics
        class="comics"
        :style="comicsBox"
        :comics="story.comics"
        @open="openComic = $event"
      />

      <button
        type="button"
        :aria-label="videoLabel"
        class="tv"
        :class="{ off: shelves.videos === 0 }"
        :style="tv"
        :disabled="shelves.videos === 0"
        @click="videoOn = true"
      >
        <img
          :src="artUrl('albumTvWhite')"
          alt=""
        >
        <span
          class="tvs"
          :style="screenBox"
        >
          <HomeScene
            v-if="shelves.videos > 0 && museumInput && view && liveScene"
            photo
            :view="view"
            :input="museumInput"
            :scene="liveScene"
            :width="tvScreenSize.w"
            :photo-height="tvScreenSize.h"
            :kit="clubLook.kit"
            :team-kit="clubLook.teamKit"
            :club-city="clubLook.city"
            :club-name="clubLook.name"
            @update:peek="noop"
            @grown="noop"
          />
          <i />
        </span>
      </button>
      <button
        type="button"
        class="cap"
        :style="caption"
        :disabled="shelves.videos === 0"
        @click="videoOn = true"
      >
        <b>{{ videoLabel }}</b>
      </button>
    </template>
    <MuseumAlbumModal
      v-if="albumOn && museumInput && view"
      :input="museumInput"
      :built="view.stadium.built"
      :bought-of="shelves.boughtOf"
      :seed="seed"
      :kit="clubLook.kit"
      :team-kit="clubLook.teamKit"
      :club-city="clubLook.city"
      :club-name="clubLook.name"
      @close="albumOn = false"
    />
    <NewsWindow
      v-if="news"
      :view="news.view"
      :color="news.color"
      back="museum"
      context="museum"
      archive
      :issues="released"
      :on-select="(n) => (openN = n)"
      :static-motion="stand !== null"
      @close="openN = null"
    />
    <ComicWindow
      v-if="openComic !== null && comic"
      :view="comic.view"
      :coach="comic.coach"
      @close="openComic = null"
    />
    <MuseumVideo
      v-if="videoOn"
      :open-ids="openVideoIds"
      :static-motion="stand !== null"
      @close="videoOn = false"
    />
  </main>
</template>

<style scoped>
/* числа — единицы макета Э2К (collection-e.css, collection-e-museum.css); золота рядом с синим нет */
.museum { position: absolute; inset: 0; overflow: hidden; }
.stagebox { position: absolute; top: 0; bottom: 0; overflow: hidden; }
.scene { position: absolute; top: 0; height: 100%; object-fit: cover; }
.scrim {
  position: absolute;
  inset: 0 0 auto;
  height: 170px;
  background: linear-gradient(#000d 0, #000b 55%, #0000);
  pointer-events: none;
}
.board {
  position: absolute;
  z-index: 4;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 6px 9px 8px;
  border: 2px solid #dcd3bb;
  border-radius: 5px;
  background: #f3eddd;
  box-shadow: 8px 10px 16px #0007, inset 0 0 0 1px #fff;
  color: #2b2a26;
}
.bh {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  column-gap: 12px;
  min-height: 18px;
}
.bh b { font-size: 13px; line-height: 1.1; white-space: nowrap; }
.bh span { font-size: 12px; color: #6b6652; white-space: nowrap; }
.rope { position: absolute; z-index: 3; width: 2px; background: #d9d2c2; box-shadow: 0 0 2px #0008; }
.rope::before {
  content: '';
  position: absolute;
  left: -2px;
  top: -2px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #d9d2c2;
  box-shadow: 0 0 2px #0008;
}
.lg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.lc {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 3px 0;
  border-radius: 6px;
}
.lc img { display: block; height: 36px; width: auto; filter: brightness(0) opacity(0.42); }
.lc i { font-size: 12px; font-style: normal; font-weight: 700; letter-spacing: -0.3px; white-space: nowrap; color: #262a66; }
/* взятый кубок — на светлой плашке с зелёной подсветкой (не жёлтое вплотную к синему) */
.lc.gold { background: #fffdf4; box-shadow: 0 0 0 2px #3c8a5c, 0 0 12px 2px #9fe3b8aa; }
.lc.gold img { filter: drop-shadow(0 1px 2px #0005); }
.tv { position: absolute; z-index: 5; padding: 0; border: 0; background: none; cursor: default; }
.tv > img { display: block; width: 100%; height: 100%; filter: drop-shadow(0 1px 1px #0006); }
.tvs {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 9% / 11%;
  background: #1a1c44 center / cover no-repeat;
  box-shadow: inset 0 0 8px #000a;
}
.tvs i {
  position: relative;
  z-index: 2;
  width: 38%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: #10112aa0;
  box-shadow: inset 0 0 0 2px #ffffffd0;
  color: #fff;
}
.tvs i::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  width: 40%;
  height: 46%;
  transform: translate(-40%, -50%);
  background: currentColor;
  clip-path: polygon(0 0, 100% 50%, 0 100%);
}
.tv.off .tvs i { background: transparent; box-shadow: inset 0 0 0 2px #ffffff55; color: #ffffff70; }
.comics { position: absolute; z-index: 4; }
.cap {
  position: absolute;
  z-index: 5;
  padding: 3px 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  box-shadow: 0 2px 8px #0006;
  color: var(--text);
  font: inherit;
  transform: translateX(-50%);
  white-space: nowrap;
  cursor: default;
}
.tv:not(:disabled),
.cap:not(:disabled) { cursor: pointer; }
.cap:not(:disabled):hover { background: var(--surface-2, var(--surface)); border-color: #ffffff80; }
.tv:focus-visible,
.cap:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.cap b { font-size: 12px; }
</style>
