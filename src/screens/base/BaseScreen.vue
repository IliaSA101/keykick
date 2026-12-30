<script setup lang="ts">
/**
 * Тренировочная база (067 Т19, кадры Э4.01–08, 41, 47): сверху игры на интерес («сегодня можно N» из двух), ниже учебные, внизу слева — реплика тренера на первом
 * входе. «Доска рекордов ›» — вид с рекордами (Esc — назад на Базу). Учебная играет окном `LearnWindow` над Базой (067-Р4, Р16), игра на интерес — адресом
 * `/base/<игра>` (`FunShell`). Esc — Дом, Enter — главная игра. Правила — `engine/base`, проводка — `app/base`; экран только показывает.
 * Вход закрыт замком Базы (ТЗ-1.9) — на Дом. Правая нижняя панель — «Минута тренера» (067 Т25, Р173): «Начать» ведёт на `/coach`; Enter её запускает, когда игр на интерес не осталось.
 */
import { computed, inject, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  baseNavDirOf, baseTargetKey, defaultBaseTarget, initialBaseTarget, isBaseNavBlocked, isBaseTargetOpen, moveBaseTarget, parseBaseTargetKey, rememberBaseTarget, type BaseTarget,
} from '../../app/base/nav';
import { wornOf } from '../../app/base/play';
import { baseCtxOf, baseScreen, coachDue, failWhy, seeCoach } from '../../app/base/run';
import { useBase } from '../../app/base/useBase';
import { useHomeInput } from '../../app/home/useHomeInput';
import { breakCtx } from '../../app/learn/entry';
import { artUrl } from '../../art/assets';
import { insetOf } from '../../components/home/geometry';
import SceneFill from '../../components/home/SceneFill.vue';
import { useStageWidth } from '../../components/home/useStageWidth';
import CoachBubble from '../../components/panel/CoachBubble.vue';
import ScreenHead from '../../components/league/ScreenHead.vue';
import LearnWindow from '../../components/learn/LearnWindow.vue';
import type { FunId } from '../../engine/base/open';
import { rivalBodyOf } from '../../engine/club/rival';
import { clubDef, type Club } from '../../engine/club/section';
import { rivalOf } from '../../engine/cup/teams';
import { ru } from '../../i18n/ru';
import MinutePanel from '../../components/coach/MinutePanel.vue';
import { minuteLesson, minuteOf, pct } from '../../app/coach/run';
import { coachDef, type CoachKeys } from '../../engine/coach/section';
import { formDef } from '../../engine/form/section';
import type { FormState } from '../../engine/form/rank';
import { keymap } from '../../engine/typing/layouts';
import FunCards from './FunCards.vue';
import LearnList from './LearnList.vue';
import RecordsBoard from './RecordsBoard.vue';

const t = ru.base;
const width = useStageWidth();
/** Картинка Базы (1920×1080) по высоте 125 % сцены — 1422 базовых px; шире (2560×1080) по бокам — размытое продолжение (4.20/4.22, 071 М1.1). */
const BG_W = (640 * 1.25 * 1920) / 1080;
const off = computed(() => insetOf(width.value, BG_W));
const router = useRouter();
const route = useRoute();
const { session, pack, input, data, today } = useHomeInput();
const clock = inject<(() => { now: number; day: string }) | null>('kk-home-clock', null);
const now = (): number => clock?.().now ?? Date.now();

