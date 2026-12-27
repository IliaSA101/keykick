<script setup lang="ts">
/**
 * Старт игры на интерес в боковой панели. Без рекорда — прежние полные правила (слот). С рекордом (067-Р284) —
 * одна строка цели, крупный рекорд и «Как играть»: кнопка раскрывает те же полные правила вместо компактного блока.
 * Корней несколько — дети встают прямо в колонку панели игры, раскладку (gap, ширину) задаёт она.
 */
import { ref, useId } from 'vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import type { FunRecord as FunRecordData } from '../../engine/base/section';
import { ru } from '../../i18n/ru';
import FunRecord from './FunRecord.vue';

defineProps<{
  title: string;
  goal: string;
  best: FunRecordData | null;
  text: string;
  today: string;
  hint?: string;
  /** Без строки «монет за игру нет» (Мини-футбол: на кадре Э4.21 её нет). */
  quiet?: boolean;
  /** Причина, по которой партию сейчас нельзя начать (например, в Мемори < 2 пар): вместо кнопки «Играть». */
  blocked?: string | null;
}>();
defineEmits<{ begin: [] }>();

const showRules = ref(false);
const rulesId = useId();
</script>

<template>
  <h2>{{ title }}</h2>
  <template v-if="best === null">
    <slot />
    <slot name="note" />
  </template>
  <template v-else>
    <p
      v-if="!showRules"
      class="goal"
    >
      {{ goal }}
    </p>
    <button
      type="button"
      class="kb-chip rules"
      :aria-expanded="showRules"
      :aria-controls="rulesId"
      @click="showRules = !showRules"
    >
      {{ ru.base.fun.howTo }}
    </button>
    <slot name="note" />
    <div
      v-if="showRules"
      :id="rulesId"
      class="full"
    >
      <slot />
    </div>
  </template>
  <FunRecord
    v-if="best === null || !showRules"
    :best="best"
    :text="text"
    :today="today"
  />
  <small v-if="!quiet && (best === null || showRules)">{{ hint }} {{ ru.base.fun.noCoins }}</small>
  <p
    v-if="blocked"
    class="blocked"
  >
    {{ blocked }}
  </p>
  <div
    v-else
    class="btns"
  >
    <KeyButton
      primary
      md
      :sub="ru.kit.enter"
      @click="$emit('begin')"
    >
      {{ ru.learn.start.play }}
    </KeyButton>
  </div>
</template>

<style scoped>
h2 { margin: 0; font-size: 20px; font-weight: 800; }
.goal { margin: 0; font-size: 15px; line-height: 1.35; }
.rules { align-self: flex-start; margin: 10px 0 2px; }
.full { display: flex; flex-direction: column; gap: 8px; }
small { font-size: 11px; color: var(--text-muted); }
.blocked { margin: 6px 0 0; font-size: 13px; line-height: 1.35; color: var(--text-muted); }
.btns { align-self: stretch; display: flex; flex-direction: column; align-items: center; gap: 10px; margin-top: 6px; }
.btns > :first-child { align-self: stretch; }
</style>
