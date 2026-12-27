<script setup lang="ts">
/**
 * Вкладка 2 стенда /next/ (077 Т4): быстрый запуск любого из 32 уроков печати (`#/match?lesson=<id>`)
 * и живой инспектор всех ~635 задач «Школы» через `loadTasks()` внутри боевого `<TaskPaper>`.
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { loadTasks } from '../../app/school/tasksBank';
import KeyButton from '../../components/kit/KeyButton.vue';
import TaskPaper from '../../components/paper/TaskPaper.vue';
import type { PaperVerdict } from '../../components/paper/paper';
import {
  PROBE_MECHANICS,
  filterProbeTasks,
  type ProbeArtFilter,
} from '../../engine/probe/preset';
import { createRandom } from '../../engine/random';
import {
  answerText,
  checkAnswer,
  emptyInput,
  seedFromText,
  type AnswerInput,
} from '../../engine/school/answers';
import type { Task } from '../../engine/school/tasks';
import { ru } from '../../i18n/ru';
import { probe as t } from '../../i18n/ru/probe';

const props = defineProps<{ order: readonly string[]; names: Readonly<Record<string, string>> }>();
const router = useRouter();
const GRADES = [1, 2, 3, 4, 5, 6, 7, 8] as const;

const pickLesson = ref(props.order[0] ?? '');
watch(() => props.order, (list) => {
  if (list.length > 0 && !list.includes(pickLesson.value)) pickLesson.value = list[0]!;
});
const lessonItems = computed(() => props.order.map((id, i) => ({ id, label: `${i + 1}. ${props.names[id] ?? id}` })));

function launchLesson(): void {
  if (!pickLesson.value) return;
  void router.push({ path: '/match', query: { lesson: pickLesson.value } });
}

const bank = ref<readonly Task[]>([]);
const loading = ref(true);
const filterGrade = ref<number | null>(null);
const filterMechanic = ref('all');
const filterArt = ref<ProbeArtFilter>('all');
const search = ref('');
const idx = ref(0);
const widthMode = ref<'1920' | '1024'>('1920');
const showAnswer = ref(false);

const filtered = computed(() =>
  filterProbeTasks(bank.value, {
    grade: filterGrade.value,
    mechanic: filterMechanic.value,
    art: filterArt.value,
    query: search.value,
  }),
);
const currentTask = computed<Task | null>(() => filtered.value[idx.value] ?? null);
const counterText = computed(() =>
  t.inspector.counter.replace('{k}', String(idx.value + 1)).replace('{n}', String(filtered.value.length)),
);
const useDigits = computed(() =>
  currentTask.value !== null && ['choice', 'multi', 'pictures'].includes(currentTask.value.answer.kind),
);

const taskInput = ref<AnswerInput>({ kind: 'integer', value: '' });
const hint = ref<string | null>(null);
const verdict = ref<PaperVerdict | null>(null);

function resetTaskState(task: Task | null): void {
  hint.value = null;
  verdict.value = null;
  showAnswer.value = false;
  if (task === null) return;
  taskInput.value = emptyInput(task.answer, createRandom(seedFromText(task.id)));
}

watch([filterGrade, filterMechanic, filterArt, search], () => {
  idx.value = 0;
});
watch(filtered, (list) => {
  if (idx.value >= list.length) idx.value = Math.max(0, list.length - 1);
});
watch(currentTask, (task) => resetTaskState(task), { immediate: true });

function prev(): void {
  if (idx.value > 0) idx.value -= 1;
}

function next(): void {
  if (idx.value < filtered.value.length - 1) idx.value += 1;
}

function onSubmit(): void {
  const task = currentTask.value;
  if (task === null) return;
  const res = checkAnswer(task.answer, taskInput.value);
  if (res === 'empty' || res === 'incomplete' || res === 'format') {
    hint.value = ru.paper.hint[res];
    verdict.value = null;
    return;
  }
  hint.value = null;
  if (res === 'correct') {
    verdict.value = { kind: 'goal', text: t.inspector.verdictOk, next: t.inspector.nextTask };
  } else {
    verdict.value = {
      kind: 'miss',
      text: `${t.inspector.verdictBad} ${answerText(task.answer, ru.paper.letters)}`,
      next: t.inspector.nextTask,
    };
  }
}

function onSkip(): void {
  if (idx.value < filtered.value.length - 1) next();
  else resetTaskState(currentTask.value);
}

function onNext(): void {
  if (idx.value < filtered.value.length - 1) next();
  else resetTaskState(currentTask.value);
}

/** Стрелки ← / → листают задачи только вне полей ввода, списков и соединялки. */
function arrowBlocked(target: EventTarget | null): boolean {
  const el = target instanceof HTMLElement ? target : globalThis.document?.activeElement;
  if (!(el instanceof HTMLElement)) return false;
  return el.closest('input, select, textarea, [contenteditable], .pf-match, [data-kind="match"], [role="listbox"]') !== null;
}

