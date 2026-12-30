<script setup lang="ts">
/**
 * Экран матча (065 Т9, окна — `MatchWindows.vue`, 065-Р78; спека 065 §4 «Матч», кадры Э1.01–Э1.14): вступление → разминка → два тайма с перерывом → свисток.
 * Часы, семя, `matchId` и игровой день — только здесь (движок чистый). Печать идёт через `feed`, окна — через `ui`/`sync`
 * (`app/match/run.ts`), запись — только после свистка (`finishRun`, запрет М3), итог уходит экрану Т10 через `handoff`.
 * Пенальти (065 Т10б): окно с листом задачи (`PenaltyWindow.vue`), ход ответа — `app/match/penaltyFlow.ts`; заплатка Р75 (перерыв — одна кнопка «Второй тайм») осталась до перерыва Т10в.
 */
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { comebackLesson, dictionaryOf, buildStart, feed, isWhistle, prepareLessonRun, lessonsOf, sync, ui, type Run, type UiAction } from '../../app/match/run';
import { createMatchKeyHandler } from '../../app/match/keys';
import { useMatchPenalty } from '../../app/match/useMatchPenalty';
import { loadTasks, peekTasks } from '../../app/school/tasksBank';
import { quiet, shownOf, type Shown } from '../../app/match/effects';
import { frameRun, type FrameMatch } from '../../app/match/frame';
import { finishRun, matchRead } from '../../app/match/finish';
import { stageOf } from '../../engine/home/yard';
import { emptyStory, storyDef, type Story } from '../../engine/story/section';
import { rivalName } from '../../app/home/texts';
import { celebrateOf } from '../../app/home/celebrate';
import { factsOf } from '../../app/home/input';
import { putFinished } from '../../app/match/handoff';
import { matchJournal } from '../../app/journal/app';
import { useMatchBreak } from '../../app/match/breakFlow';
import { usePack } from '../../app/packs/usePack';
import { useSession } from '../../app/save/session';
import RightsCard from '../../components/break/RightsCard.vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import { useLayerKeys } from '../../components/panel/useLayerKeys';
import ShellHeader from '../../components/shell/ShellHeader.vue';
import { soundOn } from '../../components/shell/sound';
import { playMatchEffects, playMatchFiles } from '../../app/sound/match';
import { stageScale } from '../../components/shell/stageScale';
import { rivalKitOf } from '../../engine/club/rival';
import { rivalOf } from '../../engine/cup/teams';
import { cupSceneProps } from '../../app/cup/groupView';
import { roundOf } from '../../app/cup/run';
import { useCupMatch } from '../../app/cup/useCupMatch';
import CupIntro from '../../components/cup/CupIntro.vue';
import type { RoundKey } from '../../engine/cup';
import { clubDef, type Club } from '../../engine/club/section';
import { albumDef } from '../../engine/album/section';
import { starsTotal } from '../../engine/album/prizes';
import { wornLook } from '../../app/album/locker';
import { ruCourseDef } from '../../engine/course/section';
import { dayDef } from '../../engine/day/section';
import { lettersLearned } from '../../engine/school/level';
import { schoolDef } from '../../engine/school/section';
import { shopDef } from '../../engine/shop/section';
import { typedMs } from '../../engine/typing/typing';
import { useMatchWarmup } from '../../app/day/useMatchWarmup';
import Warmup from '../../components/day/Warmup.vue';
import { matchIdOf } from '../../engine/journal';
import { seeHandsHelp } from '../../app/match/handsHelp';
import { isComeback, presetOf, type HalfTwoSource, type MatchSave, type RunningMatch } from '../../engine/match';
import { matchDef } from '../../engine/match/section';
import { ru } from '../../i18n/ru';
import BreakLearn from './BreakLearn.vue';
import ComebackBanner from './ComebackBanner.vue';
import MatchScene from './MatchScene.vue';
import MatchWindows from './MatchWindows.vue';
import PenaltyWindow from './PenaltyWindow.vue';
import { seriesView } from './seriesView';
import { litCodes, viewOf, withPenaltySheet, withShow } from './view';
import { matchSoundScene } from './soundScene';
import leagues from '../../content/courses/ru/leagues.json';

