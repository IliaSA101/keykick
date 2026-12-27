<script setup lang="ts">
/**
 * Карточка итога матча (065 Т10а, ЭБ.25/27/30; кадры Э1.22–Э1.24): победа, поражение или «Застрял». Только показ готовой модели
 * `cardOf` (`app/result/card.ts`): ничего не считает и экранов не знает — кнопки сообщают наружу, куда идти. Общая с Кубком.
 * Единицы — базовые px сцены (как у карточек матча); золото — цвет звёзд и «главного», синюю плашку им не обводим (ТАБУ).
 */
import { onMounted, onUnmounted, ref } from 'vue';
import type { ResultCardModel } from '../../app/result/card';
import { COUNT_UP_DELAY_MS, COUNT_UP_MS, countUpValue, formatCounted, parseCount } from '../../app/result/countUp';
import { ru } from '../../i18n/ru';
import CoachLine from '../day/CoachLine.vue';
import KeyButton from '../kit/KeyButton.vue';
import StarIcon from '../kit/StarIcon.vue';
import CoinIcon from '../kit/CoinIcon.vue';
import FansIcon from './FansIcon.vue';
import ResultGrew from './ResultGrew.vue';
import ResultStats from './ResultStats.vue';

const props = defineProps<{ card: ResultCardModel; coach?: { text: string } | undefined; staticMotion?: boolean }>();
defineEmits<{ primary: []; home: []; minute: [] }>();
const t = ru.result;
const coins = [0, 1, 2];

/** Промежуточные строки досчёта М2; `null` в SSR, при `staticMotion`, «меньше движения» и после завершения — показываются финальные. */
const shownCoins = ref<string | null>(null);
const shownFans = ref<string | null>(null);
let rafId = 0;

onMounted(() => {
  const purse = props.card.purse;
  if (props.staticMotion || !purse || purse.mode !== 'win') return;
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  if (typeof globalThis.requestAnimationFrame !== 'function') return;
  const targetCoins = parseCount(purse.coins);
  const targetFans = parseCount(purse.fans);
  if (targetCoins === 0 && targetFans === 0) return;
  shownCoins.value = formatCounted(purse.coins, 0, t.purse.coins);
  shownFans.value = formatCounted(purse.fans, 0, t.purse.fans);
  const startedAt = globalThis.performance.now();
  const step = (now: number): void => {
    const elapsed = now - startedAt - COUNT_UP_DELAY_MS;
    if (elapsed >= COUNT_UP_MS) {
      shownCoins.value = null;
      shownFans.value = null;
      rafId = 0;
      return;
    }
    if (elapsed > 0) {
      shownCoins.value = formatCounted(purse.coins, countUpValue(targetCoins, elapsed, COUNT_UP_MS), t.purse.coins);
      shownFans.value = formatCounted(purse.fans, countUpValue(targetFans, elapsed, COUNT_UP_MS), t.purse.fans);
    }
    rafId = globalThis.requestAnimationFrame(step);
  };
  rafId = globalThis.requestAnimationFrame(step);
});

onUnmounted(() => {
  if (rafId !== 0) globalThis.cancelAnimationFrame(rafId);
});
</script>

