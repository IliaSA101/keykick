<script setup lang="ts">
/**
 * Поле Мини-футбола сверху (Момент 19 Вариант А, кадры Э4.21–25, 42, 43):
 * - В атаке: зелёные стрелки и клавиши только на открытые коридоры, тусклый коралловый пунктир с крестиком ✕ на перекрытом защитнике,
 *   в зоне удара — яркая стрелка в правые ворота и «Пробел — УДАР!».
 * - В обороне (`foe != null`): мяч у полосатого соперника с коралловым кольцом таймера и стрелкой угрозы к нашим левым воротам,
 *   на нашем защитнике `foe.guard` — ярко-зелёное кольцо прессинга, стрелка перехвата и плашка `⚡ буква`.
 * Инвариант e2e (`frame-composition.spec.ts:300-303`): ровно `2 * team.length` узлов `svg > g.pc`, внутри наших — 1 строчная буква.
 */
import { computed } from 'vue';
import ClassicBallSvg from '../../components/kit/ClassicBallSvg.vue';
import type { FoeAttack, MiniShot } from '../../engine/base/games/mini';
import { pieceRim } from '../../engine/club/paint';
import { RIVAL_TRIM } from '../../engine/club/rival';
import { ru } from '../../i18n/ru';
import { ballAt, blockerOnLane, buildArrow, layoutOf, LEFT_GK, LEFT_GOAL, PIECE_SCALE, RIGHT_GK, RIGHT_GOAL, VIEW, ZONE } from '../../components/mini/miniGeo';
import MiniTurf from '../../components/mini/MiniTurf.vue';

const props = defineProps<{
  built: number;
  gold: boolean;
  team: readonly string[];
  holder: number;
  zone: boolean;
  /** Открытые и перекрытые адресаты паса вперёд (из `openTargets` / `blockedTargets`). */
  open?: readonly number[];
  blocked?: readonly number[];
  /** Перекрытый край в 4×4 (1 или 2) для зеркалирования защитников. */
  blockedWing?: number | null;
  /** Активная контратака соперника (`null`/`undefined` — мяч у нас). */
  foe?: FoeAttack | null;
  /** Свежий удар по воротам для короткой анимации полёта мяча. */
  shotPulse?: MiniShot | null;
  /** Фланг: атака прошла через край. */
  prepared?: boolean;
  ours: string;
  trim?: string | undefined;
  ink: string;
  rival: string;
  /** Доля оставшегося времени (0…1): в атаке — удержание, в обороне — шаг соперника. */
  holdLeft?: number | undefined;
  /** Вспышка перехвата соперником. */
  stealFlash?: boolean | undefined;
  meet?: boolean;
}>();

const HOLD_R = 39;
const HOLD_C = 2 * Math.PI * HOLD_R;
const ourRim = computed(() => pieceRim(props.ours, props.trim));
const holdDashOffset = computed(() => (props.holdLeft === undefined ? 0 : HOLD_C * (1 - Math.max(0, Math.min(1, props.holdLeft)))));
const holdStroke = computed(() => (props.foe != null || (props.holdLeft !== undefined && props.holdLeft <= 0.35) ? '#ff6b6b' : '#6fd89c'));
const forwardIndex = computed(() => props.team.length - 1);

const layout = computed(() => layoutOf({
  size: props.team.length,
  holder: props.holder,
  prepared: props.prepared,
  blocked: props.blockedWing,
  foe: props.foe,
}));
const our = computed(() => layout.value.our);
const foes = computed(() => layout.value.foes);
const carrier = computed(() => our.value[props.holder] ?? { x: 0, y: 0 });
const foeCarrier = computed(() => (props.foe != null ? (foes.value[props.foe.holder] ?? foes.value[0] ?? null) : null));

const openSet = computed(() => new Set(props.open ?? []));
const blockedList = computed(() => (props.foe != null || props.zone ? [] : (props.blocked ?? [])));

const pieceStyle = (p: { x: number; y: number }): { transform: string } => ({ transform: `translate(${p.x}px, ${p.y}px) scale(${PIECE_SCALE})` });

