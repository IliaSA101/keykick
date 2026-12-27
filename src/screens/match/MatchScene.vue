<script setup lang="ts">
/**
 * Сцена матча (065 Т9, макет Б «Сцена», кадры Э1.01–Э1.05): фон-стадион, табло, две стороны, строка набора, статус, возглас,
 * мяч и клавиатура с руками. Только показ: всё приходит готовым из `viewOf` и `shownOf`, ничего не считает. Единицы — базовые px
 * сцены (на 1920 сцена шире: 1137,78; на 1024 — 1024), как в генераторе кадров `tools/mock-mk1/frames-b.mjs`.
 */
import { computed, onUnmounted, ref, watch } from 'vue';
import { artUrl } from '../../art/assets';
import ShirtView from '../../components/club/ShirtView.vue';
import KeyboardHands from '../../components/keyboard/KeyboardHands.vue';
import AttackStatus from '../../components/match/AttackStatus.vue';
import KeeperBall from '../../components/match/KeeperBall.vue';
import SparksLayer from '../../components/match/SparksLayer.vue';
import type { ClubKit } from '../../engine/club/section';
import type { KitDeco } from '../../engine/club/paint';
import type { Layout } from '../../engine/typing/keymap';
import { goalLetters, type Shown } from '../../app/match/effects';
import { matchKeyFeedback, resetMatchKeyFeedback } from '../../app/match/keys';
import { attackStatusOf, statusWarnOf } from '../../app/match/statusView';
import { storyArtUrl, type StoryArtKey } from '../../app/art/storyArt';
import { cupResultKeeper } from '../../app/cup/resultScene';
import { ru } from '../../i18n/ru';
import KitSprite from '../fun/KitSprite.vue';
import { KEEPER_SPRITES } from '../keeper/keeperGeo';
import ConfettiLayer from './ConfettiLayer.vue';
import SeriesMarks from './SeriesMarks.vue';
import SeriesStatus from './SeriesStatus.vue';
import type { SeriesBoard } from './seriesView';
import type { MatchView } from './view';

const props = defineProps<{
  view: MatchView; kit: ClubKit; deco?: KitDeco | undefined; rivalKit: ClubKit;
  us: { name: string; city?: string; backName: string; backNumber: number };
  rival: { name: string; city: string };
  cup?: { ours: StoryArtKey; rival: StoryArtKey; rivalShort: string } | undefined;
  width: number; layout?: Layout | undefined; shout: Shown['shout']; bump: Shown['bump'];
  goalText?: string | null; prevScore?: number | null; goalAnim?: boolean;
  lit?: readonly string[]; ball?: boolean; intro?: boolean; series?: SeriesBoard | undefined;
  night?: boolean; win?: boolean; cupResult?: 'win' | 'draw' | 'loss' | undefined;
  lift?: number; noBoard?: boolean; hideKeyboard?: boolean; staticMotion?: boolean;
  sparks?: boolean; sparksMuted?: boolean;
  wrongCode?: string | null; warnHint?: string | null;
}>();
defineEmits<{ help: [] }>();

const t = ru.match;
const big = computed(() => props.width > 1100);
const shirtW = computed(() => (big.value ? 100 : 84));
// фон: линия ворот на 57,5 % высоты картинки стоит на 324 (макет, LINE_AT)
const BG_W = 1900;
const BG_H = Math.round(BG_W * (1536 / 2752));
const bg = computed(() => ({ left: `${Math.round((props.width - BG_W) / 2)}px`, top: `${Math.round(324 - 0.575 * BG_H) - (props.lift ?? 0)}px`, width: `${BG_W}px`, height: `${BG_H}px`, backgroundImage: `url('${artUrl(props.night === true ? 'matchBgFinal' : 'matchBgB')}')` }));
const REST_PARTS = [{ part: 'shorts' as const, w: 50 }, { part: 'socks' as const, w: 30 }];
const GOAL_STATIC = ['goal-halo', 'goal-ripple r1', 'goal-ripple r2'];
const sideW = 'calc(var(--stage-work-w, 100%) / 2 - 380px)';
const sides = computed(() => [
  { key: 'us' as const, pos: { left: 'var(--stage-inset, 0px)', width: sideW }, kit: props.kit, deco: props.deco ?? {}, back: { name: props.us.backName, number: props.us.backNumber }, em: props.cup?.ours, role: t.sides.us, name: props.us.name, city: props.us.city },
  { key: 'rival' as const, pos: { right: 'var(--stage-inset, 0px)', width: sideW }, kit: props.rivalKit, deco: {}, back: null, em: props.cup?.rival, role: t.sides.foe, name: props.rival.name, city: props.rival.city },
]);
const cells = (text: string): { ch: string; sp: boolean }[] => [...text].map((ch) => ({ ch, sp: ch === ' ' }));
const shoutText = computed(() => (props.shout === null ? '' : props.shout === 'save' && props.series !== undefined ? t.shoutSeriesSave : t.shout[props.shout]));
const finger = computed(() => (props.view.target === null ? '' : props.view.target.finger));
const resultKeeper = computed(() => cupResultKeeper(props.cupResult));
const keeperSprite = computed(() => {
  if (resultKeeper.value) return { ...resultKeeper.value, x: props.width / 2 + resultKeeper.value.dx };
  if (props.series) return { ...KEEPER_SPRITES[props.series.keeper.pose], height: props.series.keeper.h, x: props.width / 2 + props.series.keeper.dx, bottom: props.series.keeper.bottom };
  return null;
});
const liveCupKeeper = computed(() => Boolean(props.cup && !props.intro && !resultKeeper.value && !props.series));
const lossBall = computed(() => (props.cupResult === 'loss' ? { left: `${props.width / 2 + 49}px`, top: '290px', width: '34px', height: '34px' } : null));
const sparksMounted = ref(props.intro === true);
watch(() => props.intro, (v) => {
  if (v === true) sparksMounted.value = true;
});
const warm = computed(() => props.view.phase === t.phase.warmup);
const flyLetters = computed(() => (props.shout === 'goal' && props.goalText ? goalLetters(props.goalText) : []));
const missedSet = computed(() => new Set<number>(props.view.typed?.missed ?? []));
const attackStatus = computed(() => props.view.attackStatus ?? attackStatusOf(props.view.balls.filter(Boolean).length, { goalMax: 0, concedeMin: Math.max(1, props.view.balls.length) }));
const liveFb = computed(() => (props.staticMotion === true ? null : matchKeyFeedback.value));
const activeWarn = computed(() => props.warnHint ?? props.view.warnHint ?? props.view.layoutHint ?? statusWarnOf(null, liveFb.value));
const activeWrong = computed(() => props.wrongCode ?? (props.intro === true ? null : (liveFb.value?.wrongCode ?? null)));
const activeWrongSeq = computed(() => liveFb.value?.wrongSeq ?? 0);

