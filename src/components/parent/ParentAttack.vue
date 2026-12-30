<script setup lang="ts">
/**
 * «Правило атаки» и «Ритм и объём атак» (Э6.47, Э6.50, 074-Р7, 078 Т2):
 * переключатель 4 пресетов строгости (`classic`, `soft`, `strict`, `custom`) поверх ручных счётчиков `goalMax` / `concedeMin`,
 * плюс компактный блок ритма и объёма (`method`, `shortAttacks`, `compact`, `intensive`, `custom`) с живой сводкой на текущем уроке.
 * Запись — на странице; блок только показывает сводку порогов, объёма и потолка `★★★` и сообщает намерение.
 */
import { computed } from 'vue';
import {
  hasVolumeOverride,
  presetOf,
  presetRules,
  starCeiling,
  starCeilingForVolume,
  STRICT_PRESETS,
  VOLUME_PRESETS,
  volumeOf,
  volumePresetOf,
  type MatchSettings,
  type StrictPreset,
  type VolumePreset,
} from '../../engine/match';
import { volumeLayout } from '../../engine/plan/recipes';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';
import type { AttackSteps, MethodLessonView, VolumeSteps } from './types';

const props = defineProps<{
  rule: MatchSettings;
  steps: AttackSteps;
  volumeSteps?: VolumeSteps;
  name: string;
  /** Пороги, число строк, число атак и ширина строки идущего урока; уроков нет — `null`. */
  lesson: MethodLessonView | null;
  methodOn: boolean;
  busy?: boolean;
}>();
const emit = defineEmits<{
  preset: [preset: StrictPreset];
  step: [field: 'goalMax' | 'concedeMin', delta: 1 | -1];
  method: [];
  volumePreset: [preset: VolumePreset];
  stepRows: [delta: 1 | -1];
  stepPct: [delta: 1 | -1];
}>();

