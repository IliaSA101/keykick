<script setup lang="ts">
/**
 * Лист задачи (ЭБ.21, 065 Т10б): строгий белый лист олимпиады — шапка, условие, поле ответа по виду задачи, «Ответить» и
 * «Не бить» (или полоса итога после ответа). Длинный лист листается внутри: шапка и низ закреплены (Э1.20/Э1.21).
 * Компонент не знает экранов: задача, ввод, подсказка и вердикт приходят снаружи, наружу уходят `update:input`, `submit`, `skip`, `next`.
 * Стили листа — `styles/kit/task.css` (`.sheet`, `.kind`, `.q`, `.ans`, `.verdict`), здесь только компоновка прокрутки.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import type { AnswerInput } from '../../engine/school/answers';
import type { Task } from '../../engine/school/tasks';
import { ru } from '../../i18n/ru';
import AnswerField from './AnswerField.vue';
import { figSrc, keysOf, type PaperVerdict } from './paper';

const props = defineProps<{
  task: Task;
  input: AnswerInput;
  /** Подсказка «ответ не принят»; null — нет. */
  hint?: string | null;
  verdict?: PaperVerdict | null;
  /** Выбор цифрами-клавишами (Школа, 067-Р7); без него — буквы (пенальти). */
  digits?: boolean | undefined;
  /** Кадр стенда: лист уже прокручен до конца (Э1.21). */
  scrollEnd?: boolean | undefined;
  /** Автофокус поля ответа при открытии текстового/числового пенальти (Момент 8, 13.12). */
  autofocus?: boolean | undefined;
}>();
const emit = defineEmits<{ 'update:input': [AnswerInput]; submit: []; skip: []; next: [] }>();
const t = ru.paper;

const kindText = computed(() => {
  const a = props.task.answer;
  return a.kind === 'fraction' && a.mixed ? t.kind.mixed : t.kind[a.kind];
});
const locked = computed(() => props.verdict != null);
const floatingSelect = computed(() => props.task.answer.kind === 'select' && !locked.value);
const textAutoFocus = computed(() => props.autofocus === true && !locked.value && (props.task.answer.kind === 'integer' || props.task.answer.kind === 'text' || props.task.answer.kind === 'fraction' || props.task.answer.kind === 'fields' || props.task.answer.kind === 'expr'));
/** Строка клавиш под листом: по виду ответа — общая `keysOf` (для соединялки передаём число строк справа `right.length`). */
const keysText = computed(() =>
  keysOf(props.task.answer.kind, props.digits === true, props.task.answer.kind === 'match' ? props.task.answer.right.length : undefined),
);

