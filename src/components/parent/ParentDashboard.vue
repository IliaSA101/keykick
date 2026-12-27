<script setup lang="ts">
/**
 * 4-блочный аналитический дашборд навыка (`?tab=stats`, 074-Р7, Момент 10).
 * Только чтение уже хранимых разделов сохранения (`SkillDashboard`), чистая бумажная палитра `--paper-*`, 0 % золота.
 * Буквы клавиш — строго строчные в кавычках `«а»`, без `.toUpperCase()`.
 */
import { computed } from 'vue';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';
import type { DashboardView } from './types';

const props = defineProps<{
  dash: DashboardView;
  name: string;
  clubName: string;
  lessonName: string;
}>();

const p = ru.parent;
const d = p.dashboard;
const fingersMap = ru.match.status.fingers as Record<string, string>;
const rankNames = ru.result.purse.rankNames;
function funName(id: string): string {
  const entry = (ru.base.fun as Record<string, unknown>)[id];
  return entry !== null && typeof entry === 'object' && 'name' in entry && typeof entry.name === 'string' ? entry.name : id;
}

const pct = (pm: number | null): string => (pm === null ? '—' : `${(pm / 10).toFixed(1).replace('.', ',')}\u00a0%`);
const fingerLabel = (f: string | null): string => (f !== null && f in fingersMap ? fingersMap[f]! : '');
const rankLabel = (r: number): string => rankNames[Math.min(Math.max(0, r), rankNames.length - 1)] ?? '';
const leftFingers = computed(() => props.dash.keys.fingers.filter((f) => f.hand === 'left'));
const rightFingers = computed(() => props.dash.keys.fingers.filter((f) => f.hand === 'right'));

const cupLine = computed(() => {
  const c = props.dash.extras.cup;
  if (c.title === 'gold') return d.cupGold;
  if (c.title === 'silver') return d.cupSilver;
  if (c.koWon > 0) return `${d.cupPlayoff} (${c.koWon}/4)`;
  if (c.groupPlayed > 0) return `${d.cupGroup} (${c.groupPlayed}/3)`;
  return d.cupNone;
});
</script>