const sections = computed(() => (session.player.value.kind === 'ok' ? session.player.value.env.sections : undefined));
const club = computed(() => data<Club>('club', clubDef.empty()));
/** Надетая в Раздевалке форма: карточки игр (позы Саши) и фишки учебных игр (06.12). */
const worn = computed(() => wornOf(sections.value));
/** Последний изученный урок (cur - 1, не ниже звёзд) — один поиск на буквы учебных игр и панель «Минута тренера» (078 М2). */
const courseLesson = computed(() => (input.value ? minuteLesson(pack.pack.value, input.value.cur, input.value.stars) : null));
/** Урок ребёнка (cur — для порогов открытия игр, синхронно с `useBase.ts`) и выученные буквы `courseLesson`. */
const lesson = computed<{ n: number; keys: string } | null>(() => (input.value && pack.pack.value ? { n: input.value.cur, keys: courseLesson.value?.keys ?? '' } : null));
/** Цвет фишек соперника в учебной игре — форма команды двора урока при надетой форме (067-Р216, как у BreakLearn). */
const rivalBody = computed(() => (lesson.value ? rivalBodyOf(rivalOf(Math.min(lesson.value.n, 32)), worn.value.kit) : undefined));
// кадр стенда (только в разработке): доска рекордов открыта сразу, Кубок сыгран (Штрафной открыт); в игре факт — из сохранения
const standProvider = inject<(() => { board?: boolean; cup?: boolean }) | null>('kk-base-stand', null);
const isStand = standProvider !== null;
const stand = (): { board?: boolean; cup?: boolean } => standProvider?.() ?? {};
const ctx = computed(() => (input.value ? baseCtxOf(input.value, today(), stand().cup) : null));
const view = computed(() => {
  const l = lesson.value;
  const c = ctx.value;
  if (!l || !c) return null;
  return baseScreen(sections.value, c, breakCtx(sections.value, { lesson: l.n, keys: l.keys, entries: [], now: now(), day: today() }));
});
// панель «Минута тренера» (067 Т25, Р173): две трудные клавиши раздела `coach`, не хватает — свежие клавиши урока (Р280)
const coachData = computed(() => data<CoachKeys>(coachDef.name, coachDef.empty()));
const formData = computed(() => data<FormState>(formDef.name, formDef.empty()));
const minute = computed(() => minuteOf(coachData.value, formData.value, keymap, courseLesson.value));
const minuteTiles = computed(() => minute.value.tiles.map((k) => ({ ch: k.ch, pct: pct(k.permille) })));
const canMinute = computed(() => session.status.value === 'ok');

const bodyEl = ref<HTMLElement | null>(null);
const selected = ref<BaseTarget | null>(null);
const primaryFun = computed(() => (selected.value?.kind === 'fun' ? selected.value.id : null));
const primaryLearn = computed(() => (selected.value?.kind === 'learn' ? selected.value.id : null));
const primaryMinute = computed(() => selected.value?.kind === 'minute');

function startMinute(): void {
  if (!canMinute.value) return;
  const target: BaseTarget = { kind: 'minute' };
  selected.value = target;
  if (!isStand) rememberBaseTarget(target);
  void router.push('/coach');
}

const base = useBase(session, { lesson: () => lesson.value, now, day: today, sections: () => sections.value, ok: () => session.player.value.kind === 'ok' && session.status.value === 'ok' });
const board = ref(stand().board === true);
const coach = ref(false);
const why = computed(() => failWhy(base.fail.value));

/** Замок Базы (ТЗ-1.9) закрыт — экрана нет, Дом. Решаем, как только вход собран. */
watch(ctx, (c) => c && !c.open && void router.replace('/home'), { immediate: true });

let started = false;
/** Один раз, когда вид собран: реплика тренера на первом входе; адрес `/base/<учебная>` открывает её окно (перезагрузка посреди игры — окно со старта). */
watch([view, canMinute], ([v, cm]) => {
  if (!v) return;
  if (selected.value === null) selected.value = initialBaseTarget(v, cm, isStand);
  else if (!isBaseTargetOpen(v, selected.value, cm)) selected.value = defaultBaseTarget(v, cm);
  if (started) return;
  started = true;
  coach.value = coachDue(sections.value);
  const play = route.query.play;
  if (typeof play === 'string') {
    void router.replace('/base');
    void base.open(play);
  }
}, { immediate: true });

