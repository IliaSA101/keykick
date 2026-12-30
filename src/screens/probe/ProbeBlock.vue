<script setup lang="ts">
/**
 * Блок «Проверка (только /next/)» страницы родителя (069 Т2, 077 Т4): 2 под-вкладки — постановка прогресса/кадра/уборка
 * и живой инспектор уроков и ~635 задач «Школы». `loadFixture` и `asFrame` остаются здесь (замок `arch-v2.test.ts`).
 */
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useSession } from '../../app/save/session';
import KeyButton from '../../components/kit/KeyButton.vue';
import { presetPatch, type ProbeInput } from '../../engine/probe/preset';
import { ru } from '../../i18n/ru';
import { probe as t } from '../../i18n/ru/probe';
import { loadFixture } from '../frame/frameFixture';
import { KEEP, asFrame } from './asFrame';
import ProbeCleanup from './ProbeCleanup.vue';
import ProbeManualCard from './ProbeManualCard.vue';
import ProbeSchoolInspector from './ProbeSchoolInspector.vue';

const props = defineProps<{ pid: string; playersCount?: number; order: readonly string[]; names: Readonly<Record<string, string>> }>();
const emit = defineEmits<{ changed: [] }>();
const session = useSession();
const router = useRouter();

const tab = ref<'state' | 'school'>('state');
const busy = ref(false);
const code = ref('');
const note = ref('');
const ok = ref(false);
const hasOthers = computed(() => (props.playersCount ?? 0) > 1 && props.pid !== '');

function refusal(res: { why: string; name?: string }): string {
  if (res.why === 'busy') return `${res.name ?? ''} ${ru.frame.notice.busyTail}`;
  if (res.why === 'unreadable') return t.unreadable;
  if (res.why === 'quota') return ru.parent.players.stuck.quota;
  return res.why === 'conflict' ? ru.parent.file.conflict : t.failed;
}

const REPEAT_MS = 800;
let lastAt = 0;

async function once(write: () => Promise<{ touched: boolean; success: boolean }>): Promise<boolean> {
  if (busy.value || props.pid === '' || props.order.length === 0 || Date.now() - lastAt < REPEAT_MS) return false;
  busy.value = true;
  try {
    const out = await write();
    if (out.touched) lastAt = Date.now();
    emit('changed');
    return out.success;
  } finally {
    busy.value = false;
  }
}

const put = (input: ProbeInput): Promise<boolean> =>
  once(async () => {
    const patch = presetPatch(
      input,
      { order: props.order, dayAgo: (ago) => new Date(Date.now() - ago * 86400e3).toLocaleDateString('sv-SE'), now: Date.now() },
    );
    const res = await session.transfer.setSections(props.pid, patch, ['club']);
    ok.value = res.ok;
    note.value = res.ok ? `${input.lesson > props.order.length ? t.doneAll : `${t.done} ${input.lesson}`}, ${t.doneCup} ${t.cupOpt[input.cup]}. ${t.copy}` : refusal(res);
    return { touched: true, success: res.ok };
  });

const putFrame = (keepCup: boolean): Promise<boolean> =>
  once(async () => {
    const res = await asFrame(code.value, props.pid, { load: loadFixture, transfer: session.transfer }, keepCup ? [...KEEP, 'cup'] : KEEP);
    ok.value = res.ok;
    note.value = res.ok ? `${t.frameDone} ${code.value.trim()}. ${t.copy}` : res.why === 'unknown' ? `${t.frameUnknown} ${code.value.trim()}` : refusal(res);
    return { touched: res.ok || res.why !== 'unknown', success: res.ok };
  });

async function putAndGo(input: ProbeInput): Promise<void> {
  if (await put(input)) void router.push('/home');
}

async function putFrameAndGo(): Promise<void> {
  if (await putFrame(false)) void router.push('/home');
}

function startLesson(lessonNo: number): void {
  const id = props.order[Math.min(lessonNo, props.order.length) - 1];
  if (id) void router.push({ path: '/match', query: { lesson: id } });
}
</script>