/** Кадр стенда (065 К-Г): матч доигран до места по фикстуре, без клавиш, таймеров и записи. */
const props = defineProps<{ frame?: FrameMatch }>();
const t = ru.match;
const router = useRouter();
const session = useSession();
const pack = usePack('ru.yard');
const win = ref({ w: globalThis.innerWidth, h: globalThis.innerHeight });
const onResize = (): void => void (win.value = { w: globalThis.innerWidth, h: globalThis.innerHeight });
const width = computed(() => stageScale(win.value.w, win.value.h).width);

const now = (): number => Date.now();
const today = (): string => new Date().toLocaleDateString('sv-SE');

const player = computed(() => (session.player.value.kind === 'ok' ? session.player.value : null));
const sec = <T,>(def: { name: string; empty(): T }): T => (player.value?.env.sections[def.name]?.data as T | undefined) ?? def.empty();
const club = computed<Club>(() => sec(clubDef));
/** Надетая форма и её отделка (072 Т2, 3.4): матч играет в ней, а не в палитре клуба. */
const totalStars = computed(() => starsTotal(sec(ruCourseDef)));
const worn = computed(() => wornLook(sec(albumDef), club.value.kit, totalStars.value));
/** Пресет строгости игрока для цели ★★★ на карточке вступления (074-Р3, Момент 24 ч. 2). */
const matchPreset = computed(() => presetOf(sec(matchDef)));
/** Купленное в Лавке улучшение «анимация гола на табло» (072 Т39 Момент 4). */
const hasGoalAnim = computed(() => sec(shopDef).bought.includes('goal-anim'));

// --- ход матча
const shown = ref<Shown>(quiet());
const run = shallowRef<Run | null>(null);
const started = ref(false);
const newKeys = ref('');
/** Буквы, выученные к уроку матча (`keys` урока): от них зависит, собирается ли учебная игра. */
const lessonKeys = ref('');
const lessonNo = ref(1);
const matchId = ref('');
const finished = ref(false);
/** Возврат после паузы (ТЗ-2.11): в игре — по дню последнего матча, в кадре стенда — из фикстуры. */
const comeback = ref(false);
let timer: ReturnType<typeof globalThis.setInterval> | undefined;
let frameTasksWait = false;
let alive = true;

async function begin(): Promise<void> {
  const p = pack.pack.value;
  if (!alive || !p || !player.value || run.value || frameTasksWait) return;
  if (props.frame?.show?.task !== undefined && peekTasks().length === 0) {
    frameTasksWait = true;
    await loadTasks();
    frameTasksWait = false;
    if (!alive || !pack.pack.value || !player.value || run.value) return;
  }
  const count = leagues.find((l) => l.id === 'yard')?.lessons ?? 32;
  const lessons = lessonsOf(p, 'yard', count);
  const cur = sec(ruCourseDef).current;
  const want = router.currentRoute.value.query.lesson; // Карта передаёт выбранный урок (065-Р90); без него — текущий
  const frameLesson = props.frame ? lessons.find((l) => l.n === props.frame?.lesson) : undefined;
  if (props.frame && !frameLesson) throw new Error(`frame: no lesson ${props.frame.lesson}`); // кадр не берёт молча урок 1 (как `frameRun`)
  const picked = frameLesson ?? lessons.find((l) => l.id === want) ?? lessons.find((l) => l.id === cur) ?? lessons[0];
  if (!picked) return;
  penalty.reset();
  const t0 = now();
  const round = props.frame?.cup?.round ?? roundOf(router.currentRoute.value.query.cup);
  if (round !== null) return void beginCup(round, lessons, t0);
  comeback.value = props.frame ? props.frame.banner === 'comeback' : isComeback(sec(dayDef).last, t0);
  const lesson = comeback.value && !props.frame ? comebackLesson(lessons, picked) : picked; // ТЗ-2.11: не строже пройденного
  lessonNo.value = lesson.n;
  newKeys.value = lesson.newKeys;
  lessonKeys.value = lesson.keys;
  matchId.value = matchIdOf(player.value.pid, t0);
  if (props.frame) {
    run.value = frameRun(buildStart(lesson, props.frame.seed, dictionaryOf()), props.frame.spec);
    started.value = props.frame.started;
    const scoredRow = run.value.state.phase !== 'idle'
      ? run.value.state.plan[run.value.state.at - 1]?.rows.at(-1) ?? null
      : null;
    const shout = props.frame.shout ?? null;
    shown.value = {
      ...quiet(),
      shout,
      bump: shout === 'goal' ? 'us' : shout === 'concede' ? 'rival' : null,
      goalText: shout === 'goal' ? scoredRow : null,
    };
    if (props.frame.show?.task !== undefined) penalty.openFrame(props.frame.show);
  } else run.value = prepareLessonRun(lesson, t0 % 2147483647, player.value.env.sections, comeback.value);
  lessonId = lesson.id;
  nextId = lessons[lessons.findIndex((l) => l.id === lesson.id) + 1]?.id; // после первого прохода текущего урока указатель идёт сюда
  const firstHelp = props.frame ? null : seeHandsHelp(player.value.env.sections, today());
  if (firstHelp !== null) {
    session.save(firstHelp);
    act('help');
  }
}
let lessonId = '';
let nextId: string | undefined;

