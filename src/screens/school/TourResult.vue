<script setup lang="ts">
/**
 * Итог тура (Э3.20–Э3.22): медаль по первым попыткам, полоса номеров, часть эмблемы за первую медаль вида, «Реванш», «Пересдать тур» (у повтора нет), «Дальше».
 * После «Реванша» — «разобрано» или «ещё раз» (`last`); у повтора заголовок — «Повтор · вспомни пройденное»; сбой записи — `fail`.
 * Монет нет (Ш-З2). Медаль на синем — как есть (награда в синем окне, Р107); доля эмблемы — щит на светлой плашке. Только показ: запись сделал `finishRun`.
 */
import { computed, ref } from 'vue';
import cfg from '../../content/school.json';
import { fill } from '../../app/home/texts';
import KeyButton from '../../components/kit/KeyButton.vue';
import KitModal from '../../components/panel/KitModal.vue';
import CrestShield from '../../components/school/CrestShield.vue';
import MedalMark from '../../components/school/MedalMark.vue';
import type { TourView } from '../../engine/school/finish';
import { partOf } from '../../engine/school/medal';
import { KINDS } from '../../engine/school/order';
import { ru } from '../../i18n/ru';
import TacticsModal from './TacticsModal.vue';

const props = defineProps<{ emblem: number; view: TourView; n: number; kind: string; marks: readonly boolean[]; canFix: boolean; canRetake: boolean; repeat: boolean; last: 'ok' | 'bad' | null; fail: string; openTactics?: readonly string[]; canGoBase?: boolean; staticMotion?: boolean | undefined }>();
const emit = defineEmits<{ next: []; retake: []; fix: []; goBase: [] }>();
const t = ru.school.result;
const asMedal = (m: number): 1 | 2 | 3 => (m === 2 ? 2 : m === 3 ? 3 : 1);
const row = (cfg.medals as Record<string, readonly number[]>)[String(Math.min(props.view.size, 5))] ?? [0, 0, 0];
/** Доли щита: какие виды собраны (маска раздела после тура). */
const crestOn = computed(() => KINDS.map((_, i) => (props.emblem & (1 << i)) !== 0));
const title = ru.school.medal[props.view.medal] ?? '';
const showTactics = ref(false);
const tacticItems = ru.base.mini.tactic.items as Record<string, { name: string; play: string }>;
const newTacticInfo = computed(() => (props.view.newTactic ? tacticItems[props.view.newTactic] ?? null : null));
const modalOpenTactics = computed(() => {
  const base = props.openTactics ?? [];
  return props.view.newTactic && !base.includes(props.view.newTactic) ? [...base, props.view.newTactic] : base;
});
</script>

