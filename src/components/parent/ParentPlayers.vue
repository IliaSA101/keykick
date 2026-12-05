<script setup lang="ts">
/**
 * Управление игроками (Э6.47, 071-Т65-Р7): новое имя, добавление (до четырёх) и «Начать заново» здорового игрока с подтверждением именем.
 * Блок живёт внутри «Игроки» (слот `ParentBin`), рядом с корзиной. Запись — на странице; здесь только намерение и подтверждение.
 */
import { computed, nextTick, ref, watch } from 'vue';
import { MAX_PLAYERS } from '../../engine/players/entry';
import { normalizePlayerName } from '../../engine/players/name';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';

const props = defineProps<{ name: string; count: number; busy?: boolean; note?: string }>();
const emit = defineEmits<{ rename: [name: string]; add: [name: string]; restart: [] }>();

const t = ru.parent.manage;
const renameText = ref(props.name);
const addText = ref('');
const asking = ref(false);
const typed = ref('');
const root = ref<HTMLElement | null>(null);
watch(() => props.name, (n) => { renameText.value = n; asking.value = false; typed.value = ''; });

const same = (a: string, b: string): boolean => (normalizePlayerName(a) ?? '').toLowerCase() === (normalizePlayerName(b) ?? '').toLowerCase();
const canRename = computed(() => normalizePlayerName(renameText.value) !== null && normalizePlayerName(renameText.value) !== props.name);
const canAdd = computed(() => props.count < MAX_PLAYERS && normalizePlayerName(addText.value) !== null);
const confirmed = computed(() => props.name !== '' && same(typed.value, props.name));

function add(): void {
  if (!canAdd.value || props.busy === true) return;
  emit('add', addText.value);
  addText.value = '';
}
async function ask(): Promise<void> {
  asking.value = true;
  await nextTick();
  root.value?.querySelector<HTMLElement>('[data-cancel]')?.focus();
}
function close(): void {
  asking.value = false;
  typed.value = '';
}
function restart(): void {
  if (!confirmed.value || props.busy === true) return;
  close();
  emit('restart');
}
</script>

<template>
  <div
    ref="root"
    class="pa-manage"
    @keydown.esc="close"
  >
    <div class="pa-rowf">
      <label class="pa-fld">
        <span class="pa-hint">{{ t.renameLabel }}</span>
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
        {{ t.rename }}
      </KeyButton>
    </div>
    <div class="pa-rowf">
      <label class="pa-fld">
        <span class="pa-hint">{{ t.addLabel }}</span>
        <input
          v-model="addText"
          type="text"
          autocomplete="off"
          :disabled="count >= MAX_PLAYERS"
          @keydown.enter="add"
        >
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
    <div
      v-if="name !== ''"
      class="pa-row"
    >
      <KeyButton
        md
        quiet
        data-opens="restart"
        @click="ask"
      >
        {{ ru.parent.players.stuck.restartAsk }} {{ name }}
      </KeyButton>
    </div>
    <p
      v-if="name !== ''"
      class="pa-hint"
    >
      {{ t.restartHead }} <b>{{ name }}</b> {{ t.restartTail }}
    </p>
    <div
      v-if="asking"
      class="pa-flow"
      role="alertdialog"
    >
      <h3>{{ ru.parent.players.stuck.restartAsk }} {{ name }}?</h3>
      <p>{{ ru.parent.players.stuck.keep }}</p>
      <label class="pa-fld"><span class="pa-hint">{{ t.restartLabel }}</span>
        <input
          v-model="typed"
          type="text"
          autocomplete="off"
          @keydown.enter="restart"
        ></label>
      <div class="pa-row">
        <KeyButton
          md
          class="pa-red"
          :state="confirmed && !busy ? undefined : 'off'"
          @click="restart"
        >
          {{ ru.parent.players.stuck.restart }}
        </KeyButton>
        <KeyButton
          md
          quiet
          data-cancel
          @click="close"
        >
          {{ ru.start.club.cancel }}
        </KeyButton>
      </div>
    </div>
    <p
      v-if="note"
      class="pa-note"
      role="status"
    >
      {{ note }}
    </p>
  </div>
</template>
