<script setup lang="ts">
/**
 * Ответ на задачу в листе Школы (067 Т14/Т16): пока решают — поле `AnswerField` (`v-model`), после неверного — две колонки
 * «Твой ответ» и «Эталонный ответ» (`missed`). Общий для тура и «штрафных»; только показ — шаги и проверка у экрана и движка.
 */
import { computed, nextTick, ref, watch } from 'vue';
import { typeInto, type TourRun } from '../../app/school/tour';
import type { Task } from '../../engine/school/tasks';
import { ru } from '../../i18n/ru';
import AnswerField from '../paper/AnswerField.vue';
import { figSrc } from '../paper/paper';

/** `task` — задача шага (после неверного — та, что с эталоном); `digits` — выбор с цифрами-клавишами. */
const props = defineProps<{ run: TourRun; task: Task; digits: boolean }>();
const emit = defineEmits<{ 'update:run': [TourRun] }>();
const missed = computed(() => (props.run.stage === 'etalon' ? props.run.missed : null));
const long = computed(() => props.task.text.includes('\n\n'));
const solutionEl = ref<HTMLElement | null>(null);
watch(
  missed,
  (m) => {
    if (m?.etalon.solution) {
      void nextTick(() => {
        const el = solutionEl.value;
        if (el !== null && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
      });
    }
  },
  { immediate: true },
);
</script>

<template>
  <div
    class="answer"
    :class="{ long, missed: missed !== null }"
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
    <div
      v-if="missed"
      class="two"
    >
      <div>
        <h3>{{ ru.school.tour.mine }}</h3>
        <AnswerField
          :key="`m${run.tour.i}`"
          :answer="task.answer"
          :model-value="missed.mine"
          :digits="digits"
          locked
        />
      </div>
      <div class="good">
        <h3>{{ ru.school.tour.etalon }}</h3>
        <AnswerField
          :key="`e${run.tour.i}`"
          :answer="task.answer"
          :model-value="missed.etalon.input"
          :digits="digits"
          locked
          reveal
        />
      </div>
    </div>
    <AnswerField
      v-else
      :key="task.id"
      :answer="task.answer"
      :model-value="run.input"
      :digits="digits"
      autofocus
      @update:model-value="emit('update:run', typeInto(run, $event))"
    />
    <section
      v-if="missed && missed.etalon.solution"
      ref="solutionEl"
      class="solution"
    >
      <h3>{{ ru.paper.solution }}</h3>
      <p>{{ missed.etalon.solution }}</p>
    </section>
    <div
      v-if="long && !missed"
      class="qscroll"
      aria-hidden="true"
    >
      <i />
    </div>
  </div>
</template>

<style scoped>
.answer { display: flex; flex: 1; min-height: 0; flex-direction: column; position: relative; }
.answer.missed { overflow-y: auto; scrollbar-width: thin; padding-right: 4px; }
.answer.missed .row { flex: none; overflow: visible; }
.answer.long:not(.missed) { padding-right: 24px; }
.row { display: flex; flex: 0 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: none; gap: 22px; align-items: flex-start; }
.row::-webkit-scrollbar { display: none; }
.qscroll { position: absolute; right: 0; top: 0; bottom: 0; width: 12px; border-radius: 6px; background: #e6e3ef; pointer-events: none; }
.qscroll i { position: absolute; left: 0; right: 0; top: 0; height: 62%; border-radius: 6px; background: #9c98b0; }
.row .q { flex: 1; }
.fig { flex: none; width: 180px; height: 126px; object-fit: contain; }
.q { font-size: 18px; white-space: pre-line; margin: 8px 0; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; flex: none; }
.two > div { padding: 10px; border: 2px solid var(--paper-border); border-radius: 10px; }
.two .good { border-color: var(--paper-correct); }
.two h3 { margin: 0; font-size: 12px; text-transform: uppercase; }
.two :deep(.expr) { font-size: 22px; gap: 6px; }
.two :deep(.box .pf-fld) { width: 52px; }
.solution { margin-top: 12px; padding: 10px 14px; border-radius: 8px; background: var(--paper-note, #f5f5f9); border-left: 3px solid var(--paper-correct); flex: none; }
.solution h3 { margin: 0 0 4px; font-size: 12px; font-weight: 800; letter-spacing: 0.3px; text-transform: uppercase; color: var(--paper-correct); }
.solution p { margin: 0; font-size: 15px; line-height: 1.45; color: var(--paper-text); white-space: pre-line; }
</style>