<template>
  <KitModal
    :title="repeat ? ru.school.repeat.row : fill(t.title, { n: String(n) })"
    :lead="repeat ? '' : (ru.school.kinds[kind] ?? '')"
    :width="560"
    :top="72"
    :enter-delay="300"
    @close="emit('next')"
  >
    <div class="top">
      <MedalMark
        v-if="view.medal > 0"
        :medal="asMedal(view.medal)"
        :size="120"
        full
        :class="{ 'medal-pop': !staticMotion }"
      />
      <div>
        <b>{{ view.medal > 0 ? fill(t.medalLine, { medal: title.charAt(0).toUpperCase() + title.slice(1), first: String(view.first), size: String(view.size) }) : t.none }}</b>
        <small>{{ fill(t.thresholds, { b: String(row[0]), s: String(row[1]), g: row[2] ? String(row[2]) : '—' }) }}</small>
        <small v-if="view.knower > 0">{{ fill(t.knower, { n: String(view.knower) }) }}</small>
      </div>
    </div>
    <div class="nums lg mini">
      <span
        v-for="(ok, i) in marks"
        :key="i"
        :class="ok ? 'ok' : 'bad'"
      >{{ i + 1 }}</span>
    </div>
    <div
      v-if="view.newPart"
      class="gain"
      :class="{ 'm14-gain': !staticMotion }"
    >
      <div
        v-if="!staticMotion"
        class="m14-spot"
        aria-hidden="true"
      >
        <div class="m14-halo" />
        <div class="m14-rays" />
      </div>
      <CrestShield
        :on="crestOn"
        :height="80"
        :fresh="partOf(view.newPart)"
        :animate="!staticMotion"
      />
      <span>
        {{ fill(t.part, { kind: ru.school.kinds[view.newPart] ?? '' }) }}<br>
        <small v-if="staticMotion">{{ fill(ru.home.emblem, { n: String(view.emblemN) }) }}</small>
        <small
          v-else
          class="m14-cnt"
        >
          <i
            class="m14-c4"
            aria-hidden="true"
          >{{ fill(ru.home.emblem, { n: String(Math.max(0, view.emblemN - 1)) }) }}</i>
          <i class="m14-c5">{{ fill(ru.home.emblem, { n: String(view.emblemN) }) }}</i>
        </small>
      </span>
    </div>
    <p
      v-else-if="view.partAlready && !repeat"
      class="part-done"
    >
      {{ fill(t.partAlready, { kind: ru.school.kinds[kind] ?? '' }) }}
    </p>
    <button
      v-if="view.newTactic && newTacticInfo"
      type="button"
      class="tactic-gain"
      @click.stop="showTactics = true"
    >
      <b>{{ fill(t.newTactic, { name: newTacticInfo.name }) }}</b>
      <small>{{ newTacticInfo.play }}</small>
      <em>{{ t.newTacticHint }}</em>
    </button>
    <p
      v-if="last"
      class="part"
      role="status"
    >
      {{ last === 'ok' ? ru.school.tour.retry : ru.school.tour.again }}
    </p>
    <p
      v-if="fail"
      class="fail"
      role="alert"
    >
      {{ fail }}
    </p>
    <div class="foot">
      <div
        v-if="view.missed.length > 0"
        class="fix"
      >
        <span>{{ fill(t.missed, { n: String((view.missed[0] ?? 0) + 1) }) }}<small>{{ t.revanche }}</small></span>
        <KeyButton
          v-if="canFix"
          md
          @click="emit('fix')"
        >
          {{ t.revancheBtn }}
        </KeyButton>
      </div>
      <div class="btns">
        <KeyButton
          primary
          :sub="ru.kit.enter"
          @click="emit('next')"
        >
          {{ ru.result.next }}
        </KeyButton>
        <KeyButton
          v-if="canRetake"
          quiet
          :sub="view.medal === 3 ? t.retakeGoldSub : t.retakeSub"
          @click="emit('retake')"
        >
          {{ t.retake }}
        </KeyButton>
      </div>
    </div>
  </KitModal>
  <TacticsModal
    v-if="showTactics"
    :open="modalOpenTactics"
    :can-go-base="canGoBase"
    @close="showTactics = false"
    @go-base="showTactics = false; emit('goBase')"
  />
</template>

