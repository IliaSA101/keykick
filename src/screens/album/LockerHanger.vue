<script setup lang="ts">
/**
 * Форма на вешалке в открытом шкафчике (067 Т13; Э2К.11–21, 42; 049-Р32, Р41, Р44, Р48): над крючком — табличка «На тебе» с именем формы,
 * на плечиках — спина формы с именем и номером ребёнка (вид `hang`, рукава опущены), на нижней штанге шорты на вешалке с зажимами и гетры
 * парой через штангу. Блок вешалки — 160×440 на `cx − 80`, 216 (числа — `hangerGeo.ts`, макет e2k-kit.mjs); штанги, крючок и свет — `HangerRig`.
 * Заплаты стены закрывают старую вешалку и крюк фона, лампа и затемнение низа — как в макете (collection-e-locker.css). Бутсы — на полу шкафчика.
 */
import { computed, ref, useId, watch } from 'vue';
import { artUrl } from '../../art/assets';
import { BOOT_SILVER } from '../../app/album/locker';
import ShirtView from '../../components/club/ShirtView.vue';
import type { KitDeco } from '../../engine/club/paint';
import type { ClubKit } from '../../engine/club/section';
import { ru } from '../../i18n/ru';
import HangerRig from './HangerRig.vue';
import { BOOTS, HG, SHIRT, SHIRT_L, SHORTS, SOCKS } from './hangerGeo';

const props = defineProps<{ cx: number; ox: number; rodEnd: number; kit: ClubKit; deco: KitDeco; back: { name: string; number: number }; name: string; boots: string; silver?: boolean; staticMotion?: boolean }>();
const emit = defineEmits<{ view: [] }>();
const t = ru.album.locker;
const uid = `h15${useId()}`;
/** Перезапускаемый пружинный отклик при смене формы/цвета (Ц2.8, 240 мс): чередуем два keyframes без очереди и без перемонтирования. */
const popTick = ref(0);
watch(
  () => `${props.kit.body}|${props.kit.alt ?? ''}|${props.kit.sleeves}|${props.kit.trim}|${props.kit.pattern}|${props.deco.kant ? 1 : 0}|${props.deco.sheen ? 1 : 0}|${props.deco.stars ?? 0}`,
  () => {
    if (!props.staticMotion) popTick.value += 1;
  },
);
const popClass = computed(() => (props.staticMotion || popTick.value === 0 ? '' : popTick.value % 2 === 1 ? 'kit-pop-a' : 'kit-pop-b'));
/** Моушн М15 (~0,7 с): упругий качок вешалки и шелковистый блик обновлённой формы на манекене. */
const swingClass = computed(() => (props.staticMotion || popTick.value === 0 ? '' : popTick.value % 2 === 1 ? 'kit-swing-a' : 'kit-swing-b'));
const sheenClass = computed(() => (props.staticMotion || popTick.value === 0 ? '' : popTick.value % 2 === 1 ? 'kit-sheen-a' : 'kit-sheen-b'));
const scene = computed(() => artUrl('albumLockerIn'));
/** Заплата стены: кусок той же сцены (200 px ниже), края растушёваны; `dy` — на сколько выше взят кусок. */
const patch = (left: number, top: number, w: number, h: number, srcX: number, srcY: number, extra = ''): Record<string, string> => ({
  left: `${left}px`,
  top: `${top}px`,
  width: `${w}px`,
  height: `${h}px`,
  backgroundImage: `linear-gradient(#000d 0, #000b 55%, #0000), url(${scene.value})`,
  backgroundPosition: `0 -${top}px, ${-Math.round(srcX)}px ${-srcY}px`,
  ...(extra === '' ? {} : { maskImage: extra }),
});
const wall = computed(() => patch(props.cx - 78, 150, 156, 86, props.cx - 78 + props.ox, 250));
const roof = computed(() => patch(props.cx - 22, 104, 44, 36, props.cx - 22 + props.ox + 46, 104, 'linear-gradient(90deg,transparent,#000 14% 86%,transparent)'));
const part = (l: number, tp: number, w: number, h: number): Record<string, string> => ({ left: `${l}px`, top: `${tp}px`, width: `${w}px`, height: `${h}px` });
</script>