<template>
  <section
    class="rc panel"
    :class="[card.kind, { loss: card.kind === 'loss', coached: coach !== undefined && !card.stuck, motion: !staticMotion }]"
  >
    <div class="head">
      <h2>{{ card.title }}</h2>
      <p
        v-if="card.side"
        class="side"
      >
        {{ card.side }}
      </p>
      <div
        v-else-if="card.stars !== null"
        class="stars"
        :class="{ chip: card.kind !== 'loss' }"
        role="img"
        :aria-label="t.starsOf.replace('{n}', String(card.stars))"
      >
        <span
          v-for="i in 3"
          :key="i"
          :class="{ on: i <= card.stars }"
        ><StarIcon
          :kind="i > card.stars ? 'empty' : i > card.stars - card.newStars ? 'new' : 'full'"
          :size="38"
        /></span>
      </div>
    </div>

    <template v-if="card.stuck">
      <div class="what">
        <h3>{{ card.stuck.title }}</h3>
        <p class="lead">
          {{ card.stuck.lead }}
        </p>
      </div>
      <div class="btns stuck">
        <KeyButton
          primary
          :sub="t.enter"
          @click="$emit('primary')"
        >
          {{ card.primary.label }}
        </KeyButton>
        <div
          v-if="card.help"
          class="help"
        >
          <button
            type="button"
            class="cream"
            @click="$emit('primary')"
          >
            {{ card.help.label }}
          </button>
          <small>{{ card.help.note }}</small>
        </div>
        <KeyButton
          v-if="card.minute"
          @click="$emit('minute')"
        >
          {{ card.minute }}
        </KeyButton>
        <KeyButton
          quiet
          @click="$emit('home')"
        >
          {{ card.home }}
        </KeyButton>
      </div>
      <p class="keys">
        {{ card.stuck.keys }}
      </p>
    </template>

    <template v-else>
      <div class="mid">
        <ResultStats
          v-if="card.stats"
          :stats="card.stats"
        />
        <div
          v-if="card.record"
          class="rec"
        >
          <span
            v-if="card.record.badge"
            class="badge"
          >{{ card.record.badge }}</span>
          <span class="line">{{ card.record.line }}</span>
          <span
            v-if="card.goal"
            class="line"
          >{{ card.goal }}</span>
        </div>
        <div
          v-else-if="card.goal"
          class="rec"
        >
          <span class="line">{{ card.goal }}</span>
        </div>
      </div>

      <CoachLine
        v-if="coach"
        :text="coach.text"
      />
      <div
        v-if="card.purse"
        class="purse"
        :class="card.purse.mode"
      >
        <template v-if="card.purse.mode === 'win'">
          <span>{{ card.purse.correct }} <i class="arrow">→</i> {{ shownCoins ?? card.purse.coins }}</span>
          <span class="coins"><CoinIcon
            v-for="i in coins"
            :key="i"
            :size="20"
          /></span>
          <span class="fans"><FansIcon />{{ shownFans ?? card.purse.fans }}</span>
        </template>
        <ResultGrew
          v-else
          :fans="card.purse.fans"
          :coins="card.purse.coins"
          :grew="card.purse.grew"
        />
      </div>

      <p
        v-if="card.note"
        class="note"
      >
        <b v-if="card.note.lead">{{ card.note.lead }}</b> {{ card.note.text }}
      </p>

      <div class="btns">
        <KeyButton
          primary
          :sub="t.enter"
          @click="$emit('primary')"
        >
          {{ card.primary.label }}
        </KeyButton>
        <KeyButton
          v-if="card.minute"
          @click="$emit('minute')"
        >
          {{ card.minute }}
        </KeyButton>
        <KeyButton
          quiet
          @click="$emit('home')"
        >
          {{ card.home }}
        </KeyButton>
      </div>
    </template>
  </section>
</template>

