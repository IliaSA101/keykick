<script setup lang="ts">
/**
 * Картинка двора Дома (065 Т7): слои печи (основа → под людьми → заготовка → люди → поверх), табло на борту, табличка полного двора,
 * затенение краёв, Моушн М4 — рост основы. Ничего не считает: слои даёт `sceneOf`, строки — `app/home/texts.ts`.
 */
import { computed, ref, watch } from 'vue';
import yard from '../../content/home-yard.json';
import { bannerText, homeSpriteKind, photoTransformOf, type Piece, type Scene } from '../../app/home/scene';
import { tabloLine } from '../../app/home/texts';
import { crowdHue, kitTint, tintKey } from '../../engine/club/crowd';
import { decorOf, lookKey, needsRepaint } from '../../engine/club/decor';
import type { ClubKit } from '../../engine/club/section';
import type { HomeInput } from '../../engine/home';
import type { HomeView } from '../../engine/home/view';
import { ru } from '../../i18n/ru';
import { decorSprite, goldSilverSprite, teamSprite, tintedSprite } from './crowdTint';
import { K, pieceStyle, sceneLeftOf, stepHitsOf } from './geometry';
import { stageInsetOf } from '../shell/stageScale';
import SceneFill from './SceneFill.vue';

const props = defineProps<{
  view: HomeView;
  input: HomeInput;
  scene: Scene;
  width: number;
  grow?: boolean;
  prevBase?: string;
  peek?: boolean;
  /** Форма клуба: трибуны, щит «Школы» и убранство. */
  kit: ClubKit | null;
  /** Надетая форма из Раздевалки (`wornLook.kit`): вратарь и полевые на газоне; не передана — как `kit`. */
  teamKit?: ClubKit | null;
  /** Город и название клуба игрока для живой надписи на растяжке (Момент 20). */
  clubCity?: string | undefined;
  clubName?: string | undefined;
  /** М13 «Стадион засиял!» (074 Т3): новые золотые ступени — волна-блик по золотым накладкам один раз за вход. */
  shine?: boolean;
  /** Чистый снимок для витрины, ТВ и фотоальбома Музея (075-Р6): скейл в контейнер + центровка обоих ворот по `x = 960` без призрака и виньетки. */
  photo?: boolean;
  /** Высота фото-рамки в базовых px (не задана — по пропорции `1120 : 644` от `width`). */
  photoHeight?: number | undefined;
  /** Полная панорама сцены `1920×1072` в фото-рамке вместо обрезки `PHOTO_CROP` (фотоальбом Музея, 076-Р4b). */
  photoFull?: boolean;
}>();
const emit = defineEmits<{ 'update:peek': [v: boolean]; grown: [] }>();
const t = ru.home;
const base = import.meta.env.BASE_URL;

