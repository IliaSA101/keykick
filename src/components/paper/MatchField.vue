<script setup lang="ts">
/**
 * Соединялка (Э3.36, Э3.37, Ц2.6): слева строки с точкой, справа — с номером, пары — ломаные дорожки цветом пальца.
 * Мышь/тач: нативный Pointer Events Drag-and-Drop (от любой колонки с живой тянущейся линией и подсветкой кружков)
 * или два клика (строка с одной стороны, затем с другой). Клавиатура (025-Р13): Tab — к строке слева, цифра 1–6 —
 * строка справа (пара готова, фокус — к следующей слева), Backspace — снять связь.
 * После ответа (`locked` и `reveal`) верные пары — зелёные, неверные — красные пунктиром.
 */
import { computed, ref } from 'vue';
import type { AnswerInput, MatchAnswer } from '../../engine/school/answers';
import { ru } from '../../i18n/ru';
import {
  clientToLocal,
  columnWidth,
  digitIndex,
  dragExceeded,
  dragPath,
  dropMatch,
  hitMatchRow,
  isOverSourceCol,
  linkMatch,
  matchPick,
  pairColor,
  pendingFor,
  unlinkMatch,
  type MatchPending,
} from './paper';

interface DragState {
  pointerId: number;
  captureEl: HTMLElement | null;
  side: 'l' | 'r';
  from: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  target: number | null;
}

const props = defineProps<{ answer: MatchAnswer; modelValue: AnswerInput; locked?: boolean; reveal?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [AnswerInput] }>();
const t = ru.paper;

// геометрия — как у макета (tools/olymp/school/matrix.mjs, matchSvg): строка 36, плашка 30, дорожки между столбцами
const RH = 36;
const PH = 30;
const GAP = 78;
const MAX_COL = 300; // лист 820 px: два столбца с дорожками не шире ≈ 680
// столбец по самой длинной строке: «шестиугольник» в плашке не переносится (плашка 30 px)
const LW = computed(() => columnWidth(props.answer.left, 120, MAX_COL));
const RW = computed(() => columnWidth(props.answer.right, 120, MAX_COL, 44)); // справа ещё номер строки
const RX = computed(() => LW.value + GAP);
const totalW = computed(() => RX.value + RW.value);

const matchEl = ref<HTMLElement | null>(null);
const links = computed<readonly (number | null)[]>(() => (props.modelValue.kind === 'match' ? props.modelValue.value : []));
const pendingRaw = ref<MatchPending>({ l: null, r: null });
/** Выбор сбрасывается, когда лист закрыт ответом; при смене задачи компонент новый (`:key` в TaskPaper). */
const pending = computed<MatchPending>({ get: () => pendingFor(pendingRaw.value, props.locked === true), set: (v) => void (pendingRaw.value = v) });
const rows = computed(() => Math.max(props.answer.left.length, props.answer.right.length));
const height = computed(() => rows.value * RH - (RH - PH));
const y = (i: number): number => i * RH + PH / 2;
const closed = computed(() => props.locked === true && props.reveal === true);
const isBad = (l: number): boolean => closed.value && links.value[l] !== props.answer.pairs[l];
const colorOf = (l: number): string => pairColor(l, closed.value, isBad(l));
/** Подпись левой строки для чтения с экрана; у соединённой — «…, соединена». */
const leftLabel = (l: number, txt: string): string => {
  const base = t.match.left.replace('{text}', txt);
  return links.value[l] === null || links.value[l] === undefined ? base : `${base}, ${t.match.linked}`;
};
const linkedRight = (r: number): number => links.value.indexOf(r);

// состояние перетаскивания и наведения
const drag = ref<DragState | null>(null);
const hoverL = ref<number | null>(null);
const hoverR = ref<number | null>(null);
let suppressClick = false;

const dragging = computed(() => props.locked !== true && drag.value?.active === true);
const dragColor = computed(() => {
  const d = drag.value;
  if (!d) return '';
  if (d.side === 'l') return pairColor(d.from, false, false);
  if (d.target !== null) return pairColor(d.target, false, false);
  const lr = linkedRight(d.from);
  return pairColor(lr >= 0 ? lr : d.from, false, false);
});