<template>
  <div class="pa-dash">
    <!-- Блок 1: Прогресс курса и ритм недели -->
    <section
      id="pa-dash-course"
      class="pa-blk"
    >
      <h2>
        {{ p.progressOf }} {{ name }}<template v-if="clubName">
          · {{ p.clubOf }} «{{ clubName }}»
        </template>
      </h2>
      <p
        v-if="dash.course.lessonNo !== null"
        class="pa-lesson"
      >
        {{ ru.start.lost.lesson }} {{ dash.course.lessonNo }}<template v-if="dash.course.lessonsAll !== null">
          {{ ' ' }}{{ ru.match.status.of }} {{ dash.course.lessonsAll }}
        </template><template v-if="lessonName">
          {{ ': ' }}<b>{{ lessonName }}</b>
        </template>
      </p>
      <dl class="pa-facts">
        <div>
          <dt>{{ p.facts.passed }}</dt>
          <dd>
            {{ dash.course.passed }}<small v-if="dash.course.lessonsAll !== null"> {{ ru.match.status.of }} {{ dash.course.lessonsAll }}</small>
          </dd>
        </div>
        <div>
          <dt>{{ p.facts.stars }}</dt>
          <dd>
            {{ dash.course.stars }}<small v-if="dash.course.starsMax !== null"> {{ ru.match.status.of }} {{ dash.course.starsMax }}</small>
          </dd>
          <small class="pa-star-split">
            ★★★ {{ dash.course.starCounts.s3 }} · ★★ {{ dash.course.starCounts.s2 }} · ★ {{ dash.course.starCounts.s1 }}
          </small>
        </div>
        <div v-if="dash.course.matches !== null">
          <dt>{{ p.facts.matches }}</dt>
          <dd>{{ dash.course.matches }}</dd>
        </div>
        <div v-if="dash.course.days !== null">
          <dt>{{ p.facts.days }}</dt>
          <dd>{{ dash.course.days }}</dd>
        </div>
        <div>
          <dt>{{ d.week7 }}</dt>
          <dd>{{ dash.course.weekMin }} {{ p.time.min }}</dd>
        </div>
        <div>
          <dt>{{ d.week14 }}</dt>
          <dd>{{ dash.course.twoWeeksMin }} {{ p.time.min }}</dd>
        </div>
      </dl>
    </section>

    <!-- Блок 2: Скорость и точность -->
    <section
      id="pa-dash-pace"
      class="pa-blk"
    >
      <h2>{{ ru.map.sheet.season.speedAcc }}</h2>
      <dl class="pa-facts">
        <div>
          <dt>{{ d.avgSpeed }}</dt>
          <dd>{{ dash.pace.avgSpeed !== null ? `${dash.pace.avgSpeed} ${d.zpm}` : '—' }}</dd>
        </div>
        <div>
          <dt>{{ d.maxSpeed }}</dt>
          <dd>{{ dash.pace.maxSpeed !== null ? `${dash.pace.maxSpeed} ${d.zpm}` : '—' }}</dd>
        </div>
        <div>
          <dt>{{ d.avgAcc }}</dt>
          <dd>{{ pct(dash.pace.avgAcc) }}</dd>
        </div>
      </dl>
      <p
        v-if="dash.pace.recentAcc.length > 0"
        class="pa-hint"
      >
        <b>{{ d.recentAcc }}</b>
        {{ dash.pace.recentAcc.map((a) => pct(a)).join(' → ') }}
      </p>
      <h3>{{ d.lessonsTable }}</h3>
      <div
        v-if="dash.pace.lessons.length > 0"
        class="pa-scroll-tbl"
      >
        <table class="pa-tbl">
          <thead>
            <tr>
              <th>{{ ru.start.lost.lesson }}</th>
              <th>{{ d.colStars }}</th>
              <th>{{ ru.result.speed }}</th>
              <th>{{ ru.result.acc }}</th>
              <th>{{ d.colTries }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="l in dash.pace.lessons"
              :key="l.id"
            >
              <td>{{ l.no }}. {{ l.name }}</td>
              <td>{{ '★'.repeat(l.stars) || '—' }}</td>
              <td>{{ l.best > 0 ? `${l.best} ${d.zpm}` : '—' }}</td>
              <td>{{ pct(l.bestAcc) }}</td>
              <td>{{ l.tries }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p
        v-else
        class="pa-hint"
      >
        {{ d.noLessons }}
      </p>
    </section>

    <!-- Блок 3: Карта клавиш и моторика 8 пальцев -->
    <section
      id="pa-dash-keys"
      class="pa-blk"
    >
      <h2>{{ d.keysTitle }}</h2>
      <div class="pa-hands">
        <div>
          <h3>{{ ru.keyboard.leftHand }}</h3>
          <ul class="pa-fingers">
            <li
              v-for="f in leftFingers"
              :key="f.finger"
            >
              <span>{{ fingerLabel(f.finger) }}</span>
              <b>{{ pct(f.permille) }}</b>
              <small>{{ rankLabel(f.rank) }} · {{ f.presses }} {{ d.pressesShort }}</small>
            </li>
          </ul>
        </div>
        <div>
          <h3>{{ ru.keyboard.rightHand }}</h3>
          <ul class="pa-fingers">
            <li
              v-for="f in rightFingers"
              :key="f.finger"
            >
              <span>{{ fingerLabel(f.finger) }}</span>
              <b>{{ pct(f.permille) }}</b>
              <small>{{ rankLabel(f.rank) }} · {{ f.presses }} {{ d.pressesShort }}</small>
            </li>
          </ul>
        </div>
      </div>

      <h3>{{ ru.club.hardKeys }}</h3>
      <ul
        v-if="dash.keys.hard.length > 0"
        class="pa-keys"
      >
        <li
          v-for="k in dash.keys.hard"
          :key="k.ch"
        >
          <span class="pa-cap">«{{ k.ch }}»</span>
          <span>{{ pct(k.permille) }} · {{ k.misses }} {{ plural(k.misses, p.keys.errors) }}</span>
          <small v-if="fingerLabel(k.finger)">({{ fingerLabel(k.finger) }})</small>
        </li>
      </ul>
      <p
        v-else
        class="pa-hint"
      >
        {{ p.keys.none }}
      </p>

      <h3>{{ d.strongKeys }}</h3>
      <ul
        v-if="dash.keys.strong.length > 0"
        class="pa-keys"
      >
        <li
          v-for="k in dash.keys.strong"
          :key="k.ch"
        >
          <span class="pa-cap ok">«{{ k.ch }}»</span>
          <span>{{ pct(k.permille) }}</span>
          <small>({{ k.presses }} {{ d.pressesShort }})</small>
        </li>
      </ul>
      <p
        v-else
        class="pa-hint"
      >
        {{ d.noStrong }}
      </p>
    </section>

    <!-- Блок 4: Школа, База и Кубок -->
    <section
      id="pa-dash-extras"
      class="pa-blk"
    >
      <h2>{{ d.extrasTitle }}</h2>
      <dl class="pa-facts">
        <div>
          <dt>{{ ru.school.grade.label }}</dt>
          <dd>{{ dash.extras.school.grade ?? ru.school.grade.unset }}</dd>
        </div>
        <div>
          <dt>{{ ru.club.tasks }}</dt>
          <dd>{{ dash.extras.school.solved }}</dd>
          <small>{{ d.schoolKnower }}: {{ dash.extras.school.knower }}</small>
        </div>
        <div>
          <dt>{{ d.schoolTours }}</dt>
          <dd>{{ dash.extras.school.tours }}</dd>
          <small>
            {{ ru.school.medal[3] }} {{ dash.extras.school.medals.gold }} ·
            {{ ru.school.medal[2] }} {{ dash.extras.school.medals.silver }} ·
            {{ ru.school.medal[1] }} {{ dash.extras.school.medals.bronze }}
          </small>
        </div>
        <div>
          <dt>{{ d.schoolEmblem }}</dt>
          <dd>{{ dash.extras.school.emblem }} {{ ru.match.status.of }} {{ dash.extras.school.emblemAll }}</dd>
        </div>
        <div>
          <dt>{{ d.learnGames }}</dt>
          <dd>{{ dash.extras.learn.played }} {{ ru.match.status.of }} {{ dash.extras.learn.total }}</dd>
          <small>
            {{ ru.school.medal[3] }} {{ dash.extras.learn.medals.gold }} ·
            {{ ru.school.medal[2] }} {{ dash.extras.learn.medals.silver }} ·
            {{ ru.school.medal[1] }} {{ dash.extras.learn.medals.bronze }}
          </small>
        </div>
        <div>
          <dt>{{ ru.home.cup.name }}</dt>
          <dd class="pa-dd-sm">
            {{ cupLine }}
          </dd>
        </div>
      </dl>

      <h3>{{ d.baseRecords }}</h3>
      <ul
        v-if="dash.extras.base.records.length > 0"
        class="pa-keys"
      >
        <li
          v-for="r in dash.extras.base.records"
          :key="r.id"
        >
          <b>{{ funName(r.id) }}:</b> {{ r.n }}
        </li>
      </ul>
      <p
        v-else
        class="pa-hint"
      >
        {{ d.noRecords }}
      </p>
    </section>
  </div>
</template>
