<script setup lang="ts">
/**
 * Витрина Лавки (Э2К.01; интерактивный выбор 11 карточек — 073 Т4): сетка вещей 4×3, у каждой одно из состояний —
 * «Купить ●» (хватает), «ещё N» (копим), «с урока N» (рано), «куплено · на Доме». Мечта помечена.
 * Клик по карточке выбирает её в инспекторе слева (`.sc-tile.is-selected`, белая рамка по 049-Р31);
 * клик по кнопке «Купить N ●» (`@click.stop`) сразу открывает подтверждение в 1 шаг.
 */
import { fill } from '../../app/home/texts';
import type { ShopItem } from '../../app/shop/input';
import CoinIcon from '../../components/kit/CoinIcon.vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import KitTag from '../../components/kit/KitTag.vue';
import type { ClubKit } from '../../engine/club/section';
import { ru } from '../../i18n/ru';
import ShopThumb from './ShopThumb.vue';

defineProps<{
  items: ShopItem[];
  dream: string | null;
  selectedIndex: number;
  locked: boolean;
  focus?: string | undefined;
  height: number;
  justBought?: string | null | undefined;
  staticMotion?: boolean | undefined;
  kit?: ClubKit | null | undefined;
  clubCity?: string | undefined;
  clubName?: string | undefined;
}>();
const emit = defineEmits<{
  buy: [id: string];
  select: [index: number];
}>();
const t = ru.shop;
</script>

<template>
  <div class="g4">
    <div
      v-for="(c, idx) in items"
      :key="c.id"
      class="item sc-tile"
      :class="[c.state, { 'is-selected': idx === selectedIndex, focus: c.id === focus, 'just-bought': !staticMotion && c.id === justBought }]"
      @click="emit('select', idx)"
    >
      <i
        v-if="c.id === dream"
        class="dream"
      >{{ t.dreamBadge }}</i>
      <ShopThumb
        :id="c.id"
        :height="height"
        :off="c.state === 'later'"
        :kit="kit"
        :club-city="clubCity"
        :club-name="clubName"
      />
      <b>{{ c.name }}</b>
      <span class="where">{{ t.where[c.id] }}</span>
      <div class="foot">
        <KitTag
          v-if="c.state === 'bought'"
          kind="ok"
        >
          {{ c.waiting ? fill(t.boughtLater, { n: c.from }) : t.bought }}
        </KitTag>
        <KeyButton
          v-else-if="c.state === 'can'"
          md
          :state="locked ? 'off' : undefined"
          @click.stop="emit('buy', c.id)"
        >
          <span class="buy">{{ t.buy }} {{ c.price }}&nbsp;<CoinIcon :size="14" /></span>
        </KeyButton>
        <template v-else-if="c.state === 'save'">
          <span class="price">{{ c.price }}&nbsp;<CoinIcon :size="14" /></span><span class="left">{{ fill(t.left, { n: c.left }) }}</span>
        </template>
        <template v-else>
          <span class="price off">{{ c.price }}&nbsp;<CoinIcon :size="14" /></span><span class="left">{{ fill(t.from, { n: c.from }) }}</span>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* числа — единицы макета Э2К (collection-e.css) */
.g4 { display: grid; grid-template-columns: repeat(4, 1fr); grid-template-rows: repeat(3, 1fr); gap: 8px; height: 100%; }
.item { position: relative; display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 6px 8px 7px; border-radius: 12px; background: #1a1c45; border: 1.5px solid #2b2f72; font-size: 12px; }
.item b { flex: none; font-size: 13px; line-height: 1.15; white-space: nowrap; letter-spacing: -0.02em; }
.item.bought { border-color: #5fae7d; }
.item.later { opacity: 0.72; }
.item.later.is-selected { opacity: 1; }
.item.focus { outline: 3px solid #fff; outline-offset: 1px; }
.dream { position: absolute; left: 8px; top: 8px; z-index: 2; padding: 1px 7px; border-radius: 9px; background: #9fe3b8; color: #0d2a1a; font-style: normal; font-size: 11px; font-weight: 900; }
.where { font-size: 12px; line-height: 1.15; color: var(--text-muted); }
.foot { margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.foot :deep(.key-btn) { white-space: nowrap; flex-wrap: nowrap; padding-inline: 10px; }
/* «Купить N ●»: у `.key-btn` колонка (строка и подпись), поэтому цена и монета — одной строкой без переноса (074 Т3, Момент 13) */
.buy { display: inline-flex; align-items: center; flex-wrap: nowrap; white-space: nowrap; }
.price { font-size: 13px; font-weight: 800; }
.price.off { opacity: 0.6; }
.left { font-size: 11px; font-weight: 800; color: #c9c6ec; }
/* Ц2.8: подпрыг купленной карточки (300 мс) + мягкое появление ярлыка после гашения цены. */
@media (prefers-reduced-motion: no-preference) {
  .item.just-bought { animation: shop-buy 300ms var(--motion-ease-back, cubic-bezier(0.34, 1.56, 0.64, 1)) both; }
  .item.just-bought .foot { animation: shop-tag-in var(--motion-fast, 160ms) var(--motion-ease-out, cubic-bezier(0.2, 0.8, 0.2, 1)) both; }
}
@keyframes shop-buy {
  0% { transform: scale(1); }
  50% { transform: scale(calc(1 + 0.06 * var(--motion-k, 1))); }
  100% { transform: scale(1); }
}
@keyframes shop-tag-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .item.just-bought, .item.just-bought .foot { animation: none; }
}
</style>
