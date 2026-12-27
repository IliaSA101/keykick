<script setup lang="ts">
/**
 * Карточка 1 стенда /next/ (077 Т4): ручная постановка прогресса игрока (урок, звёзды, Кубок, туры Школы 0–18,
 * монеты, болельщики, день, матчи сегодня, класс, сюжет, покупки) + единственная зелёная кнопка «Поставить»
 * и единственная ссылка-чип `<a href="#/home">В игру</a>` на вкладке.
 */
import { computed, ref, watch } from 'vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import StarIcon from '../../components/kit/StarIcon.vue';
import {
  CUP_STATES,
  SCHOOL_TOURS_MAX,
  STORY_MODES,
  defaultCounters,
  defaultDay,
  totalStars,
  type CupState,
  type ProbeInput,
  type StoryMode,
} from '../../engine/probe/preset';
import { ru } from '../../i18n/ru';
import { probe as t } from '../../i18n/ru/probe';

const props = defineProps<{
  order: readonly string[];
  names: Readonly<Record<string, string>>;
  busy: boolean;
}>();
const emit = defineEmits<{
  put: [input: ProbeInput];
  putGo: [input: ProbeInput];
  tryLesson: [lesson: number];
}>();

const GRADES = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const lesson = ref(1);
const stars = ref<0 | 1 | 2 | 3>(3);
const cup = ref<CupState>('none');
const schoolTours = ref(0);
const story = ref<StoryMode>('by-lesson');
const grade = ref<number | null>(null);
const initCounters = defaultCounters(1, 'none');
const coins = ref(initCounters.coins);
const fans = ref(initCounters.fans);
const coinsEdited = ref(false);
const fansEdited = ref(false);
const day = ref(defaultDay(1));
const dayEdited = ref(false);
const todayN = ref(0);
const bought = ref(false);

const totalLessons = computed(() => (props.order.length > 0 ? props.order.length : 32));
const starInfo = computed(() => totalStars(lesson.value, stars.value, totalLessons.value));
const lessons = computed(() => [...props.order.map((id, i) => `${i + 1}. ${props.names[id] ?? id}`), t.lessonAll]);

watch([lesson, cup, totalLessons], ([n, c, all]) => {
  if (!dayEdited.value) day.value = defaultDay(n);
  const next = defaultCounters(n, c, all);
  if (!coinsEdited.value) coins.value = next.coins;
  if (!fansEdited.value) fans.value = next.fans;
});

function resetCoins(): void {
  coinsEdited.value = false;
  coins.value = defaultCounters(lesson.value, cup.value, totalLessons.value).coins;
}

function resetFans(): void {
  fansEdited.value = false;
  fans.value = defaultCounters(lesson.value, cup.value, totalLessons.value).fans;
}

const snapshot = (): ProbeInput => ({
  lesson: lesson.value,
  stars: stars.value,
  coins: coins.value,
  fans: fans.value,
  day: day.value,
  todayN: todayN.value,
  cup: cup.value,
  bought: bought.value,
  story: story.value,
  grade: grade.value,
  schoolTours: schoolTours.value,
});
</script>

