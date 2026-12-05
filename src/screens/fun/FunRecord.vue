<script setup lang="ts">
/**
 * Блок рекорда на старте игры на интерес. Без рекорда — прежняя тихая плашка; с рекордом (067-Р284) —
 * главный блок: число и единица уже собраны игрой, относительная дата repeat-start берётся из `best.day` через `startWhenText`.
 */
import { startWhenText } from '../../app/base/run';
import { fill } from '../../app/home/texts';
import type { FunRecord } from '../../engine/base/section';
import { ru } from '../../i18n/ru';

defineProps<{ best: FunRecord | null; text: string; day: { n: number; of: number }; today: string }>();
</script>

<template>
  <div
    class="rec"
    :class="{ best: best !== null }"
  >
    <span class="k">{{ ru.base.keepy.best }}</span>
    <b>{{ text }}</b>
    <small><template v-if="best !== null">{{ startWhenText(best.day, today) }} · </template>{{ fill(ru.base.keepy.today, day) }}</small>
  </div>
</template>

<style scoped>
.rec { display: flex; flex-direction: column; gap: 2px; padding: 8px 12px; border-radius: 10px; background: rgb(255 255 255 / 0.06); }
.rec b { font-size: 18px; line-height: 1.15; white-space: nowrap; }
.rec b::first-letter { text-transform: uppercase; } /* «рекорда ещё нет» (общий текст Базы) — с заглавной */
.rec.best { gap: 5px; margin-top: 12px; padding: 12px; background: rgb(255 255 255 / 0.1); box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.18); }
.rec.best b { font-size: 22px; white-space: normal; }
.k { font-size: 14px; color: var(--text-muted); margin-top: 8px; }
.rec.best .k { margin-top: 0; }
small { font-size: 11px; color: var(--text-muted); }
</style>
