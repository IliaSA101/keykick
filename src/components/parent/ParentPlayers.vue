<script setup lang="ts">
/**
 * Форма добавления нового игрока с выбором класса `1–8` в масштабе «Общие» (`#/parent`, 074-Р7, 075-Р5):
 * работает и при `0` игроков на устройстве; переименование выбранного ребёнка живёт на личной вкладке `ParentLevelTab.vue`.
 */
import { computed, ref } from 'vue';
import { MAX_PLAYERS } from '../../engine/players/entry';
import { normalizePlayerName } from '../../engine/players/name';
import { GRADES } from '../../engine/school/level';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';

const props = withDefaults(
  defineProps<{ count: number; busy?: boolean; note?: string }>(),
  { note: '' },
);
const emit = defineEmits<{ add: [name: string, grade: number | null] }>();

const t = ru.parent.manage;
const addText = ref('');
const addGrade = ref<number | null>(null);
const addInput = ref<HTMLInputElement | null>(null);

const canAdd = computed(() => props.count < MAX_PLAYERS && normalizePlayerName(addText.value) !== null);

function add(): void {
  if (!canAdd.value || props.busy === true) return;
  emit('add', addText.value, addGrade.value);
  addText.value = '';
  addGrade.value = null;
}

defineExpose({ focusAdd: (): void => addInput.value?.focus() });
</script>

<template>
  <div class="pa-manage">
    <div class="pa-rowf">
      <label class="pa-fld">
        <span class="pa-hint">{{ t.addLabel }}</span>
        <input
          ref="addInput"
          v-model="addText"
          type="text"
          autocomplete="off"
          data-add-input
          :disabled="count >= MAX_PLAYERS"
          @keydown.enter="add"
        >
      </label>
      <label class="pa-fld">
        <span class="pa-hint">{{ ru.school.grade.label }}</span>
        <select
          v-model="addGrade"
          class="pa-select pa-grade-sel"
          :disabled="count >= MAX_PLAYERS"
          data-add-grade
        >
          <option :value="null">
            {{ ru.school.grade.unset }}
          </option>
          <option
            v-for="g in GRADES"
            :key="g"
            :value="g"
          >
            {{ g }}
          </option>
        </select>
      </label>
      <KeyButton
        md
        quiet
        :state="canAdd && !busy ? undefined : 'off'"
        @click="add"
      >
        {{ t.add }}
      </KeyButton>
    </div>
    <p
      v-if="count >= MAX_PLAYERS"
      class="pa-hint"
    >
      {{ t.addLimit }}
    </p>
    <p
      v-if="note"
      class="pa-note"
      role="status"
    >
      {{ note }}
    </p>
  </div>
</template>