/** Живая тянущаяся линия при активном перетаскивании; при наведении на целевой пункт примагничивается к его кружку. */
const liveLine = computed(() => {
  const d = drag.value;
  if (props.locked === true || !d?.active) return null;
  if (d.side === 'l') {
    const x1 = d.target !== null ? RX.value : d.x;
    const y1 = d.target !== null ? y(d.target) : d.y;
    return { d: dragPath(LW.value, y(d.from), x1, y1), color: dragColor.value };
  }
  const x1 = d.target !== null ? LW.value : d.x;
  const y1 = d.target !== null ? y(d.target) : d.y;
  return { d: dragPath(RX.value, y(d.from), x1, y1), color: dragColor.value };
});

/** Приглушаем прежнюю статическую дорожку пункта, который сейчас перетаскиваем. */
const isDimPath = (l: number): boolean => {
  const d = drag.value;
  if (!dragging.value || !d) return false;
  return d.side === 'l' ? d.from === l : links.value[l] === d.from;
};

const isLeftSource = (l: number): boolean => dragging.value && drag.value?.side === 'l' && drag.value.from === l;
const isLeftTarget = (l: number): boolean => dragging.value && drag.value?.side === 'r' && drag.value.target === l;
const isRightSource = (r: number): boolean => dragging.value && drag.value?.side === 'r' && drag.value.from === r;
const isRightTarget = (r: number): boolean => dragging.value && drag.value?.side === 'l' && drag.value.target === r;
const isLeftHover = (l: number): boolean => props.locked !== true && !dragging.value && hoverL.value === l;
const isRightHover = (r: number): boolean => props.locked !== true && !dragging.value && hoverR.value === r;

/** Кружок левого столбца: радиус, заливка и обводка с учётом drag, наведения и связи. */
function leftCircle(l: number): { key: string; cx: number; cy: number; r: number; fill: string; stroke: string; sw: number; halo: string | null } {
  const base = { key: `l${l}`, cx: LW.value, cy: y(l) };
  const linked = links.value[l] !== null && links.value[l] !== undefined;
  if (isLeftSource(l)) return { ...base, r: 10, fill: dragColor.value, stroke: dragColor.value, sw: 0, halo: dragColor.value };
  if (isLeftTarget(l)) return { ...base, r: 10, fill: 'var(--paper-field)', stroke: dragColor.value, sw: 3, halo: dragColor.value };
  if (linked) return { ...base, r: 10, fill: colorOf(l), stroke: 'var(--paper-node)', sw: 0, halo: isLeftHover(l) ? colorOf(l) : null };
  if (isLeftHover(l)) return { ...base, r: 9, fill: 'var(--paper-field)', stroke: pairColor(l, false, false), sw: 2.5, halo: pairColor(l, false, false) };
  return { ...base, r: 7, fill: 'var(--paper-field)', stroke: 'var(--paper-node)', sw: 2, halo: null };
}

/** Кружок правого столбца: радиус, заливка и обводка с учётом drag, наведения и связи. */
function rightCircle(r: number): { key: string; cx: number; cy: number; r: number; fill: string; stroke: string; sw: number; halo: string | null } {
  const base = { key: `r${r}`, cx: RX.value, cy: y(r) };
  const lr = linkedRight(r);
  if (isRightSource(r)) return { ...base, r: 10, fill: dragColor.value, stroke: dragColor.value, sw: 0, halo: dragColor.value };
  if (isRightTarget(r)) return { ...base, r: 10, fill: 'var(--paper-field)', stroke: dragColor.value, sw: 3, halo: dragColor.value };
  if (isRightHover(r)) {
    const c = lr >= 0 ? colorOf(lr) : 'var(--paper-focus)';
    return { ...base, r: 9, fill: 'var(--paper-field)', stroke: c, sw: 2.5, halo: c };
  }
  return { ...base, r: 7, fill: 'var(--paper-field)', stroke: lr >= 0 ? colorOf(lr) : 'var(--paper-node)', sw: 2.5, halo: null };
}

const circles = computed(() => [
  ...props.answer.left.map((_, l) => leftCircle(l)),
  ...props.answer.right.map((_, r) => rightCircle(r)),
]);

