<script setup lang="ts">
/**
 * «Копии сохранений: <Имя>» (Э6.47, 071-Т65-Р7, Момент 10 17.12): кольцо c1…c3 выбранного игрока.
 * Показываем только факты записи (слот, имя, номер записи, версия) — даты и причины в формате нет.
 * Восстановление, удаление отдельной копии и очистка копий игрока спрашивают встроенное подтверждение здесь же.
 */
import { nextTick, ref, watch } from 'vue';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';
import type { CopyGroup } from './types';

export type { CopyGroup };

const props = defineProps<{
  group: CopyGroup;
  busy?: boolean;
  saveOneNote?: '' | 'saved' | 'fail';
  copiesNote?: string;
}>();
const emit = defineEmits<{
  saveOne: [];
  file: [pid: string, slot: 1 | 2 | 3];
  restore: [pid: string, slot: 1 | 2 | 3];
  drop: [pid: string, slot: 1 | 2 | 3];
  clear: [pid: string];
}>();

const t = ru.parent.copies;
const asking = ref('');
const root = ref<HTMLElement | null>(null);
watch(
  () => props.group.pid,
  () => {
    asking.value = '';
  },
);
const key = (kind: 'restore' | 'drop', slot: number): string => `${kind}:${slot}`;
async function askKey(next: string): Promise<void> {
  asking.value = next;
  await nextTick();
  root.value?.querySelector<HTMLElement>('[role="alertdialog"] [data-cancel]')?.focus();
}
const ask = (kind: 'restore' | 'drop', slot: 1 | 2 | 3): Promise<void> => askKey(key(kind, slot));
function confirmRestore(slot: 1 | 2 | 3): void {
  asking.value = '';
  emit('restore', props.group.pid, slot);
}
function confirmDrop(slot: 1 | 2 | 3): void {
  asking.value = '';
  emit('drop', props.group.pid, slot);
}
function confirmClear(): void {
  asking.value = '';
  emit('clear', props.group.pid);
}
</script>

<template>
  <section class="pa-blk">
    <h2>{{ ru.parent.file.oneTitle }} {{ group.name }}</h2>
    <p class="pa-hint">
      {{ ru.parent.file.oneLead }}
    </p>
    <div class="pa-row">
      <KeyButton
        md
        primary
        data-file="save-one"
        @click="emit('saveOne')"
      >
        {{ ru.parent.file.saveOne }} {{ group.name }}
      </KeyButton>
    </div>
    <p
      v-if="saveOneNote"
      class="pa-note"
      role="status"
    >
      {{ saveOneNote === 'saved' ? ru.system.again.saved : ru.parent.file.saveFail }}
    </p>
  </section>

  <section
    id="pa-copies"
    ref="root"
    class="pa-blk"
    @keydown.esc="asking = ''"
  >
    <h2>
      {{ t.title }}: {{ group.name }}
      <small
        v-if="group.sub"
        class="pa-copy-sub"
      >{{ group.sub }}</small>
    </h2>
    <p class="pa-hint">
      {{ t.lead }}
    </p>
    <div class="pa-grps">
      <div class="pa-grp">
        <p
          v-if="group.copies.length === 0"
          class="pa-hint"
        >
          {{ t.none }}
        </p>
        <ul v-else>
          <li
            v-for="c in group.copies"
            :key="c.slot"
          >
            <div class="pa-copy-row">
              <span class="pa-copy-slot">{{ t.slot }} {{ c.slot }}</span>
              <em v-if="c.state === 'ok'">
                <template v-if="c.name && c.name !== group.name">{{ t.prevName }} {{ c.name }} · </template><template v-else-if="c.name">{{ c.name }} · </template>{{ t.rev }} {{ c.rev }}<template v-if="c.app"> · {{ ru.start.lost.version }} {{ c.app }}</template>
              </em>
              <em v-else>{{ c.state === 'broken' ? ru.parent.players.stuck.tail : t.states[c.state] }}</em>
              <div class="pa-copy-acts">
                <template v-if="c.state === 'ok'">
                  <KeyButton
                    md
                    quiet
                    :state="busy ? 'off' : undefined"
                    @click="emit('file', group.pid, c.slot)"
                  >
                    {{ t.saveFile }}
                  </KeyButton>
                  <KeyButton
                    md
                    quiet
                    :state="busy ? 'off' : undefined"
                    @click="ask('restore', c.slot)"
                  >
                    {{ t.restore }}
                  </KeyButton>
                </template>
                <KeyButton
                  md
                  quiet
                  :state="busy ? 'off' : undefined"
                  :data-copy-drop="c.slot"
                  @click="ask('drop', c.slot)"
                >
                  {{ ru.parent.players.confirm }}
                </KeyButton>
              </div>
            </div>
            <div
              v-if="asking === key('restore', c.slot)"
              class="pa-flow"
              role="alertdialog"
            >
              <h3>{{ t.restoreAsk }} {{ c.slot }}: {{ group.name }}?</h3>
              <p>{{ t.restoreTail }}</p>
              <div class="pa-row">
                <KeyButton
                  md
                  class="pa-red"
                  :state="busy ? 'off' : undefined"
                  @click="confirmRestore(c.slot)"
                >
                  {{ t.restore }}
                </KeyButton>
                <KeyButton
                  md
                  quiet
                  data-cancel
                  @click="asking = ''"
                >
                  {{ ru.start.club.cancel }}
                </KeyButton>
              </div>
            </div>
            <div
              v-if="asking === key('drop', c.slot)"
              class="pa-flow"
              role="alertdialog"
            >
              <h3>{{ t.dropAsk }}</h3>
              <p>{{ t.slot }} {{ c.slot }}: {{ group.name }}.</p>
              <div class="pa-row">
                <KeyButton
                  md
                  class="pa-red"
                  :state="busy ? 'off' : undefined"
                  :data-copy-drop-yes="c.slot"
                  @click="confirmDrop(c.slot)"
                >
                  {{ ru.parent.players.confirm }}
                </KeyButton>
                <KeyButton
                  md
                  quiet
                  data-cancel
                  @click="asking = ''"
                >
                  {{ ru.start.club.cancel }}
                </KeyButton>
              </div>
            </div>
          </li>
        </ul>
      </div>
    </div>
    <div
      v-if="group.copies.length > 0"
      class="pa-row"
    >
      <KeyButton
        md
        quiet
        :state="busy ? 'off' : undefined"
        data-copies="clear"
        @click="askKey('clear')"
      >
        {{ t.clear }}: {{ group.name }}
      </KeyButton>
    </div>
    <div
      v-if="asking === 'clear'"
      class="pa-flow"
      role="alertdialog"
    >
      <h3>{{ t.clear }}: {{ group.name }}?</h3>
      <p>{{ t.clearOneTail }}</p>
      <div class="pa-row">
        <KeyButton
          md
          class="pa-red"
          :state="busy ? 'off' : undefined"
          data-copies="clear-yes"
          @click="confirmClear"
        >
          {{ t.clear }}
        </KeyButton>
        <KeyButton
          md
          quiet
          data-cancel
          @click="asking = ''"
        >
          {{ ru.start.club.cancel }}
        </KeyButton>
      </div>
    </div>
    <p
      v-if="copiesNote"
      class="pa-note"
      role="status"
    >
      {{ copiesNote }}
    </p>
  </section>
</template>
