<script setup lang="ts">
/**
 * Блок «Проверка (только /next/)» страницы родителя (069 Т2, 069-Р1: без макета — служебная оснастка, вид — блок «Файл сохранения»):
 * поставить игроку любой урок, звёзды, монеты, Кубок и день без прохождения с начала. Клуб остаётся свой (069-Р4), остальное — пустое.
 * Запись — `transfer.setSections`: замок, копия прежнего, проверка конверта. Чанк подключает `ParentScreen` под `__NEXT_TOOLS__`;
 * в выпуск блок не входит (ворота `tools/site-gate.mjs`). На стенде кадров блока нет (решает `ParentScreen`): кадры страницы родителя — как на макете.
 */
import { computed, nextTick, ref, watch } from 'vue';
import { useSession } from '../../app/save/session';
import { loadFixture } from '../frame/frameFixture';
import { asFrame, KEEP } from './asFrame';
import KeyButton from '../../components/kit/KeyButton.vue';
import StarIcon from '../../components/kit/StarIcon.vue';
import {
  CUP_STATES,
  STORY_MODES,
  defaultCounters,
  defaultDay,
  presetPatch,
  totalStars,
  type CupState,
  type StoryMode,
} from '../../engine/probe/preset';
import { ru } from '../../i18n/ru';
import { probe as t } from '../../i18n/ru/probe';
import { ProbeReport } from './report';

const props = defineProps<{ pid: string; playersCount?: number; order: readonly string[]; names: Readonly<Record<string, string>> }>();
const emit = defineEmits<{ changed: [] }>();

const session = useSession();

const lesson = ref(1);
const stars = ref<0 | 1 | 2 | 3>(3);
const cup = ref<CupState>('none');
const story = ref<StoryMode>('by-lesson');
const grade = ref<number | null>(null);
const GRADES = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const initCounters = defaultCounters(1, 'none');
const coins = ref(initCounters.coins);
const fans = ref(initCounters.fans);
const coinsEdited = ref(false);
const fansEdited = ref(false);
const day = ref(defaultDay(1));
const dayEdited = ref(false);
const todayN = ref(0);
const bought = ref(false);
const busy = ref(false);
const code = ref('');
const note = ref('');
const ok = ref(false);

type CleanKind = 'resetClub' | 'deletePlayer' | 'deleteOthers' | 'clearCopiesBin' | 'wipeAll';
const cleanAsk = ref<CleanKind | null>(null);
const root = ref<HTMLElement | null>(null);

const totalLessons = computed(() => (props.order.length > 0 ? props.order.length : 32));
const starInfo = computed(() => totalStars(lesson.value, stars.value, totalLessons.value));
const hasOthers = computed(() => (props.playersCount ?? 0) > 1 && props.pid !== '');

/** Уроки списка: «N. название», последняя строка — «Двор пройден». */
const lessons = computed(() => [...props.order.map((id, i) => `${i + 1}. ${props.names[id] ?? id}`), t.lessonAll]);

// день, монеты и болельщики идут за уроком и Кубком, пока их не меняли руками (Момент 4, 13.12)
watch([lesson, cup, totalLessons], ([n, c, all]) => {
  if (!dayEdited.value) day.value = defaultDay(n);
  const next = defaultCounters(n, c, all);
  if (!coinsEdited.value) coins.value = next.coins;
  if (!fansEdited.value) fans.value = next.fans;
});

function resetCoins(): void {
  coinsEdited.value = false;
  coins.value = defaultCounters(lesson.value, cup.value, totalLessons.value).coins;
}

function resetFans(): void {
  fansEdited.value = false;
  fans.value = defaultCounters(lesson.value, cup.value, totalLessons.value).fans;
}

async function askClean(kind: CleanKind): Promise<void> {
  cleanAsk.value = kind;
  await nextTick();
  root.value?.querySelector<HTMLElement>('[data-probe="clean-dialog"] [data-cancel]')?.focus();
}

