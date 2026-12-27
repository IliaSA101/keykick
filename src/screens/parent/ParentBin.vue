<script setup lang="ts">
/**
 * Корзина игроков (063 Т12, 075-Р5):
 * - `mode="danger"` (в личной «Опасной зоне»): кнопка «Удалить игрока в корзину» и подтверждение `ask`;
 * - `mode="shared"` (в масштабе «Общие»): самодостаточная «Корзина» с подписью `«Клуб» · ур. N`, кнопкой «Вернуть»,
 *   поштучным удалением одной записи вводом имени (`session.bin.dropOne`) и общей «Очистить всю корзину» (`session.bin.empty`).
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { saveOnePlayerFile } from '../../app/save/exportFile';
import { useSession } from '../../app/save/session';
import KeyButton from '../../components/kit/KeyButton.vue';
import { binNoteKey } from '../../engine/parent/progress';
import { clearConfirmed, clearPhrase, type BinEntry } from '../../engine/save/bin';
import { ru } from '../../i18n/ru';
import { useParentStand } from './stand';

const props = withDefaults(
  defineProps<{
    pid: string;
    name: string;
    deletable: boolean;
    order?: readonly string[];
    rev?: number;
    mode?: 'shared' | 'danger';
  }>(),
  { order: () => [], rev: 0, mode: 'shared' },
);
const emit = defineEmits<{ changed: []; act: [] }>();

const session = useSession();
const p = ru.parent;
const day = (): string => new Date().toLocaleDateString('sv-SE');
type Step = 'idle' | 'ask' | 'clear' | 'dropOne';
const step = ref<Step>('idle');
const dropTarget = ref<BinEntry | null>(null);
const typed = ref('');
const entries = ref<BinEntry[]>([]);
const note = ref('');
const working = ref(false);

const root = ref<HTMLElement | null>(null);
let opener = '';
watch(step, async (s, was) => {
  await nextTick();
  if (s !== 'idle') {
    root.value?.querySelector<HTMLElement>('[role="alertdialog"] [data-cancel]')?.focus();
  } else if (was !== 'idle' && opener !== '') {
    root.value?.querySelector<HTMLElement>(`[data-opens="${opener}"]`)?.focus();
  }
});

const stand = useParentStand();
const list = (): void => {
  entries.value = session.bin.list(day());
};
const reload = (): void => {
  list();
  emit('changed');
};
watch(
  () => props.pid,
  () => {
    close();
    note.value = '';
  },
);
watch(
  () => props.rev,
  () => {
    list();
    if (step.value === 'clear' && entries.value.length === 0) close();
    if (step.value === 'dropOne' && !entries.value.some((e) => e.pid === dropTarget.value?.pid)) close();
  },
);
onMounted(() => {
  reload();
  const want = stand().step;
  if (props.mode === 'danger' && want === 'ask') {
    opener = 'ask';
    step.value = 'ask';
  }
  if (props.mode === 'shared' && (want === 'clear' || want === 'dropOne') && entries.value[0]) {
    openDropOne(entries.value[0]);
    typed.value = entries.value[0].name ?? entries.value[0].pid;
  }
  if (props.mode === 'shared' && want === 'clearAll' && entries.value.length > 0) {
    opener = 'clear';
    step.value = 'clear';
    typed.value = phrase.value;
  }
  if (props.mode === 'shared' && want === 'back' && entries.value[0]) restore(entries.value[0]);
  if (props.mode === 'shared' && (want === 'clear' || want === 'clearAll' || want === 'dropOne' || want === 'back')) {
    void nextTick(() => root.value?.scrollIntoView({ block: 'start' }));
  }
});

const shown = computed(() =>
  props.mode === 'danger' ? props.deletable || step.value === 'ask' || note.value !== '' : true,
);
const phrase = computed(() => clearPhrase(entries.value));
const ready = computed(() => clearConfirmed(entries.value, typed.value));
const dropOneReady = computed(() => dropTarget.value !== null && clearConfirmed([dropTarget.value], typed.value));
const dateOf = (e: BinEntry): string => (e.day === null ? '' : `— ${e.day.slice(8)}.${e.day.slice(5, 7)}`);

function binSub(e: BinEntry): string {
  const no = e.lesson ? props.order.indexOf(e.lesson) + 1 : 0;
  const lessonPart = no > 0 ? `${p.lessonShort} ${no}` : '';
  if (e.club) return lessonPart ? `«${e.club}» · ${lessonPart}` : `«${e.club}»`;
  return lessonPart ? `${p.newClubSub} · ${lessonPart}` : e.name !== null ? p.newClubSub : '';
}

const say = (why: string, name?: string): void => {
  const key = binNoteKey(why);
  note.value = why === 'busy' ? `${name ?? ''} ${ru.frame.notice.busyTail}` : key === 'fail' ? p.file.fail : p.players[key];
};

function openAsk(): void {
  opener = 'ask';
  step.value = 'ask';
}
function openClear(): void {
  opener = 'clear';
  typed.value = '';
  dropTarget.value = null;
  step.value = 'clear';
}
function openDropOne(e: BinEntry): void {
  opener = `dropOne:${e.pid}`;
  typed.value = '';
  dropTarget.value = e;
  step.value = 'dropOne';
}

async function remove(): Promise<void> {
  if (working.value) return;
  emit('act');
  working.value = true;
  try {
    const done = await session.bin.remove(props.pid, day());
    step.value = 'idle';
    note.value = done.ok ? '' : (say(done.why, done.name), note.value);
  } finally {
    working.value = false;
    reload();
  }
}
function restore(e: BinEntry): void {
  emit('act');
  const done = session.bin.restore(e.pid);
  note.value = done.ok ? `${e.name ?? e.pid} ${p.players.back}` : (say(done.why), note.value);
  reload();
}
async function confirmDropOne(): Promise<void> {
  const target = dropTarget.value;
  if (!target || !dropOneReady.value || working.value) return;
  emit('act');
  working.value = true;
  try {
    const done = await session.bin.dropOne(target.pid, typed.value);
    close();
    note.value = done.ok ? p.players.droppedOne : (say(done.why, done.name), note.value);
  } finally {
    working.value = false;
    reload();
  }
}
function clear(): void {
  if (!ready.value) return;
  emit('act');
  const done = session.bin.empty(typed.value);
  close();
  note.value = done.ok ? p.players.gone : (say(done.why), note.value);
  reload();
}
function download(): void {
  emit('act');
  const saved = saveOnePlayerFile(session, props.pid, new Date(), globalThis.location.origin + globalThis.location.pathname);
  note.value = saved ? '' : p.file.saveFail;
}
function close(): void {
  step.value = 'idle';
  dropTarget.value = null;
  typed.value = '';
}
</script>

<template>
  <section
    v-show="shown"
    :id="mode === 'danger' ? 'pa-players' : 'pa-bin'"
    ref="root"
    :class="mode === 'danger' ? 'pa-danger-sub' : 'pa-blk'"
    @keydown.esc="close"
  >
    <h2 v-if="mode === 'shared'">
      {{ p.players.binTitle }}
    </h2>

    <template v-if="mode === 'danger'">
      <div
        v-if="props.deletable"
        class="pa-row"
      >
        <KeyButton
          md
          quiet
          class="pa-redline"
          data-opens="ask"
          @click="openAsk"
        >
          {{ p.players.deleteToBin }}
        </KeyButton>
      </div>
      <div
        v-if="step === 'ask'"
        class="pa-flow"
        role="alertdialog"
      >
        <h3>{{ p.players.delete }} {{ name }}?</h3>
        <p>{{ name }} {{ p.players.askTail }}</p>
        <p class="pa-hint">
          {{ p.players.tip }}
        </p>
        <div class="pa-row">
          <KeyButton
            md
            class="pa-red"
            :state="working ? 'off' : undefined"
            @click="remove"
          >
            {{ p.players.confirm }}
          </KeyButton>
          <KeyButton
            md
            quiet
            @click="download"
          >
            {{ p.players.download }} {{ name }}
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
    </template>

    <template v-else>
      <p
        v-if="entries.length === 0 && !note"
        class="pa-hint"
      >
        {{ p.players.binEmpty }}
      </p>
      <ul
        v-if="entries.length > 0"
        class="pa-bin-list"
      >
        <li
          v-for="e in entries"
          :key="e.pid"
        >
          <div class="pa-bin-row">
            <span class="pa-copy-slot">{{ e.name ?? e.pid }}</span>
            <em>{{ binSub(e) }} {{ dateOf(e) }}</em>
            <div class="pa-copy-acts">
              <KeyButton
                md
                quiet
                @click="restore(e)"
              >
                {{ p.players.restore }}
              </KeyButton>
              <KeyButton
                md
                quiet
                class="pa-redline"
                :data-bin-drop="e.pid"
                :data-opens="`dropOne:${e.pid}`"
                @click="openDropOne(e)"
              >
                {{ p.players.confirm }}
              </KeyButton>
            </div>
          </div>
          <div
            v-if="step === 'dropOne' && dropTarget?.pid === e.pid"
            class="pa-flow"
            role="alertdialog"
          >
            <h3>{{ p.players.dropOneTitle }} {{ e.name ?? e.pid }}?</h3>
            <p><b>{{ p.players.clearBold }}</b> {{ p.players.dropOneTail }}</p>
            <label class="pa-fld">
              <span class="pa-hint">{{ p.manage.restartLabel }}</span>
              <input
                v-model="typed"
                type="text"
                autocomplete="off"
                data-bin-drop-input
                @keydown.enter="dropOneReady && !working && confirmDropOne()"
              >
            </label>
            <div class="pa-row">
              <KeyButton
                md
                class="pa-red"
                :state="dropOneReady && !working ? undefined : 'off'"
                data-bin-drop-yes
                @click="confirmDropOne"
              >
                {{ p.players.confirm }}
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
        </li>
      </ul>

      <div
        v-if="entries.length > 0"
        class="pa-row"
      >
        <KeyButton
          md
          quiet
          class="pa-redline"
          data-opens="clear"
          @click="openClear"
        >
          {{ p.players.clearAll }}
        </KeyButton>
      </div>
      <div
        v-if="step === 'clear' && entries.length > 0"
        class="pa-flow"
        role="alertdialog"
      >
        <h3>{{ p.players.clearTitle }} {{ phrase }}</h3>
        <p><b>{{ p.players.clearBold }}</b> {{ p.players.clearTail }}</p>
        <label class="pa-fld"><span class="pa-hint">{{ p.players.clearLabel }}</span>
          <input
            v-model="typed"
            type="text"
            autocomplete="off"
            @keydown.enter="ready && clear()"
          ></label>
        <div class="pa-row">
          <KeyButton
            md
            class="pa-red"
            :state="ready ? undefined : 'off'"
            @click="clear"
          >
            {{ p.players.clearAll }}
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
    </template>

    <p
      v-if="note"
      class="pa-note"
      role="status"
    >
      {{ note }}
    </p>
  </section>
</template>