/** Координаты мяча: во время вспышки удара — в створ или к перчаткам вратаря при сейве, в обороне — у соперника, в атаке — у нашего игрока. */
const ball = computed(() => {
  if (props.shotPulse != null) {
    if (props.shotPulse.goal) return props.shotPulse.side === 'us' ? RIGHT_GOAL : LEFT_GOAL;
    return props.shotPulse.side === 'us' ? { x: RIGHT_GK.x - 24, y: RIGHT_GK.y } : { x: LEFT_GK.x + 24, y: LEFT_GK.y };
  }
  if (foeCarrier.value != null) return ballAt(foeCarrier.value, true);
  return ballAt(carrier.value, false);
});
const ballStyle = computed(() => ({ transform: `translate(${ball.value.x}px, ${ball.value.y}px)` }));
const keepers = computed(() => [
  { id: 'l', x: LEFT_GK.x, y: LEFT_GK.y, stroke: ourRim.value, gx: 19 },
  { id: 'r', x: RIGHT_GK.x, y: RIGHT_GK.y + (props.foe != null ? 0 : (props.holder % 2 === 0 ? -22 : 22)), stroke: props.rival, gx: -19 },
]);

/** Зелёные стрелки открытых пасов вперёд (в обход любых фишек дугой Безье). */
const passArrows = computed(() => {
  if (props.foe != null || props.zone) return [];
  const from = carrier.value;
  return (props.open ?? []).flatMap((i) => {
    const to = our.value[i];
    if (!to || i === props.holder) return [];
    const obstacles = [...foes.value, ...our.value.filter((_, k) => k !== props.holder && k !== i)];
    const shape = buildArrow(from, to, obstacles);
    return shape ? [{ i, ...shape }] : [];
  });
});

/** Тусклые коралловые линии перекрытых пасов, упирающиеся в блокирующего защитника со значком ✕. */
const blockedLanes = computed(() => {
  if (props.meet || props.foe != null || props.zone) return [];
  const from = carrier.value;
  return blockedList.value.flatMap((i) => {
    const to = our.value[i];
    if (!to) return [];
    const hit = blockerOnLane(from, to, foes.value);
    const dx = hit.x - from.x;
    const dy = hit.y - from.y;
    const len = Math.hypot(dx, dy);
    if (len < 95) return [];
    const ux = dx / len;
    const uy = dy / len;
    const tdx = to.x - hit.x;
    const tdy = to.y - hit.y;
    const tlen = Math.hypot(tdx, tdy);
    const tail = tlen >= 90 ? {
      x1: hit.x + (tdx / tlen) * 42,
      y1: hit.y + (tdy / tlen) * 42,
      x2: to.x - (tdx / tlen) * 48,
      y2: to.y - (tdy / tlen) * 48,
    } : null;
    return [{
      i,
      x1: from.x + ux * 48,
      y1: from.y + uy * 48,
      x2: hit.x - ux * 42,
      y2: hit.y - uy * 42,
      bx: hit.x,
      by: hit.y,
      tail,
    }];
  });
});

/** Яркая стрелка удара в правые ворота, когда мяч уже у форварда в зоне удара. */
const shotArrow = computed(() => (props.foe == null && props.zone ? buildArrow(carrier.value, RIGHT_GOAL, [], 44, 6) : null));

/** В обороне: красная стрелка угрозы от соперника к нашим левым воротам + стрелка перехвата от нашего защитника `guard`. */
const foeThreatArrow = computed(() => (foeCarrier.value != null ? buildArrow(foeCarrier.value, LEFT_GOAL, [], 46, 18) : null));
const interceptArrow = computed(() => {
  if (props.foe == null || foeCarrier.value == null) return null;
  const g = our.value[props.foe.guard];
  return g ? buildArrow(g, foeCarrier.value, [], 48, 50) : null;
});
</script>