/** Матч Кубка (068 Т6): подготовка и свисток — `app/cup/useCupMatch.ts`; здесь только перенос готового в состояние экрана. */
const cup = useCupMatch({ session, router, player, frame: props.frame, today });
const cupInfo = cup.info;
/** Серия ударов после ничьей в плей-офф (Э5.30–.35): сцена показывает её, пока серия не кончилась. */
const seriesUi = cup.series;
function beginCup(round: RoundKey, lessons: ReturnType<typeof lessonsOf>, t0: number): void {
  const prepared = cup.prepare(round, lessons, t0);
  if (prepared === null) return;
  lessonNo.value = prepared.lesson.n;
  newKeys.value = '';
  lessonKeys.value = prepared.lesson.keys;
  matchId.value = prepared.matchId;
  run.value = prepared.run;
  if (props.frame) started.value = props.frame.started;
  lessonId = prepared.lesson.id;
}
/** Лист пенальти на экране (вынесено в `app/match/useMatchPenalty.ts`, Ц4.0c; 3 фильтра Момента 7). */
const penalty = useMatchPenalty({
  run,
  lessonNo,
  finished,
  now,
  apply,
  finish,
  pid: () => player.value?.pid ?? '',
  grade: () => sec(schoolDef).grade,
  solved: () => sec(schoolDef).solved,
  recent: () => sec(schoolDef).recent,
  letters: () => (pack.pack.value === undefined ? undefined : lettersLearned(pack.pack.value.lessons.stages, stageOf(lessonNo.value))),
});
const { flow, answer: answerPenalty, skip: skipShot, after: afterPenalty, type: typeAnswer } = penalty;
watch([pack.state, player], () => void begin(), { immediate: true });

const state = computed<RunningMatch | null>(() => (run.value && run.value.state.phase !== 'idle' ? run.value.state : null));
const sv = computed(() => (seriesUi.value === null || state.value === null ? null : seriesView(seriesUi.value, viewOf(state.value).score)));
const view = computed(() => {
  if (!state.value) return null;
  const base = withShow(viewOf(state.value), props.frame?.show, state.value.keymap);
  if (sv.value !== null) return { ...sv.value.view, score: base.score };
  // табло матча Кубка: во вступлении справа — чей матч (Э5.23), в доп. времени — раунд (Э5.29)
  const info = cupInfo.value;
  // окно микроразминки перед матчем: табло «Микроразминка · перед матчем» (Э6.43), а не «Разминка · без счёта» матча
  if (!started.value && (warm.open.value || props.frame?.warm !== undefined)) return { ...base, phase: ru.day.act.warmup, detail: ru.day.warm.boardWhen };
  const v = info === null ? base : !started.value ? { ...base, detail: info.board } : state.value.phase === 'extra' ? { ...base, detail: info.boardExtra } : base;
  return flow.value === null ? v : withPenaltySheet(v);
});
const phase = computed(() => state.value?.phase ?? 'idle');

