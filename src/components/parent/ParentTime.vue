<script setup lang="ts">
/**
 * «Время игры» (Э6.47–49, 071-Т65-Р6): сегодня и семь активных дней по четырём категориям и метки ритма.
 * Только то, что игра увидела сама (`day.history`): без истории — подпись «считается с этого обновления», а не выдуманные нули прошлого.
 */
import { computed } from 'vue';
import { ru } from '../../i18n/ru';
import type { TimeView } from './types';

const props = defineProps<{ view: TimeView; name: string; hasHistory: boolean }>();
const t = ru.parent.time;
const rows = computed(() => t.kinds.map((label, i) => ({
  label,
  today: props.view.rows[i]?.todayMin ?? 0,
  week: props.view.rows[i]?.weekMin ?? 0,
  todayLess: props.view.rows[i]?.todayLess === true,
  weekLess: props.view.rows[i]?.weekLess === true,
})));
/** Ненулевая активность короче 1 минуты отображается как `< 1 мин` вместо `0 мин` (Момент 11). */
const fmtMin = (min: number, less?: boolean): string => (less === true ? `< 1 ${t.min}` : `${min} ${t.min}`);
const fmtBar = (min: number, less?: boolean): string => (less === true ? '<1' : String(min));
const noMarks = computed(() => {
  const m = props.view.marks;
  return m.over60.length === 0 && m.late.length === 0 && m.accDrop.length === 0;
});
/** День `ГГГГ-ММ-ДД` → «03.11» и сокращённый день недели (по правилам языка браузера, слов здесь нет). */
const dd = (day: string): string => `${day.slice(8)}.${day.slice(5, 7)}`;
const weekday = (day: string): string => new Date(`${day}T12:00:00`).toLocaleDateString('ru', { weekday: 'short' }).replace('.', '');
const dayMarks = (day: string): string[] => {
  const m = props.view.marks;
  return [m.late.includes(day) ? t.late : '', m.accDrop.includes(day) ? t.accDrop : ''].filter((x) => x !== '');
};
const markDays = computed(() => [...new Set([...props.view.marks.late, ...props.view.marks.accDrop])].sort());
</script>

<template>
  <section
    id="pa-time"
    class="pa-blk"
  >
    <h2>{{ t.title }} {{ name }}</h2>
    <div class="pa-timerow">
      <table class="pa-tbl">
        <thead>
          <tr>
            <th />
            <td>{{ t.today }}</td>
            <td>{{ t.week }}</td>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(r, i) in rows"
            :key="r.label"
          >
            <th><i :class="`pa-sw k${i}`" />{{ r.label }}</th>
            <td>{{ fmtMin(r.today, r.todayLess) }}</td>
            <td>{{ fmtMin(r.week, r.weekLess) }}</td>
          </tr>
          <tr class="pa-all">
            <th>{{ t.total }}</th>
            <td>{{ fmtMin(view.totalTodayMin, view.totalTodayLess) }}</td>
            <td>{{ fmtMin(view.totalWeekMin, view.totalWeekLess) }}</td>
          </tr>
        </tbody>
      </table>
      <div
        class="pa-bars"
        :aria-label="t.barsLabel"
      >
        <div
          v-for="(d, i) in view.days"
          :key="d.day"
          class="pa-day"
          :class="{ today: i === view.days.length - 1 }"
        >
          <em>{{ fmtBar(d.minutes, d.less) }}</em>
          <span class="pa-col">
            <s
              v-for="k in [3, 2, 1, 0]"
              :key="k"
              :class="`k${k}`"
              :style="{ height: `${d.px[k] ?? 0}px` }"
            />
          </span>
          <b>{{ weekday(d.day) }}</b>
          <small>{{ dd(d.day) }}</small>
        </div>
      </div>
    </div>
    <p class="pa-marks">
      <b>{{ t.marks }}</b>
      <span
        v-if="noMarks"
        class="pa-none"
      >{{ t.noMarks }}</span>
      <template v-else>
        <span
          v-for="r in view.marks.over60"
          :key="`o${r.from}`"
        >{{ t.over60 }}: {{ dd(r.from) }}–{{ dd(r.to) }}</span>
        <span
          v-for="day in markDays"
          :key="`m${day}`"
        >{{ dd(day) }}: {{ dayMarks(day).join(', ') }}</span>
      </template>
    </p>
    <p class="pa-hint">
      {{ t.hint }}
    </p>
    <p
      v-if="!hasHistory"
      class="pa-hint"
    >
      {{ t.since }}
    </p>
  </section>
</template>
