<script setup lang="ts">
/**
 * Картинка вещи для карточки Лавки (Э2К.01; квадраты 1:1 — 073 Т4): готовая вырезка из кадра вещи макета
 * (`public/art/shop`, строит `tools/shop-cut/shop_cut.py`), вещь стоит на своём месте во дворе.
 * При `square` берёт квадратный арт `520×520` для левого инспектора 1:1; бутсы — по центру с `object-fit: contain`.
 * В сетке 4×3 справа и окне покупки (`height`) остаются компактные `520×274`.
 */
import { computed } from 'vue';
import { bannerText } from '../../app/home/scene';
import { isShopDecorId } from '../../app/shop/input';
import { artUrl, type ArtKey } from '../../art/assets';
import { useDecorSprite } from '../../components/home/crowdTint';
import type { ClubKit } from '../../engine/club/section';

const props = defineProps<{
  id: string;
  height?: number;
  square?: boolean;
  tall?: boolean;
  off?: boolean;
  kit?: ClubKit | null | undefined;
  clubCity?: string | undefined;
  clubName?: string | undefined;
}>();

const ART: Record<string, ArtKey> = {
  'gate-sticker': 'shopGateSticker',
  'center-circle': 'shopCenterCircle',
  'seats-club': 'shopSeatsClub',
  'net-flags': 'shopNetFlags',
  graffiti: 'shopGraffiti',
  drum: 'shopDrum',
  banner: 'shopBanner',
  garland: 'shopGarland',
  'goal-anim': 'shopGoalAnim',
  'yard-whole': 'shopYardWhole',
  'boots-yard': 'shopBootsYard',
  'boots-box': 'shopBootsBox',
};

const ART_SQ: Record<string, ArtKey> = {
  'gate-sticker': 'shopGateStickerSq',
  'center-circle': 'shopCenterCircleSq',
  'seats-club': 'shopSeatsClubSq',
  'net-flags': 'shopNetFlagsSq',
  graffiti: 'shopGraffitiSq',
  drum: 'shopDrumSq',
  banner: 'shopBannerSq',
  garland: 'shopGarlandSq',
  'goal-anim': 'shopGoalAnimSq',
  'yard-whole': 'shopYardWholeSq',
  'boots-yard': 'shopBootsYard',
  'boots-box': 'shopBootsBox',
};

const boots = computed(() => props.id.startsWith('boots'));
const rawSrc = computed(() => {
  const key = (props.square ? ART_SQ : ART)[props.id];
  return key ? artUrl(key) : '';
});
const src = useDecorSprite(
  () => rawSrc.value,
  () => props.kit,
  () => isShopDecorId(props.id),
  () => (props.id === 'yard-whole' ? 'scene' : 'decor'),
);
const effectiveH = computed(() => props.height ?? (props.square ? 104 : 70));
const bannerLabel = computed(() => (props.id === 'banner' ? bannerText(props.clubCity, props.clubName) : ''));
const bannerSize = computed(() => Math.max(9, Math.min(Math.round(effectiveH.value * 0.16), Math.round((effectiveH.value * 3.1) / Math.max(10, bannerLabel.value.length)))));
</script>

<template>
  <div
    class="cut"
    :class="{ off, boots, tall, square }"
    :style="square ? undefined : { height: `${effectiveH}px` }"
    aria-hidden="true"
  >
    <img
      v-if="src"
      :class="boots ? 'shoe' : 'pic'"
      :style="boots && !square ? { height: `${effectiveH - 8}px` } : undefined"
      :src="src"
      alt=""
    >
    <span
      v-if="bannerLabel"
      class="banner-txt"
      :style="{ fontSize: `${bannerSize}px` }"
    >{{ bannerLabel }}</span>
  </div>
</template>

<style scoped>
/* числа — единицы макета Э2К (collection-e.css: .ce-cut) */
.cut { position: relative; border-radius: 8px; background-color: #11132e; overflow: hidden; }
.cut.square { width: 100%; height: 100%; border-radius: 0; }
.cut.tall { margin: 3px 0; }
.cut.off { filter: grayscale(0.6) brightness(0.8); }
.cut.boots { display: grid; place-items: center; background: radial-gradient(ellipse at 50% 45%, #23265d, #11122c 75%); }
.pic { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center; }
.shoe { display: block; width: auto; }
.cut.square .shoe { width: 84%; height: 84%; object-fit: contain; }
.banner-txt { position: absolute; left: 9%; right: 4%; top: 27%; height: 39%; display: flex; align-items: center; justify-content: center; color: #e4e4da; font-weight: 800; line-height: 1; white-space: nowrap; overflow: hidden; text-shadow: 0 1px 2px rgb(0 0 0 / 0.5); transform: rotate(1.1deg); pointer-events: none; }
/* В квадрате banner-sq (sq_box y=0..440 против 0..232 у 520×274) полотно растяжки лежит в верхней трети. */
.cut.square .banner-txt { top: 14.2%; height: 20.6%; }
</style>