<style scoped>
/* как в кадре Э1.22 (kit.css .kb-result): верх 330, высота 302, пять рядов с равными промежутками */
.rc { position: absolute; left: 50%; margin-left: -370px; width: 740px; top: 330px; height: 302px; box-sizing: border-box; padding: 12px 18px; display: flex; flex-direction: column; justify-content: space-between; font-weight: 700; color: var(--text); background: linear-gradient(160deg, rgb(58 63 134), rgb(31 33 82)); }
.rc.coached { top: 290px; height: 342px; } /* строка тренера поднимает карточку на 40 px (kit result, coach) */
.head { display: flex; justify-content: space-between; align-items: center; }
h2 { margin: 0; font-size: 40px; line-height: 1.2; font-weight: 800; }
.stuck h2 { font-size: 36px; }
.side { margin: 0; font-size: 18px; font-weight: 700; color: var(--text-muted); }
.stars { display: inline-flex; align-items: center; gap: 4px; font-size: 40px; line-height: 1; color: rgb(255 255 255 / 0.28); }
.stars.chip { padding: 6px 16px; border-radius: 14px; background: var(--award-plate); box-shadow: inset 0 0 0 1.5px var(--award-plate-edge); color: rgb(118 110 96 / 0.4); }
.stars span.on { color: #c98a00; }
.loss .stars span.on { color: var(--accent); }
.mid { display: grid; grid-template-columns: repeat(2, 170px) 1fr; align-items: start; padding-right: 40px; }
.rec { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.mid:has(dl) .rec { grid-column: 3; }
.badge { padding: 3px 12px; border-radius: 14px; background: var(--award-plate); box-shadow: inset 0 0 0 1.5px var(--award-plate-edge); color: #3a2a00; font-size: 17px; font-weight: 900; }
.line { font-size: 14px; color: var(--text-muted); }
.purse { display: flex; align-items: center; gap: 12px; font-size: 24px; font-weight: 700; white-space: nowrap; }
.arrow { font-style: normal; font-weight: 700; color: var(--text); }
.coins { display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: 14px; background: var(--award-plate); box-shadow: inset 0 0 0 1.5px var(--award-plate-edge); }
.fans { display: inline-flex; align-items: center; gap: 6px; margin-left: 51px; font-size: 22px; }
.fans svg { width: 22px; height: 22px; fill: var(--text-muted); }
.purse.loss { font-size: 22px; gap: 20px; }
.note { margin: 0; font-size: 16px; font-weight: 700; color: var(--text-muted); }
.note b { color: var(--zone-middle); font-weight: 700; }
.btns { display: flex; justify-content: space-between; align-items: center; gap: 14px; }
.btns.stuck { justify-content: flex-start; align-items: flex-start; }
.btns.stuck > :last-child { margin-left: auto; }
.what { margin: 0; }
h3 { margin: 0; font-size: 22px; font-weight: 800; }
.lead { margin: 4px 0 0; font-size: 17px; font-weight: 700; color: var(--text-muted); }
.help { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.help small { font-size: 13px; color: var(--text-muted); }
.cream { height: 36px; padding: 0 18px; border-radius: 10px; border: 0; background: #efe9d8; color: #20361f; font: inherit; font-size: 17px; font-weight: 900; cursor: pointer; box-shadow: 0 3px 0 #b9b49f; }
.keys { margin: 0; font-size: 14px; font-weight: 700; color: var(--text-muted); }

/* М2: каскад появления карточки итога (061, лист М, tools/mock-motion/reward.mjs) */
.rc.motion { animation: rc-in var(--motion-slow) var(--motion-ease-back) 300ms both; }
.rc.motion h2 { animation: rc-fade-in var(--motion-base) var(--motion-ease-out) 580ms both; }
.rc.motion .stars { animation: rc-bump var(--motion-slow) var(--motion-ease-out) 890ms both; }
.rc.motion .rec { animation: rc-pill var(--motion-base) var(--motion-ease-back) 960ms both; }
.rc.motion .purse { animation: rc-fade-in var(--motion-base) var(--motion-ease-out) 1030ms both; }
.rc.motion .note { animation: rc-fade-in var(--motion-base) var(--motion-ease-out) 1170ms both; }
@keyframes rc-in {
  from { opacity: 0; transform: translateY(calc(120px * var(--motion-k, 1))); }
  to { opacity: 1; transform: none; }
}
@keyframes rc-fade-in {
  from { opacity: 0; }
}
@keyframes rc-bump {
  0%, 30%, 60%, 100% { transform: none; }
  15%, 45%, 75% { transform: scale(calc(1 + 0.14 * var(--motion-k, 1))); }
}
@keyframes rc-pill {
  from { opacity: 0; transform: scale(calc(1 - 0.4 * var(--motion-k, 1))); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .rc.motion,
  .rc.motion h2,
  .rc.motion .stars,
  .rc.motion .rec,
  .rc.motion .purse,
  .rc.motion .note { animation: none; }
}
</style>