<template>
  <section class="pa-blk pr">
    <details
      open
      class="pr-det"
    >
      <summary class="pr-sum">
        <h2>{{ t.title }}</h2>
      </summary>
      <p class="pa-hint">
        {{ t.lead }}
      </p>
      <nav
        class="pa-subtabs pr-tabs"
        role="tablist"
        :aria-label="t.tabs.aria"
      >
        <button
          type="button"
          class="pa-subtab"
          :class="{ on: tab === 'state' }"
          role="tab"
          :aria-selected="tab === 'state'"
          data-probe="tab-state"
          @click="tab = 'state'"
        >
          {{ t.tabs.state }}
        </button>
        <button
          type="button"
          class="pa-subtab"
          :class="{ on: tab === 'school' }"
          role="tab"
          :aria-selected="tab === 'school'"
          data-probe="tab-school"
          @click="tab = 'school'"
        >
          {{ t.tabs.school }}
        </button>
      </nav>

      <template v-if="tab === 'state'">
        <p
          v-if="pid === ''"
          class="pa-note"
        >
          {{ t.noPlayers }}
        </p>
        <p
          v-else-if="order.length === 0"
          class="pa-note"
        >
          {{ t.loading }}
        </p>
        <template v-else>
          <ProbeManualCard
            :order="order"
            :names="names"
            :busy="busy"
            @put="put"
            @put-go="putAndGo"
            @try-lesson="startLesson"
          />

          <section class="pr-card">
            <h3 class="pr-card-h">
              {{ t.frame.title }}
            </h3>
            <p class="pa-hint">
              {{ t.frame.lead }}
            </p>
            <div class="pa-row pr-frame-row">
              <label class="pa-fld pr-code-fld">{{ t.frameCode }}
                <input
                  v-model="code"
                  class="pr-in pr-code"
                  type="text"
                  data-probe="code"
                  autocomplete="off"
                  @keydown.enter="putFrame(false)"
                >
              </label>
              <KeyButton
                md
                quiet
                :state="busy ? 'off' : undefined"
                data-probe="as-frame"
                @click="putFrame(false)"
              >
                {{ t.asFrame }}
              </KeyButton>
              <KeyButton
                md
                quiet
                :state="busy ? 'off' : undefined"
                data-probe="as-frame-cup"
                @click="putFrame(true)"
              >
                {{ t.asFrameCup }}
              </KeyButton>
              <KeyButton
                md
                quiet
                :state="busy ? 'off' : undefined"
                data-probe="frame-go"
                @click="putFrameAndGo"
              >
                {{ t.frame.andGo }}
              </KeyButton>
            </div>
          </section>
        </template>

        <p
          v-if="note"
          class="pa-note"
          :class="{ 'pr-bad': !ok }"
          role="status"
        >
          {{ note }}
        </p>

        <ProbeCleanup
          :pid="pid"
          :has-others="hasOthers"
          :busy="busy"
          :refusal="refusal"
          @busy="(v) => (busy = v)"
          @status="(s) => { ok = s.ok; note = s.note; }"
          @changed="emit('changed')"
        />
      </template>

      <ProbeSchoolInspector
        v-else
        :order="order"
        :names="names"
      />
    </details>
  </section>
</template>

<style scoped>
.pr-det { margin: 0; }
.pr-sum { display: flex; align-items: center; gap: 8px; cursor: pointer; list-style: none; }
.pr-sum::-webkit-details-marker { display: none; }
.pr-sum::before { content: '▸'; font-size: 14px; transition: transform 0.15s ease; }
.pr-det[open] > .pr-sum::before { transform: rotate(90deg); }
.pr-sum h2 { margin: 0; }
.pr-tabs { margin-top: 10px; }
.pr-card { margin-top: 12px; padding: 14px 16px; border: 1px solid var(--paper-border); border-radius: 12px; background: var(--paper-field); }
.pr-card-h { margin: 0; font-size: 15px; }
.pa-fld { font-weight: 700; font-size: 12px; }
.pr-code-fld { margin-top: 0; }
.pr-frame-row { align-items: flex-end; }
.pr-in { box-sizing: border-box; width: 100%; min-height: 42px; padding: 0 10px; border: 1px solid var(--paper-border); border-radius: 10px; background: #fff; color: inherit; font: inherit; }
.pr-code { width: 148px; }
.pr-bad { border: 2px solid var(--paper-wrong); }
</style>