async function runClean(): Promise<void> {
  const kind = cleanAsk.value;
  if (kind === null || busy.value) return;
  cleanAsk.value = null;
  busy.value = true;
  try {
    if (kind === 'resetClub') {
      if (props.pid === '') return;
      const res = await session.transfer.setSections(props.pid, {}, []);
      ok.value = res.ok;
      note.value = res.ok ? t.cleanup.done.resetClub : refusal(res);
    } else if (kind === 'deletePlayer') {
      if (props.pid === '') return;
      const res = await session.transfer.purgePlayers([props.pid]);
      ok.value = res.ok;
      note.value = res.ok ? t.cleanup.done.deletePlayer : refusal(res);
    } else if (kind === 'deleteOthers') {
      const here = session.transfer.here();
      const others = [...here.players.map((e) => e.pid), ...here.stuck.map((s) => s.pid)].filter((id) => id !== props.pid);
      if (others.length === 0) {
        ok.value = true;
        note.value = t.cleanup.noOthers;
        return;
      }
      const res = await session.transfer.purgePlayers(others);
      ok.value = res.ok;
      note.value = res.ok ? t.cleanup.done.deleteOthers : refusal(res);
    } else if (kind === 'clearCopiesBin') {
      const res = session.transfer.clearCopiesAndBin();
      ok.value = res.ok;
      note.value = res.ok ? t.cleanup.done.clearCopiesBin : t.failed;
    } else {
      const res = await session.transfer.wipeAll();
      ok.value = res.ok;
      note.value = res.ok ? t.cleanup.done.wipeAll : t.failed;
    }
    emit('changed');
  } finally {
    busy.value = false;
  }
}

/** Отказ записи → строка итога. */
function refusal(res: { why: string; name?: string }): string {
  if (res.why === 'busy') return `${res.name ?? ''} ${ru.frame.notice.busyTail}`;
  if (res.why === 'unreadable') return t.unreadable;
  if (res.why === 'quota') return ru.parent.players.stuck.quota;
  return res.why === 'conflict' ? ru.parent.file.conflict : t.failed;
}

/** Двойной клик: пока идёт запись кнопка занята, а повтор сразу после неё (меньше `REPEAT_MS`) — тот же клик: вторая запись сдвинула бы копию прежнего игрока. */
const REPEAT_MS = 800;
let lastAt = 0;

/** Одна запись за раз (общая у «Поставить» и «Как на кадре»): занято, нет игрока или повтор клика — холостое действие. `write` отвечает, дошло ли дело до записи (опечатка в коде — нет: следующий клик не ждёт). */
async function once(write: () => Promise<boolean>): Promise<void> {
  if (busy.value || props.pid === '' || props.order.length === 0 || Date.now() - lastAt < REPEAT_MS) return;
  busy.value = true;
  try {
    const touched = await write();
    if (touched) lastAt = Date.now();
    emit('changed');
  } finally {
    busy.value = false;
  }
}

const put = (): Promise<void> =>
  once(async () => {
    const patch = presetPatch(
      { lesson: lesson.value, stars: stars.value, coins: coins.value, fans: fans.value, day: day.value, todayN: todayN.value, cup: cup.value, bought: bought.value, story: story.value, grade: grade.value },
      { order: props.order, dayAgo: (ago) => new Date(Date.now() - ago * 86400e3).toLocaleDateString('sv-SE'), now: Date.now() },
    );
    const res = await session.transfer.setSections(props.pid, patch, ['club']);
    ok.value = res.ok;
    note.value = res.ok ? `${lesson.value > props.order.length ? t.doneAll : `${t.done} ${lesson.value}`}, ${t.doneCup} ${t.cupOpt[cup.value]}. ${t.copy}` : refusal(res);
    return true;
  });

/** «Как на кадре»: разделы фикстуры по коду доски; имя и клуб — свои, при отдельной кнопке сохраняется и текущий Кубок. */
const putFrame = (keepCup: boolean): Promise<void> =>
  once(async () => {
    const res = await asFrame(code.value, props.pid, { load: loadFixture, transfer: session.transfer }, keepCup ? [...KEEP, 'cup'] : KEEP);
    ok.value = res.ok;
    note.value = res.ok ? `${t.frameDone} ${code.value.trim()}. ${t.copy}` : res.why === 'unknown' ? `${t.frameUnknown} ${code.value.trim()}` : refusal(res);
    return res.ok || res.why !== 'unknown';
  });
</script>

