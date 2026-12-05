<script setup lang="ts">
/**
 * Окно «Лист лиги» поверх любого экрана меню (068-Р17, Э2.29, Э2.30/.37; 071-Р2: Дом, Путь, Карта, Кубок — одно окно): четыре строки
 * с полосой — звёзды, альбом, эмблема двора, права на компьютер; до урока 17 «N / M», с него «ещё K». Ничего не считает: строки
 * даёт `engine/map/sheet.ts`, числа — `app/head/windows.sheetOf`. Esc и «Закрыть» — закрыть (экран под окном остаётся тем же).
 */
import { computed, inject } from 'vue';
import { useHead } from '../../app/head/useHead';
import { sheetOf } from '../../app/head/windows';
import { fill } from '../../app/home/texts';
import { useHomeInput } from '../../app/home/useHomeInput';
import KeyButton from '../../components/kit/KeyButton.vue';
import KitModal from '../../components/panel/KitModal.vue';
import type { HomeInput } from '../../engine/home';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';

defineEmits<{ close: [] }>();
const t = ru.map.sheet;
const stand = inject<(() => { over?: Partial<HomeInput> } | null) | null>('kk-home-stand', null)?.() ?? null;
const { input, data } = useHomeInput(stand?.over);
const head = useHead(input);
const sheet = computed(() => (input.value && head.value ? sheetOf(data, input.value.cur, head.value.view.stars) : null));
/** Единица строки: у звёзд — значок ★, у остальных — слово по числу. */
const unitOf = (key: string, n: number): string => (key === 'stars' ? t.star : plural(n, key === 'album' ? t.cards : key === 'emblem' ? t.parts : t.skills));
const rows = computed(() =>
  (sheet.value?.rows ?? []).map((r) => {
    const n = sheet.value?.left ? r.left : r.have;
    return { key: r.key, label: r.key === 'rights' ? ru.learn.brk.rights.title : t[r.key], pct: Math.round(r.pct), n, total: r.total, unit: unitOf(r.key, sheet.value?.left ? r.left : r.total) };
  }),
);
const lead = computed(() => (sheet.value ? fill(sheet.value.left ? t.leadLeft : t.leadDone, { n: sheet.value.cur }) : ''));
</script>

<template>
  <KitModal
    v-if="sheet"
    :title="ru.map.leagueSheet"
    :lead="lead"
    :width="440"
    :top="120"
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
        <span v-if="sheet.left">{{ t.left }} <em>{{ r.n }}</em> {{ r.unit }}</span>
        <span v-else><em>{{ r.n }}</em> / {{ r.total }} {{ r.unit }}</span>
        <i><b :style="{ width: `${r.pct}%` }" /></i>
      </div>
    </div>
  </KitModal>
</template>

<style scoped>
.rows {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}
</style>