function onKey(e: KeyboardEvent): void {
  if (e.ctrlKey || e.altKey || e.metaKey || arrowBlocked(e.target)) return;
  if (e.key === 'ArrowLeft') {
    if (idx.value > 0) {
      e.preventDefault();
      prev();
    }
  } else if (e.key === 'ArrowRight') {
    if (idx.value < filtered.value.length - 1) {
      e.preventDefault();
      next();
    }
  }
}

let alive = true;
onMounted(() => {
  globalThis.window?.addEventListener('keydown', onKey);
  void loadTasks().then((list) => {
    if (!alive) return;
    bank.value = list;
    loading.value = false;
  });
});
onUnmounted(() => {
  alive = false;
  globalThis.window?.removeEventListener('keydown', onKey);
});
</script>

<template>
  <div class="ins">
    <section class="ins-card">
      <h3 class="ins-h">
        {{ t.inspector.lessonsTitle }}
      </h3>
      <p class="pa-hint">
        {{ t.inspector.lessonsLead }}
      </p>
      <p
        v-if="order.length === 0"
        class="pa-note"
      >
        {{ t.loading }}
      </p>
      <div
        v-else
        class="pa-row"
      >
        <select
          v-model="pickLesson"
          class="ins-in ins-lesson"
          :aria-label="ru.start.lost.lesson"
          data-probe="ins-lesson"
        >
          <option
            v-for="item in lessonItems"
            :key="item.id"
            :value="item.id"
          >
            {{ item.label }}
          </option>
        </select>
        <KeyButton
          md
          quiet
          data-probe="ins-start-lesson"
          @click="launchLesson"
        >
          {{ t.inspector.startLesson }}
        </KeyButton>
      </div>
    </section>

    <section class="ins-card">
      <h3 class="ins-h">
        {{ t.inspector.tasksTitle }}
      </h3>
      <p class="pa-hint">
        {{ t.inspector.tasksLead }}
      </p>
      <p
        v-if="loading"
        class="pa-note"
      >
        {{ t.inspector.loading }}
      </p>
      <p
        v-else-if="bank.length === 0"
        class="pa-note"
      >
        {{ t.inspector.emptyBank }}
      </p>
      <template v-else>
        <div class="ins-filters">
          <label class="pa-fld">{{ ru.school.grade.label }}
            <select
              v-model="filterGrade"
              class="ins-in"
              data-probe="ins-grade"
            >
              <option :value="null">{{ t.inspector.all }}</option>
              <option
                v-for="g in GRADES"
                :key="g"
                :value="g"
              >{{ g }}</option>
            </select>
          </label>
          <label class="pa-fld">{{ t.inspector.mechanic }}
            <select
              v-model="filterMechanic"
              class="ins-in"
              data-probe="ins-mechanic"
            >
              <option value="all">{{ t.inspector.all }}</option>
              <option
                v-for="m in PROBE_MECHANICS"
                :key="m.id"
                :value="m.id"
              >{{ ru.school.kinds[m.id] ?? m.id }}</option>
            </select>
          </label>
          <label class="pa-fld">{{ t.inspector.art }}
            <select
              v-model="filterArt"
              class="ins-in"
              data-probe="ins-art"
            >
              <option value="all">{{ t.inspector.all }}</option>
              <option value="webp">{{ t.inspector.artOpt.webp }}</option>
              <option value="svg">{{ t.inspector.artOpt.svg }}</option>
              <option value="none">{{ t.inspector.artOpt.none }}</option>
            </select>
          </label>
          <label class="pa-fld">{{ t.inspector.search }}
            <input
              v-model="search"
              class="ins-in"
              type="search"
              :placeholder="t.inspector.searchPlaceholder"
              data-probe="ins-search"
            >
          </label>
        </div>

        <p
          v-if="currentTask === null"
          class="pa-note"
        >
          {{ t.inspector.emptyFiltered }}
        </p>
        <template v-else>
          <div class="ins-bar">
            <strong data-probe="ins-counter">{{ counterText }} · <code>{{ currentTask.id }}</code></strong>
            <span class="ins-meta">
              <span v-if="currentTask.grade">{{ currentTask.grade }} {{ t.inspector.gradeShort }}</span>
              <span>{{ t.inspector.levelShort }} {{ currentTask.level }}</span>
              <span>{{ currentTask.answer.kind }}</span>
              <span v-if="currentTask.line">{{ currentTask.line }}</span>
            </span>
            <div class="ins-w">
              <span class="pa-hint">{{ t.inspector.widthLabel }}:</span>
              <button
                type="button"
                class="ins-pill"
                :class="{ on: widthMode === '1920' }"
                :aria-pressed="widthMode === '1920'"
                data-probe="ins-w1920"
                @click="widthMode = '1920'"
              >
                1920
              </button>
              <button
                type="button"
                class="ins-pill"
                :class="{ on: widthMode === '1024' }"
                :aria-pressed="widthMode === '1024'"
                data-probe="ins-w1024"
                @click="widthMode = '1024'"
              >
                1024
              </button>
            </div>
          </div>

          <div class="pa-row">
            <KeyButton
              md
              quiet
              :state="idx === 0 ? 'off' : undefined"
              data-probe="ins-prev"
              @click="prev"
            >
              {{ t.inspector.prev }}
            </KeyButton>
            <KeyButton
              md
              quiet
              :state="idx >= filtered.length - 1 ? 'off' : undefined"
              data-probe="ins-next"
              @click="next"
            >
              {{ t.inspector.next }}
            </KeyButton>
            <KeyButton
              md
              quiet
              data-probe="ins-toggle-answer"
              @click="showAnswer = !showAnswer"
            >
              {{ showAnswer ? t.inspector.hideAnswer : t.inspector.showAnswer }}
            </KeyButton>
            <KeyButton
              md
              quiet
              data-probe="ins-reset"
              @click="resetTaskState(currentTask)"
            >
              {{ t.inspector.resetInput }}
            </KeyButton>
            <span class="pa-hint">{{ t.inspector.navHint }}</span>
          </div>

          <div class="ins-stage">
            <div
              class="ins-frame"
              :class="widthMode === '1024' ? 'w1024' : 'w1920'"
              data-probe="ins-frame"
            >
              <TaskPaper
                :key="currentTask.id"
                v-model:input="taskInput"
                :task="currentTask"
                :hint="hint"
                :verdict="verdict"
                :digits="useDigits"
                @submit="onSubmit"
                @skip="onSkip"
                @next="onNext"
              />
            </div>
          </div>

          <div
            v-if="showAnswer"
            class="ins-sol"
            data-probe="ins-solution"
          >
            <p><strong>{{ t.inspector.answerLabel }}</strong> {{ answerText(currentTask.answer, ru.paper.letters) }}</p>
            <p><strong>{{ t.inspector.solutionLabel }}</strong> {{ currentTask.solution }}</p>
            <p v-if="currentTask.hint">
              <strong>{{ t.inspector.hintLabel }}</strong> {{ currentTask.hint }}
            </p>
          </div>
        </template>
      </template>
    </section>
  </div>