/** Люди на трибуне — в цветах клуба (Р80): спрайт болельщика перекрашивается по оттенку формы; пока не готов — не показываем (иначе мелькнёт синий). */
const hue = computed(() => (props.kit ? crowdHue(props.kit) : null));
/** Вратарь и полевые на газоне (`team-[pk]`) — в надетой форме `teamKit` (06.12); контур (`team-o`) не красится. */
const activeTeamKit = computed(() => (props.teamKit === undefined ? props.kit : props.teamKit));
const teamTint = computed(() => kitTint(activeTeamKit.value, 'blue'));
const teamTag = computed(() => (teamTint.value ? tintKey(teamTint.value) : ''));
/** Убранство в цвет клуба (071 Т10): зелёное — в оттенок формы, золото — в серебро у синего семейства; формы нет — как нарисовано. */
const look = computed(() => decorOf(props.kit));
const lookTag = computed(() => lookKey(look.value));
/** Способ перекраски слоя: ключ готовой картинки и запуск; `null` — слой идёт как есть (золото у не-синих, баннер сектора, музей, основа, контур `team-o`). */
function recipe(file: string): { key: string; run: () => Promise<string> } | null {
  const src = `${base}${file}`;
  const kind = homeSpriteKind(file);
  if (kind === 'team' && teamTint.value !== null) {
    const tk = activeTeamKit.value;
    return { key: `b${teamTag.value}|${file}`, run: () => teamSprite(src, tk) };
  }
  if (kind === 'fan' && hue.value !== null) {
    const h = hue.value;
    return { key: `h${h}|${file}`, run: () => tintedSprite(src, h) };
  }
  if (kind === 'gold') {
    if (look.value.metal !== 'silver') return null;
    return { key: `gs|${file}`, run: () => goldSilverSprite(src) };
  }
  if (kind === 'decor' && needsRepaint(look.value)) {
    const l = look.value;
    return { key: `d${lookTag.value}|${file}`, run: () => decorSprite(src, l) };
  }
  return null;
}
const tinted = ref<Record<string, string>>({});
const allPieces = (): Piece[] => [...props.scene.under, ...props.scene.people, ...props.scene.over, ...props.scene.team];
watch(() => [allPieces(), hue.value, teamTag.value, lookTag.value] as const, ([pieces]) => {
  for (const f of new Set(pieces.map((p) => p.file))) {
    const r = recipe(f);
    if (r && tinted.value[r.key] === undefined) void r.run().then((url) => void (tinted.value = { ...tinted.value, [r.key]: url }));
  }
}, { immediate: true });
/** Слои с адресом: перекрашенному нужна готовая картинка (пока нет — слой пропущен), остальные идут как есть. */
const withSrc = (list: Piece[]): { p: Piece; src: string }[] => list.flatMap((p) => {
  const r = recipe(p.file);
  const src = r === null ? `${base}${p.file}` : tinted.value[r.key];
  return src === undefined ? [] : [{ p, src }];
});
const under = computed(() => withSrc(props.scene.under));
const crowd = computed(() => withSrc([...props.scene.people, ...props.scene.over, ...props.scene.team]));
/** Золотые накладки ступеней (`gold*`) под волну М13: блик идёт по маске самой накладки — не по всему двору. */
const goldShine = computed(() => (props.shine && !props.photo ? [...under.value, ...crowd.value].filter(({ p }) => p.key.startsWith('gold')) : []));
const maskOf = (src: string): Record<string, string> => ({ maskImage: `url("${src}")`, WebkitMaskImage: `url("${src}")` });

const sceneLeft = computed(() => sceneLeftOf(props.width));
/** Боковой отступ единой рабочей колонны 16:9: на широком окне сцена 1920×1072 обрезается до STAGE_WIDE_MAX, не сдвигая внутренние координаты. */
const inset = computed(() => stageInsetOf(props.width));
const sceneStyle = computed(() => {
  if (!props.photo) return { left: `${sceneLeft.value}px`, transform: `scale(${K})` };
  const box = photoTransformOf(props.width, props.photoHeight, Boolean(props.photoFull));
  return { left: `${box.left}px`, top: `${box.top}px`, transform: `scale(${box.k})` };
});
const tabloAt = yard.text.tablo;
const hits = computed(() => stepHitsOf(props.view.stadium.built));
const tabloShown = computed(() => props.view.stadium.tablo.kind !== 'none' || props.input.cur >= 33);
const tabloText = computed(() => tabloLine(props.view.stadium.tablo, props.input.cur));
const bannerPiece = computed(() => props.scene.over.find((p) => p.key === 'item-banner') ?? null);
const bannerLabel = computed(() => bannerText(props.clubCity, props.clubName));
const bannerStyle = computed(() => {
  const p = bannerPiece.value;
  if (!p) return {};
  const fs = Math.min(28, Math.max(16, Math.round(760 / Math.max(1, bannerLabel.value.length))));
  return { left: `${p.x + 20}px`, top: `${p.y + 12}px`, width: `${p.w - 62}px`, height: `${p.h - 38}px`, fontSize: `${fs}px` };
});

/** 8 искр М4 вокруг растущего стадиона (px сцены 1920×1072, шаг stagger 70 мс; у синего клуба — серебристые, ТАБУ). */
const SPARKS: readonly { x: number; y: number; i: number }[] = [
  { x: 760, y: 480, i: 0 },
  { x: 1160, y: 480, i: 1 },
  { x: 960, y: 420, i: 2 },
  { x: 740, y: 640, i: 3 },
  { x: 1180, y: 640, i: 4 },
  { x: 960, y: 700, i: 5 },
  { x: 680, y: 560, i: 6 },
  { x: 1240, y: 560, i: 7 },
];

/** Конец роста стадиона: ждём окончания единой анимации `cam-zoom`. */
function onCamEnd(e: AnimationEvent): void {
  if (!e.animationName || e.animationName.includes('cam-zoom')) emit('grown');
}
</script>