onUnmounted(() => {
  if (!props.staticMotion) resetMatchKeyFeedback();
});
</script>

<template>
  <div
    class="scene"
    :class="{ 'static-motion': staticMotion }"
  >
    <div
      class="bg"
      :style="bg"
    />
    <div class="shade" />
    <SparksLayer
      v-if="sparks && !staticMotion && sparksMounted"
      :active="intro === true"
      :muted="sparksMuted"
    />
    <KitSprite
      v-if="keeperSprite"
      v-bind="keeperSprite"
      :color="rivalKit.body"
    />
    <KeeperBall
      :width="width"
      :ball="ball"
      :shout="shout"
      :cup-keeper="liveCupKeeper"
      :rival-color="rivalKit.body"
      :static-motion="staticMotion"
    />
    <img
      v-if="lossBall"
      class="ball"
      :src="artUrl('ball')"
      alt=""
      :style="lossBall"
    >
    <div
      v-if="!noBoard"
      class="board"
      :class="{ 'goal-anim': shout === 'goal' && goalAnim }"
    >
      <span class="cap l">{{ view.phase }}</span>
      <span class="team"><span class="mini"><img
        v-if="cup"
        class="em"
        :src="storyArtUrl(cup.ours)"
        alt=""
      ><ShirtView
        v-else
        :kit="kit"
        :deco="deco ?? {}"
      /></span><span class="tname">{{ us.name }}</span></span>
      <span class="score"><span
        v-if="bump === 'us' && prevScore !== null && prevScore !== undefined && !staticMotion"
        class="score-dig"
      ><span
        class="score-old"
        aria-hidden="true"
      >{{ prevScore }}</span><span class="bump score-new">{{ view.score.me }}</span></span><span
        v-else
        :class="{ bump: bump === 'us' }"
      >{{ view.score.me }}</span> : <span :class="{ 'opp-bump': bump === 'rival' }">{{ view.score.opp }}</span></span>
      <span class="team r"><span class="tname">{{ cup ? cup.rivalShort : t.board.rivalShort }}</span><span class="mini"><img
        v-if="cup"
        class="em"
        :src="storyArtUrl(cup.rival)"
        alt=""
      ><ShirtView
        v-else
        :kit="rivalKit"
      /></span></span>
      <SeriesMarks
        v-if="series && cup"
        :rows="[{ em: cup.ours, list: series.us }, { em: cup.rival, list: series.them }]"
      />
      <span
        v-else
        class="cap r"
      >{{ view.detail }}</span>
    </div>
    <figure
      v-for="s in sides"
      :key="s.key"
      class="side"
      :style="s.pos"
    >
      <div class="look">
        <div :style="{ width: `${shirtW}px` }">
          <ShirtView
            crop
            :kit="s.kit"
            :deco="s.deco"
            :back="s.back"
          />
        </div>
        <div
          v-if="big"
          class="rest"
        >
          <div
            v-for="p in REST_PARTS"
            :key="p.part"
            :style="{ width: `${p.w}px` }"
          >
            <ShirtView
              crop
              :part="p.part"
              :kit="s.kit"
            />
          </div>
        </div>
      </div>
      <figcaption>
        <img
          v-if="s.em"
          class="em side-em"
          :src="storyArtUrl(s.em)"
          alt=""
        ><br v-if="s.em"><span class="role">{{ s.role }}</span><br><b class="name">{{ s.name }}</b>
        <template v-if="s.city">
          <br><span class="city">{{ s.city }}</span>
        </template>
        <slot
          v-if="s.key === 'us'"
          name="us"
        />
      </figcaption>
    </figure>

    <div
      v-if="win"
      class="fx"
    >
      <img
        v-if="!lift"
        class="ball"
        :src="artUrl('ball')"
        alt=""
        style="left: 482px; top: 62px; width: 34px; height: 34px"
      >
      <ConfettiLayer />
    </div>
    <div
      v-if="shout"
      class="pitch"
      :class="shout"
    >
      <template v-if="shout === 'save' && series === undefined && !liveCupKeeper">
        <img
          class="glove"
          :src="artUrl('savedGlove')"
          alt=""
        >
        <img
          v-if="!staticMotion"
          class="ball save-ball"
          :src="artUrl('ball')"
          alt=""
          style="left: 446px; top: 56px; width: 28px; height: 28px"
        >
      </template>
      <template v-else-if="shout === 'warm'">
        <div class="warm-glow" />
        <svg
          class="warm-path"
          width="740"
          height="160"
          aria-hidden="true"
        >
          <path d="M372 150 Q 430 40 488 70" />
        </svg>
        <img
          class="ball warm-ball"
          :src="artUrl('ball')"
          alt=""
          style="left: 474px; top: 56px; width: 30px; height: 30px"
        >
      </template>
      <template v-else-if="shout === 'goal'">
        <div
          v-for="cls in GOAL_STATIC"
          :key="cls"
          :class="cls"
          aria-hidden="true"
        />
        <div
          v-if="!staticMotion"
          class="goal-flash"
          aria-hidden="true"
        />
        <svg
          class="goal-arc-svg"
          width="740"
          height="160"
          aria-hidden="true"
        >
          <path
            class="goal-arc"
            d="M372 136 Q 410 30 490 62"
          />
        </svg>
        <span
          v-for="(l, i) in flyLetters"
          :key="i"
          class="goal-fly"
          aria-hidden="true"
          :style="{ left: `${l.x}px`, top: `${l.y}px`, fontSize: `${l.size}px`, '--op': String(l.opacity), '--rot': `${l.rot}deg`, '--i': String(l.stagger) }"
        >{{ l.ch }}</span>
        <span class="goal-ball-wrap">
          <img
            class="ball goal-ball"
            :src="artUrl('ball')"
            alt=""
          >
        </span>
      </template>
      <div
        class="shout"
        :class="{ 'goal-anim': shout === 'goal' && goalAnim }"
      >
        {{ shoutText }}
      </div>
    </div>

    <!-- без клавиатуры (лист пенальти, итог) строки набора и статуса нет (Т11, Э1.19) -->
    <div
      v-if="view.typed && !intro && layout"
      class="plate"
    >
      <div
        class="row cur"
        :style="{ fontSize: series ? '56px' : '30px' }"
      >
        <span
          v-for="(c, i) in cells(view.typed.text)"
          :key="i === view.typed.pos && view.typed.err ? `${i}-e${view.typed.errSeq ?? 0}` : i"
          class="c"
          :class="{ sp: c.sp, done: i < view.typed.pos, miss: i < view.typed.pos && missedSet.has(i), cur: i === view.typed.pos, err: i === view.typed.pos && Boolean(view.typed.err) }"
        >{{ c.sp ? '' : c.ch }}</span>
      </div>
      <div
        v-for="(row, k) in view.next.slice(0, 2)"
        :key="k"
        class="row next"
        style="font-size: 20px"
      >
        <img
          class="tag"
          :src="artUrl('ball')"
          alt=""
        >
        <span
          v-for="(c, i) in cells(row)"
          :key="i"
          class="c"
          :class="{ sp: c.sp }"
        >{{ c.sp ? '' : c.ch }}</span>
      </div>
    </div>

    <SeriesStatus
      v-if="series && view.typed && !intro && layout"
      :left="series.left"
      :centre="series.centre"
      :finger="finger"
    />
    <AttackStatus
      v-else-if="view.typed && !intro && layout"
      :line="view.line"
      :warm="warm"
      :status="attackStatus"
      :warn="activeWarn"
      :finger="finger"
    />

    <div
      v-if="layout"
      v-show="!hideKeyboard"
      class="kbback"
    />
    <div
      v-if="layout"
      v-show="!hideKeyboard"
      class="kb"
    >
      <KeyboardHands
        typing
        :layout="layout"
        :target="intro ? null : (view.target?.code ?? null)"
        :target-shift="!intro && (view.target?.shift ?? false)"
        :thumb="view.target?.thumb ?? null"
        :lit="lit ?? []"
        :wrong="activeWrong"
        :wrong-seq="activeWrongSeq"
        :finger-pulse="!intro && (view.fingerPulse ?? false)"
        :static-motion="staticMotion"
      />
    </div>
    <button
      v-if="layout && !intro"
      v-show="!hideKeyboard"
      type="button"
      class="chip-help"
      @click="$emit('help')"
    >
      {{ ru.match.helpChip }}
    </button>
  </div>
</template>

<style scoped src="./matchScene.css"></style>