<template>
  <section class="pr-card">
    <h3 class="pr-card-h">
      {{ t.manual.title }}
    </h3>
    <p class="pa-hint">
      {{ t.manual.lead }}
    </p>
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
          :disabled="starInfo.passed === 0"
          data-probe="stars"
        >
          <option
            v-for="(label, n) in t.starsOpt"
            :key="n"
            :value="n"
          >{{ label }}</option>
        </select>
        <span
          class="pr-sub"
          data-probe="stars-sum"
        >
          <template v-if="starInfo.passed === 0">0 {{ ru.match.status.of }} {{ starInfo.max }} <StarIcon :size="14" /> — {{ t.noPassed }}</template>
          <template v-else>= {{ starInfo.earned }} {{ ru.match.status.of }} {{ starInfo.max }} <StarIcon :size="14" /></template>
        </span>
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
      <label class="pa-fld">{{ t.manual.schoolTours }}
        <input
          v-model.number="schoolTours"
          class="pr-in"
          type="number"
          min="0"
          :max="SCHOOL_TOURS_MAX"
          data-probe="school-tours"
        >
      </label>
      <label class="pa-fld">
        <span class="pr-head">{{ ru.start.lost.coins }}
          <button
            v-if="coinsEdited"
            type="button"
            class="pr-reset"
            data-probe="reset-coins"
            @click.prevent="resetCoins"
          >{{ t.byLesson }}</button>
        </span>
        <input
          v-model.number="coins"
          class="pr-in"
          type="number"
          min="0"
          data-probe="coins"
          @input="coinsEdited = true"
        >
      </label>
      <label class="pa-fld">
        <span class="pr-head">{{ t.fans }}
          <button
            v-if="fansEdited"
            type="button"
            class="pr-reset"
            data-probe="reset-fans"
            @click.prevent="resetFans"
          >{{ t.byLesson }}</button>
        </span>
        <input
          v-model.number="fans"
          class="pr-in"
          type="number"
          min="0"
          data-probe="fans"
          @input="fansEdited = true"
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
      <label class="pa-fld">{{ ru.school.grade.label }}
        <select
          v-model="grade"
          class="pr-in"
          data-probe="grade"
        >
          <option :value="null">{{ ru.school.grade.unset }}</option>
          <option
            v-for="g in GRADES"
            :key="g"
            :value="g"
          >{{ g }}</option>
        </select>
      </label>
      <label class="pa-fld">{{ t.story }}
        <select
          v-model="story"
          class="pr-in"
          data-probe="story"
        >
          <option
            v-for="m in STORY_MODES"
            :key="m"
            :value="m"
          >{{ t.storyOpt[m] }}</option>
        </select>
      </label>
    </div>
    <label class="pr-check">
      <input
        v-model="bought"
        type="checkbox"
      >
      {{ t.bought }}
    </label>
    <div class="pa-row">
      <KeyButton
        md
        class="pr-main"
        :state="busy ? 'off' : undefined"
        @click="emit('put', snapshot())"
      >
        {{ t.set }}
      </KeyButton>
      <KeyButton
        md
        quiet
        :state="busy ? 'off' : undefined"
        data-probe="set-go"
        @click="emit('putGo', snapshot())"
      >
        {{ t.manual.setAndGo }}
      </KeyButton>
      <a
        class="pr-go-chip"
        href="#/home"
      >
        {{ t.go }}
      </a>
      <KeyButton
        md
        quiet
        :state="busy ? 'off' : undefined"
        data-probe="try-lesson"
        @click="emit('tryLesson', lesson)"
      >
        {{ t.manual.tryLesson }}
      </KeyButton>
    </div>
  </section>
</template>

<style scoped>
.pr-card { margin-top: 12px; padding: 14px 16px; border: 1px solid var(--paper-border); border-radius: 12px; background: var(--paper-field); }
.pr-card-h { margin: 0; font-size: 15px; }
.pr-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(196px, 1fr)); gap: 4px 14px; }
.pr-in { box-sizing: border-box; width: 100%; min-height: 42px; padding: 0 10px; border: 1px solid var(--paper-border); border-radius: 10px; background: #fff; color: inherit; font: inherit; }
.pa-fld { font-weight: 700; font-size: 12px; }
.pr-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.pr-reset { padding: 0 6px; border: 1px solid var(--paper-border); border-radius: 6px; background: var(--paper-note); color: inherit; font: inherit; font-size: 11px; cursor: pointer; }
.pr-sub { font-weight: 400; color: #555; font-size: 12px; }
.pr-check { display: flex; align-items: center; gap: 8px; min-height: 40px; margin-top: 6px; font-weight: 700; }
.pr-main { background: #257d20; color: #fff; box-shadow: none; }
.pr-main:hover:not(:disabled) { background: #1e691a; }
.pr-go-chip { display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border: 1.5px solid var(--paper-button); border-radius: 12px; background: #eef3fc; color: var(--paper-button); font-size: 14px; font-weight: 700; text-decoration: none; }
.pr-go-chip:hover { background: var(--paper-button); color: var(--paper-button-text); }
</style>