</template>

<style scoped>
.ins { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
.ins-card { padding: 14px 16px; border: 1px solid var(--paper-border); border-radius: 12px; background: var(--paper-field); }
.ins-h { margin: 0; font-size: 15px; }
.ins-in { box-sizing: border-box; width: 100%; min-height: 40px; padding: 0 10px; border: 1px solid var(--paper-border); border-radius: 10px; background: #fff; color: inherit; font: inherit; }
.ins-lesson { width: min(380px, 100%); }
.ins-filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 6px 12px; margin-top: 8px; }
.ins-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--paper-border); font-size: 13px; }
.ins-meta { display: inline-flex; flex-wrap: wrap; gap: 6px; }
.ins-meta span { padding: 2px 8px; border-radius: 999px; background: var(--paper-note); font-size: 12px; }
.ins-w { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; }
.ins-pill { min-height: 32px; padding: 0 10px; border: 1px solid var(--paper-border); border-radius: 8px; background: #fff; color: var(--paper-text); font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
.ins-pill.on { border-color: var(--paper-button); background: var(--paper-button); color: var(--paper-button-text); }
.ins-stage { margin-top: 12px; padding: 18px 14px; border-radius: 12px; background: #141838; overflow-x: auto; }
.ins-frame { margin: 0 auto; }
.ins-frame.w1920 { width: 760px; }
.ins-frame.w1024 { width: 680px; }
.ins-frame :deep(.sheet.paper) { position: relative; top: auto; left: auto; margin: 0; width: 100%; max-height: 520px; }
.ins-sol { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; padding: 10px 12px; border: 1px solid var(--paper-border); border-radius: 10px; background: var(--paper-note); font-size: 13px; }
</style>