<template>
  <div class="hanger">
    <i
      class="wall"
      :style="wall"
    />
    <i
      class="wall"
      :style="roof"
    />
    <div
      class="lamp"
      :style="{ left: `${cx - 150}px` }"
    />
    <i
      class="dark"
      :style="{ left: `${cx - 70}px` }"
    />
    <div
      class="hg"
      :class="swingClass"
      :style="{ left: `${cx - 80}px` }"
    >
      <HangerRig :rod-end="rodEnd" />
      <span class="item w2 m15-hang-shirt">
        <span
          class="part"
          :class="popClass"
          :style="part(SHIRT_L, SHIRT.t, SHIRT.w, SHIRT.h)"
        >
          <ShirtView
            class="f-shirt"
            :kit="kit"
            :deco="deco"
            :back="back"
            :label="t.hangerAlt.replace('{name}', name)"
            part="hang"
            crop
          />
          <svg
            v-if="!staticMotion"
            class="m15-sheen-svg"
            viewBox="29 15 581 611"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <filter
                :id="`${uid}b2a`"
                color-interpolation-filters="sRGB"
              >
                <feColorMatrix
                  type="matrix"
                  values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 1 0 0"
                />
              </filter>
              <linearGradient
                :id="`${uid}kg`"
                x1="0"
                y1="0"
                x2="1"
                y2="0.45"
              >
                <stop
                  offset="34%"
                  stop-color="#ffffff"
                  stop-opacity="0"
                />
                <stop
                  offset="49%"
                  stop-color="#ffffff"
                  stop-opacity="0.46"
                />
                <stop
                  offset="52%"
                  stop-color="#fff8e4"
                  stop-opacity="0.62"
                />
                <stop
                  offset="66%"
                  stop-color="#ffffff"
                  stop-opacity="0"
                />
              </linearGradient>
              <mask
                :id="`${uid}km`"
                mask-type="alpha"
                maskUnits="userSpaceOnUse"
                x="29"
                y="15"
                width="581"
                height="611"
              >
                <image
                  :href="artUrl('albumKitHangShade')"
                  x="0"
                  y="0"
                  width="640"
                  height="640"
                  :filter="`url(#${uid}b2a)`"
                />
              </mask>
            </defs>
            <g :mask="`url(#${uid}km)`">
              <rect
                class="m15-sheen"
                :class="sheenClass"
                x="-581"
                y="15"
                width="1743"
                height="611"
                :fill="`url(#${uid}kg)`"
              />
            </g>
          </svg>
        </span>
      </span>
      <span class="item w2">
        <span
          class="part"
          :class="popClass"
          :style="part(SHORTS.l, SHORTS.t, SHORTS.w, SHORTS.h)"
        >
          <ShirtView
            class="f-shorts"
            :kit="kit"
            part="shortsHang"
            label=""
            crop
          />
        </span>
      </span>
      <span class="item w2">
        <span
          class="part"
          :class="popClass"
          :style="part(SOCKS.l, SOCKS.t, SOCKS.w, SOCKS.h)"
        >
          <ShirtView
            class="f-base"
            :kit="kit"
            part="socksBar"
            label=""
            crop
          />
        </span>
      </span>
      <i
        class="floor"
        :style="{ left: `${80 - BOOTS.w / 2 - 12}px`, top: `${296 + HG.bootsH - 4}px`, width: `${BOOTS.w + 24}px` }"
      />
      <span class="item w2">
        <img
          class="boots"
          :src="boots"
          alt=""
          :style="{ left: `${80 - BOOTS.w / 2}px`, top: '296px', width: `${BOOTS.w}px`, height: `${BOOTS.h}px`, ...(silver ? { filter: BOOT_SILVER } : {}) }"
        >
      </span>
      <button
        type="button"
        class="hg-hit"
        :aria-label="`${t.view}: ${name}`"
        @click="emit('view')"
      />
    </div>
    <div
      class="plate"
      :style="{ left: `${cx - 68}px` }"
    >
      <img
        :src="artUrl('albumPlate')"
        alt=""
      >
      <b>{{ t.worn }}</b>
      <i>{{ name }}</i>
    </div>
  </div>
