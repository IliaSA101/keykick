<script setup lang="ts">
/**
 * Дом Двора (065 Т7, спека 048): состояние и входы; картинка двора — `HomeScene`, ярлыки и окна — `HomeHouses`, нижний ряд —
 * `HomeCards`, тренер — здесь. Экран ничего не считает: `homeView` отдаёт ключи и числа, `app/home/texts.ts` — строки.
 * Enter — главная кнопка, Esc — закрыть реплику или окно. Газета (068 Т7, 077-Р3): вход открывает непоказанный выпуск окном поверх Дома
 * (`useStoryEntry`), стенд «Стенгазета ›» сразу открывает свежий выпуск в `NewsWindow` с листанием всех вышедших; комикс (Завязка, вехи Кубка) — окно `ComicWindow` по тому же входу; пока окно открыто, клавиши Дома молчат. Вторая вкладка (`busy`, `readonly`): просмотр, «На матч» неактивна (063 З1).
 */
import { computed, inject, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import cfg from '../../content/yard.json';
import { wornLook } from '../../app/album/locker';
import { useGoMatch } from '../../app/home/useGoMatch';
import { closeCoachLine, coachLine, pauseFrom } from '../../app/home/coachLine';
import { minuteLesson } from '../../app/coach/run';
import { tipText } from '../../app/coach/tip';
import { useCoach } from '../../app/coach/who';
import { pathOfHouse } from '../../app/router/houseLock';
import { useNav } from '../../app/nav/useNav';
import { useHead } from '../../app/head/useHead';
import { useHeadWin } from '../../app/head/windows';
import { useHomeInput } from '../../app/home/useHomeInput';
import { useComicView } from '../../app/story/useComicView';
import { homePaperIsArchive } from '../../app/story/newsOf';
import { useNewsView } from '../../app/story/useNewsView';
import { useStoryEntry } from '../../app/story/useStoryEntry';
import { newStepId, sceneOf, seedOf, stepGrew } from '../../app/home/scene';
import { clearFestival, festivalOnEntry, stageFestival } from '../../app/home/celebrate';
import { cupText, fill, mainText } from '../../app/home/texts';
import { isNarrowStage } from '../../components/shell/stageScale';
import { useStageWidth } from '../../components/home/useStageWidth';
import ScreenHead from '../../components/league/ScreenHead.vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import CoachBubble from '../../components/panel/CoachBubble.vue';
import { coachWidth } from '../../components/panel/coachWidth';
import HomeCards from '../../components/home/HomeCards.vue';
import HomeHouses from '../../components/home/HomeHouses.vue';
import HomeScene from '../../components/home/HomeScene.vue';
import HomeTeam from '../../components/home/HomeTeam.vue';
import ComicWindow from '../../components/story/ComicWindow.vue';
import NewsWindow from '../../components/story/NewsWindow.vue';
import TitleVideo from '../../components/story/TitleVideo.vue';
import { homeNewsContext } from '../../components/story/news';
import { albumDef, type Album } from '../../engine/album/section';
import { coachDef, type CoachKeys } from '../../engine/coach/section';
import { dayDef, emptyDay, type Day } from '../../engine/day/section';
import { formDef } from '../../engine/form/section';
import type { FormState } from '../../engine/form/rank';
import { seenDef, type Seen } from '../../engine/seen/section';
import { decorOf } from '../../engine/club/decor';
import type { ClubKit } from '../../engine/club/section';
import { systemOpen, type HomeInput } from '../../engine/home';
import { goldWaveOf, stadiumDef, type Stadium } from '../../engine/home/section';
import { cupDef, type Cup } from '../../engine/cup';
import { releasedPapers, storyDef, type ComicId, type Story, type VideoId } from '../../engine/story';
import { ru } from '../../i18n/ru';

const t = ru.home;
const router = useRouter();
const nav = useNav();
/** Стенд кадров: семя, поставщики следующих волн, окна кадра. В игре — null (065-Р64). */
const stand = inject<(() => { seed?: number; over?: Partial<HomeInput>; peek?: boolean; coach?: boolean; noBanner?: boolean }) | null>('kk-home-stand', null)?.() ?? null;

// --- размеры сцены: ширина в базовых px (1138 на 1920, 1024 на узком окне)
const W = useStageWidth();
const narrow = computed(() => isNarrowStage(W.value));

// --- вход правил из разделов сеанса (общий с Картой)
const homeIn = useHomeInput(stand?.over);
const { session, pack, player, data, input, lessonName, today } = homeIn;
const headData = useHead(input);
const view = computed(() => headData.value?.view ?? null);
const { win: headWin } = useHeadWin();
const club = computed(() => data<{ name: string; city: string; kit?: ClubKit; coach?: string }>('club', { name: '', city: '' }));
const album = computed(() => data<Album>(albumDef.name, albumDef.empty()));
/** Форма клуба: цвета людей на трибуне (Р80) и убранства Дома (071 Т10); формы нет — как нарисовано. */
const kit = computed(() => club.value.kit ?? null);
/** Надетая в Раздевалке форма: вратарь и полевые на газоне (06.12). */
const teamKit = computed(() => (kit.value ? wornLook(album.value, kit.value, view.value?.stars.n ?? 0).kit : null));

// --- сцена и моушн М4 (ступень выросла с прошлого показа Дома)
const seed = computed(() => stand?.seed ?? seedOf(player.value?.pid));
const scene = computed(() => (input.value && view.value ? sceneOf(input.value, view.value, seed.value, decorOf(kit.value)) : null));
/** Праздник матча (071 Т7): ступень выросла — М4 играет и на новом входе (прошлый показ — ступенью ниже); праздник забран, пока Дом на экране. */
const festStage = stageFestival();
const shown = new Map<string, number>();
const grow = ref(false);
const prevBase = shallowRef('');
watch(view, (v) => {
  const pid = player.value?.pid;
  if (!v || !pid || grow.value) return;
  const prev = shown.get(pid) ?? (festStage ? v.stadium.built - 1 : null);
  if (stepGrew(prev, v.stadium.built)) {
    prevBase.value = scene.value?.base.replace(/base-\d+/, `base-${prev}`) ?? '';
    grow.value = true;
  }
  shown.set(pid, v.stadium.built);
}, { immediate: true });
const newStep = computed(() => (input.value && stand?.noBanner !== true ? newStepId(input.value.cur, cfg.steps, input.value.pause5) : null));

// --- газета (068 Т7, 077-Р3): окно выпуска (вход на Дом или клик по Стенгазете в 1 клик); на стенде кадров окна — из фикстуры (`kk-story-stand`)
const storyStand = inject<(() => { window?: { stand?: boolean } }) | null>('kk-story-stand', null)?.() ?? null;
const entered = useStoryEntry(homeIn, storyStand !== null);
const released = computed(() => releasedPapers(data<Story>(storyDef.name, storyDef.empty())));
const latestPaper = computed(() => released.value.at(-1) ?? null);
const paperFromStand = ref(storyStand?.window?.stand === true);
const paperN = ref<number | null>(null);
const comicId = ref<ComicId | null>(null);
const videoId = ref<VideoId | null>(null);
/** Окно входа: комикс → автопремьера видео → выпуск (одно за вход, 074-Р6); закрытое открывается снова кликом по Стенгазете или в Музее. */
watch(entered, (w) => {
  paperN.value = w?.kind === 'paper' ? w.n : (storyStand?.window?.stand === true ? latestPaper.value : null);
  paperFromStand.value = w?.kind !== 'paper' && storyStand?.window?.stand === true;
  comicId.value = w?.kind === 'comic' ? w.id : null;
  videoId.value = w?.kind === 'video' ? w.id : null;
}, { immediate: true });
if (storyStand?.window?.stand === true) {
  watch(latestPaper, (n) => {
    if (n !== null && paperN.value === null && paperFromStand.value) paperN.value = n;
  }, { immediate: true });
}
const comic = useComicView(() => comicId.value);
/** Выпуск 8 после серебра и затем золота — архивный (068-Р55); прочие — как вышли. */
const archiveOf = (n: number): boolean => homePaperIsArchive(n, data<Story>(storyDef.name, storyDef.empty()), data<Cup>(cupDef.name, cupDef.empty()));
const news = useNewsView(() => (paperN.value === null ? null : { n: paperN.value, archive: archiveOf(paperN.value) || (paperFromStand.value && paperN.value !== latestPaper.value) }));
/** Стенд: есть выпуск — сразу `NewsWindow` с листанием всех вышедших, нет — заглушка здания (как было до газеты). */
function onStand(): void {
  if (latestPaper.value === null) {
    building.value = true;
    return;
  }
  paperFromStand.value = true;
  paperN.value = latestPaper.value;
}
function closePaper(): void {
  paperN.value = null;
  paperFromStand.value = false;
}

// --- М13 «Стадион засиял!» (074 Т3): новые золотые ступени — волна раз за вход, немодально после окна сюжета;
// старый профиль (нет `goldSeen`) и стенд кадров — без ложного праздника (`goldWaveOf`); стенд в сохранение не пишет.
const shine = ref(false);
watch([view, () => paperN.value === null && comicId.value === null && videoId.value === null] as const, ([v, free]) => {
  if (!v || !free || shine.value) return;
  const st = data<Stadium>(stadiumDef.name, stadiumDef.empty());
  const r = goldWaveOf(st.goldSeen, v.stadium.golds.length, stand !== null);
  if (r.play) shine.value = true;
  if (stand === null && r.seen !== st.goldSeen && session.status.value === 'ok') session.save({ [stadiumDef.name]: { ...st, goldSeen: r.seen } });
}, { immediate: true });

// --- состояние окна: реплика тренера, «что построят», заглушка здания
const who = useCoach();
const coachOpen = ref(true);
const coachText = ref('');
/** Совет по щелчку на тренера — не реплика дня: закрытие в сохранение не пишется. */
const isTip = ref(false);
/** Закрыто в этой вкладке (запись не прошла — вторая вкладка без замка, 071-Р7): реплика не всплывает от пересчёта входа. */
const closedHere = new Set<string>();
const peek = ref(stand?.peek === true);
const building = ref(false);
const seen = computed(() => data<Seen>(seenDef.name, seenDef.empty()));
/** Совет (Г.33): трудные клавиши из раздела `coach`, База открыта — с отсылкой к Минуте; иначе по уроку (071-Р13). */
const tip = computed(() => {
  const i = input.value;
  return i ? tipText(data<CoachKeys>(coachDef.name, coachDef.empty()), data<FormState>(formDef.name, formDef.empty()), minuteLesson(pack.pack.value, i.cur, i.stars), systemOpen('base', i)) : '';
});
watch(input, (i) => {
  if (!i) return;
  const day1 = fill(t.coach.day1, { name: who.value.short });
  isTip.value = stand?.coach === true;
  coachText.value = isTip.value ? tip.value : i.pause5 ? t.coach.back : i.day === 1 && i.cur === 1 ? day1 : i.day === 2 ? t.coach.day2 : '';
  // закрытую реплику не открываем заново (Г.31); совет стенда кадров — всегда; после паузы закрытие до её начала не считается
  coachOpen.value = isTip.value || (!closedHere.has(coachText.value) && coachLine(seen.value, coachText.value, i.pause5 ? pauseFrom(data<Day>(dayDef.name, emptyDay()).last) : null));
}, { immediate: true });
const coachShown = computed(() => (coachOpen.value ? coachText.value : ''));
/** Закрыть реплику (✕, Esc): в этой вкладке — сразу, в сохранение — день закрытия, если сеанс пишет (вторая вкладка — только в памяти). */
function closeCoach(): void {
  if (!coachOpen.value) return;
  coachOpen.value = false;
  if (isTip.value || stand !== null) return;
  closedHere.add(coachText.value);
  const patch = closeCoachLine(seen.value, coachText.value, today());
  if (patch !== null && session.status.value === 'ok') session.save(patch);
}
/** Щелчок на тренера: совет на сегодня (нет клавиш — пузырь молчит). */
function askTip(): void {
  coachText.value = tip.value;
  isTip.value = true;
  coachOpen.value = tip.value !== '';
}
const { canPlay, go } = useGoMatch(session);
const main = computed(() => (view.value ? mainText(view.value, lessonName) : null));
const cup = computed(() => (view.value ? cupText(view.value) : null));

function key(e: KeyboardEvent): void {
  if (headWin.value) return; // окно оболочки («Лист лиги») держит Esc и Enter само
  if (paperN.value !== null || comicId.value !== null || videoId.value !== null) return; // окно газеты, комикса и автопремьеры ловят Enter и Esc сами (захват), Дом под ними молчит
  if (e.key === 'Escape') {
    if (e.repeat) return; // удержанная клавиша закрывает по одному слою, а не все сразу
    if (building.value) building.value = false;
    else if (peek.value) peek.value = false;
    else closeCoach();
  } else if (e.key === 'Enter' && !building.value && !(e.target instanceof HTMLButtonElement)) go();
}
// Награды задним числом (071 Т14): выданное при входе игрока — праздник «форма» (метка у Раздевалки); праздник итога не затираем, F5 не повторяет (выдано на диске).
festivalOnEntry(session.takeEntryPrizes());
onMounted(() => globalThis.addEventListener('keydown', key));
onUnmounted(() => {
  globalThis.removeEventListener('keydown', key);
  clearFestival();
});
</script>

<template>
  <main
    v-if="view && input && scene && main && cup"
    class="home"
    :class="{ narrow }"
  >
    <HomeScene
      v-model:peek="peek"
      :view="view"
      :input="input"
      :scene="scene"
      :width="W"
      :grow="grow"
      :prev-base="prevBase"
      :kit="kit"
      :team-kit="teamKit"
      :club-city="club.city"
      :club-name="club.name"
      :shine="shine"
      @grown="grow = false"
    />

    <ScreenHead
      :input="input"
      league
    />

    <HomeHouses
      :view="view"
      :input="input"
      :scene="scene"
      :width="W"
      :peek="peek"
      :building="building"
      :new-step="newStep"
      :shine="shine"
      @update:peek="(v) => (peek = v)"
      @stand="onStand"
      @open="(house) => router.push(pathOfHouse(house))"
      @close-building="building = false"
    />

    <HomeTeam
      :cur="input.cur"
      :width="W"
    />

    <CoachBubble
      class="abs coach"
      :text="coachShown"
      :width="coachWidth(narrow)"
      @close="closeCoach"
      @again="askTip"
    />

    <HomeCards
      :main="main"
      :main-kind="view.main.kind"
      :cup="cup"
      :width="W"
      :narrow="narrow"
      :can-play="canPlay"
      @play="go"
      @map="nav.send({ t: 'chipMap' })"
      @cup="router.push('/cup')"
    />
    <ComicWindow
      v-if="comicId !== null && comic"
      :view="comic.view"
      :coach="comic.coach"
      @close="comicId = null"
    />
    <TitleVideo
      v-if="videoId !== null"
      :video-id="videoId"
      :label="`${ru.kit.skip} · ${ru.kit.esc}`"
      :aria="ru.museum.videoTitle"
      auto-close
      :static-motion="stand !== null"
      @close="videoId = null"
    />
    <NewsWindow
      v-if="paperN !== null && news"
      :view="news.view"
      :color="news.color"
      back="home"
      :context="homeNewsContext(input.cur)"
      :issues="paperFromStand ? released : undefined"
      :on-select="(n) => (paperN = n)"
      :static-motion="stand !== null"
      @close="closePaper"
    />
  </main>
  <main
    v-else
    class="home wait"
  >
    <p v-if="pack.state.value === 'loading' || !player">
      {{ t.loading }}
    </p>
    <template v-else>
      <p>{{ t.packFail }}</p>
      <KeyButton
        primary
        md
        @click="pack.retry()"
      >
        {{ t.packRetry }}
      </KeyButton>
    </template>
  </main>
</template>

<style scoped>
.home {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.coach {
  position: absolute;
  z-index: 3;
  /* место (left 12, bottom 34 — над строкой подвала в одну строку, 065-Р160) задаёт общий .kb-coach (styles/kit/coach.css) */
}
.wait {
  display: grid;
  place-content: center;
  gap: 12px;
  text-align: center;
}
</style>
