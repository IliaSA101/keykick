<script setup lang="ts">
/**
 * Полоса номеров тура (ТЗ-6.10, Э3.39): ярлычки заданий над листом. Решено — зелёный низ и «✓», неверно — красный и «✗»,
 * текущий — рамка. Только показ: номера и пометки приходят снаружи. Стили — `styles/kit/task.css` (`.nums.lg`).
 */
import { computed } from 'vue';
import { ru } from '../../i18n/ru';

export type StripMark = '' | 'ok' | 'bad';

const props = defineProps<{ marks: readonly StripMark[]; /** Номер текущего задания с 1; 0 — нет. */ cur?: number }>();
const t = ru.paper.strip;
const label = (n: number, mark: StripMark, cur: boolean): string =>
  [t.task.replace('{n}', String(n)), mark === 'ok' ? t.ok : mark === 'bad' ? t.bad : '', cur ? t.cur : ''].filter((s) => s !== '').join(', ');
/** Длинный тест показывает шесть номеров вокруг текущего; обычные туры до пяти задач не режутся. */
const many = computed(() => props.marks.length > 5 && (props.cur ?? 0) > 0);
const from = computed(() => many.value ? Math.max(0, (props.cur ?? 0) - 4) : 0);
const items = computed(() => props.marks.map((mark, i) => ({ n: i + 1, mark })).slice(from.value, many.value ? from.value + 6 : props.marks.length));
const scrollTop = computed(() => Math.round(((from.value * 54 + 22) / (props.marks.length * 54)) * 100));
const scrollHeight = computed(() => Math.round((275 / (props.marks.length * 54)) * 100));
</script>

<template>
  <div
    class="nums lg"
    :class="{ many }"
    :style="many ? { '--scroll-top': `${scrollTop}%`, '--scroll-height': `${scrollHeight}%` } : {}"
    role="list"
    :aria-label="t.label"
  >
    <div class="nums-list">
      <span
        v-for="item in items"
        :key="item.n"
        role="listitem"
        :class="[item.n === cur ? 'cur' : item.mark]"
        :aria-label="label(item.n, item.mark, item.n === cur)"
        :aria-current="item.n === cur ? 'step' : undefined"
      >{{ item.n }}<i v-if="item.mark === 'ok' || item.mark === 'bad'">{{ item.mark === 'ok' ? '✓' : '✗' }}</i></span>
    </div>
  </div>
</template>

<style scoped>
.nums-list { display: flex; flex-direction: inherit; gap: inherit; }
/* Э3.42: окно из шести номеров и видимая полоса прокрутки; срез первого номера задаёт внутренний список. */
.nums.many { position: relative; flex: 1; min-height: 0; overflow: hidden; padding: 2px 14px 0 2px; }
.nums.many .nums-list { margin-top: -22px; }
.nums.many::before { content: ''; position: absolute; right: 0; top: 24px; bottom: 0; width: 12px; border-radius: 6px; background: #e6e3ef; }
.nums.many::after { content: ''; position: absolute; right: 0; top: var(--scroll-top); height: var(--scroll-height); width: 12px; border-radius: 6px; background: #9c98b0; }
</style>