// прокрутка: «листай вниз» и затухание — пока под листом есть что читать
const scroller = ref<HTMLElement | null>(null);
const solutionEl = ref<HTMLElement | null>(null);
const nextBtn = ref<HTMLButtonElement | null>(null);
const more = ref(false);
function measure(): void {
  if (floatingSelect.value) {
    more.value = false;
    return;
  }
  const e = scroller.value;
  more.value = e !== null && e.scrollHeight - e.clientHeight - e.scrollTop > 4;
}
onMounted(() => {
  void nextTick(() => {
    if (props.scrollEnd && scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight;
    measure();
  });
});
watch(() => props.task.id, () => void nextTick(measure));
// При переходе в вердикт снимаем курсор с поля ввода, при промахе прокручиваем «Решение» в видимую область и переводим фокус на «Дальше» (Момент 8, 078 М15).
watch(() => props.verdict, (v) => {
  if (v == null) return;
  const active = globalThis.document?.activeElement;
  if (active instanceof HTMLElement) active.blur();
  void nextTick(() => {
    if (v.kind === 'miss') {
      const el = solutionEl.value;
      if (el !== null && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
      measure();
    }
    nextBtn.value?.focus();
  });
});
</script>

<template>
  <div
    class="sheet paper"
    role="group"
    :aria-label="t.title"
    data-paper
  >
    <div class="zad">
      {{ t.title }}
    </div>
    <div class="kind">
      {{ kindText }}
    </div>
    <div class="scroll">
      <div
        ref="scroller"
        class="body"
        :class="{ floating: floatingSelect }"
        tabindex="-1"
        @scroll="measure"
      >
        <div class="row">
          <p class="q">
            {{ task.text }}
          </p>
          <img
            v-if="task.figure"
            class="fig"
            alt=""
            :src="figSrc(task.figure)"
          >
        </div>
        <AnswerField
          :key="task.id"
          :answer="task.answer"
          :model-value="input"
          :locked="locked"
          :reveal="locked"
          :digits="digits"
          :autofocus="textAutoFocus"
          :floating="floatingSelect"
          @update:model-value="emit('update:input', $event)"
        />
        <section
          v-if="verdict?.kind === 'miss' && task.solution"
          ref="solutionEl"
          class="solution"
        >
          <h3>{{ t.solution }}</h3>
          <p>{{ task.solution }}</p>
        </section>
      </div>
      <template v-if="more">
        <div class="fade" />
        <div class="more">
          {{ t.scrollMore }}
        </div>
      </template>
    </div>

    <div
      v-if="verdict"
      class="verdict"
      :class="{ bad: verdict.kind === 'miss' }"
      role="status"
    >
      <span>{{ verdict.text }}</span>
      <span
        v-if="verdict.badge"
        class="badge"
      >{{ verdict.badge }}</span>
      <button
        ref="nextBtn"
        type="button"
        class="next"
        data-act="next"
        @click="emit('next')"
      >
        {{ verdict.next }} <kbd v-if="verdict.nextKey">{{ verdict.nextKey }}</kbd>
      </button>
    </div>
    <template v-else>
      <p
        v-if="hint"
        class="warn"
        role="status"
      >
        {{ hint }}
      </p>
      <div class="ans">
        <button
          type="button"
          class="go"
          data-act="submit"
          @click="emit('submit')"
        >
          {{ t.go }}
        </button>
        <span class="note">{{ keysText }}</span>
        <button
          type="button"
          class="skip"
          data-act="skip"
          @click="emit('skip')"
        >
          {{ t.skip }}
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* лист по высоте содержимого, но не выше места на сцене: дальше листается тело (шапка и низ стоят) */
.paper { display: flex; flex-direction: column; left: 50%; margin-left: -380px; width: 760px; top: 136px; max-height: 476px; padding-bottom: 12px; }
.scroll { position: relative; flex: 1 1 auto; min-height: 0; margin-top: 6px; border-top: 1px solid #ecebf2; border-bottom: 1px solid #ecebf2; display: flex; }
.body { flex: 1; min-height: 0; overflow-y: auto; padding: 8px 6px 10px 0; scrollbar-width: thin; }
.body.floating { overflow: visible; }
.row { display: flex; gap: 22px; align-items: flex-start; }
.q { flex: 1; margin: 0 0 8px; font-size: 18px; white-space: pre-line; }
.fig { flex: none; width: 180px; height: 126px; object-fit: contain; }
.fade { position: absolute; left: 0; right: 14px; bottom: 0; height: 56px; background: linear-gradient(rgb(255 255 255 / 0), #fff 85%); pointer-events: none; }
.more { position: absolute; left: 50%; transform: translateX(-50%); bottom: 8px; padding: 6px 14px; border-radius: 999px; background: #2a2840; color: #fff; font-size: 14px; font-weight: 700; white-space: nowrap; box-shadow: 0 4px 12px rgb(0 0 0 / 0.25); pointer-events: none; }
.warn { margin: 8px 0 0; color: var(--paper-wrong); font-size: 15px; font-weight: 700; }
.ans { flex: none; }
.ans button { border: 0; font-family: inherit; cursor: pointer; }
.ans .skip { background: none; padding: 4px 2px; }
.ans button:focus-visible, .verdict button:focus-visible { outline: 3px solid var(--paper-focus); outline-offset: 2px; }
.verdict { flex: none; }
.verdict .next { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; border: 0; border-radius: 8px; background: var(--paper-button); color: var(--paper-button-text); font: inherit; font-weight: 700; cursor: pointer; white-space: nowrap; }
.verdict .next kbd { padding: 1px 6px; border-radius: 5px; border: 1px solid rgb(255 255 255 / 0.7); background: rgb(255 255 255 / 0.18); color: #fff; font: inherit; font-size: 13px; font-weight: 700; }
.solution { margin-top: 12px; padding: 10px 14px; border-radius: 8px; background: var(--paper-note, #f5f5f9); border-left: 3px solid var(--paper-correct); }
.solution h3 { margin: 0 0 4px; font-size: 12px; font-weight: 800; letter-spacing: 0.3px; text-transform: uppercase; color: var(--paper-correct); }
.solution p { margin: 0; font-size: 15px; line-height: 1.45; color: var(--paper-text); white-space: pre-line; }
</style>
