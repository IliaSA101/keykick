<script setup lang="ts">
/**
 * Окна матча (065 Т9г, 065-Р78): вступление, перерыв, пауза, выход, справка «Как держать руки».
 * Только показ: состояние матча и кнопки приходят от экрана, наружу уходят действия (`act`, `start`, `second` …).
 * Своё состояние — шаг справки; открытие справки сбрасывает его на первый шаг.
 */
import { computed, ref, watch } from 'vue';
import HandsHelpModal from '../../components/keyboard/HandsHelpModal.vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import KitToggle from '../../components/kit/KitToggle.vue';
import KitModal from '../../components/panel/KitModal.vue';
import { soundOn, toggleSound } from '../../components/shell/sound';
import type { HalfTwoSource, RunningMatch, StrictPreset } from '../../engine/match';
import { ru } from '../../i18n/ru';
import type { Overlay, UiAction } from '../../app/match/run';
import { introRules, matchFlow, starGoalText } from './view';
import { nextAfter, type AfterGame, type BreakPlan } from '../../app/break/cards';
import { gameName, mmss } from '../../app/learn/view';
import { GAMES } from '../../engine/learn/queue';
import LearnCard from '../../components/break/LearnCard.vue';

const props = defineProps<{
  state: RunningMatch;
  overlay: Overlay;
  started: boolean;
  /** Только кадр стенда: начальный шаг справки; в обычной игре проп не передан и начинается шаг 1. */
  initialHelpStep?: 0 | 1 | 2 | 3 | 4 | undefined;
  /** Урок вступления: название, новые клавиши, совет тренера. */
  info: { name: string; keys: string; tip: string };
  /** Карточки перерыва (Э4.15–19) и слова над ними; пусто — сразу «Второй тайм». */
  plan: BreakPlan;
  /** Итог только что сыгранной игры (Э4.17): вместо карточек. */
  after: AfterGame | null;
  /** Поверх открыта микроразминка (068-Р100, как Р84 для вступления): окно перерыва под ней скрыто, а не просвечивает. */
  covered?: boolean;
  /** Стенд кадров: без пружины медали в карточке итога (Ц2.8). */
  staticMotion?: boolean;
  /** Пресет строгости игрока для цели ★★★ (074-Р3, Момент 24 ч. 2). */
  preset?: StrictPreset;
}>();
const emit = defineEmits<{ act: [UiAction]; start: []; second: [source: HalfTwoSource]; learn: [id: string]; 'close-all': []; home: []; leave: [] }>();

const t = ru.match;
const flow = computed(() => matchFlow(props.state.plan));
const rules = computed(() => introRules(props.state.rules));
const starGoal = computed(() => {
  const rows = props.state.plan.find((a) => a.phase === 'half1')?.rows.length ?? props.state.plan[0]?.rows.length ?? 1;
  return starGoalText(rows, props.preset ?? 'classic', props.state.rules.maxErrors);
});
/** Первый opener живёт всю цепочку окон: промежуточное «Выйти» не должно запомнить body вместо него. */
const opener = ref<HTMLElement | null>(null);
watch(() => props.overlay, (o, previous) => {
  if (o !== 'none' && previous === 'none') {
    const active = globalThis.document.activeElement;
    opener.value = active instanceof HTMLElement ? active : null;
  }
});
const focusOnClose = (): HTMLElement | null => (props.overlay === 'none' ? opener.value : null);
const placeName = t.quit.place;
/** «Ещё игра» после игры: первая карточка очереди, кроме сыгранной. */
const nextId = computed(() => (props.after ? nextAfter(props.plan.cards, props.after.id) : null));
/** Время «золота» игры для строки «до золота» (мм:сс). */
const goldTime = (id: string): string => mmss((GAMES.find((g) => g.id === id)?.t ?? 0) * 1000);
</script>