<template>
  <section
    ref="root"
    class="pa-blk pr"
    @keydown.esc="cleanAsk = null"
  >
    <details
      open
      class="pr-det"
    >
      <summary class="pr-sum">
        <h2>{{ t.title }}</h2>
      </summary>
      <p class="pa-hint">
        {{ t.lead }}
      </p>
      <p
        v-if="pid === ''"
        class="pa-note"
      >
        {{ t.noPlayers }}
      </p>
      <p
        v-else-if="order.length === 0"
        class="pa-note"
      >
        {{ t.loading }}
      </p>
      <template v-else>
        <div class="pr-grid">
          <label class="pa-fld">{{ ru.start.lost.lesson }}
            <select
              v-model.number="lesson"
              class="pr-in"
              data-probe="lesson"
            >
              <option
                v-for="(label, i) in lessons"
                :key="i"
                :value="i + 1"
              >{{ label }}</option>
            </select>
          </label>
          <label class="pa-fld">{{ t.stars }}
            <select
              v-model.number="stars"
              class="pr-in"
              :disabled="starInfo.passed === 0"
              data-probe="stars"
            >
              <option
                v-for="(label, n) in t.starsOpt"
                :key="n"
                :value="n"
              >{{ label }}</option>
            </select>
            <span
              class="pr-sub"
              data-probe="stars-sum"
            >
              <template v-if="starInfo.passed === 0">0 {{ ru.match.status.of }} {{ starInfo.max }} <StarIcon :size="14" /> — {{ t.noPassed }}</template>
              <template v-else>= {{ starInfo.earned }} {{ ru.match.status.of }} {{ starInfo.max }} <StarIcon :size="14" /></template>
            </span>
          </label>
          <label class="pa-fld">{{ ru.frame.menu.cup }}
            <select
              v-model="cup"
              class="pr-in"
              data-probe="cup"
            >
              <option
                v-for="c in CUP_STATES"
                :key="c"
                :value="c"
              >{{ t.cupOpt[c] }}</option>
            </select>
          </label>
          <label class="pa-fld">
            <span class="pr-head">{{ ru.start.lost.coins }}
              <button
                v-if="coinsEdited"
                type="button"
                class="pr-reset"
                data-probe="reset-coins"
                @click.prevent="resetCoins"
              >{{ t.byLesson }}</button>
            </span>
            <input
              v-model.number="coins"
              class="pr-in"
              type="number"
              min="0"
              data-probe="coins"
              @input="coinsEdited = true"
            >
          </label>
          <label class="pa-fld">
            <span class="pr-head">{{ t.fans }}
              <button
                v-if="fansEdited"
                type="button"
                class="pr-reset"
                data-probe="reset-fans"
                @click.prevent="resetFans"
              >{{ t.byLesson }}</button>
            </span>
            <input
              v-model.number="fans"
              class="pr-in"
              type="number"
              min="0"
              data-probe="fans"
              @input="fansEdited = true"
            >
          </label>
          <label class="pa-fld">{{ ru.parent.facts.days }}
            <input
              v-model.number="day"
              class="pr-in"
              type="number"
              min="1"
              @input="dayEdited = true"
            >
          </label>
          <label class="pa-fld">{{ t.todayN }}
            <input
              v-model.number="todayN"
              class="pr-in"
              type="number"
              min="0"
            >
          </label>
          <label class="pa-fld">{{ ru.school.grade.label }}
            <select
              v-model="grade"
              class="pr-in"
              data-probe="grade"
            >
              <option :value="null">{{ ru.school.grade.unset }}</option>
              <option
                v-for="g in GRADES"
                :key="g"
                :value="g"
              >{{ g }}</option>
            </select>
          </label>
          <label class="pa-fld">{{ t.story }}
            <select
              v-model="story"
              class="pr-in"
              data-probe="story"
            >
              <option
                v-for="m in STORY_MODES"
                :key="m"
                :value="m"
              >{{ t.storyOpt[m] }}</option>
            </select>
          </label>
        </div>
        <label class="pr-check"><input
          v-model="bought"
          type="checkbox"
        >{{ t.bought }}</label>
        <div class="pa-row">
          <KeyButton
            md
            :state="busy ? 'off' : undefined"
            @click="put"
          >
            {{ t.set }}
          </KeyButton>
          <label class="pa-fld">{{ t.frameCode }}
            <input
              v-model="code"
              class="pr-in pr-code"
              type="text"
              data-probe="code"
              autocomplete="off"
              @keydown.enter="putFrame(false)"
            >
          </label>
          <KeyButton
            md
            :state="busy ? 'off' : undefined"
            data-probe="as-frame"
            @click="putFrame(false)"
          >
            {{ t.asFrame }}
          </KeyButton>
          <KeyButton
            md
            :state="busy ? 'off' : undefined"
            data-probe="as-frame-cup"
            @click="putFrame(true)"
          >
            {{ t.asFrameCup }}
          </KeyButton>
          <a
            class="pa-link"
            href="#/home"
          >{{ t.go }}</a>
        </div>
        <p
          v-if="note"
          class="pa-note"
          :class="{ 'pr-bad': !ok }"
          role="status"
        >
          {{ note }}
        </p>
      </template>
      <div class="pr-clean">
        <p class="pa-hint">
          {{ t.cleanup.title }}
        </p>
        <div class="pa-row">
          <KeyButton
            md
            quiet
            :state="busy || pid === '' ? 'off' : undefined"
            data-probe="clean-reset-club"
            @click="askClean('resetClub')"
          >
            {{ t.cleanup.resetClub }}
          </KeyButton>
          <KeyButton
            md
            quiet
            :state="busy || pid === '' ? 'off' : undefined"
            data-probe="clean-delete-player"
            @click="askClean('deletePlayer')"
          >
            {{ ru.parent.players.delete }}
          </KeyButton>
          <KeyButton
            md
            quiet
            :state="busy || !hasOthers ? 'off' : undefined"
            data-probe="clean-delete-others"
            @click="askClean('deleteOthers')"
          >
            {{ t.cleanup.deleteOthers }}
          </KeyButton>
          <KeyButton
            md
            quiet
            :state="busy ? 'off' : undefined"
            data-probe="clean-copies-bin"
            @click="askClean('clearCopiesBin')"
          >
            {{ t.cleanup.clearCopiesBin }}
          </KeyButton>
          <KeyButton
            md
            quiet
            class="pa-redline"
            :state="busy ? 'off' : undefined"
            data-probe="clean-wipe-all"
            @click="askClean('wipeAll')"
          >
            {{ t.cleanup.wipeAll }}
          </KeyButton>
        </div>
        <div
          v-if="cleanAsk !== null"
          class="pa-flow"
          role="alertdialog"
          data-probe="clean-dialog"
        >
          <p>{{ t.cleanup.ask[cleanAsk] }}</p>
          <div class="pa-row">
            <KeyButton
              md
              class="pa-red"
              :state="busy ? 'off' : undefined"
              data-probe="clean-yes"
              @click="runClean"
            >
              {{ t.cleanup.yes }}
            </KeyButton>
            <KeyButton
              md
              quiet
              data-cancel
              @click="cleanAsk = null"
            >
              {{ ru.start.club.cancel }}
            </KeyButton>
          </div>
        </div>
      </div>
      <p
        v-if="note && (pid === '' || order.length === 0)"
        class="pa-note"
        :class="{ 'pr-bad': !ok }"
        role="status"
      >
        {{ note }}
      </p>
      <component :is="ProbeReport" />
    </details>
  </section>