</template>

<style scoped>
.hanger { position: absolute; inset: 0; z-index: 3; pointer-events: none; }
.wall { position: absolute; z-index: 2; background-repeat: no-repeat; background-size: 100% 170px, 1146px 640px; mask-image: linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent), linear-gradient(180deg, transparent, #000 18%, #000 93%, transparent); mask-composite: intersect; }
/* свет лампы сцены: тёплое пятно по центру футболки, слабое, чтобы не желтить синее (ТАБУ) */
.lamp { position: absolute; top: 96px; width: 300px; height: 460px; z-index: 4; background: radial-gradient(ellipse 130px 150px at 150px 200px, rgb(255 200 140 / 0.18), transparent 100%); }
/* затемнение низа шкафчика: слой по внутренности, края растушёваны со всех сторон */
.dark { position: absolute; top: 440px; width: 140px; height: 100px; z-index: 4; background: linear-gradient(transparent, rgb(0 0 0 / 0.14)); mask-image: linear-gradient(90deg, transparent, #000 14% 86%, transparent), linear-gradient(transparent, #000 45% 80%, transparent); mask-composite: intersect; }
.hg { position: absolute; top: 216px; width: 160px; height: 440px; z-index: 3; }
/* М.М15 (лист М R25): маятник качает только плечики и футболку вокруг верхней штанги (80px, 9.5px), штанги и бутсы стоят */
.hg :deep(.item.w1), .m15-hang-shirt { transform-origin: 80px 9.5px; }
.item { position: absolute; inset: 0; display: block; filter: drop-shadow(-2px 3px 1px rgb(40 14 6 / 0.5)) drop-shadow(-8px 12px 9px rgb(40 14 6 / 0.32)); }
.w2 { z-index: 2; }
.part { position: absolute; display: block; isolation: isolate; overflow: hidden; transform-origin: center; }
.m15-sheen-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; mix-blend-mode: screen; }
.m15-sheen { opacity: 0; }
/* холст формы — по рамке спрайта, свет — SVG-фильтр `HangerRig` (у футболки и шорт свой, у гетр общий) */
.part :deep(.shirt) { position: absolute; inset: 0; width: 100%; height: 100%; aspect-ratio: auto; filter: none; }
.part :deep(.f-shirt) { filter: url(#hgt-shirt); }
.part :deep(.f-shorts) { filter: url(#hgt-shorts); }
.part :deep(.f-base) { filter: url(#hgt-base); }
.plate { position: absolute; top: 134px; width: 136px; height: 40px; z-index: 4; display: grid; place-items: center; text-align: center; }
.plate::after { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 8px; background: linear-gradient(rgb(0 0 0 / 0.18), transparent); border-radius: 3px 3px 0 0; }
.plate img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: fill; }
.plate b, .plate i { position: relative; font-style: normal; line-height: 1.1; color: #3b2814; }
.plate b { font-size: 16px; line-height: 1; }
.plate i { font-size: 12px; font-weight: 700; }
.floor { position: absolute; height: 8px; background: radial-gradient(closest-side, rgb(30 10 4 / 0.6), #0000); z-index: 1; }
.boots { position: absolute; display: block; }
.hg-hit { position: absolute; left: 4px; top: 8px; width: 152px; height: 284px; z-index: 5; background: none; border: 0; padding: 0; border-radius: 12px; cursor: pointer; pointer-events: auto; }
.hg-hit:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
@media (prefers-reduced-motion: no-preference) {
  .part.kit-pop-a { animation: kit-pop-a 240ms var(--motion-ease-back, cubic-bezier(0.34, 1.56, 0.64, 1)) both; }
  .part.kit-pop-b { animation: kit-pop-b 240ms var(--motion-ease-back, cubic-bezier(0.34, 1.56, 0.64, 1)) both; }
  .hg.kit-swing-a :deep(.item.w1), .hg.kit-swing-a .m15-hang-shirt { animation: kit-swing-a 1000ms linear both; }
  .hg.kit-swing-b :deep(.item.w1), .hg.kit-swing-b .m15-hang-shirt { animation: kit-swing-b 1000ms linear both; }
  .m15-sheen.kit-sheen-a { animation: kit-sheen-a 840ms ease-in-out 20ms both; }
  .m15-sheen.kit-sheen-b { animation: kit-sheen-b 840ms ease-in-out 20ms both; }
}
@keyframes kit-pop-a {
  0% { transform: scale(calc(1 - 0.04 * var(--motion-k, 1))); }
  60% { transform: scale(calc(1 + 0.03 * var(--motion-k, 1))); }
  100% { transform: scale(1); }
}
@keyframes kit-pop-b {
  0% { transform: scale(calc(1 - 0.04 * var(--motion-k, 1))); }
  60% { transform: scale(calc(1 + 0.03 * var(--motion-k, 1))); }
  100% { transform: scale(1); }
}
@keyframes kit-swing-a {
  0% { transform: rotate(0deg); animation-timing-function: cubic-bezier(0.32, 0, 0.58, 1); }
  24% { transform: rotate(calc(-3.6deg * var(--motion-k, 1))); animation-timing-function: cubic-bezier(0.42, 0, 0.58, 1); }
  54% { transform: rotate(calc(1.9deg * var(--motion-k, 1))); animation-timing-function: cubic-bezier(0.42, 0, 0.58, 1); }
  80% { transform: rotate(calc(-0.6deg * var(--motion-k, 1))); animation-timing-function: cubic-bezier(0.42, 0, 0.58, 1); }
  100% { transform: rotate(0deg); }
}
@keyframes kit-swing-b {
  0% { transform: rotate(0deg); animation-timing-function: cubic-bezier(0.32, 0, 0.58, 1); }
  24% { transform: rotate(calc(-3.5deg * var(--motion-k, 1))); animation-timing-function: cubic-bezier(0.42, 0, 0.58, 1); }
  54% { transform: rotate(calc(1.85deg * var(--motion-k, 1))); animation-timing-function: cubic-bezier(0.42, 0, 0.58, 1); }
  80% { transform: rotate(calc(-0.55deg * var(--motion-k, 1))); animation-timing-function: cubic-bezier(0.42, 0, 0.58, 1); }
  100% { transform: rotate(0deg); }
}
@keyframes kit-sheen-a { 0% { opacity: 0; transform: translateX(-581px); } 20% { opacity: calc(0.85 * var(--motion-k, 1)); } 80% { opacity: calc(0.75 * var(--motion-k, 1)); } 100% { opacity: 0; transform: translateX(581px); } }
@keyframes kit-sheen-b { 0% { opacity: 0; transform: translateX(-580px); } 22% { opacity: calc(0.84 * var(--motion-k, 1)); } 78% { opacity: calc(0.74 * var(--motion-k, 1)); } 100% { opacity: 0; transform: translateX(580px); } }
@media (prefers-reduced-motion: reduce) {
  .part.kit-pop-a, .part.kit-pop-b, .hg.kit-swing-a :deep(.item.w1), .hg.kit-swing-a .m15-hang-shirt, .hg.kit-swing-b :deep(.item.w1), .hg.kit-swing-b .m15-hang-shirt, .m15-sheen.kit-sheen-a, .m15-sheen.kit-sheen-b { animation: none; }
}
</style>
