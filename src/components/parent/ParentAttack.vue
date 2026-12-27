<script setup lang="ts">
/**
 * «Правило атаки» (Э6.47, Э6.50, 074-Р7, Момент 24 ч. 3): переключатель 4 пресетов строгости
 * (`classic`, `soft`, `strict`, `custom`) поверх ручных счётчиков `goalMax` (0..3) / `concedeMin` (1..7).
 * Запись — на странице; блок только показывает сводку порогов и потолка `★★★` и сообщает намерение.
 */
import { computed } from 'vue';
import { presetOf, presetRules, starCeiling, STRICT_PRESETS, type MatchSettings, type StrictPreset } from '../../engine/match';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';
import type { AttackSteps } from './types';

const props = defineProps<{
  rule: MatchSettings;
  steps: AttackSteps;
  name: string;
  /** Пороги и число строк идущего урока; уроков нет — `null`. */
  lesson: { no: number; g: number; c: number; rows: number } | null;
  methodOn: boolean;
  busy?: boolean;
}>();
const emit = defineEmits<{
  preset: [preset: StrictPreset];
  step: [field: 'goalMax' | 'concedeMin', delta: 1 | -1];
  method: [];
}>();

const t = ru.parent.attack;
const activePreset = computed<StrictPreset>(() => presetOf(props.rule));
const lessonBase = computed(() => props.lesson ?? { no: 1, g: 0, c: 3, rows: 1 });
const shownRule = computed<MatchSettings>(() =>
  activePreset.value === 'custom' ? props.rule : presetRules(lessonBase.value, { ...props.rule, preset: activePreset.value, custom: false }),
);
const between = computed(() => {
  const from = shownRule.value.goalMax + 1;
  const to = shownRule.value.concedeMin - 1;
  return from === to ? `${from}` : `${from}–${to}`;
});
const betweenN = computed(() => shownRule.value.concedeMin - 1);
const ceiling = computed(() => starCeiling(lessonBase.value.rows, activePreset.value));
const ceilingText = computed(() =>
  ceiling.value === null ? t.presets.ceilingSoft : `${t.presets.ceilingErr} ${ceiling.value} ${plural(ceiling.value, ru.parent.keys.errors)}`,
);
</script>

<template>
  <section
    id="pa-attack"
    class="pa-blk"
  >
    <h2>{{ t.title }} {{ name }}</h2>
    <div
      class="pa-presets"
      role="radiogroup"
      :aria-label="t.presets.label"
    >
      <button
        v-for="id in STRICT_PRESETS"
        :key="id"
        type="button"
        class="pa-preset"
        :class="{ on: activePreset === id }"
        role="radio"
        :aria-checked="activePreset === id"
        :disabled="busy"
        :data-preset="id"
        @click="emit('preset', id)"
      >
        <b>{{ t.presets[id] }}</b>
        <small>{{ t.presets.desc[id] }}</small>
      </button>
    </div>

    <div
      v-if="activePreset !== 'custom'"
      class="pa-preset-summary"
    >
      <p>
        <template v-if="lesson">
          {{ ru.path.lessonForms.one }} {{ lesson.no }}:
        </template>
        <b>{{ t.methodGoal }} {{ shownRule.goalMax }}</b>
        <template v-if="shownRule.concedeMin - shownRule.goalMax > 1">
          · {{ between }} {{ plural(betweenN, ru.parent.keys.errors) }} — {{ t.saved }}
        </template>
        · <b>{{ t.methodConcede }} {{ shownRule.concedeMin }}</b>
      </p>
      <p class="pa-hint">
        {{ t.presets.ceiling }} <b>{{ ceilingText }}</b>
      </p>
    </div>

    <template v-else>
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
            :disabled="!steps[f].minus || busy"
            @click="emit('step', f, -1)"
          >−</button>
          <b>{{ rule[f] }}</b>
          <button
            type="button"
            class="pa-stepbtn"
            :aria-label="`${f === 'goalMax' ? t.goal : t.concede}: ${t.more}`"
            :disabled="!steps[f].plus || busy"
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
      <p class="pa-hint">
        {{ t.presets.ceiling }} <b>{{ ceilingText }}</b>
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
    </template>

    <p class="pa-hint">
      {{ t.hint }}
    </p>
  </section>
</template>