/** Ломаная дорожка пары: из точки слева, на своей полосе вниз или вверх, в точку справа. */
function route(l: number, r: number): string {
  const lw = LW.value;
  const rx = RX.value;
  const xm = lw + 18 + l * 10;
  const y0 = y(l);
  const y1 = y(r);
  if (y0 === y1) return `M${lw} ${y0} H${rx}`;
  const k = Math.min(6, Math.abs(y1 - y0) / 2);
  const s = Math.sign(y1 - y0);
  return `M${lw} ${y0} H${xm - k} Q${xm} ${y0} ${xm} ${y0 + s * k} V${y1 - s * k} Q${xm} ${y1} ${xm + k} ${y1} H${rx}`;
}
const paths = computed(() => links.value.flatMap((r, l) => (r === null ? [] : [{ l, d: route(l, r) }])));

function emitLinks(next: (number | null)[]): void {
  emit('update:modelValue', { kind: 'match', value: next });
}

function localPoint(e: PointerEvent): { x: number; y: number } {
  const el = matchEl.value;
  if (!el) return { x: 0, y: 0 };
  return clientToLocal(e.clientX, e.clientY, el.getBoundingClientRect(), totalW.value, height.value);
}

function findTarget(side: 'l' | 'r', pt: { x: number; y: number }): number | null {
  return side === 'l'
    ? hitMatchRow(pt.x, pt.y, RX.value, RW.value, props.answer.right.length, RH, PH)
    : hitMatchRow(pt.x, pt.y, 0, LW.value, props.answer.left.length, RH, PH);
}

function releaseCapture(el: HTMLElement | null, pointerId: number): void {
  if (el && typeof el.releasePointerCapture === 'function') {
    try {
      if (typeof el.hasPointerCapture !== 'function' || el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
    } catch {
      // указатель уже освобождён браузером
    }
  }
}

function onPointerDown(e: PointerEvent, side: 'l' | 'r', i: number): void {
  if (props.locked === true) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  suppressClick = false;
  const pt = localPoint(e);
  const el = e.currentTarget as HTMLElement | null;
  drag.value = { pointerId: e.pointerId, captureEl: el, side, from: i, startX: e.clientX, startY: e.clientY, x: pt.x, y: pt.y, active: false, target: null };
  if (el && typeof el.setPointerCapture === 'function') {
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // jsdom или синтетическое событие без активного указателя
    }
  }
}

function onPointerMove(e: PointerEvent): void {
  const d = drag.value;
  if (!d || e.pointerId !== d.pointerId) return;
  if (props.locked === true) {
    releaseCapture(d.captureEl, d.pointerId);
    drag.value = null;
    return;
  }
  const active = d.active || dragExceeded(e.clientX - d.startX, e.clientY - d.startY);
  if (!active) return;
  const pt = localPoint(e);
  drag.value = { ...d, active: true, x: pt.x, y: pt.y, target: findTarget(d.side, pt) };
}

function onPointerUp(e: PointerEvent): void {
  const d = drag.value;
  if (!d || e.pointerId !== d.pointerId) return;
  releaseCapture(d.captureEl, d.pointerId);
  drag.value = null;
  if (props.locked === true || !d.active) return;
  const pt = localPoint(e);
  const cancelled = isOverSourceCol(d.side, pt.x, LW.value, RX.value);
  const target = cancelled ? null : findTarget(d.side, pt);
  const next = dropMatch(links.value, d.side, d.from, target, cancelled);
  pending.value = { l: null, r: null };
  if (next && next.some((v, k) => v !== links.value[k])) emitLinks(next);
  suppressClick = true;
}

function onPointerCancel(e: PointerEvent): void {
  const d = drag.value;
  if (!d || e.pointerId !== d.pointerId) return;
  releaseCapture(d.captureEl, d.pointerId);
  drag.value = null;
}

