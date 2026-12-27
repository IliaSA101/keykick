<script setup lang="ts">
/**
 * Учебные игры Базы (067 Т19, ТЗ-7.1, кадры Э4.01–07): все по порядку каталога, две колонки; слева ступень (медаль 1–3, пустое кольцо — не играна),
 * имя, описание и подпись по ступени; закрытые — пунктиром «откроется с урока N». Играет окно `LearnWindow` (067-Р4): строка только просит открыть.
 */
import { fill } from '../../app/home/texts';
import type { LearnRow } from '../../app/base/run';
import { gameName, mmss } from '../../app/learn/view';
import { artUrl, type ArtKey } from '../../art/assets';
import { ru } from '../../i18n/ru';
import KeyButton from '../../components/kit/KeyButton.vue';
import TierMedal from '../../components/learn/TierMedal.vue';

defineProps<{ rows: LearnRow[]; primary?: string | null }>();
defineEmits<{ play: [id: string] }>();

const t = ru.base;
/** Квадратные 3D-миниатюры 8 учебных игр (`art/learn/icon-*.webp`, Момент 18). */
const ICONS: Record<string, ArtKey> = {
  arrows: 'learnIconPassArrows',
  mouse: 'learnIconPassMouse',
  tab: 'learnIconTabDefenders',
  keyboard: 'learnIconKeyboardBuild',
  squad: 'learnIconSquadPick',
  board: 'learnIconScoreboard',
  roster: 'learnIconMatchSheet',
  pairs: 'learnIconPairs',
};
/** Первые четыре игры — подписи навыков перерыва (`ru.learn.brk.skill`, общий текст), остальные — «к «Школе»…». */
const subs: Record<string, string> = { ...ru.learn.brk.skill, ...t.learnSub };
const tier = (step: number): 1 | 2 | 3 => (step >= 3 ? 3 : step === 2 ? 2 : 1);
/** Вторая строка по ступени; «на золоте» называет лучшее время игры. */
const line = (r: LearnRow): string => fill(t.learnLine[r.line], { time: mmss(r.best ?? 0), n: r.lesson });
</script>

<template>
  <div class="learn">
    <h2>{{ t.learnHead }}</h2>
    <div class="lcs">
      <div
        v-for="r in rows"
        :key="r.id"
        class="lc"
        :class="{ ghost: !r.open, selected: primary === r.id }"
        :data-learn="r.id"
      >
        <img
          v-if="ICONS[r.id]"
          class="ic"
          :src="artUrl(ICONS[r.id]!)"
          alt=""
          aria-hidden="true"
        >
        <TierMedal
          :tier="r.open && r.step > 0 ? tier(r.step) : 0"
          :size="22"
        />
        <div class="lt2">
          <b>{{ gameName(r.id) }}</b>
          <template v-if="r.open">
            <span :class="{ sch: r.toSchool }">{{ subs[r.id] }}</span>
            <span class="nx">{{ line(r) }}</span>
          </template>
          <span v-else>{{ line(r) }}</span>
        </div>
        <KeyButton
          v-if="r.open"
          :primary="primary === r.id"
          :quiet="primary !== r.id"
          md
          :sub="primary === r.id ? ru.kit.enter : ''"
          :data-base-nav="`learn:${r.id}`"
          @click="$emit('play', r.id)"
        >
          {{ ru.learn.start.play }}
        </KeyButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.learn { flex: 1; min-width: 0; }
h2 { margin: 0 0 4px; font-size: 16px; line-height: 1.2; text-shadow: 0 1px 5px rgb(8 8 24 / 0.85); }
.lcs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 10px; }
.lc { display: flex; align-items: center; gap: 6px; box-sizing: border-box; min-width: 0; min-height: 50px; padding: 3px 8px; border-radius: 12px; background: rgb(21 20 58 / 0.85); box-shadow: inset 0 0 0 1.5px var(--border); }
.lc.selected { box-shadow: inset 0 0 0 2px #6ce39a, 0 0 0 2px rgb(255 255 255 / 0.85), 0 6px 16px rgb(0 0 0 / 0.35); }
.lc :deep(.key-btn.primary.md) { min-width: 0; padding: 4px 12px; font-size: 14px; line-height: 1.05; }
.lc.ghost { border: 1.5px dashed var(--border); box-shadow: none; background: rgb(21 20 58 / 0.55); color: var(--text-muted); }
.ic { width: 38px; height: 38px; flex: none; border-radius: 8px; object-fit: cover; }
.lc.ghost .ic { filter: grayscale(1); opacity: 0.42; }
.lt2 { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.14; }
.lt2 > b, .lt2 > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lt2 b { font-size: 14px; }
.lt2 span { font-size: 11px; color: var(--text-muted); }
.lt2 .nx { color: #e8f0ff; }
/* метка тренажёра «к «Школе»»: 11,5 px, жирно, зелёным (ТАБУ 11.11: на синем без жёлтого) */
.lt2 .sch { font-size: 11.5px; font-weight: 800; color: #8fe3a8; }
@media (max-width: 1100px) {
  .lcs { gap: 4px 8px; }
  .lc { gap: 5px; padding: 3px 6px; }
  .ic { width: 32px; height: 32px; }
  .lt2 .sch { font-size: 11px; }
}
</style>
