<script setup lang="ts">
/**
 * Личная под-вкладка «Уровень и профиль» (`?tab=level`, 074-Р7, 075-Р5):
 * только настройки выбранного ребёнка: «Поставить урок», «Класс 1–8», «Правило атаки» (4 пресета строгости)
 * и переименование игрока (общие «Перерыв по таймеру» и «Добавить игрока» вынесены в масштаб «Общие»).
 */
import { computed, ref, watch } from 'vue';
import type { MatchSettings, StrictPreset, VolumePreset } from '../../engine/match/section';
import { normalizePlayerName } from '../../engine/players/name';
import { GRADES } from '../../engine/school/level';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';
import ParentAttack from './ParentAttack.vue';
import ParentLesson from './ParentLesson.vue';
import type { AttackSteps, LessonItem, MethodLessonView, VolumeSteps } from './types';

const props = defineProps<{
  playerPid: string;
  playerName: string;
  choices: readonly LessonItem[];
  lessonId: string;
  grade: number | null;
  rule: MatchSettings;
  attackSteps: AttackSteps;
  volumeSteps: VolumeSteps;
  methodLesson: MethodLessonView | null;
  methodOn: boolean;
  busy: boolean;
  notes: { lesson: string; grade: string; rule: string; rename: string };
}>();

const emit = defineEmits<{
  setLesson: [id: string];
  setGrade: [grade: number];
  setPreset: [preset: StrictPreset];
  stepRule: [field: 'goalMax' | 'concedeMin', delta: 1 | -1];
  methodRule: [];
  setVolumePreset: [preset: VolumePreset];
  stepVolumeRows: [delta: 1 | -1];
  stepVolumePct: [delta: 1 | -1];
  rename: [name: string];
}>();

const p = ru.parent;
const renameText = ref(props.playerName);
watch(() => props.playerName, (n) => {
  renameText.value = n;
});
const canRename = computed(() => normalizePlayerName(renameText.value) !== null && normalizePlayerName(renameText.value) !== props.playerName);
</script>

<template>
  <div class="pa-cols">
    <div>
      <section
        v-if="playerPid"
        class="pa-blk"
      >
        <h2>{{ p.lesson.label }} · {{ playerName }}</h2>
        <ParentLesson
          :choices="choices"
          :current="lessonId"
          :show-hard="false"
          :busy="busy"
          @set="(id) => emit('setLesson', id)"
        />
        <p
          v-if="notes.lesson"
          class="pa-note"
          role="status"
        >
          {{ notes.lesson }}
        </p>
        <div class="pa-grade">
          <span class="pa-grade-lbl">{{ ru.school.grade.label }} <small>({{ ru.school.grade.hint }})</small></span>
          <div
            class="pa-gchips"
            role="radiogroup"
            :aria-label="ru.school.grade.label"
          >
            <button
              v-for="g in GRADES"
              :key="g"
              type="button"
              class="pa-gchip"
              :class="{ on: grade === g }"
              role="radio"
              :aria-checked="grade === g"
              :disabled="busy"
              :data-parent-grade="g"
              @click="emit('setGrade', g)"
            >
              {{ g }}
            </button>
            <small v-if="grade === null">{{ ru.school.grade.unset }}</small>
          </div>
          <p
            v-if="notes.grade"
            class="pa-note"
            role="status"
          >
            {{ notes.grade }}
          </p>
        </div>
      </section>
      <section
        v-if="playerPid"
        id="pa-profile"
        class="pa-blk"
      >
        <h2>{{ p.manage.profileTitle }} {{ playerName }}</h2>
        <div class="pa-manage">
          <div class="pa-rowf">
            <label class="pa-fld">
              <span class="pa-hint">{{ p.manage.renameLabel }}</span>
              <input
                v-model="renameText"
                type="text"
                autocomplete="off"
                @keydown.enter="canRename && !busy && emit('rename', renameText)"
              >
            </label>
            <KeyButton
              md
              quiet
              :state="canRename && !busy ? undefined : 'off'"
              @click="emit('rename', renameText)"
            >
              {{ p.manage.rename }}
            </KeyButton>
          </div>
          <p
            v-if="notes.rename"
            class="pa-note"
            role="status"
          >
            {{ notes.rename }}
          </p>
        </div>
      </section>
    </div>

    <div>
      <ParentAttack
        v-if="playerPid"
        :rule="rule"
        :steps="attackSteps"
        :volume-steps="volumeSteps"
        :name="playerName"
        :lesson="methodLesson"
        :method-on="methodOn && !busy"
        :busy="busy"
        @preset="(id) => emit('setPreset', id)"
        @step="(f, d) => emit('stepRule', f, d)"
        @method="emit('methodRule')"
        @volume-preset="(id) => emit('setVolumePreset', id)"
        @step-rows="(d) => emit('stepVolumeRows', d)"
        @step-pct="(d) => emit('stepVolumePct', d)"
      />
      <p
        v-if="notes.rule"
        class="pa-note"
        role="status"
      >
        {{ notes.rule }}
      </p>
    </div>
  </div>
</template>
