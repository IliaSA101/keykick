<script setup lang="ts">
/**
 * Карточка тренажёра перед новым видом (067 Т16, Э3.18; 078 М4): добровольная рекомендация перед Турами 5, 7, 13, 17.
 * «Тренажёр» ведёт в игру вида (при открытой Базе), «Сразу в тур N» (`skip`) сразу пускает в настоящий Тур N.
 * При `cur <= game.lesson` выводит спокойную памятку про ранний формат без требований слепой печати новых букв.
 */
import { computed } from 'vue';
import { fill } from '../../app/home/texts';
import KeyButton from '../../components/kit/KeyButton.vue';
import learnCfg from '../../content/learn.json';
import { trainerGame } from '../../engine/school/order';
import { ru } from '../../i18n/ru';

const props = defineProps<{ kind: string; n: number; cur?: number; canGoBase?: boolean }>();
defineEmits<{ start: []; skip: [] }>();
const t = ru.school.trainer;
const gameId = computed(() => trainerGame(props.kind));
const gameDef = computed(() => learnCfg.games.find((g) => g.id === gameId.value) ?? null);
const game = computed(() => ru.learn.games[(gameId.value ?? '') as keyof typeof ru.learn.games]?.name ?? '');
const early = computed(() => props.cur !== undefined && gameDef.value !== null && props.cur <= gameDef.value.lesson);
</script>

<template>
  <div class="card-trainer">
    <div class="zad">
      {{ t.title }} <small>{{ t.sub }}</small>
    </div>
    <div class="kind">
      {{ fill(t.hint, { kind: ru.school.kinds[kind] ?? '' }) }}
    </div>
    <p class="q">
      {{ fill(t.lead, { game }) }}
    </p>
    <p
      v-if="early"
      class="early"
    >
      {{ t.early }}
    </p>
    <p class="note">
      {{ fill(t.note, { n: String(n) }) }}
    </p>
    <div class="btns">
      <KeyButton
        v-if="canGoBase !== false"
        primary
        data-act="start"
        :sub="ru.kit.enter"
        @click="$emit('start')"
      >
        {{ t.title }}
      </KeyButton>
      <button
        type="button"
        class="skip"
        data-act="skip"
        @click="$emit('skip')"
      >
        {{ fill(t.skipDirect, { n: String(n) }) }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.zad { font-size: 13px; font-weight: 800; text-transform: uppercase; }
.zad small { margin-left: 8px; font-weight: 600; color: #6b6b76; text-transform: none; }
.kind { color: #6b6b76; font-size: 14px; }
.q { font-size: 18px; margin: 8px 0; }
.early { margin: 10px 0 0; padding: 10px 12px; border-radius: 8px; background: #eef4ff; border-left: 3px solid var(--paper-focus, #1d4ed8); color: var(--paper-text); font-size: 14px; line-height: 1.45; }
.note { margin: 12px 0 0; padding: 8px 12px; border-radius: 8px; background: #f1f1f5; color: #6b6b76; font-size: 14px; }
.btns { display: flex; align-items: center; justify-content: flex-end; gap: 12px; margin-top: 18px; }
/* «Сразу в тур N» — тихая ссылка справа от главной кнопки «Тренажёр» (Э3.18, 078 М4) */
.skip { border: 0; background: none; min-height: 44px; padding: 8px 10px; font: inherit; font-weight: 700; color: var(--paper-focus, #1d4ed8); text-decoration: underline; cursor: pointer; }
.skip:focus-visible { outline: 3px solid var(--paper-focus); outline-offset: 2px; }
</style>
