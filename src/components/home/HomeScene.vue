<script setup lang="ts">
/**
 * Картинка двора Дома (065 Т7): слои печи (основа → под людьми → заготовка → люди → поверх), табло на борту, табличка полного двора,
 * затенение краёв, Моушн М4 — рост основы. Ничего не считает: слои даёт `sceneOf`, строки — `app/home/texts.ts`.
 */
import { computed, ref, watch } from 'vue';
import yard from '../../content/home-yard.json';
import { homeSpriteKind, type Piece, type Scene } from '../../app/home/scene';
import { tabloLine } from '../../app/home/texts';
import { crowdHue, kitTint, tintKey } from '../../engine/club/crowd';
import { decorOf, lookKey, needsRepaint } from '../../engine/club/decor';
import type { ClubKit } from '../../engine/club/section';
import type { HomeInput } from '../../engine/home';
import type { HomeView } from '../../engine/home/view';
import { ru } from '../../i18n/ru';
import { decorSprite, teamSprite, tintedSprite } from './crowdTint';
import { K, pieceStyle, sceneLeftOf, stepBoxOf } from './geometry';
import { stageInsetOf } from '../shell/stageScale';
import SceneFill from './SceneFill.vue';

const props = defineProps<{
  view: HomeView;
  input: HomeInput;
  scene: Scene;
  width: number;
  grow: boolean;
  prevBase: string;
  peek: boolean;
  /** Форма клуба: трибуны, щит «Школы» и убранство. */
  kit: ClubKit | null;
  /** Надетая форма из Раздевалки (`wornLook.kit`): вратарь и полевые на газоне; не передана — как `kit`. */
  teamKit?: ClubKit | null;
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
/** Способ перекраски слоя: ключ готовой картинки и запуск; `null` — слой идёт как есть (баннер сектора, музей, окна, основа, контур `team-o`). */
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

const sceneLeft = computed(() => sceneLeftOf(props.width));
/** Боковой отступ единой рабочей колонны 16:9: на широком окне сцена 1920×1072 обрезается до STAGE_WIDE_MAX, не сдвигая внутренние координаты. */
const inset = computed(() => stageInsetOf(props.width));
const tabloAt = yard.text.tablo;
const box = computed(() => stepBoxOf(props.view.stadium.built));
const tabloShown = computed(() => props.view.stadium.tablo.kind !== 'none' || props.input.cur >= 33);
const tabloText = computed(() => tabloLine(props.view.stadium.tablo, props.input.cur));
</script>

<template>
  <div class="cam">
    <SceneFill
      :active="inset > 0"
      :src="`${base}${scene.base}`"
    />
    <div
      class="stagebox"
      :class="{ 'scene-soft-edge': inset > 0 }"
      :style="{ left: `${inset}px`, right: `${inset}px` }"
    >
      <div
        class="scene"
        :class="{ grow, wide: inset > 0 }"
        :style="{ left: `${sceneLeft}px`, transform: `scale(${K})` }"
        @animationend.self="emit('grown')"
      >
        <img
          v-if="grow"
          class="layer"
          :src="`${prevBase}`"
          alt=""
        >
        <img
          class="layer base"
          :class="{ reveal: grow }"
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
          v-if="scene.ghost"
          class="piece ghost"
          :class="{ hover: peek }"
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
        <div
          v-if="box && scene.ghost"
          class="hit"
          :style="{ left: `${box[0]}px`, top: `${box[1]}px`, width: `${box[2] - box[0]}px`, height: `${box[3] - box[1]}px` }"
          @mouseenter="emit('update:peek', true)"
          @mouseleave="emit('update:peek', false)"
        />
        <div
          v-if="tabloShown"
          class="tablo"
          :style="{ left: `${tabloAt[0]}px`, top: `${tabloAt[1]}px`, width: `${tabloAt[2]! - tabloAt[0]!}px`, height: `${tabloAt[3]! - tabloAt[1]!}px` }"
        >
          {{ tabloText }}
        </div>
        <div
          v-if="view.stars.n >= view.stars.of"
          class="plaque"
          :style="{ left: `${(yard.text.plaque[0]! + yard.text.plaque[2]!) / 2}px`, top: `${yard.text.plaque[1]! - 3}px` }"
        >
          {{ t.plaque }}
        </div>
      </div>
    </div>
  </div>
  <div class="shade" />
</template>

<style scoped>
.cam {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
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
/* М4 «рост стадиона» (061-В3): новая основа раскрывается снизу вверх; «меньше движения» — растворение */
.scene.grow {
  animation: cam-in var(--motion-scene) var(--motion-ease-out) both, cam-out var(--motion-slow) ease 2300ms both;
}
.reveal {
  animation: reveal calc(var(--motion-scene) * 1.4) ease both;
}
@keyframes reveal {
  from {
    clip-path: inset(100% 0 0 0);
  }
  to {
    clip-path: inset(0);
  }
}
@keyframes cam-in {
  to {
    transform-origin: 960px 540px;
  }
}
@keyframes cam-out {
  to {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .reveal {
    animation: fade var(--motion-fast) ease both;
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
}
</style>
