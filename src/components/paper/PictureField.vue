<script setup lang="ts">
/**
 * Варианты с цифрой-клавишей (Э3.29, Э3.30): выбор одного (кружок), галочки (квадрат), выбор рисунков (квадрат с картинкой).
 * Цифры 1–6 отмечают вариант с клавиатуры (067-Р7, 025-Р20); у отмеченного вместо цифры «✓». Рисунок контента — только
 * `<img src="data:image/svg+xml,…">`, не разметка страницы. После ответа (`locked`): верный отмеченный — зелёный, лишний — красный,
 * пропущенный верный — красный пунктиром (`reveal`).
 */
import { computed, onBeforeUnmount, onMounted, ref, useSlots } from 'vue';
import type { AnswerInput, ChoiceAnswer, MultiAnswer, PicturesAnswer } from '../../engine/school/answers';
import { ru } from '../../i18n/ru';
import { digitIndex, figSrc, toggleIndex } from './paper';

/** digits — цифры на вариантах и клавиши 1–6 (Школа); без него — буквы А, Б, В (пенальти, 067-Р7) и без слушателя клавиш. */
const props = defineProps<{ answer: ChoiceAnswer | MultiAnswer | PicturesAnswer; modelValue: AnswerInput; locked?: boolean; reveal?: boolean; digits?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [AnswerInput] }>();
const t = ru.paper;
const slots = useSlots();
const box = ref<HTMLElement | null>(null);

const pictures = computed<readonly string[] | null>(() => {
  if (props.answer.kind === 'pictures') return props.answer.pictures;
  return props.answer.kind === 'choice' ? props.answer.pictures ?? null : null;
});
/** Текстовые варианты выбора/галочек на листе — вертикальным столбцом; картинки и карточки «Отбора» (`#card`) — в ряд (Момент 22). */
const vertical = computed(() => pictures.value === null && slots.card === undefined);
const count = computed(() => pictures.value?.length ?? (props.answer.kind === 'pictures' ? 0 : props.answer.options.length));
const picked = computed<readonly number[]>(() => {
  const v = props.modelValue;
  if (v.kind === 'choice') return v.value === null ? [] : [v.value];
  return v.kind === 'multi' || v.kind === 'pictures' ? v.value : [];
});
const right = (i: number): boolean => (props.answer.kind === 'choice' ? props.answer.correct === i : props.answer.correct.includes(i));

function pick(i: number): void {
  if (props.locked === true) return;
  const a = props.answer;
  if (a.kind === 'choice') emit('update:modelValue', { kind: 'choice', value: i });
  else emit('update:modelValue', { kind: a.kind, value: toggleIndex(picked.value, i) });
}
/** Состояние варианта: до ответа — выбран; после — верно, лишний, пропущен. */
function state(i: number): string {
  const on = picked.value.includes(i);
  if (props.locked !== true || props.reveal !== true) return on ? 'sel' : '';
  if (on) return right(i) ? 'ok' : 'bad';
  return right(i) ? 'bad miss' : '';
}
/** У одиночного выбора рисунком метка остаётся рядом с галочкой: принятое «Б ✓», а не голое «✓». */
const pictureChoice = computed(() => props.answer.kind === 'choice' && pictures.value !== null);
function mark(i: number): string {
  const base = props.digits === true ? String(i + 1) : (t.letters[i] ?? String(i + 1));
  if (!picked.value.includes(i)) return base;
  return pictureChoice.value ? `${base} ✓` : '✓';
}
function onKey(e: KeyboardEvent): void {
  if (e.repeat) return;
  const target = e.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) return;
  if (vertical.value && !props.locked && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && count.value > 0) {
    e.preventDefault();
    const delta = e.key === 'ArrowDown' ? 1 : -1;
    if (props.answer.kind === 'choice') {
      const cur = picked.value[0];
      const next = cur === undefined ? (delta > 0 ? 0 : count.value - 1) : (cur + delta + count.value) % count.value;
      pick(next);
    } else {
      const btns = [...(box.value?.querySelectorAll<HTMLButtonElement>('.pf-opt') ?? [])];
      const at = btns.findIndex((b) => b === globalThis.document?.activeElement);
      const next = at < 0 ? (delta > 0 ? 0 : btns.length - 1) : (at + delta + btns.length) % btns.length;
      btns[next]?.focus();
    }
    return;
  }
  const i = digitIndex(e, count.value);
  if (i === null) return;
  e.preventDefault();
  pick(i);
}
onMounted(() => {
  if (props.digits === true) globalThis.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => globalThis.removeEventListener('keydown', onKey));
</script>

<template>
  <div
    ref="box"
    class="pf-opts"
    :class="{ col: vertical }"
    role="group"
    :data-kind="answer.kind"
  >
    <button
      v-for="i in count"
      :key="i"
      type="button"
      class="pf-opt"
      :class="[state(i - 1), { sq: answer.kind !== 'choice', pic: pictures !== null }]"
      :aria-pressed="picked.includes(i - 1)"
      :aria-label="pictureChoice ? mark(i - 1) : undefined"
      :disabled="locked"
      @click="pick(i - 1)"
    >
      <span class="k">{{ mark(i - 1) }}</span>
      <!-- слот `card` — своё содержимое карточки (арена игр 5–8: фигура игрока, форма Альбома); по умолчанию — рисунок или текст варианта -->
      <slot
        name="card"
        :index="i - 1"
      >
        <img
          v-if="pictures !== null"
          :src="figSrc(pictures[i - 1] ?? '')"
          :alt="t.picture.replace('{n}', String(i))"
        >
        <span v-else-if="answer.kind !== 'pictures'">{{ answer.options[i - 1] }}</span>
      </slot>
    </button>
  </div>
</template>