// --- возгласы и звук
let hide: ReturnType<typeof globalThis.setTimeout> | undefined;
function show(s: Shown): void {
  if (s.shout === null && s.bump === null) return;
  shown.value = s;
  globalThis.clearTimeout(hide);
  // Гол держится до первого нажатия следующей строки (`clearGoal`, 072 Т39 Момент 4); остальные возгласы гаснут через 1,6 с.
  if (s.shout !== 'goal') hide = globalThis.setTimeout(() => void (shown.value = quiet()), 1600);
}
/** Результат шага движка → состояние, звук, авто-пенальти и свисток. */
function apply(
  out: { run: Run; effects: Parameters<typeof shownOf>[0] },
  kicked = false,
  goalMeta: { goalText?: string | null; prevScore?: number | null } = {},
): void {
  run.value = out.run;
  const s = shownOf(out.effects, { warmupEnd: kicked, mute: !soundOn.value, ...goalMeta });
  show(s);
  playMatchEffects(out.effects);
  if (out.run.state.phase === 'penalty') {
    penalty.openIfNeeded(out.run.start.seed);
    return;
  }
  if (isWhistle(out.run) && !finished.value && !penalty.isHolding()) finish(out.run);
}

function finish(r: Run): void {
  finished.value = true;
  const penaltyTaskId = penalty.penaltyTaskId();
  const shownTaskId = penalty.shownTaskId();
  if (cup.whistle(r, { now: now(), matchId: matchId.value, lessonId, lessonNo: lessonNo.value, ...(penaltyTaskId === undefined ? {} : { penaltyTaskId }), ...(shownTaskId === undefined ? {} : { shownTaskId }) })) return;
  const done = finishRun(r, { now: now(), day: today(), lessonId, matchId: matchId.value, stage: stageOf(lessonNo.value), ...(nextId === undefined ? {} : { next: nextId }), ...(penaltyTaskId === undefined ? {} : { penaltyTaskId }), ...(shownTaskId === undefined ? {} : { shownTaskId }) }, {
    read: (): MatchSave => matchRead(player.value?.env.sections),
    ...(pack.pack.value === undefined ? {} : { celebrate: celebrateOf(factsOf(pack.pack.value), today()) }),
    readStory: (): Story => (player.value?.env.sections[storyDef.name]?.data as Story | undefined) ?? emptyStory(),
    save: (patch) => session.save(patch),
    journal: matchJournal(),
  });
  putFinished(done, { lesson: lessonId, no: lessonNo.value, letters: newKeys.value });
  void router.push('/result');
}

function blurActive(): void {
  const active = globalThis.document?.activeElement;
  if (active instanceof globalThis.HTMLElement) active.blur();
}
function act(action: UiAction): void {
  const before = run.value;
  if (!before) return;
  const after = sync(before, ui(before, action), now());
  run.value = after;
  if (before.overlay !== 'none' && after.overlay === 'none') blurActive();
}
function closeAll(): void {
  let r = run.value;
  if (!r) return;
  const before = r;
  for (let i = 0; i < 3 && r.overlay !== 'none'; i++) r = ui(r, 'esc');
  const after = sync(before, r, now());
  run.value = after;
  if (before.overlay !== 'none' && after.overlay === 'none') blurActive();
}
const secondHalf = (source: HalfTwoSource = 'keyboard', repeat = false): void => {
  if (run.value) apply(feed(run.value, { type: 'half2', t: now(), source, repeat }));
};
/** Перерыв с учебной игрой и «Права на компьютер» (067 Т17, Т18): состояние и «Второй тайм» — `app/match/breakFlow.ts`. */
const { learn, learnOpen, learnSecond, rightsClosed, ownerLine } = useMatchBreak(session, { frame: props.frame, phase, lessonNo, lessonKeys, club, now, day: today, secondHalf });
/** Микроразминка (068-Р69): после «На матч» и в перерыве, если набралось ≈ 20 мин печати; пока окно открыто, матч стоит и клавиши молчат. */
const warm = useMatchWarmup(
  { day: () => sec(dayDef), today, saveDay: (d) => void session.save({ day: d }), halfMs: () => (state.value ? typedMs(state.value.stats) : 0) },
  (spot) => void (spot === 'start' && (started.value = true)),
);
/** «На матч»: пора размяться — окно разминки, матч начнётся после него. */
const start = (): void => void (!warm.offerStart() && (started.value = true));
watch(phase, (p) => void (p === 'break' && !props.frame && warm.offerBreak()));