function click(side: 'l' | 'r', i: number): void {
  if (props.locked === true) return;
  if (suppressClick) {
    suppressClick = false;
    return;
  }
  const out = matchPick(links.value, pending.value, side, i);
  pending.value = out.pending;
  if (out.links.some((v, k) => v !== links.value[k])) emitLinks(out.links);
}
/** Цифра на строке слева — соединить её с этой правой; фокус — к следующей левой. */
function onKey(e: KeyboardEvent, l: number): void {
  if (props.locked === true) return;
  suppressClick = false;
  if (e.key === 'Backspace' || e.key === 'Delete') {
    e.preventDefault();
    emitLinks(unlinkMatch(links.value, l));
    return;
  }
  const r = digitIndex(e, props.answer.right.length);
  if (r === null) return;
  e.preventDefault();
  emitLinks(linkMatch(links.value, l, r));
  pending.value = { l: null, r: null };
  const next = (e.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('[data-side="l"]')[l + 1];
  next?.focus();
}
</script>

<template>
  <div
    ref="matchEl"
    class="match"
    :class="{ dragging }"
    :data-kind="answer.kind"
    :style="{ width: `${totalW}px`, height: `${height}px` }"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
    @lostpointercapture="onPointerCancel"
  >
    <svg
      class="lines"
      :width="totalW"
      :height="height"
      aria-hidden="true"
    >
      <path
        v-for="p in paths"
        :key="p.l"
        :d="p.d"
        fill="none"
        :stroke="colorOf(p.l)"
        stroke-width="2.5"
        :stroke-dasharray="isBad(p.l) ? '6 4' : undefined"
        :opacity="isDimPath(p.l) ? 0.25 : 1"
      />
      <path
        v-if="liveLine"
        class="live-line"
        :d="liveLine.d"
        fill="none"
        :stroke="liveLine.color"
        stroke-width="3"
        stroke-linecap="round"
      />
      <template
        v-for="c in circles"
        :key="c.key"
      >
        <circle
          v-if="c.halo"
          class="halo"
          :cx="c.cx"
          :cy="c.cy"
          r="14"
          fill="none"
          :stroke="c.halo"
          stroke-opacity="0.35"
          stroke-width="3"
        />
        <circle
          :cx="c.cx"
          :cy="c.cy"
          :r="c.r"
          :fill="c.fill"
          :stroke="c.stroke"
          :stroke-width="c.sw"
        />
      </template>
    </svg>
    <button
      v-for="(txt, l) in answer.left"
      :key="`bl${l}`"
      type="button"
      class="pill left"
      :class="{ on: pending.l === l, 'drop-target': isLeftTarget(l) }"
      data-side="l"
      :style="{ top: `${l * RH}px`, width: `${LW}px`, height: `${PH}px` }"
      :aria-label="leftLabel(l, txt)"
      :aria-pressed="pending.l === l"
      :disabled="locked"
      @pointerdown="onPointerDown($event, 'l', l)"
      @pointerenter="hoverL = l"
      @pointerleave="hoverL = hoverL === l ? null : hoverL"
      @click="click('l', l)"
      @keydown="onKey($event, l)"
    >
      {{ txt }}
    </button>
    <button
      v-for="(txt, r) in answer.right"
      :key="`br${r}`"
      type="button"
      class="pill right"
      :class="{ on: pending.r === r, 'drop-target': isRightTarget(r) }"
      data-side="r"
      tabindex="-1"
      :style="{ top: `${r * RH}px`, left: `${RX}px`, width: `${RW}px`, height: `${PH}px` }"
      :aria-label="t.match.right.replace('{n}', String(r + 1)).replace('{text}', txt)"
      :aria-pressed="pending.r === r"
      :disabled="locked"
      @pointerdown="onPointerDown($event, 'r', r)"
      @pointerenter="hoverR = r"
      @pointerleave="hoverR = hoverR === r ? null : hoverR"
      @click="click('r', r)"
    >
      {{ txt }}<i>{{ r + 1 }}</i>
    </button>
  </div>
</template>

<style scoped>
.match { position: relative; margin: 6px 0 4px; }
.match.dragging { user-select: none; cursor: grabbing; }
.lines { position: absolute; inset: 0; pointer-events: none; z-index: 1; overflow: visible; }
.lines circle { transition: r 0.12s ease, stroke 0.12s ease, fill 0.12s ease; }
.pill { position: absolute; box-sizing: border-box; display: flex; align-items: center; padding: 0 10px; border: 0; border-radius: 9px; background: var(--paper-note); color: var(--paper-text); font: inherit; font-size: 16px; font-weight: 700; cursor: pointer; text-align: left; white-space: nowrap; transition: box-shadow 0.12s ease, filter 0.12s ease; }
.pill:not(:disabled) { touch-action: none; }
.pill:not(:disabled):hover { filter: brightness(0.97); }
.pill:disabled { cursor: default; }
.pill.right { padding-left: 14px; }
.pill i { margin-left: auto; font-size: 11px; font-style: normal; color: var(--paper-muted); }
.pill.on { box-shadow: inset 0 0 0 2px var(--paper-focus); }
.pill.drop-target { box-shadow: inset 0 0 0 2px var(--paper-focus); filter: brightness(0.95); }
.pill:focus-visible { outline: 3px solid var(--paper-focus); outline-offset: 2px; }
</style>