<style scoped>
/* итог тура: медаль на синем как есть (награда в синем окне — Р107), доля эмблемы на своей светлой плашке; размеры — s-result-1920 */
.top { display: flex; gap: 16px; align-items: center; justify-content: center; text-align: left; }
.top b { display: block; font-size: 22px; }
.top small { display: block; color: var(--text-muted); font-size: 14px; font-weight: 700; }
.nums { display: flex; justify-content: center; margin: 6px 0; }
.nums.lg.mini span.ok { border-bottom-color: var(--paper-correct); }
.nums.lg.mini span.bad { border-bottom-color: var(--paper-wrong); }
.gain { display: flex; align-items: center; gap: 12px; margin-top: 6px; padding: 6px 14px; border-radius: 12px; background: rgb(255 255 255 / 0.08); font-size: 15px; font-weight: 700; text-align: left; }
.gain.m14-gain { position: relative; z-index: 5; animation: m14-gain-glow 660ms var(--motion-ease-out, cubic-bezier(0.22, 1, 0.36, 1)) 1700ms both; }
.gain small { font-size: 14px; font-weight: 400; color: var(--text-muted); }
.m14-spot { position: absolute; left: 50%; top: -54px; width: 280px; height: 280px; transform: translate(-50%, -50%); pointer-events: none; z-index: 6; animation: m14-spot 1340ms ease-in-out 0ms both; }
.m14-halo { position: absolute; inset: 28px; border-radius: 50%; background: radial-gradient(circle, rgb(255 255 255 / 0.42) 0%, rgb(159 227 184 / 0.24) 36%, transparent 70%); }
.m14-rays { position: absolute; inset: 0; border-radius: 50%; background: repeating-conic-gradient(rgb(255 255 255 / 0.26) 0 10deg, transparent 10deg 30deg); mask: radial-gradient(circle, #000 30%, transparent 70%); animation: m14-spin 1400ms linear 0ms both; }
.m14-cnt { position: relative; display: inline-block; vertical-align: bottom; }
.m14-cnt i { font-style: normal; }
.m14-c4 { position: absolute; left: 0; top: 0; white-space: nowrap; animation: m14-c4 360ms ease-in-out 1700ms both; }
.m14-c5 { display: inline-block; animation: m14-c5 420ms cubic-bezier(0.22, 1, 0.36, 1) 1700ms both; }
@keyframes m14-spot {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(calc(1 - 0.48 * var(--motion-k, 1))); }
  26% { opacity: var(--motion-k, 1); transform: translate(-50%, -50%) scale(1); }
  74% { opacity: var(--motion-k, 1); transform: translate(-50%, -50%) scale(calc(1 + 0.05 * var(--motion-k, 1))); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(calc(1 - 0.28 * var(--motion-k, 1))); }
}
@keyframes m14-spin { to { transform: rotate(calc(90deg * var(--motion-k, 1))); } }
@keyframes m14-gain-glow {
  0%, 100% { box-shadow: 0 0 0 0 rgb(159 227 184 / 0); }
  40% { box-shadow: 0 0 0 calc(2px * var(--motion-k, 1)) rgb(159 227 184 / 0.68), 0 0 calc(20px * var(--motion-k, 1)) rgb(159 227 184 / 0.32); }
}
@keyframes m14-c4 { 0% { opacity: var(--motion-k, 1); transform: translateY(0); } 100% { opacity: 0; transform: translateY(calc(-9px * var(--motion-k, 1))); } }
@keyframes m14-c5 { 0% { opacity: calc(1 - var(--motion-k, 1)); transform: translateY(calc(9px * var(--motion-k, 1))); } 100% { opacity: 1; transform: translateY(0); } }
@media (prefers-reduced-motion: reduce) {
  .gain.m14-gain, .m14-c5 { animation: none; }
  .m14-spot, .m14-c4 { display: none; }
}
.part-done { margin: 6px 0 0; font-size: 14px; font-weight: 700; color: #8fe3a8; text-align: center; }
.tactic-gain { display: flex; flex-direction: column; gap: 2px; width: 100%; box-sizing: border-box; margin-top: 8px; padding: 10px 14px; border: 1px solid rgb(143 227 168 / 0.45); border-radius: 12px; background: rgb(143 227 168 / 0.14); color: var(--text); font: inherit; text-align: left; cursor: pointer; transition: background 0.15s ease; }
.tactic-gain:hover { background: rgb(143 227 168 / 0.22); }
.tactic-gain:focus-visible { outline: 3px solid var(--paper-focus); outline-offset: 2px; }
.tactic-gain b { font-size: 15px; color: #8fe3a8; }
.tactic-gain small { font-size: 13.5px; color: var(--text); }
.tactic-gain em { font-size: 12.5px; font-style: normal; font-weight: 700; color: var(--text-muted); }
.part { margin: 4px 0; font-weight: 700; }
.fail { margin: 6px 0; padding: 8px 12px; border-radius: 8px; background: #fdeaea; color: var(--paper-wrong); font-weight: 700; }
.foot { display: flex; flex-direction: column; gap: 10px; margin-top: 8px; }
.fix { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 15px; font-weight: 700; text-align: left; }
.fix small { display: block; margin-top: 2px; font-size: 13px; font-weight: 600; color: var(--text-muted); }
.btns { display: flex; gap: 12px; }
.btns .key-btn { flex: none; min-height: 44px; }
.btns .key-btn.quiet { flex: 1; }
</style>