<template>
  <div
    class="cam"
    :class="{ photo }"
  >
    <SceneFill
      v-if="!photo"
      :active="inset > 0"
      :src="`${base}${scene.base}`"
    />
    <div
      class="stagebox"
      :class="{ 'scene-soft-edge': !photo && inset > 0 }"
      :style="photo ? undefined : { left: `${inset}px`, right: `${inset}px` }"
    >
      <div
        class="cam-zoom"
        :class="{ grow: Boolean(grow) && !photo }"
        @animationend.self="onCamEnd"
      >
        <div
          class="scene"
          :class="{ grow: Boolean(grow) && !photo, wide: !photo && inset > 0 }"
          :style="sceneStyle"
        >
          <img
            v-if="grow && !photo"
            class="layer"
            :src="`${prevBase ?? ''}`"
            alt=""
          >
          <img
            class="layer base"
            :class="{ reveal: Boolean(grow) && !photo }"
            :src="`${base}${scene.base}`"
            alt=""
          >
          <img
            v-for="{ p, src } in under"
            :key="p.key"
            class="piece"
            :src="src"
            :style="pieceStyle(p)"
            alt=""
          >
          <img
            v-if="!photo && scene.ghost"
            class="piece ghost"
            :class="{ hover: Boolean(peek) }"
            :src="`${base}${scene.ghost}`"
            style="left: 0; top: 0; width: 1920px; height: 1072px"
            alt=""
          >
          <img
            v-for="{ p, src } in crowd"
            :key="p.key"
            class="piece"
            :src="src"
            :style="pieceStyle(p)"
            alt=""
          >
          <span
            v-for="{ p, src } in goldShine"
            :key="`shine-${p.key}`"
            class="piece shine"
            aria-hidden="true"
            :style="{ ...pieceStyle(p), ...maskOf(src) }"
          />
          <template v-if="!photo && scene.ghost && hits.length">
            <div
              v-for="(hit, idx) in hits"
              :key="idx"
              class="hit"
              :style="{ left: `${hit[0]}px`, top: `${hit[1]}px`, width: `${hit[2] - hit[0]}px`, height: `${hit[3] - hit[1]}px` }"
              @mouseenter="emit('update:peek', true)"
              @mouseleave="emit('update:peek', false)"
            />
          </template>
          <div
            v-if="bannerPiece && bannerLabel"
            class="banner-txt"
            :style="bannerStyle"
          >
            {{ bannerLabel }}
          </div>
          <div
            v-if="tabloShown"
            class="tablo"
            :style="{ left: `${tabloAt[0]}px`, top: `${tabloAt[1]}px`, width: `${tabloAt[2]! - tabloAt[0]!}px`, height: `${tabloAt[3]! - tabloAt[1]!}px` }"
          >
            {{ tabloText }}
          </div>
          <template v-if="grow && !photo">
            <span
              v-for="sp in SPARKS"
              :key="sp.i"
              class="spark"
              :data-metal="look.metal"
              aria-hidden="true"
              :style="{ left: `${sp.x}px`, top: `${sp.y}px`, animationDelay: `calc(700ms + var(--motion-stagger, 70ms) * ${sp.i})` }"
            />
          </template>
          <div
            v-if="view.stars.n >= view.stars.of && view.stadium.built >= 5"
            class="plaque"
            :style="{ left: `${(yard.text.plaque[0]! + yard.text.plaque[2]!) / 2}px`, top: `${yard.text.plaque[1]! - 3}px` }"
          >
            {{ t.plaque }}
          </div>
        </div>
      </div>
    </div>
  </div>
  <div
    v-if="!photo"
    class="shade"
  />
</template>