const t = ru.parent.attack;
const tv = t.volume;
const activePreset = computed<StrictPreset>(() => presetOf(props.rule));
const activeVolume = computed<VolumePreset>(() => volumePresetOf(props.rule));
const lessonBase = computed(() => ({
  no: props.lesson?.no ?? 1,
  g: props.lesson?.g ?? 0,
  c: props.lesson?.c ?? 3,
  rows: props.lesson?.rows ?? 1,
  attacks: props.lesson?.attacks ?? 3,
  rowWidth: props.lesson?.rowWidth ?? 29,
}));
const resolvedVolume = computed(() => volumeOf(props.rule));
const layout = computed(() =>
  volumeLayout(
    { attacks: lessonBase.value.attacks, rows: lessonBase.value.rows },
    hasVolumeOverride(props.rule) ? resolvedVolume.value : undefined,
  ),
);
const shownRule = computed<MatchSettings>(() =>
  activePreset.value === 'custom'
    ? props.rule
    : presetRules(lessonBase.value, { ...props.rule, preset: activePreset.value, custom: false }),
);
const methodRule = computed(() => presetRules(lessonBase.value, { ...props.rule, preset: 'classic', custom: false }));
const between = computed(() => {
  const from = shownRule.value.goalMax + 1;
  const to = shownRule.value.concedeMin - 1;
  return from === to ? `${from}` : `${from}–${to}`;
});
const betweenN = computed(() => shownRule.value.concedeMin - 1);
const ceiling = computed(() =>
  hasVolumeOverride(props.rule)
    ? starCeilingForVolume(layout.value.totalRows, activePreset.value)
    : starCeiling(lessonBase.value.rows, activePreset.value),
);
const ceilingText = computed(() =>
  ceiling.value === null ? t.presets.ceilingSoft : `${t.presets.ceilingErr} ${ceiling.value} ${plural(ceiling.value, ru.parent.keys.errors)}`,
);
const customRows = computed(() => resolvedVolume.value.maxAttackRows ?? Math.min(5, Math.max(1, lessonBase.value.rows)));
const customCharsText = computed(() => tv.approxChars.replace('{n}', String(customRows.value * lessonBase.value.rowWidth)));
const rowsUnit = { one: tv.rowOne, few: tv.rowFew, many: ru.learn.games.roster.unit };
const volumeSummary = computed(() => {
  const l = layout.value;
  const attacks = `${l.attacksPerHalf} ${plural(l.attacksPerHalf, ru.match.intro.attacks)}`;
  const rows = `${l.rowsPerAttack} ${plural(l.rowsPerAttack, rowsUnit)}`;
  const chars = tv.approxChars.replace('{n}', String(l.rowsPerAttack * lessonBase.value.rowWidth));
  const total = `${l.totalRows} ${plural(l.totalRows, rowsUnit)}`;
  return tv.summary
    .replace('{attacks}', attacks)
    .replace('{rows}', rows)
    .replace('{chars}', chars)
    .replace('{total}', total);
});
const volumeLabel = (id: VolumePreset): string => {
  if (id === 'method') return t.method;
  if (id === 'custom') return t.presets.custom;
  return tv[id];
};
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
        <small v-if="lesson">{{ ru.path.lessonForms.one }} {{ lesson.no }}: {{ t.methodGoal }} {{ methodRule.goalMax }}, {{ t.methodConcede }} {{ methodRule.concedeMin }}</small>
      </div>
    </template>

    <div
      id="pa-volume"
      class="pa-vol"
    >
      <h3>{{ tv.title }}</h3>
      <div
        class="pa-presets"
        role="radiogroup"
        :aria-label="tv.label"
      >
        <button
          v-for="id in VOLUME_PRESETS"
          :key="id"
          type="button"
          class="pa-preset"
          :class="{ on: activeVolume === id }"
          role="radio"
          :aria-checked="activeVolume === id"
          :disabled="busy"
          :data-volume-preset="id"
          @click="emit('volumePreset', id)"
        >
          <b>{{ volumeLabel(id) }}</b>
          <small>{{ tv.desc[id] }}</small>
        </button>
      </div>

      <template v-if="activeVolume === 'custom'">
        <div class="pa-rule">
          <span>{{ tv.rowsLabel }}</span>
          <span class="pa-step">
            <button
              type="button"
              class="pa-stepbtn"
              :aria-label="`${tv.rowsLabel}: ${t.less}`"
              :disabled="!(volumeSteps?.maxAttackRows.minus ?? true) || busy"
              data-volume-rows="minus"
              @click="emit('stepRows', -1)"
            >−</button>
            <b>{{ customRows }}</b>
            <button
              type="button"
              class="pa-stepbtn"
              :aria-label="`${tv.rowsLabel}: ${t.more}`"
              :disabled="!(volumeSteps?.maxAttackRows.plus ?? true) || busy"
              data-volume-rows="plus"
              @click="emit('stepRows', 1)"
            >+</button>
          </span>
          <small>({{ customCharsText }})</small>
        </div>

        <div class="pa-rule">
          <span>{{ tv.pctLabel }}</span>
          <span class="pa-step">
            <button
              type="button"
              class="pa-stepbtn"
              :aria-label="`${tv.pctLabel}: ${t.less}`"
              :disabled="!(volumeSteps?.volumePct.minus ?? true) || busy"
              data-volume-pct="minus"
              @click="emit('stepPct', -1)"
            >−</button>
            <b>{{ resolvedVolume.volumePct }} %</b>
            <button
              type="button"
              class="pa-stepbtn"
              :aria-label="`${tv.pctLabel}: ${t.more}`"
              :disabled="!(volumeSteps?.volumePct.plus ?? true) || busy"
              data-volume-pct="plus"
              @click="emit('stepPct', 1)"
            >+</button>
          </span>
        </div>
      </template>

      <div class="pa-preset-summary">
        <p>
          <template v-if="lesson">
            {{ ru.path.lessonForms.one }} {{ lesson.no }}:
          </template>
          <b>{{ volumeSummary }}</b>
        </p>
      </div>
      <p class="pa-hint">
        {{ tv.hint }}
      </p>
    </div>

    <p class="pa-hint">
      {{ t.hint }}
    </p>
  </section>
</template>

<style scoped>
.pa-vol {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--paper-border);
}
.pa-vol h3 {
  margin: 0 0 6px;
  font-size: 15px;
}
</style>
