<script setup lang="ts">
/**
 * «Поставить урок» и «Трудные клавиши» (Э6.47, 071-Т65-Р1): только показ и выбор. Запись уроков — `transfer.updateSections` на странице;
 * выбрать можно только первый непройденный и дальше (`lessonChoices`), поэтому назад поставить нельзя.
 */
import { computed, ref, watch } from 'vue';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';
import type { LessonItem } from './types';

const props = withDefaults(
  defineProps<{
    choices: readonly LessonItem[];
    /** Идущий сейчас урок: он стоит в списке по умолчанию, и «Поставить» на нём ничего не делает. */
    current: string;
    hard?: readonly { ch: string; misses: number }[];
    busy?: boolean;
    showHard?: boolean;
  }>(),
  { hard: () => [], showHard: true },
);
const emit = defineEmits<{ set: [id: string] }>();

const t = ru.parent;
const pick = ref('');
const fallback = (): string => (props.choices.some((c) => c.id === props.current) ? props.current : (props.choices[0]?.id ?? ''));
watch(() => [props.choices, props.current], () => { pick.value = fallback(); }, { immediate: true });
const same = computed(() => pick.value === props.current || pick.value === '');
</script>

<template>
  <div class="pa-lessonset">
    <div
      v-if="choices.length > 0"
      class="pa-set"
    >
      <label class="pa-fld">
        <span class="pa-hint">{{ t.lesson.label }}</span>
        <select
          v-model="pick"
          class="pa-select"
        >
          <option
            v-for="c in choices"
            :key="c.id"
            :value="c.id"
          >{{ c.no }}. {{ c.name }}</option>
        </select>
      </label>
      <KeyButton
        md
        quiet
        :state="same || busy ? 'off' : undefined"
        @click="emit('set', pick)"
      >
        {{ t.lesson.label }}
      </KeyButton>
    </div>
    <p
      v-if="choices.length > 0"
      class="pa-hint"
    >
      {{ t.lesson.hint }}
    </p>
    <template v-if="showHard">
      <h3>{{ ru.club.hardKeys }}</h3>
      <ul
        v-if="hard.length > 0"
        class="pa-keys"
      >
        <li
          v-for="k in hard"
          :key="k.ch"
        >
          <span class="pa-cap">«{{ k.ch }}»</span>{{ k.misses }} {{ plural(k.misses, t.keys.errors) }}
        </li>
      </ul>
      <p
        v-else
        class="pa-hint"
      >
        {{ t.keys.none }}
      </p>
      <p
        v-if="hard.length > 0"
        class="pa-hint"
      >
        {{ t.keys.hint }}
      </p>
    </template>
  </div>
</template>
