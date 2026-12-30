<script setup lang="ts">
/**
 * Адрес игры на Базе `/base/<игра>` (067 Т19, К-Д, Б-З4; полноэкранные игры на интерес — 067-Р16). Охрана (`gameGate`): открытая игра на интерес — её экран,
 * учебная — База с окном игры (`/base?play=`), всё остальное (закрыта, лимит дня, нет матча дня, неизвестная) — Базу. Все пять игр имеют свой экран.
 */
import { computed, inject, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { baseCtxOf, baseScreen, gameGate, type Gate } from '../../app/base/run';
import { learnedLessonNo } from '../../app/coach/run';
import { useHomeInput } from '../../app/home/useHomeInput';
import { breakCtx } from '../../app/learn/entry';
import { lessonsOf } from '../../app/match/run';
import { NEXT_TOOLS } from '../../app/release/tools';
import Free from '../free/Free.vue';
import Keeper from '../keeper/Keeper.vue';
import Keepy from '../keepy/Keepy.vue';
import Memo from '../memo/Memo.vue';
import Mini from '../mini/Mini.vue';

const route = useRoute();
const router = useRouter();
// игра — из адреса; на стенде кадров маршрут другой (`/dev/frame/…`), игру передаёт стенд свойством
const props = defineProps<{ game?: string }>();
const id = props.game ?? String(route.params.game ?? '');
const { session, pack, input, today } = useHomeInput();
// Штрафной до Кубка закрыт (067-Р18): стенд кадров может явно поставить «Кубок сыгран» (`fx.base.cup`, 067-Р185), в игре факт — из сохранения
const stand = inject<() => { cup?: boolean }>('kk-base-stand', () => ({}));

const gate = computed(() => {
  const p = pack.pack.value;
  const i = input.value;
  if (!p || !i) return null;
  const sections = session.player.value.kind === 'ok' ? session.player.value.env.sections : undefined;
  const directMini = NEXT_TOOLS && id === 'mini' && route.query.dev === '1';
  const lesson = Math.min(directMini ? Math.max(4, i.cur) : i.cur, 32);
  const learnedNo = learnedLessonNo(i.cur, i.stars);
  const keysLesson = directMini ? Math.max(4, learnedNo) : learnedNo;
  const keys = lessonsOf(p, 'yard', 32).find((l) => l.n === keysLesson)?.keys ?? '';
  const learn = breakCtx(sections, { lesson: i.cur, keys, entries: [], now: 0, day: today() });
  const result: Gate = directMini ? { kind: 'fun', id: 'mini' } : gameGate(id, baseScreen(sections, baseCtxOf(i, today(), stand().cup), learn), learn);
  return { gate: result, keys, lesson };
});
/** Охрана решает один раз, когда вход собран: не открытая игра — на Базу, учебная — на Базу с окном. Дальше решение не меняется: итог игры тратит попытку дня — игра «закрывается», но экран итога остаётся. */
const decided = shallowRef<{ gate: Gate; keys: string; lesson: number } | null>(null);
watch(gate, (g) => {
  if (g === null || decided.value !== null) return;
  decided.value = g;
  if (g.gate.kind !== 'fun') void router.replace(g.gate.kind === 'learn' ? { path: '/base', query: { play: g.gate.id } } : '/base');
}, { immediate: true });

</script>

<template>
  <Keepy
    v-if="decided?.gate.kind === 'fun' && decided.gate.id === 'keepy'"
    :keys="decided.keys"
  />
  <Memo
    v-else-if="decided?.gate.kind === 'fun' && decided.gate.id === 'memo'"
    :keys="decided.keys"
  />
  <Keeper
    v-else-if="decided?.gate.kind === 'fun' && decided.gate.id === 'keeper'"
    :keys="decided.keys"
    :lesson="decided.lesson"
  />
  <Free
    v-else-if="decided?.gate.kind === 'fun' && decided.gate.id === 'free'"
    :keys="decided.keys"
    :lesson="decided.lesson"
  />
  <Mini
    v-else-if="decided?.gate.kind === 'fun' && decided.gate.id === 'mini'"
    :keys="decided.keys"
    :lesson="decided.lesson"
  />
</template>