<template>
  <section
    v-show="!started && overlay === 'none'"
    class="card panel intro"
  >
    <div class="top">
      <p class="lesson">
        {{ t.intro.lesson }}: {{ info.name }}
      </p>
      <p
        v-if="info.keys"
        class="keys"
      >
        {{ t.intro.newKeys }}: <span class="letters"><b
          v-for="k in [...info.keys]"
          :key="k"
        >{{ k }}</b></span>
      </p>
    </div>
    <div class="flow">
      <template
        v-for="(part, i) in flow"
        :key="i"
      >
        <i v-if="i > 0">→</i><span>{{ part }}</span>
      </template>
    </div>
    <ul class="rules">
      <li
        v-for="r in rules"
        :key="r.dot"
      >
        <i
          class="dot"
          :class="r.dot"
        />{{ r.text }}
      </li>
    </ul>
    <p class="star-goal">
      {{ starGoal }}
    </p>
    <p
      v-if="info.tip"
      class="note"
    >
      <b>{{ t.intro.coach }}:</b> {{ info.tip }}
    </p>
    <div class="btns">
      <KeyButton
        primary
        :sub="t.intro.startKey"
        @click="emit('start')"
      >
        {{ t.intro.start }}
      </KeyButton>
      <KeyButton
        quiet
        @click="emit('act', 'help')"
      >
        {{ t.intro.hands }}
      </KeyButton>
      <span style="flex: 1" />
      <KeyButton
        quiet
        @click="emit('home')"
      >
        {{ t.intro.home }}
      </KeyButton>
    </div>
  </section>

  <section
    v-show="state.phase === 'break' && overlay === 'none' && covered !== true"
    class="card panel brk"
    :class="{ lite: plan.lead === null && !after }"
  >
    <div class="top">
      <h2>{{ t.break.title }}</h2>
      <span class="muted">{{ t.break.score }} <b class="big">{{ state.half1.me }} : {{ state.half1.opp }}</b></span>
    </div>
    <template v-if="after">
      <LearnCard
        :end="after.end"
        :name="gameName(after.id)"
        :gold-time="goldTime(after.id)"
        :static-motion="staticMotion"
      />
      <p class="note">
        {{ ru.learn.end.leadBreak }}
      </p>
    </template>
    <template v-else-if="plan.lead !== null">
      <p class="muted">
        {{ ru.learn.brk.lead[plan.lead] }}
      </p>
      <div class="games">
        <LearnCard
          v-for="c in plan.cards"
          :key="c.id"
          :card="c"
          @pick="emit('learn', c.id)"
        />
      </div>
      <p class="pick">
        <kbd>Tab</kbd> {{ ru.learn.brk.pick }}
      </p>
    </template>
    <p
      v-else
      class="muted"
    >
      {{ t.break.note }}
    </p>
    <div class="btns">
      <KeyButton
        primary
        :sub="t.break.secondKey"
        @click="emit('second', $event.detail === 0 ? 'keyboard' : 'pointer')"
      >
        {{ t.break.second }}
      </KeyButton>
      <span
        v-if="after"
        style="flex: 1"
      />
      <KeyButton
        v-if="after && nextId"
        quiet
        @click="emit('learn', nextId)"
      >
        {{ ru.learn.end.next.replace('{name}', gameName(nextId)) }}
      </KeyButton>
      <span
        v-else-if="plan.lead !== null"
        class="skip"
      >{{ ru.learn.start.skipNote }}</span>
    </div>
  </section>

  <KitModal
    v-if="overlay === 'pause'"
    :title="t.pause.title"
    :lead="t.pause.lead"
    :note="t.pause.note"
    :focus-on-close="focusOnClose"
    @close="emit('act', 'esc')"
  >
    <template #buttons>
      <KeyButton
        primary
        :sub="t.pause.resumeKey"
        @click="emit('act', 'resume')"
      >
        {{ t.pause.resume }}
      </KeyButton>
      <KeyButton
        quiet
        @click="emit('act', 'quit')"
      >
        {{ t.pause.quit }}
      </KeyButton>
    </template>
    <template #after>
      <KitToggle
        :on="soundOn"
        @toggle="toggleSound"
      >
        {{ soundOn ? ru.sound.pauseOn : ru.sound.pauseOff }}
      </KitToggle>
      <div style="margin-top: 2px">
        <KeyButton
          quiet
          @click="emit('act', 'help')"
        >
          {{ t.helpChip }}
        </KeyButton>
      </div>
    </template>
  </KitModal>

  <KitModal
    v-if="overlay === 'quit'"
    :title="t.quit.titlePlace.replace('{place}', placeName)"
    :lead="t.quit.lead"
    :width="520"
    :top="150"
    :focus-on-close="focusOnClose"
    @close="emit('act', 'esc')"
  >
    <template #buttons>
      <KeyButton
        primary
        sub="Enter"
        @click="emit('close-all')"
      >
        {{ t.quit.keep }}
      </KeyButton>
      <KeyButton
        quiet
        @click="emit('leave')"
      >
        {{ t.quit.leave }}
      </KeyButton>
    </template>
  </KitModal>

  <HandsHelpModal
    v-if="overlay === 'help'"
    :initial-step="initialHelpStep"
    :layout="state.layout"
    :focus-on-close="focusOnClose"
    @close="emit('act', 'esc')"
  />
</template>

<style scoped>
.card { position: absolute; left: 50%; margin-left: -370px; width: 740px; display: flex; flex-direction: column; justify-content: space-between; }
.intro { top: 226px; height: 233px; /* тень не ложится на клавиатуру ниже (в кадре Э1.01 клавиши поверх тени): обрезаем её под каймой */ clip-path: inset(-40px -40px -3px -40px); }
.brk { top: 248px; height: 338px; gap: 8px; }
.brk.lite { top: 330px; height: 200px; gap: 10px; }
.games { display: flex; gap: 12px; padding-top: 6px; }
.pick { margin: 0; font-size: 14px; font-weight: 600; color: var(--text-muted); }
.pick kbd { padding: 1px 6px; border-radius: 5px; background: rgb(255 255 255 / 0.15); font: inherit; font-weight: 800; }
.skip { margin-left: auto; font-size: 15px; font-weight: 600; color: var(--text-muted); }
.top { display: flex; justify-content: space-between; align-items: center; }
.lesson { font-size: 21px; font-weight: 800; }
.keys, .muted { font-size: 15px; font-weight: 700; color: var(--text-muted); }
.big { font-size: 24px; color: #fff; margin-left: 6px; }
.note { font-size: 15px; }
.letters { display: inline-flex; gap: 5px; vertical-align: middle; }
.letters b { display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 7px; background: var(--zone-middle); color: var(--on-zone); font-size: 18px; }
.flow { display: flex; align-items: center; gap: 6px; font-size: 15px; font-weight: 700; white-space: nowrap; }
.flow span { padding: 3px 9px; border-radius: 12px; background: rgb(255 255 255 / 0.1); }
.flow i { font-style: normal; color: var(--text-muted); }
.rules { display: flex; justify-content: space-between; gap: 10px; margin: 0; padding: 0; list-style: none; font-size: 16px; font-weight: 700; }
.rules li { display: flex; align-items: center; gap: 7px; white-space: nowrap; }
.rules .dot { width: 13px; height: 13px; border-radius: 50%; flex: none; }
.dot.goal { background: var(--zone-middle); }
.dot.save { background: var(--zone-index); }
.dot.conceded { background: var(--error); }
.star-goal { margin: 0; font-size: 14px; font-weight: 800; color: var(--accent); }
</style>
