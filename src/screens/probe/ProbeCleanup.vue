<script setup lang="ts">
/**
 * Карточка 3 стенда /next/ (077 Т4): спокойная строка диагностики (`ProbeReport` строго из `./report` под `next-tools.test.ts`)
 * и отдельный предупреждающий контур быстрой уборки в обход корзины.
 */
import { nextTick, ref } from 'vue';
import { useSession } from '../../app/save/session';
import KeyButton from '../../components/kit/KeyButton.vue';
import { ru } from '../../i18n/ru';
import { probe as t } from '../../i18n/ru/probe';
import { ProbeReport } from './report';

type CleanKind = 'resetClub' | 'deletePlayer' | 'deleteOthers' | 'clearCopiesBin' | 'wipeAll';

const props = defineProps<{
  pid: string;
  hasOthers: boolean;
  busy: boolean;
  refusal: (res: { why: string; name?: string }) => string;
}>();
const emit = defineEmits<{
  changed: [];
  busy: [value: boolean];
  status: [payload: { ok: boolean; note: string }];
}>();

const session = useSession();
const root = ref<HTMLElement | null>(null);
const cleanAsk = ref<CleanKind | null>(null);

async function askClean(kind: CleanKind): Promise<void> {
  cleanAsk.value = kind;
  await nextTick();
  root.value?.querySelector<HTMLElement>('[data-probe="clean-dialog"] [data-cancel]')?.focus();
}

async function runClean(): Promise<void> {
  const kind = cleanAsk.value;
  if (kind === null || props.busy) return;
  cleanAsk.value = null;
  emit('busy', true);
  try {
    if (kind === 'resetClub') {
      if (props.pid === '') return;
      const res = await session.transfer.setSections(props.pid, {}, []);
      emit('status', { ok: res.ok, note: res.ok ? t.cleanup.done.resetClub : props.refusal(res) });
    } else if (kind === 'deletePlayer') {
      if (props.pid === '') return;
      const res = await session.transfer.purgePlayers([props.pid]);
      emit('status', { ok: res.ok, note: res.ok ? t.cleanup.done.deletePlayer : props.refusal(res) });
    } else if (kind === 'deleteOthers') {
      const here = session.transfer.here();
      const others = [...here.players.map((e) => e.pid), ...here.stuck.map((s) => s.pid)].filter((id) => id !== props.pid);
      if (others.length === 0) {
        emit('status', { ok: true, note: t.cleanup.noOthers });
        return;
      }
      const res = await session.transfer.purgePlayers(others);
      emit('status', { ok: res.ok, note: res.ok ? t.cleanup.done.deleteOthers : props.refusal(res) });
    } else if (kind === 'clearCopiesBin') {
      const res = session.transfer.clearCopiesAndBin();
      emit('status', { ok: res.ok, note: res.ok ? t.cleanup.done.clearCopiesBin : t.failed });
    } else {
      const res = await session.transfer.wipeAll();
      emit('status', { ok: res.ok, note: res.ok ? t.cleanup.done.wipeAll : t.failed });
    }
    emit('changed');
  } finally {
    emit('busy', false);
  }
}
</script>

<template>
  <section
    ref="root"
    class="pr-card"
    @keydown.esc="cleanAsk = null"
  >
    <h3 class="pr-card-h">
      {{ t.diag.title }}
    </h3>
    <p class="pa-hint">
      {{ t.diag.lead }}
    </p>
    <div class="pr-diag">
      <div class="pr-diag-copy">
        <strong>{{ t.diag.reportHead }}</strong>
        <span class="pa-hint">{{ t.diag.reportHint }}</span>
      </div>
      <component :is="ProbeReport" />
    </div>
    <div class="pr-warn">
      <h4 class="pr-warn-h">
        {{ t.cleanup.title }}
      </h4>
      <div class="pa-row">
        <KeyButton
          md
          quiet
          :state="busy || pid === '' ? 'off' : undefined"
          data-probe="clean-reset-club"
          @click="askClean('resetClub')"
        >
          {{ t.cleanup.resetClub }}
        </KeyButton>
        <KeyButton
          md
          quiet
          :state="busy || pid === '' ? 'off' : undefined"
          data-probe="clean-delete-player"
          @click="askClean('deletePlayer')"
        >
          {{ ru.parent.players.delete }}
        </KeyButton>
        <KeyButton
          md
          quiet
          :state="busy || !hasOthers ? 'off' : undefined"
          data-probe="clean-delete-others"
          @click="askClean('deleteOthers')"
        >
          {{ t.cleanup.deleteOthers }}
        </KeyButton>
        <KeyButton
          md
          quiet
          :state="busy ? 'off' : undefined"
          data-probe="clean-copies-bin"
          @click="askClean('clearCopiesBin')"
        >
          {{ t.cleanup.clearCopiesBin }}
        </KeyButton>
        <KeyButton
          md
          quiet
          class="pa-redline"
          :state="busy ? 'off' : undefined"
          data-probe="clean-wipe-all"
          @click="askClean('wipeAll')"
        >
          {{ t.cleanup.wipeAll }}
        </KeyButton>
      </div>
      <div
        v-if="cleanAsk !== null"
        class="pa-flow"
        role="alertdialog"
        data-probe="clean-dialog"
      >
        <p>{{ t.cleanup.ask[cleanAsk] }}</p>
        <div class="pa-row">
          <KeyButton
            md
            class="pa-red"
            :state="busy ? 'off' : undefined"
            data-probe="clean-yes"
            @click="runClean"
          >
            {{ t.cleanup.yes }}
          </KeyButton>
          <KeyButton
            md
            quiet
            data-cancel
            @click="cleanAsk = null"
          >
            {{ ru.start.club.cancel }}
          </KeyButton>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pr-card { margin-top: 12px; padding: 14px 16px; border: 1px solid var(--paper-border); border-radius: 12px; background: var(--paper-field); }
.pr-card-h { margin: 0; font-size: 15px; }
.pr-diag { margin-top: 10px; padding: 10px 12px; border: 1px solid var(--paper-border); border-radius: 10px; background: var(--paper-note); }
.pr-diag-copy { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
.pr-diag-copy strong { font-size: 13px; }
.pr-warn { margin-top: 10px; padding: 10px 12px; border: 1.5px solid rgb(179 38 30 / 0.45); border-radius: 10px; background: var(--paper-bad-bg); }
.pr-warn-h { margin: 0; font-size: 13px; color: var(--paper-wrong); }
</style>
