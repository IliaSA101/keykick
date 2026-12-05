<script setup lang="ts">
/**
 * «Правило атаки» (Э6.47, Э6.50, 071-Т65-Р2): пороги игрока шагами «−/+» или «По методике». Границы и порядок держит `engine/parent/view`
 * (`canStep`): вне границ кнопка не нажимается. Запись — на странице; блок только показывает и сообщает намерение.
 */
import { computed } from 'vue';
import type { MatchSettings } from '../../engine/match/section';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';
import type { AttackSteps } from './types';

const props = defineProps<{
  rule: MatchSettings;
  steps: AttackSteps;
  name: string;
  /** Пороги идущего урока: «По методике»; уроков нет — `null`. */
  lesson: { no: number; g: number; c: number } | null;
  methodOn: boolean;
}>();
const emit = defineEmits<{ step: [field: 'goalMax' | 'concedeMin', delta: 1 | -1]; method: [] }>();

const t = ru.parent.attack;
const def = computed(() => !props.rule.custom && props.rule.goalMax === 0 && props.rule.concedeMin === 3);
const between = computed(() => {
  const from = props.rule.goalMax + 1;
  const to = props.rule.concedeMin - 1;
  return from === to ? `${from}` : `${from}–${to}`;
});
const betweenN = computed(() => props.rule.concedeMin - 1);
const nowText = computed(() => (props.rule.custom ? t.nowCustom : def.value ? t.nowDefault : t.nowMethod));
</script>

<template>
  <section
    id="pa-attack"
    class="pa-blk"
  >
    <h2>{{ t.title }} {{ name }}</h2>
    <div
      v-for="f in (['goalMax', 'concedeMin'] as const)"
      :key="f"
      class="pa-rule"
    >
      <span>{{ f === 'goalMax' ? t.goal : t.concede }}</span>
      <span class="pa-step">
        <button
          type="button"
          class="pa-stepbtn"
          :aria-label="`${f === 'goalMax' ? t.goal : t.concede}: ${t.less}`"
          :disabled="!steps[f].minus"
          @click="emit('step', f, -1)"
        >−</button>
        <b>{{ rule[f] }}</b>
        <button
          type="button"
          class="pa-stepbtn"
          :aria-label="`${f === 'goalMax' ? t.goal : t.concede}: ${t.more}`"
          :disabled="!steps[f].plus"
          @click="emit('step', f, 1)"
        >+</button>
      </span>
      <span>{{ plural(rule[f], ru.parent.keys.errors) }}</span>
    </div>
    <p
      v-if="rule.concedeMin - rule.goalMax > 1"
      class="pa-between"
    >
      {{ between }} {{ plural(betweenN, ru.parent.keys.errors) }} — {{ t.saved }}
    </p>
    <div class="pa-set">
      <KeyButton
        md
        quiet
        :state="methodOn ? undefined : 'off'"
        @click="emit('method')"
      >
        {{ t.method }}
      </KeyButton>
      <small v-if="lesson">{{ ru.path.lessonForms.one }} {{ lesson.no }}: {{ t.methodGoal }} {{ lesson.g }}, {{ t.methodConcede }} {{ lesson.c }}</small>
    </div>
    <p class="pa-note plain">
      {{ t.now }} {{ rule.goalMax }} {{ ru.base.keeper.and }} {{ rule.concedeMin }} — {{ nowText }}
    </p>
    <p class="pa-hint">
      {{ t.hint }}
    </p>
  </section>
</template>
