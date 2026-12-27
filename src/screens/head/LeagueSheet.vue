<script setup lang="ts">
/**
 * Окно «Лист лиги» поверх любого экрана меню (068-Р17, Э2.29, Э2.30/.37; 071-Р2: Дом, Путь, Карта, Кубок — одно окно): четыре строки
 * с полосой — звёзды, альбом, эмблема двора, права на компьютер; до урока 17 «N / M», с него «ещё K». Ничего не считает: строки
 * даёт `engine/map/sheet.ts`, числа — `app/head/windows.sheetOf`. Esc и «Закрыть» — закрыть (экран под окном остаётся тем же).
 */
import { computed, inject } from 'vue';
import { useHead } from '../../app/head/useHead';
import { seasonOf, sheetOf } from '../../app/head/windows';
import { fill } from '../../app/home/texts';
import { useHomeInput } from '../../app/home/useHomeInput';
import KeyButton from '../../components/kit/KeyButton.vue';
import StarText from '../../components/kit/StarText.vue';
import KitModal from '../../components/panel/KitModal.vue';
import { formatDuration } from '../../engine/day/activity';
import type { HomeInput } from '../../engine/home';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';

defineEmits<{ close: [] }>();
const t = ru.map.sheet;
const st = t.season;
const stand = inject<(() => { over?: Partial<HomeInput> } | null) | null>('kk-home-stand', null)?.() ?? null;
const { input, data, today } = useHomeInput(stand?.over);
const head = useHead(input);
const sheet = computed(() => (input.value && head.value ? sheetOf(data, input.value.cur, head.value.view.stars) : null));
const season = computed(() => (input.value ? seasonOf(data, today()) : null));
/** Единица строки: у звёзд — значок ★, у остальных — слово по числу. */
const unitOf = (key: string, n: number): string => (key === 'stars' ? t.star : plural(n, key === 'album' ? t.cards : key === 'emblem' ? t.parts : t.skills));
const rows = computed(() =>
  (sheet.value?.rows ?? []).map((r) => {
    const n = sheet.value?.left ? r.left : r.have;
    return { key: r.key, label: r.key === 'rights' ? ru.learn.brk.rights.title : t[r.key], pct: Math.round(r.pct), n, total: r.total, unit: unitOf(r.key, sheet.value?.left ? r.left : r.total) };
  }),
);
const lead = computed(() => (sheet.value ? fill(sheet.value.left ? t.leadLeft : t.leadDone, { n: sheet.value.cur }) : ''));
const seasonCards = computed(() => {
  const s = season.value;
  if (!s) return [];
  const units = { min: ru.parent.time.min, hour: st.hour };
  const speedText = s.bestSpeed > 0 ? fill(ru.club.speedValue, { n: s.bestSpeed, unit: plural(s.bestSpeed, ru.home.signs) }) : '';
  const accText = s.accuracy !== null ? `${s.accuracy}\u00a0%` : '';
  const speedAcc = speedText && accText ? `${speedText} · ${accText}` : speedText || accText || ru.club.hardNone;
  const timeText = `${formatDuration(s.todayMs, units)} / ${formatDuration(s.totalMs, units)}`;
  return [
    { key: 'matches', label: st.matches, value: String(s.matches) },
    { key: 'days', label: ru.parent.facts.days, value: String(s.days) },
    { key: 'goals', label: st.goals, value: String(s.goals) },
    { key: 'tasks', label: ru.club.tasks, value: String(s.tasks) },
    { key: 'speedAcc', label: st.speedAcc, value: speedAcc },
    { key: 'time', label: st.time, value: timeText },
  ];
});
</script>

<template>
  <KitModal
    v-if="sheet"
    :title="ru.map.leagueSheet"
    :lead="lead"
    :width="560"
    :top="52"
    left
    @close="$emit('close')"
  >
    <template #head>
      <KeyButton
        quiet
        :sub="ru.kit.esc"
        @click="$emit('close')"
      >
        {{ ru.kit.close }}
      </KeyButton>
    </template>
    <div class="rows">
      <div
        v-for="r in rows"
        :key="r.key"
        class="kb-row"
      >
        <span>{{ r.label }}</span>
        <span v-if="sheet.left">{{ t.left }} <em>{{ r.n }}</em> <StarText :text="r.unit" /></span>
        <span v-else><em>{{ r.n }}</em> / {{ r.total }} <StarText :text="r.unit" /></span>
        <i><b :style="{ width: `${r.pct}%` }" /></i>
      </div>
    </div>
    <section
      v-if="seasonCards.length"
      class="season"
    >
      <h3>{{ st.title }}</h3>
      <div class="sgrid">
        <div
          v-for="c in seasonCards"
          :key="c.key"
          class="scard"
        >
          <span>{{ c.label }}</span>
          <b>{{ c.value }}</b>
        </div>
      </div>
    </section>
  </KitModal>
</template>

<style scoped>
.rows {
  display: flex;
  flex-direction: column;
  gap: 7px;
  width: 100%;
}
.season {
  width: 100%;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}
.season h3 {
  margin: 0 0 6px;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.sgrid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.scard {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 6px 9px;
  border-radius: 9px;
  background: #1a1c45;
  border: 1px solid #2b2f72;
  min-width: 0;
}
.scard span {
  font-size: 11.5px;
  color: var(--text-muted);
}
.scard b {
  font-size: 14px;
  font-weight: 800;
  color: #fff;
}
</style>