</template>

<style scoped>
.pr-det { margin: 0; }
.pr-sum { display: flex; align-items: center; gap: 8px; cursor: pointer; list-style: none; }
.pr-sum::-webkit-details-marker { display: none; }
.pr-sum::before { content: '▸'; font-size: 14px; transition: transform 0.15s ease; }
.pr-det[open] > .pr-sum::before { transform: rotate(90deg); }
.pr-sum h2 { margin: 0; }
.pr-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 4px 14px; }
.pr-in { box-sizing: border-box; width: 100%; min-height: 44px; padding: 0 10px; border: 1px solid var(--paper-border); border-radius: 10px; background: var(--paper-field); color: inherit; font: inherit; }
.pa-fld { font-weight: 700; font-size: 12px; }
.pr-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.pr-reset { padding: 0 6px; border: 1px solid var(--paper-border); border-radius: 6px; background: var(--paper-note); color: inherit; font: inherit; font-size: 11px; cursor: pointer; }
.pr-sub { font-weight: 400; color: #555; font-size: 12px; }
.pr-code { width: 140px; }
.pr-check { display: flex; align-items: center; gap: 8px; min-height: 44px; margin-top: 6px; font-weight: 700; }
.pr-clean { margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--paper-border); }
.pr-bad { border: 2px solid var(--paper-wrong); }
</style>
