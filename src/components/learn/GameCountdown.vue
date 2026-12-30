<script lang="ts">
import { enterAllowed } from '../panel/focusCycle';

/**
 * Реакция отсчёта `3 · 2 · 1` на клавишу (078 М8):
 * - открыт поповер (`[aria-expanded="true"]`) или не `Space`/`Enter` — `'pass'` (событие не трогаем);
 * - `Space`/`Enter` при автоповторе или до истечения `guardMs` — `'consume'` (гасим, не стартуем);
 * - `Space`/`Enter` после `guardMs` — `'skip'` (мгновенный старт).
 */
export function countdownKeyAction(
  press: { key: string; code: string; repeat: boolean; openedAt: number; now: number; guardMs: number; popoverOpen: boolean },
): 'pass' | 'consume' | 'skip' {
  const isSkipKey = press.key === ' ' || press.code === 'Space' || press.key === 'Enter';
  if (!isSkipKey || press.popoverOpen) return 'pass';
  return enterAllowed({ repeat: press.repeat, openedAt: press.openedAt, now: press.now, delay: press.guardMs })
    ? 'skip'
    : 'consume';
}
</script>

<script setup lang="ts">
/**
 * Предстартовый отсчёт `3 · 2 · 1` перед клавиатурными играми на время (078 М8):
 * шаг `800 мс`, подсказка под цифрой, защита `300 мс` от стартового `Enter`, мгновенный пропуск по `Space` / `Enter`.
 * На стенде кадров (`staticMotion = true`) — автопропуск за `0 мс`, без таймеров и оверлея (`frame-composition.spec.ts`).
 */
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { ru } from '../../i18n/ru';

const props = withDefaults(defineProps<{
  /** Мгновенный автопропуск `0 мс` (стенд кадров, `frozenNow`, `staticMotion`). */
  staticMotion?: boolean;
  /** Длительность одного шага отсчёта, мс. */
  stepMs?: number;
  /** Защита от случайного пропуска стартовым Enter/Пробелом, мс. */
  guardMs?: number;
}>(), {
  staticMotion: false,
  stepMs: 800,
  guardMs: 300,
});

const emit = defineEmits<{ done: [] }>();

const count = ref<3 | 2 | 1>(3);
let finished = false;
let mountedAt = 0;
let timer: ReturnType<typeof globalThis.setTimeout> | undefined;

function finish(): void {
  if (finished) return;
  finished = true;
  globalThis.clearTimeout(timer);
  globalThis.removeEventListener('keydown', onKey, true);
  emit('done');
}

function schedule(): void {
  timer = globalThis.setTimeout(() => {
    if (finished) return;
    if (count.value > 1) {
      count.value = (count.value - 1) as 2 | 1;
      schedule();
    } else {
      finish();
    }
  }, props.stepMs);
}

function onKey(e: KeyboardEvent): void {
  if (finished) return;
  const popoverOpen = globalThis.document?.querySelector('[aria-expanded="true"]') != null;
  const action = countdownKeyAction({
    key: e.key,
    code: e.code,
    repeat: e.repeat,
    openedAt: mountedAt,
    now: globalThis.performance.now(),
    guardMs: props.guardMs,
    popoverOpen,
  });
  if (action === 'pass') return;
  e.preventDefault();
  e.stopPropagation();
  if (action === 'skip') finish();
}

onMounted(() => {
  if (props.staticMotion) {
    finish();
    return;
  }
  mountedAt = globalThis.performance.now();
  globalThis.addEventListener('keydown', onKey, true);
  schedule();
});

onBeforeUnmount(() => {
  finished = true;
  globalThis.clearTimeout(timer);
  globalThis.removeEventListener('keydown', onKey, true);
});
</script>

<template>
  <div
    v-if="!staticMotion"
    class="countdown"
    role="status"
    aria-live="assertive"
    data-countdown
  >
    <b
      :key="count"
      class="num"
    >{{ count }}</b>
    <p class="hint">
      {{ ru.learn.countdown.hint }}
    </p>
  </div>
</template>

<style scoped>
.countdown {
  position: absolute;
  inset: 0;
  z-index: 8;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  background: rgb(14 15 38 / 0.72);
  backdrop-filter: blur(2px);
  pointer-events: none;
  user-select: none;
}
.num {
  font-size: 96px;
  line-height: 1;
  font-weight: 900;
  color: #fff;
  text-shadow: 0 6px 24px rgb(0 0 0 / 0.55);
  animation: cd-pop 280ms var(--motion-ease-out, cubic-bezier(0.2, 0.8, 0.2, 1));
}
.hint {
  margin: 0;
  padding: 8px 18px;
  border-radius: 14px;
  background: rgb(21 20 58 / 0.9);
  box-shadow: inset 0 0 0 1.5px var(--border);
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
  text-align: center;
}
@keyframes cd-pop {
  from { transform: scale(1.35); opacity: 0.35; }
  to { transform: scale(1); opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .num { animation: none; }
}
</style>
