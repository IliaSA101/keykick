<script setup lang="ts">
/**
 * «Копии сохранений» (Э6.47, 071-Т65-Р7): существующее кольцо c1…c3 каждого игрока. Показываем только то, что есть в записи
 * (слот, имя, номер записи, версия игры) — даты и причины создания копии в формате нет и не выдумываются.
 * «Восстановить» спрашивает подтверждение здесь же; сама запись — на странице (`transfer.plan/apply`, обычные замки).
 */
import { nextTick, ref } from 'vue';
import { ru } from '../../i18n/ru';
import KeyButton from '../kit/KeyButton.vue';
import type { CopyGroup } from './types';

export type { CopyGroup };

defineProps<{ groups: readonly CopyGroup[]; busy?: boolean }>();
const emit = defineEmits<{ file: [pid: string, slot: 1 | 2 | 3]; restore: [pid: string, slot: 1 | 2 | 3] }>();

const t = ru.parent.copies;
const asking = ref('');
const root = ref<HTMLElement | null>(null);
const key = (pid: string, slot: number): string => `${pid}:${slot}`;
async function ask(pid: string, slot: 1 | 2 | 3): Promise<void> {
  asking.value = key(pid, slot);
  await nextTick();
  root.value?.querySelector<HTMLElement>('[role="alertdialog"] [data-cancel]')?.focus();
}
function confirm(pid: string, slot: 1 | 2 | 3): void {
  asking.value = '';
  emit('restore', pid, slot);
}
</script>

<template>
  <section
    id="pa-copies"
    ref="root"
    class="pa-blk"
    @keydown.esc="asking = ''"
  >
    <h2>{{ t.title }}</h2>
    <p class="pa-hint">
      {{ t.lead }}
    </p>
    <div class="pa-grps">
      <div
        v-for="g in groups"
        :key="g.pid"
        class="pa-grp"
      >
        <h4>{{ g.name }}</h4>
        <p
          v-if="g.copies.length === 0"
          class="pa-hint"
        >
          {{ t.none }}
        </p>
        <ul v-else>
          <li
            v-for="c in g.copies"
            :key="c.slot"
          >
            <span>{{ t.slot }} {{ c.slot }}</span>
            <em v-if="c.state === 'ok'">{{ c.name }} · {{ t.rev }} {{ c.rev }}<template v-if="c.app"> · {{ ru.start.lost.version }} {{ c.app }}</template></em>
            <em v-else>{{ c.state === 'broken' ? ru.parent.players.stuck.tail : t.states[c.state] }}</em>
            <template v-if="c.state === 'ok'">
              <KeyButton
                md
                quiet
                :state="busy ? 'off' : undefined"
                @click="emit('file', g.pid, c.slot)"
              >
                {{ t.saveFile }}
              </KeyButton>
              <KeyButton
                md
                quiet
                :state="busy ? 'off' : undefined"
                @click="ask(g.pid, c.slot)"
              >
                {{ t.restore }}
              </KeyButton>
            </template>
            <div
              v-if="asking === key(g.pid, c.slot)"
              class="pa-flow"
              role="alertdialog"
            >
              <h3>{{ t.restoreAsk }} {{ c.slot }}: {{ g.name }}?</h3>
              <p>{{ t.restoreTail }}</p>
              <div class="pa-row">
                <KeyButton
                  md
                  class="pa-red"
                  :state="busy ? 'off' : undefined"
                  @click="confirm(g.pid, c.slot)"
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
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