function closeCoach(): void {
  coach.value = false;
  const patch = seeCoach(sections.value, today());
  if (patch !== null && session.status.value === 'ok') session.save(patch);
}
function playFun(id: FunId): void {
  const target: BaseTarget = { kind: 'fun', id };
  selected.value = target;
  if (!isStand) rememberBaseTarget(target);
  void router.push(`/base/${id}`);
}
function playLearn(id: string): void {
  const target: BaseTarget = { kind: 'learn', id };
  selected.value = target;
  if (!isStand) rememberBaseTarget(target);
  void base.open(id);
}
function activateTarget(target: BaseTarget | null): void {
  if (target === null) return;
  if (target.kind === 'fun') playFun(target.id);
  else if (target.kind === 'learn') playLearn(target.id);
  else startMinute();
}
function focusTarget(target: BaseTarget): void {
  bodyEl.value?.querySelector<HTMLButtonElement>(`[data-base-nav="${baseTargetKey(target)}"]`)?.focus();
}
function onFocusIn(e: FocusEvent): void {
  if (board.value || base.entry.value !== null || view.value === null) return;
  const el = e.target instanceof Element ? e.target.closest('[data-base-nav]') : null;
  const target = parseBaseTargetKey(el?.getAttribute('data-base-nav'));
  if (target !== null && isBaseTargetOpen(view.value, target, canMinute.value)) selected.value = target;
}
function onKey(e: KeyboardEvent): void {
  if (e.defaultPrevented || base.entry.value !== null || view.value === null) return; // окно учебной игры ловит свои клавиши
  if (e.key === 'Escape') {
    if (coach.value) closeCoach();
    else if (board.value) board.value = false;
    else void router.push('/home');
    return;
  }
  if (board.value) return; // доска рекордов открыта: стрелки и Enter Базы молчат
  if (isBaseNavBlocked(e.target)) return; // поля ввода, поповеры и модалки забирают стрелки и Enter
  const dir = baseNavDirOf(e.key);
  if (dir !== null && !e.ctrlKey && !e.altKey && !e.metaKey) {
    e.preventDefault();
    const next = moveBaseTarget(view.value, selected.value, dir, canMinute.value);
    if (next !== null) {
      selected.value = next;
      focusTarget(next);
    }
    return;
  }
  if (e.key === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) {
    activateTarget(selected.value ?? defaultBaseTarget(view.value, canMinute.value));
  }
}
onMounted(() => globalThis.addEventListener('keydown', onKey));
onUnmounted(() => {
  globalThis.removeEventListener('keydown', onKey);
  if (coach.value) closeCoach(); // ушёл с Базы, не закрыв реплику: она была показана — метку первого входа пишем (036-Р11, 067-Р212)
});

const field = computed(() => input.value?.cur ?? 1);
</script>

