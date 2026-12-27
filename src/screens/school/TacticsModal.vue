<script setup lang="ts">
/**
 * Модальное окно всех 4 тактик мини-футбола в «Школе» — прямая адаптация красочного макета Э4.50 (Момент 2, 075-Р2):
 * широкая панель из 4 карточек в ряд со схемами газона ступени ребёнка, фишками в цветах формы клуба игрока,
 * стрелками пасов/забеганий, плашками с замочком «Школа · тур 4 / 8 / 12 / 16» поверх закрытых схем
 * и кнопкой прямого перехода в Мини-футбол (`#/base/mini`), когда База открыта.
 */
import { computed } from 'vue';
import { fill } from '../../app/home/texts';
import { useHomeInput } from '../../app/home/useHomeInput';
import { tacticModalView } from '../../app/school/journal';
import KeyButton from '../../components/kit/KeyButton.vue';
import TacticScheme from '../../components/mini/TacticScheme.vue';
import KitModal from '../../components/panel/KitModal.vue';
import { ru } from '../../i18n/ru';

const props = withDefaults(defineProps<{ open: readonly string[]; canGoBase?: boolean | undefined }>(), { canGoBase: false });
const emit = defineEmits<{ close: []; goBase: [] }>();
const t = ru.school.tactics;
const miniTactic = ru.base.mini.tactic;
const items = miniTactic.items as Record<string, { name: string; what: string; play: string; say: string }>;

const { player, input } = useHomeInput();
const view = computed(() => tacticModalView(props.open, player.value?.env.sections, input.value));
</script>

<template>
  <KitModal
    :title="t.modalTitle"
    :lead="t.modalLead"
    :width="960"
    :top="84"
    left
    @close="emit('close')"
  >
    <template #head>
      <KeyButton
        quiet
        :sub="ru.kit.esc"
        @click="emit('close')"
      >
        {{ ru.kit.close }}
      </KeyButton>
    </template>

    <div class="tac-grid">
      <article
        v-for="c in view.cards"
        :key="c.id"
        class="tac-card"
        :class="{ on: c.open, shut: !c.open }"
      >
        <span class="tac-pic">
          <TacticScheme
            :id="c.id"
            :built="view.built"
            :gold="view.gold"
            :ours="view.ours"
            :trim="view.trim"
            :rival="view.rival"
          />
          <span
            v-if="!c.open"
            class="tac-lock"
          >
            <svg
              width="14"
              height="16"
              viewBox="0 0 14 16"
              aria-hidden="true"
            ><rect
              x="1.5"
              y="7"
              width="11"
              height="8"
              rx="1.5"
              fill="#fff"
            /><path
              d="M4 7V5a3 3 0 0 1 6 0v2"
              fill="none"
              stroke="#fff"
              stroke-width="2"
            /></svg>{{ fill(miniTactic.tour, { n: String(c.tour) }) }}
          </span>
        </span>
        <div class="tac-head">
          <b class="tac-name">{{ items[c.id]?.name ?? c.id }}</b>
          <span
            v-if="c.open"
            class="tac-open"
          >{{ fill(t.openStatus, { n: String(c.tour) }) }}</span>
        </div>
        <span class="tac-what">{{ items[c.id]?.what ?? '' }}</span>
        <span class="tac-play">{{ items[c.id]?.play ?? '' }}</span>
      </article>
    </div>

    <div
      v-if="canGoBase"
      class="tac-foot"
    >
      <KeyButton
        primary
        @click="emit('goBase')"
      >
        {{ t.tryBase }}
      </KeyButton>
    </div>
  </KitModal>
</template>

<style scoped>
/* адаптация Э4.50 (yellow/gold never touches blue items): 4 карточки в ряд на тёмно-индиговой панели с белыми и мятными акцентами */
.tac-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 2px; }
.tac-card { display: flex; flex-direction: column; align-items: stretch; gap: 5px; padding: 8px 8px 10px; border-radius: 14px; background: rgb(255 255 255 / 0.07); box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.18); }
.tac-card.on { background: rgb(255 255 255 / 0.11); box-shadow: inset 0 0 0 1.5px rgb(143 227 168 / 0.55); }
.tac-pic { position: relative; display: block; aspect-ratio: 3 / 2; overflow: hidden; border-radius: 9px; background: #1f2242; }
.shut .tac-pic :deep(.scheme) { opacity: 0.35; filter: grayscale(1); }
.shut .tac-name, .shut .tac-what, .shut .tac-play { opacity: 0.62; }
.tac-lock { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: inline-flex; align-items: center; gap: 6px; padding: 4px 11px; border-radius: 14px; background: rgb(20 24 48 / 0.88); box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.62); font-size: 13px; font-weight: 700; color: #fff; white-space: nowrap; }
.tac-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 8px; margin-top: 2px; }
.tac-name { font-size: 17px; line-height: 1.2; color: #fff; }
.tac-open { font-size: 11.5px; font-weight: 700; color: #8fe3a8; white-space: nowrap; }
.tac-what { font-size: 13px; line-height: 1.25; color: var(--text-muted); }
.tac-play { font-size: 12.5px; line-height: 1.28; color: rgb(255 255 255 / 0.92); }
.tac-foot { display: flex; justify-content: flex-end; align-items: center; margin-top: 6px; }
</style>
