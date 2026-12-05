<script setup lang="ts">
/**
 * Блок «Проверка (только /next/)» страницы родителя (069 Т2, 069-Р1: без макета — служебная оснастка, вид — блок «Файл сохранения»):
 * поставить игроку любой урок, звёзды, монеты, Кубок и день без прохождения с начала. Клуб остаётся свой (069-Р4), остальное — пустое.
 * Запись — `transfer.setSections`: замок, копия прежнего, проверка конверта. Чанк подключает `ParentScreen` под `__NEXT_TOOLS__`;
 * в выпуск блок не входит (ворота `tools/site-gate.mjs`). На стенде кадров блока нет (решает `ParentScreen`): кадры страницы родителя — как на макете.
 */
import { computed, ref, watch } from 'vue';
import { useSession } from '../../app/save/session';
import { loadFixture } from '../frame/frameFixture';
import { asFrame, KEEP } from './asFrame';
import KeyButton from '../../components/kit/KeyButton.vue';
import { CUP_STATES, defaultDay, presetPatch, type CupState } from '../../engine/probe/preset';
import { ru } from '../../i18n/ru';
import { probe as t } from '../../i18n/ru/probe';
import { ProbeReport } from './report';

const props = defineProps<{ pid: string; order: readonly string[]; names: Readonly<Record<string, string>> }>();
const emit = defineEmits<{ changed: [] }>();

const session = useSession();

const lesson = ref(1);
const stars = ref<0 | 1 | 2 | 3>(3);
const coins = ref(500);
const fans = ref(0);
const day = ref(defaultDay(1));
const dayEdited = ref(false);
const todayN = ref(0);
const cup = ref<CupState>('none');
const bought = ref(false);
const busy = ref(false);
const code = ref('');
const note = ref('');
const ok = ref(false);

/** Уроки списка: «N. название», последняя строка — «Двор пройден». */
const lessons = computed(() => [...props.order.map((id, i) => `${i + 1}. ${props.names[id] ?? id}`), t.lessonAll]);
// день идёт за уроком, пока его не меняли руками (образец кадров — 0,55 дня на урок)
watch(lesson, (n) => {
  if (!dayEdited.value) day.value = defaultDay(n);
});

/** Отказ записи → строка итога. */
function refusal(res: { why: string; name?: string }): string {
  if (res.why === 'busy') return `${res.name ?? ''} ${ru.frame.notice.busyTail}`;
  if (res.why === 'unreadable') return t.unreadable;
  if (res.why === 'quota') return ru.parent.players.stuck.quota;
  return res.why === 'conflict' ? ru.parent.file.conflict : t.failed;
}

/** Двойной клик: пока идёт запись кнопка занята, а повтор сразу после неё (меньше `REPEAT_MS`) — тот же клик: вторая запись сдвинула бы копию прежнего игрока. */
const REPEAT_MS = 800;
let lastAt = 0;

/** Одна запись за раз (общая у «Поставить» и «Как на кадре»): занято, нет игрока или повтор клика — холостое действие. `write` отвечает, дошло ли дело до записи (опечатка в коде — нет: следующий клик не ждёт). */
async function once(write: () => Promise<boolean>): Promise<void> {
  if (busy.value || props.pid === '' || props.order.length === 0 || Date.now() - lastAt < REPEAT_MS) return;
  busy.value = true;
  try {
    const touched = await write();
    if (touched) lastAt = Date.now();
    emit('changed');
  } finally {
    busy.value = false;
  }
}

const put = (): Promise<void> =>
  once(async () => {
    const patch = presetPatch(
      { lesson: lesson.value, stars: stars.value, coins: coins.value, fans: fans.value, day: day.value, todayN: todayN.value, cup: cup.value, bought: bought.value },
      { order: props.order, dayAgo: (ago) => new Date(Date.now() - ago * 86400e3).toLocaleDateString('sv-SE'), now: Date.now() },
    );
    const res = await session.transfer.setSections(props.pid, patch, ['club']);
    ok.value = res.ok;
    note.value = res.ok ? `${lesson.value > props.order.length ? t.doneAll : `${t.done} ${lesson.value}`}, ${t.doneCup} ${t.cupOpt[cup.value]}. ${t.copy}` : refusal(res);
    return true;
  });