<template>
  <svg
    class="fsvg"
    :viewBox="VIEW"
    :preserveAspectRatio="`xMidYMid ${meet ? 'meet' : 'slice'}`"
    aria-hidden="true"
  >
    <MiniTurf
      :built="built"
      :gold="gold"
    />
    <rect
      :x="ZONE.x"
      :y="ZONE.y"
      :width="ZONE.w"
      :height="ZONE.h"
      rx="12"
      fill="#6fd89c"
      :fill-opacity="zone && !foe ? 0.38 : 0.09"
      stroke="#6fd89c"
      :stroke-width="zone && !foe ? 7 : 4"
      :stroke-dasharray="zone && !foe ? undefined : '14 10'"
      :stroke-opacity="zone && !foe ? 0.98 : 0.55"
    />
    <text
      x="545"
      y="282"
      text-anchor="middle"
      font-size="22"
      font-weight="700"
      fill="#ffffff"
      :opacity="foe ? 0.9 : 0.52"
    >{{ ru.base.mini.ourGoal }}</text>
    <text
      v-if="!zone || foe"
      :x="ZONE.x + ZONE.w / 2 - 28"
      y="282"
      text-anchor="middle"
      font-size="23"
      font-weight="800"
      fill="#ffffff"
      opacity="0.72"
    >{{ ru.base.mini.foeGoalZone }}</text>
    <g
      v-else
      class="shoot-badge"
      :transform="`translate(${ZONE.x + ZONE.w / 2} ${ZONE.y - 34})`"
    >
      <rect
        x="-138"
        y="-28"
        width="276"
        height="52"
        rx="16"
        fill="#166c3b"
        stroke="#8ff5b6"
        stroke-width="4"
      />
      <text
        y="7"
        text-anchor="middle"
        font-size="27"
        font-weight="900"
        fill="#ffffff"
      >{{ ru.base.mini.shootNow }}</text>
    </g>
    <g
      v-for="b in blockedLanes"
      :key="`bl${b.i}`"
      class="blocked-lane"
    >
      <line
        :x1="b.x1"
        :y1="b.y1"
        :x2="b.x2"
        :y2="b.y2"
        stroke="#ff6b6b"
        stroke-width="6"
        stroke-dasharray="12 8"
        opacity="0.82"
      />
      <line
        v-if="b.tail"
        :x1="b.tail.x1"
        :y1="b.tail.y1"
        :x2="b.tail.x2"
        :y2="b.tail.y2"
        stroke="#ff6b6b"
        stroke-width="4"
        stroke-dasharray="10 10"
        opacity="0.32"
      />
      <g :transform="`translate(${b.bx} ${b.by - 44})`">
        <circle
          r="22"
          fill="#8c1d1d"
          stroke="#ffd8d8"
          stroke-width="3"
        />
        <path
          d="M-8 -8L8 8M8 -8L-8 8"
          stroke="#ffffff"
          stroke-width="4"
          stroke-linecap="round"
        />
      </g>
    </g>
    <g
      v-if="shotArrow"
      class="shot-arrow"
    >
      <path
        :d="shotArrow.line"
        fill="none"
        stroke="#8ff5b6"
        stroke-width="8"
        stroke-linecap="round"
      />
      <polygon
        :points="shotArrow.head"
        fill="#8ff5b6"
      />
    </g>
    <g
      v-for="a in passArrows"
      :key="`l${a.i}`"
      class="pass-line"
    >
      <path
        :d="a.line"
        fill="none"
        stroke="#6fd89c"
        stroke-width="6"
        stroke-dasharray="14 10"
        stroke-linecap="round"
        opacity="0.95"
      />
      <polygon
        :points="a.head"
        fill="#6fd89c"
        opacity="0.98"
      />
    </g>
    <g
      v-if="foeThreatArrow"
      class="foe-threat"
    >
      <path
        :d="foeThreatArrow.line"
        fill="none"
        stroke="#ff6b6b"
        stroke-width="8"
        stroke-dasharray="14 10"
        stroke-linecap="round"
        opacity="0.98"
      />
      <polygon
        :points="foeThreatArrow.head"
        fill="#ff6b6b"
      />
    </g>
    <g
      v-if="interceptArrow"
      class="intercept-arrow"
    >
      <path
        :d="interceptArrow.line"
        fill="none"
        stroke="#8ff5b6"
        stroke-width="6"
        stroke-dasharray="10 8"
        stroke-linecap="round"
      />
      <polygon
        :points="interceptArrow.head"
        fill="#8ff5b6"
      />
    </g>
    <g
      v-for="(p, i) in foes"
      :key="`r${i}`"
      class="pc"
      :style="pieceStyle(p)"
    >
      <circle
        v-if="foe != null && foe.holder === i && holdLeft !== undefined"
        :r="HOLD_R"
        fill="none"
        stroke="#ff6b6b"
        stroke-width="5.5"
        stroke-linecap="round"
        :stroke-dasharray="HOLD_C"
        :stroke-dashoffset="holdDashOffset"
        transform="rotate(-90)"
      />
      <circle
        r="25"
        :fill="rival"
        :stroke="RIVAL_TRIM"
        stroke-width="5"
      />
      <path
        d="M-9 -23V23M9 -23V23"
        :stroke="RIVAL_TRIM"
        stroke-width="7"
      />
    </g>
    <g
      v-for="(p, i) in our"
      :key="`o${i}`"
      class="pc"
      :style="pieceStyle(p)"
    >
      <circle
        v-if="foe == null && i === holder && holdLeft !== undefined"
        :r="HOLD_R"
        fill="none"
        :stroke="holdStroke"
        stroke-width="5"
        stroke-linecap="round"
        :stroke-dasharray="HOLD_C"
        :stroke-dashoffset="holdDashOffset"
        transform="rotate(-90)"
      />
      <circle
        v-if="foe != null && foe.guard === i"
        r="37"
        fill="none"
        stroke="#8ff5b6"
        stroke-width="5"
        stroke-dasharray="9 6"
      />
      <circle
        v-else-if="foe == null && !zone && openSet.has(i)"
        r="35"
        fill="none"
        stroke="#6fd89c"
        stroke-width="4"
        stroke-dasharray="8 5"
      />
      <circle
        r="25"
        :fill="ours"
        :stroke="ourRim"
        stroke-width="3.5"
      />
      <text
        y="10"
        text-anchor="middle"
        font-size="28"
        font-weight="800"
        :fill="ink"
      >{{ team[i] ?? '' }}</text>
      <g
        v-if="i === forwardIndex"
        transform="translate(22 -22)"
      >
        <circle
          r="10"
          fill="#15181f"
          stroke="#ffffff"
          stroke-width="2"
        />
        <circle
          r="4.5"
          fill="none"
          stroke="#6fd89c"
          stroke-width="2"
        />
        <path
          d="M0 -7V7M-7 0H7"
          stroke="#6fd89c"
          stroke-width="1.8"
          stroke-linecap="round"
        />
      </g>
    </g>
    <g
      v-if="!meet && foe == null && !zone"
      class="pass-caps"
      aria-hidden="true"
    >
      <template
        v-for="i in open ?? []"
        :key="`cap${i}`"
      >
        <g
          v-if="our[i]"
          :transform="`translate(${our[i]!.x} ${our[i]!.y - 68})`"
        >
          <rect
            x="-26"
            y="-22"
            width="52"
            height="44"
            rx="10"
            fill="#151836"
            opacity="0.45"
            transform="translate(0 4)"
          />
          <rect
            x="-26"
            y="-22"
            width="52"
            height="42"
            rx="10"
            fill="#e4fff0"
            stroke="#1f8a4c"
            stroke-width="3"
          />
          <text
            y="8"
            text-anchor="middle"
            font-size="27"
            font-weight="900"
            fill="#151836"
          >{{ team[i] ?? '' }}</text>
        </g>
      </template>
    </g>
    <g
      v-if="!meet && foe != null && our[foe.guard]"
      class="guard-cap"
      :transform="`translate(${our[foe.guard]!.x} ${our[foe.guard]!.y - 72})`"
      aria-hidden="true"
    >
      <rect
        x="-42"
        y="-24"
        width="84"
        height="46"
        rx="12"
        fill="#166c3b"
        stroke="#8ff5b6"
        stroke-width="3.5"
      />
      <text
        y="8"
        text-anchor="middle"
        font-size="26"
        font-weight="900"
        fill="#ffffff"
      >⚡ {{ team[foe.guard] ?? '' }}</text>
    </g>
    <g
      v-if="stealFlash && foeCarrier"
      class="steal-flash"
      :transform="`translate(${foeCarrier.x} ${foeCarrier.y})`"
      aria-hidden="true"
    >
      <circle
        r="52"
        fill="#ff6b6b"
        fill-opacity="0.22"
        stroke="#ff6b6b"
        stroke-width="6"
      />
      <rect
        x="-88"
        y="-92"
        width="176"
        height="38"
        rx="12"
        fill="#c92a2a"
        stroke="#ffd8d8"
        stroke-width="2.5"
      />
      <text
        y="-66"
        text-anchor="middle"
        font-size="22"
        font-weight="900"
        fill="#ffffff"
      >{{ ru.base.mini.stealBadge }}</text>
    </g>
    <g
      v-for="gk in keepers"
      :key="gk.id"
      class="gk"
      :style="{ transform: `translate(${gk.x}px, ${gk.y}px)` }"
      aria-hidden="true"
    >
      <circle
        r="22"
        fill="#1f2937"
        :stroke="gk.stroke"
        stroke-width="3.5"
      />
      <circle
        :cx="gk.gx"
        cy="-14"
        r="7.5"
        fill="#ffffff"
      />
      <circle
        :cx="gk.gx"
        cy="14"
        r="7.5"
        fill="#ffffff"
      />
    </g>
    <g
      class="ball"
      :style="ballStyle"
    >
      <ClassicBallSvg
        :x="0"
        :y="0"
        :r="17"
      />
    </g>
  </svg>
</template>

<style scoped>
.fsvg { display: block; width: 100%; height: 100%; }
.pc, .gk { transition: transform 0.26s ease-out; }
.ball { transition: transform 0.2s ease-out; }
</style>