<style scoped>
.cam {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.cam.photo { pointer-events: none; }
.cam.photo .stagebox { inset: 0; }
.stagebox {
  position: absolute;
  top: 0;
  bottom: 0;
  overflow: hidden;
}
.scene {
  position: absolute;
  top: 0;
  width: 1920px;
  height: 1072px;
  transform-origin: 0 0;
}
.layer,
.piece {
  position: absolute;
  left: 0;
  top: 0;
  width: 1920px;
  height: 1072px;
}
.piece {
  height: auto;
  overflow: hidden;
  object-fit: cover;
  object-position: 0 0;
}
.ghost {
  opacity: 0.18;
  filter: saturate(0) brightness(1.8) drop-shadow(0 0 3px rgb(244 194 74 / 0.9));
}
.ghost.hover {
  opacity: 0.5;
}
.hit {
  position: absolute;
}
.banner-txt {
  position: absolute;
  display: grid;
  place-items: center;
  color: #e4e4da;
  font: 800 28px/1 var(--font-ui, system-ui);
  white-space: nowrap;
  overflow: hidden;
  text-shadow: 0 1px 2px rgb(0 0 0 / 0.45);
  pointer-events: none;
}
/* табличка полного двора на борту трибуны: тёмно-зелёная с золотой кромкой, белый текст (зелёное с золотым — разрешено) */
.plaque {
  position: absolute;
  transform: translateX(-50%);
  padding: 3px 8px;
  border: 2px solid #d6a83c;
  border-radius: 4px;
  background: #1b6e2f;
  color: #fff;
  font: 700 12px/1.2 var(--font-ui, system-ui);
  white-space: nowrap;
  pointer-events: none;
}
.tablo {
  position: absolute;
  display: grid;
  place-items: center;
  background: repeating-linear-gradient(#10101a 0 2px, #161620 2px 3px);
  color: #ffc46e;
  font: 700 28px/1 'Liberation Sans Narrow', 'Arial Narrow', var(--font-ui, system-ui);
  text-shadow: 0 0 6px #78542899;
  pointer-events: none;
}
.shade {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(rgb(21 20 58 / 0.88), rgb(21 20 58 / 0.35) 14%, transparent 22%),
    linear-gradient(transparent 80%, rgb(21 20 58 / 0.55) 92%, rgb(21 20 58 / 0.8)),
    radial-gradient(ellipse at 50% 55%, transparent 50%, rgb(21 20 58 / 0.45));
}
/* М4 «рост стадиона» (061-В3): подъезд камеры к центру двора, раскрытие новой основы снизу вверх, 8 искр и возврат */
.cam-zoom {
  position: absolute;
  inset: 0;
  transform-origin: 50% 62%;
}
.cam-zoom.grow {
  animation: cam-zoom 2800ms var(--motion-ease-in-out, ease-in-out) both;
}
.reveal {
  animation: reveal calc(var(--motion-scene, 900ms) * 1.4) ease both;
}
.spark {
  position: absolute;
  width: 18px;
  height: 18px;
  margin: -9px 0 0 -9px;
  background: var(--accent);
  clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
  filter: drop-shadow(0 0 6px rgb(255 246 224 / 0.9));
  pointer-events: none;
  animation: spark-pop var(--motion-slow, 520ms) var(--motion-ease-out, cubic-bezier(0.2, 0.8, 0.2, 1)) both;
}
.spark[data-metal='silver'] {
  background: #f4f7ff;
  filter: drop-shadow(0 0 6px rgb(219 232 255 / 0.95));
}
/* М13 «Стадион засиял!» (074 Т3): диагональная солнечная волна по золотым накладкам (маска — сама накладка), ~1,8 с; --motion-k: 0 — не видна */
.shine { background: linear-gradient(115deg, transparent 40%, rgb(255 246 210 / 0.9) 50%, transparent 60%) 0 0 / 300% 100% no-repeat; -webkit-mask-size: 100% 100%; mask-size: 100% 100%; mix-blend-mode: screen; opacity: var(--motion-k, 1); pointer-events: none; animation: gold-wave 1800ms var(--motion-ease-in-out, ease-in-out) both; }
@keyframes gold-wave { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes reveal {
  from {
    clip-path: inset(100% 0 0 0);
  }
  to {
    clip-path: inset(0);
  }
}
@keyframes cam-zoom {
  0% {
    transform: scale(1);
  }
  22% {
    transform: scale(calc(1 + 0.25 * var(--motion-k, 1)));
  }
  78% {
    transform: scale(calc(1 + 0.25 * var(--motion-k, 1)));
  }
  100% {
    transform: scale(1);
  }
}
@keyframes spark-pop {
  0%,
  100% {
    opacity: 0;
    transform: scale(0.4);
  }
  50% {
    opacity: 1;
    transform: scale(calc(1 + 0.6 * var(--motion-k, 1)));
  }
}
@media (prefers-reduced-motion: reduce) {
  .cam-zoom {
    --motion-k: 0;
  }
  .reveal {
    animation: fade var(--motion-fast, 160ms) ease both;
  }
  .spark {
    display: none;
  }
  .shine { display: none; }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
}
</style>