/** Клавиатурная маршрутизация вынесена в `app/match/keys.ts` (Ц4.0c). */
const onKey = createMatchKeyHandler({
  run,
  started,
  finished,
  phase,
  flow,
  shown,
  seriesActive: computed(() => seriesUi.value !== null),
  warmOpen: computed(() => warm.open.value),
  learnActive: computed(() => learn.entry.value !== null || learn.rights.value !== null),
  soundOn,
  now,
  act,
  start,
  secondHalf,
  answerPenalty,
  afterPenalty,
  penaltyDoneAt: penalty.doneAt,
  seriesPress: (ev, muted) => playMatchFiles(cup.seriesPress(ev, muted)),
  applyFeed: (out, kicked, meta) => apply(out, kicked, meta),
});

if (!props.frame) useLayerKeys(onKey);

function tick(): void {
  const r = run.value;
  if (!r || !started.value || warm.open.value || r.overlay !== 'none' || finished.value || phase.value === 'break' || flow.value !== null) return;
  apply(feed(r, { type: 'tick', t: now() }));
}

onMounted(() => {
  globalThis.addEventListener('resize', onResize);
  if (props.frame) return;
  void loadTasks();
  timer = globalThis.setInterval(tick, 250);
});
onUnmounted(() => {
  alive = false;
  globalThis.removeEventListener('resize', onResize);
  globalThis.clearInterval(timer);
  globalThis.clearTimeout(hide);
});

// --- вступление (окна — MatchWindows.vue)
const lessonInfo = computed(() => {
  const s = state.value;
  const text = pack.pack.value?.text.ru?.lessons[s?.lessonId ?? ''];
  return { name: text?.name ?? '', keys: newKeys.value, tip: (text as { tip?: string[] } | undefined)?.tip?.[0] ?? '' };
});
const rival = computed(() => cupInfo.value?.team ?? rivalOf(lessonNo.value));
const rivalTitle = computed(() => {
  const s = rivalName(props.frame?.show?.street ?? rival.value.street);
  return s.charAt(0).toUpperCase() + s.slice(1);
});
/** «двор на Заречной» под именем соперника Кубка (как на макете Э5.25). */
const cupCity = computed(() => rivalName(rival.value.street));
const cupScene = computed(() => cupInfo.value === null ? null : cupSceneProps(cupInfo.value.team, club.value.name, cupCity.value));
const overlay = computed(() => run.value?.overlay ?? 'none');
/** Текущая лига урока для чипа пенальти (076-Р1 Момент 5): `yard` — если лига ещё вне `ru.league.after`. */
const league = computed<keyof typeof ru.league.after>(() => {
  const id = run.value?.start.lesson.league;
  return id !== undefined && Object.hasOwn(ru.league.after, id) ? (id as keyof typeof ru.league.after) : 'yard';
});
/** Под печать — только трибуны; вступление, перерыв и окна без печати — музыка перерыва (ТЗ-11.11). */
const matchSound = computed(() => matchSoundScene({
  started: started.value,
  phase: phase.value,
  overlay: overlay.value,
  penalty: flow.value?.stage ?? null,
  learning: learn.entry.value !== null,
  covered: warm.open.value || learn.rights.value !== null,
}));
</script>