/** «Как на кадре»: разделы фикстуры по коду доски; имя и клуб — свои, при отдельной кнопке сохраняется и текущий Кубок. */
const putFrame = (keepCup: boolean): Promise<void> =>
  once(async () => {
    const res = await asFrame(code.value, props.pid, { load: loadFixture, transfer: session.transfer }, keepCup ? [...KEEP, 'cup'] : KEEP);
    ok.value = res.ok;
    note.value = res.ok ? `${t.frameDone} ${code.value.trim()}. ${t.copy}` : res.why === 'unknown' ? `${t.frameUnknown} ${code.value.trim()}` : refusal(res);
    return res.ok || res.why !== 'unknown';
  });
</script>

<template>
  <section class="pa-blk pr">
    <h2>{{ t.title }}</h2>
    <p class="pa-hint">
      {{ t.lead }}
    </p>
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
      <div class="pr-grid">
        <label class="pa-fld">{{ ru.start.lost.lesson }}
          <select
            v-model.number="lesson"
            class="pr-in"
            data-probe="lesson"
          >
            <option
              v-for="(label, i) in lessons"
              :key="i"
              :value="i + 1"
            >{{ label }}</option>
          </select>
        </label>
        <label class="pa-fld">{{ t.stars }}
          <select
            v-model.number="stars"
            class="pr-in"
          >
            <option
              v-for="(label, n) in t.starsOpt"
              :key="n"
              :value="n"
            >{{ label }}</option>
          </select>
        </label>
        <label class="pa-fld">{{ ru.frame.menu.cup }}
          <select
            v-model="cup"
            class="pr-in"
            data-probe="cup"
          >
            <option
              v-for="c in CUP_STATES"
              :key="c"
              :value="c"
            >{{ t.cupOpt[c] }}</option>
          </select>
        </label>
        <label class="pa-fld">{{ ru.start.lost.coins }}
          <input
            v-model.number="coins"
            class="pr-in"
            type="number"
            min="0"
          >
        </label>
        <label class="pa-fld">{{ t.fans }}
          <input
            v-model.number="fans"
            class="pr-in"
            type="number"
            min="0"
          >
        </label>
        <label class="pa-fld">{{ ru.parent.facts.days }}
          <input
            v-model.number="day"
            class="pr-in"
            type="number"
            min="1"
            @input="dayEdited = true"
          >
        </label>
        <label class="pa-fld">{{ t.todayN }}
          <input
            v-model.number="todayN"
            class="pr-in"
            type="number"
            min="0"
          >
        </label>
      </div>
      <label class="pr-check"><input
        v-model="bought"
        type="checkbox"
      >{{ t.bought }}</label>
      <div class="pa-row">
        <KeyButton
          md
          :state="busy ? 'off' : undefined"
          @click="put"
        >
          {{ t.set }}
        </KeyButton>
        <label class="pa-fld">{{ t.frameCode }}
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
          :state="busy ? 'off' : undefined"
          data-probe="as-frame"
          @click="putFrame(false)"
        >
          {{ t.asFrame }}
        </KeyButton>
        <KeyButton
          md
          :state="busy ? 'off' : undefined"
          data-probe="as-frame-cup"
          @click="putFrame(true)"
        >
          {{ t.asFrameCup }}
        </KeyButton>
        <a
          class="pa-link"
          href="#/home"
        >{{ t.go }}</a>
      </div>
      <p
        v-if="note"
        class="pa-note"
        :class="{ 'pr-bad': !ok }"
        role="status"
      >
        {{ note }}
      </p>
    </template>
    <component :is="ProbeReport" />
  </section>
</template>

<style scoped>
.pr-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 4px 14px; }
.pr-in { box-sizing: border-box; width: 100%; min-height: 44px; padding: 0 10px; border: 1px solid var(--paper-border); border-radius: 10px; background: var(--paper-field); color: inherit; font: inherit; }
.pa-fld { font-weight: 700; font-size: 12px; }
.pr-code { width: 140px; }
.pr-check { display: flex; align-items: center; gap: 8px; min-height: 44px; margin-top: 6px; font-weight: 700; }
.pr-bad { border: 2px solid var(--paper-wrong); }
</style>