<template>
  <main class="base">
    <SceneFill
      :active="off > 0"
      :src="artUrl('baseBgBase')"
    />
    <div
      class="bg"
      :class="{ 'scene-soft-edge': off > 0 }"
      :style="{ left: `${off}px`, right: `${off}px` }"
    />
    <div class="band" />
    <ScreenHead
      :title="board ? `${ru.home.houses.base} · ${t.recordsSuffix}` : ru.home.houses.base"
      :chips="[`${ru.kit.back} · ${ru.kit.esc}`]"
      :input="input"
      sub="club"
      @chip="board ? (board = false) : router.push('/home')"
    />
    <template v-if="view">
      <RecordsBoard
        v-if="board"
        :view="view"
        :today="today()"
        :club="club.name"
      />
      <div
        v-else
        ref="bodyEl"
        class="body"
        @focusin="onFocusIn"
      >
        <div class="hd">
          <h2>{{ t.funHead }}</h2>
          <span class="end">
            <span class="nav-hint">{{ t.navHint }}</span>
            <button
              type="button"
              class="kb-chip"
              @click="board = true"
            >{{ t.board }}</button>
          </span>
        </div>
        <FunCards
          :view="view"
          :today="today()"
          :primary="primaryFun"
          :cur="field"
          :kit="worn.kit"
          @play="playFun"
        />
        <div class="bot">
          <LearnList
            :rows="view.learn"
            :primary="primaryLearn"
            @play="playLearn"
          />
          <MinutePanel
            :keys="minuteTiles"
            :fresh="minute.fresh"
            :primary="primaryMinute"
            :off="!canMinute"
            @start="startMinute"
          />
        </div>
        <!-- тренер в нижней полосе под .bot (075-Р3 Момент 11): 0 px пересечения с карточками и на 1920, и на 1024 -->
        <CoachBubble
          class="coach kb-coach-bar"
          :text="coach ? t.coachFirst : ''"
          :width="560"
          @close="closeCoach"
          @again="coach = true"
        />
      </div>
    </template>
    <LearnWindow
      v-if="base.entry.value"
      :key="`${base.entry.value.flow.game}-${base.entry.value.flow.seed}`"
      :flow="base.entry.value.flow"
      :before="base.entry.value.before"
      :deps="base.deps"
      :kit-body="worn.kit.body"
      :kit-trim="worn.kit.trim"
      :rival-body="rivalBody"
      layout="jcuken-win"
      :stake="base.entry.value.stake"
      @close="base.close()"
      @again="void base.again()"
    />
    <p
      v-if="base.fail.value !== null"
      class="fail"
      role="alert"
    >
      {{ ru.learn.end.saveFail }} {{ why }}
    </p>
  </main>
</template>

<style scoped>
/* числа — базовые px сцены 1024×640 (1920 ÷ 1,6875), как кадры Э4.01–08 */
.base { position: absolute; inset: 0; overflow: hidden; }
/* доска рекордов на 1024: «Тренировочная база · рекорды · «Прогресс»» целиком — заголовок строки чуть мельче, промежутки правой группы уже (067 Т22; выше 1100 — как в макете Э4.08) */
@media (max-width: 1100px) {
  .base :deep(.kb-head h1) { font-size: 19px; }
  .base :deep(.kb-stats) { gap: 6px; margin-left: 8px; }
}
.bg { position: absolute; top: 0; bottom: 0; left: 0; right: 0; background: #1a1f2a v-bind("`url('${artUrl('baseBgBase')}')`") center bottom / auto 125% no-repeat; }
/* строка экрана — интерфейс, а не сцена: под ней тёмная полоса на всю ширину окна, чтобы текст читался на любом фоне */
.band { position: absolute; left: 0; right: 0; top: 0; height: 86px; pointer-events: none; background: linear-gradient(rgb(21 20 58 / 0.94) 0 80%, rgb(21 20 58 / 0)); }
.body { position: absolute; left: calc(var(--stage-inset, 0px) + 16px); right: calc(var(--stage-inset, 0px) + 16px); top: 86px; bottom: 8px; display: flex; flex-direction: column; gap: 5px; }
/* зазор 17 px над .funs (gap 5 + margin 12): метка .fun .mark (top -14 px) не задевает заголовок и «Доску рекордов ›» */
.hd { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.hd h2 { margin: 0; font-size: 20px; line-height: 1.2; text-shadow: 0 1px 5px rgb(8 8 24 / 0.85); }
.end { margin-left: auto; display: flex; align-items: center; gap: 10px; }
.nav-hint { font-size: 12px; color: var(--text-muted); white-space: nowrap; text-shadow: 0 1px 4px rgb(8 8 24 / 0.85); }
.bot { display: flex; align-items: flex-start; gap: 12px; min-height: 0; }
.fail { position: absolute; bottom: 8px; left: 50%; z-index: 12; box-sizing: border-box; transform: translateX(-50%); margin: 0; max-width: 900px; padding: 5px 16px; border-radius: 10px; background: rgb(21 20 58 / 0.96); box-shadow: inset 0 0 0 1.5px var(--border), 0 6px 16px rgb(0 0 0 / 0.45); text-align: center; font-size: 16px; font-weight: 800; color: var(--text); }
</style>