<template>
  <main class="match">
    <template v-if="view && state && run">
      <MatchScene
        :view="view"
        :kit="worn.kit"
        :deco="worn.deco"
        :rival-kit="rivalKitOf(rival, worn.kit)"
        :us="{ name: club.name || t.sides.us, city: club.city, backName: club.backName, backNumber: club.backNumber }"
        :rival="cupScene ? cupScene.rival : { name: rivalTitle, city: club.city }"
        :cup="cupScene?.cup"
        :series="sv?.board"
        :night="cupInfo?.round === 'f'"
        :width="width"
        :layout="flow || learnOpen || (cupInfo && !started) || (!started && (warm.open.value || frame?.warm !== undefined)) ? undefined : state.layout"
        :shout="seriesUi ? seriesUi.shout : shown.shout"
        :bump="shown.bump"
        :goal-text="shown.goalText"
        :prev-score="shown.prevScore"
        :goal-anim="hasGoalAnim"
        :lit="started ? [] : litCodes(newKeys, state.keymap, state.layout)"
        :ball="shown.shout === null && !flow"
        :intro="!started"
        :sparks="totalStars >= 60 && !warm.open.value && frame?.warm === undefined && overlay === 'none'"
        :sparks-muted="!soundOn"
        :hide-keyboard="overlay === 'help'"
        :static-motion="frame !== undefined"
        @help="act('help')"
      />
      <ShellHeader
        match
        :pause="overlay === 'none' && !learnOpen && !warm.open.value && frame?.warm === undefined"
        :sound="matchSound"
        @pause="act('pause')"
      />

      <PenaltyWindow
        v-if="flow"
        v-show="overlay === 'none'"
        :flow="flow"
        :total="view.score"
        :league="league"
        :scroll-end="frame?.show?.scrollEnd"
        :autofocus="frame === undefined"
        @update:input="typeAnswer"
        @submit="answerPenalty"
        @skip="skipShot"
        @next="afterPenalty"
      />
      <ComebackBanner v-if="comeback && !started && overlay === 'none'" />
      <CupIntro
        v-if="cupInfo && !started"
        v-show="overlay === 'none'"
        :info="cupInfo"
        :club="club.name || t.sides.us"
        @start="start"
        @help="act('help')"
        @home="router.push('/home')"
      />
      <p
        v-if="cupInfo && started && !flow"
        class="cupban"
      >
        <template v-if="sv">
          {{ cupInfo.title }}<small>{{ sv.board.ban }}</small>
        </template>
        <template v-else-if="state.phase === 'extra'">
          {{ ru.match.banner.extra }}<small>{{ ru.cup.match.extraNote }}</small>
        </template>
        <template v-else>
          {{ cupInfo.title }}
        </template>
      </p>
      <MatchWindows
        :state="state"
        :overlay="overlay"
        :started="started || cupInfo !== null || warm.open.value || frame?.warm !== undefined"
        :initial-help-step="frame?.spec.helpStep"
        :info="lessonInfo"
        :plan="learn.plan.value"
        :after="learn.after.value"
        :covered="warm.open.value || frame?.warm !== undefined"
        :static-motion="frame !== undefined"
        :preset="matchPreset"
        @act="act"
        @start="start"
        @second="secondHalf"
        @learn="(id) => void learn.open(id)"
        @close-all="closeAll"
        @home="router.push('/home')"
        @leave="router.push('/map')"
      />
      <BreakLearn
        v-if="learn.entry.value"
        :entry="learn.entry.value"
        :deps="learn.deps"
        :fail="learn.fail.value"
        :kit-body="worn.kit.body"
        :kit-trim="worn.kit.trim"
        :rival-body="rivalKitOf(rival, worn.kit).body"
        :layout="state.layout"
        @close="learn.close()"
        @second="learnSecond"
        @next="(id) => void learn.open(id)"
        @again="void learn.again()"
        @done="learn.done"
      />
      <Warmup
        v-if="warm.open.value || frame?.warm !== undefined"
        :step="frame?.warm"
        :frozen="frame !== undefined"
        @done="warm.close()"
        @skip="warm.close()"
      />
      <RightsCard
        v-if="learn.rights.value && learn.entry.value === null"
        :card="learn.rights.value.card"
        :fresh="learn.rights.value.fresh"
        :owner="ownerLine"
        @close="rightsClosed"
      />
    </template>
    <p
      v-else-if="pack.state.value === 'loading'"
      class="msg"
    >
      {{ t.loading }}
    </p>
    <div
      v-else-if="pack.state.value !== 'ok'"
      class="msg"
    >
      {{ t.failed }}
      <KeyButton
        primary
        @click="pack.retry()"
      >
        {{ t.again }}
      </KeyButton>
    </div>
  </main>
</template>

<style scoped>
.match { position: absolute; inset: 0; color: var(--text); }
.cupban { position: absolute; left: 50%; transform: translateX(-50%); top: 92px; margin: 0; font-size: 24px; font-weight: 800; white-space: nowrap; color: #fff; text-shadow: 0 2px 6px rgb(0 0 0 / 0.85); pointer-events: none; }
.cupban small { margin-left: 12px; font-size: 18px; font-weight: 700; }
.msg { position: absolute; inset: 0; display: grid; place-content: center; gap: 12px; text-align: center; font-size: 20px; }
</style>
