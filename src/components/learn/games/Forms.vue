<script setup lang="ts">
/**
 * Арена игр 5–8 (Э8.13–27; 067 Т18): «Отбор», «Табло», «Заявка», «Пары» — футбольные задачи видов ответа «Школы». Поля — общие
 * (`components/paper/AnswerField`: выбор, поля, список, соединялка, окошки выражения), своих полей здесь нет; арена — картинка игры
 * во всю ширину левой части окна, на ней строка задания (пилюля с портретом, 057-Р19) и нижняя полоса состояния (067-Р141):
 * справа тихая кнопка «Ответить · Enter» (для мыши), на промахе — красная полоса с причиной и «Enter — дальше».
 * Только показ и ввод: раунд, ответ и промахи считает движок (`engine/learn/forms`), наружу — `act` (ввод, «Ответить», линия «Пар»).
 */
import { computed } from 'vue';
import { artUrl, type ArtKey } from '../../../art/assets';
import { useCoach } from '../../../app/coach/who';
import { fingerName, kitLook, playerCard } from '../../../app/learn/formsMiss';
import { kitColors } from '../../../engine/album/kit';
import { pieceRim, shirtInk } from '../../../engine/club/paint';
import type { ClubKit } from '../../../engine/club/section';
import { FORMS_WHO, formAsk } from '../../../app/learn/view';
import type { FormsAction, FormsState } from '../../../engine/learn/forms';
import type { AnswerInput, SelectAnswer, TaskAnswer } from '../../../engine/school/answers';
import { fill } from '../../../app/home/texts';
import { ru } from '../../../i18n/ru';
import { useKitSprites } from '../../home/crowdTint';
import { TYPING_SIZE, TYPING_TIPS } from '../../keyboard/typingHands';
import ShirtView from '../../club/ShirtView.vue';
import AnswerField from '../../paper/AnswerField.vue';
import SelectField from '../../paper/SelectField.vue';

const props = defineProps<{ s: FormsState; strip?: string; idle?: boolean; body?: string }>();
const emit = defineEmits<{ act: [action: FormsAction] }>();

const t = ru.learn;
const BACK: Record<FormsState['game'], ArtKey> = { squad: 'baseFieldGoals', board: 'learnArenaScoreboard', roster: 'learnArenaSheetBoard', pairs: 'learnArenaPairsBoard' };
const task = computed(() => props.s.tasks[Math.min(props.s.round, props.s.tasks.length - 1)]!);
const who = computed(() => FORMS_WHO[props.s.game]);
const coach = useCoach();
const answer = computed<TaskAnswer>(() => {
  const a = task.value.answer;
  if (a.kind === 'match' && task.value.refs === 'finger') return { ...a, left: a.left.map((id) => fingerName(id)) };
  return a;
});

/** «Пары»: новая линия — действие `link` (проверяется сразу); снятие линии игра не знает. Остальные виды — ввод. */
function onInput(v: AnswerInput): void {
  const cur = props.s.input;
  if (v.kind === 'match' && cur.kind === 'match') {
    const left = v.value.findIndex((r, i) => r !== null && cur.value[i] !== r);
    const right = v.value[left];
    if (left >= 0 && right !== null && right !== undefined) emit('act', { type: 'link', left, right });
    return;
  }
  emit('act', { type: 'set', input: v });
}

/** После клика мышью по карточке снимаем фокус (`blur()`), чтобы `Пробел` не снимал галочку (Момент 23). */
function onWorkClick(e: MouseEvent): void {
  if (e.detail <= 0) return;
  (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.pf-opt')?.blur();
}

// ---------- «Пары»: 1-й раунд — руки с точками пальцев; 2-й раунд (`pairsPos`) — мини-схема зон поля (Момент 23) ----------
const HAND = 108; // ширина руки на арене, px
const SIDES = [{ side: 'left', art: 'handsTypingL', fingers: ['lp', 'lr', 'lm', 'li'] }, { side: 'right', art: 'handsTypingR', fingers: ['rp', 'rr', 'rm', 'ri'] }] as const;
const showHands = computed(() => props.s.game === 'pairs' && task.value.refs === 'finger');
const hands = computed(() => {
  const ids = showHands.value && task.value.answer.kind === 'match' ? task.value.answer.left : [];
  return SIDES.map((h) => ({
    side: h.side,
    src: artUrl(h.art),
    dots: h.fingers.flatMap((f, i) => (ids.includes(f) ? [{ f, left: (TYPING_TIPS[h.side][i]![0] * HAND) / TYPING_SIZE, top: (TYPING_TIPS[h.side][i]![1] * HAND) / TYPING_SIZE }] : [])),
  }));
});
const ZONE_ORDER = ['gk', 'def', 'mid', 'fwd'] as const;
const showZones = computed(() => props.s.game === 'pairs' && task.value.text === 'pairsPos');
const zonePitch = computed(() => {
  if (!showZones.value || task.value.answer.kind !== 'match') return [];
  const byPos = new Map<string, string>();
  for (const name of task.value.answer.left) {
    const p = playerCard(name);
    if (p) byPos.set(p.posId, name.match(/«(.)»/)?.[1] ?? String(p.num));
  }
  return ZONE_ORDER.map((id, i) => ({
    id,
    x: 68 + i * 126,
    label: t.zones[id],
    ch: byPos.get(id) ?? '',
  }));
});
const chipBody = computed(() => props.body ?? '#2f9a27');
const chipInk = computed(() => shirtInk(chipBody.value).fill);
const chipRim = computed(() => pieceRim(chipBody.value));

// ---------- «Отбор»: карточки игроков (фигура Коллекции, имя, номер, амплуа) и формы Альбома (как в Раздевалке) ----------
const PLAYER_ART: readonly ArtKey[] = ['albumPlayer01', 'albumPlayer02', 'albumPlayer03', 'albumPlayer04', 'albumPlayer05', 'albumPlayer06', 'albumPlayer07', 'albumPlayer08'];
const PLAYER_SRCS = PLAYER_ART.map((k) => artUrl(k));
const kit = computed<ClubKit | null>(() => (props.body ? { pattern: 'plain', body: props.body, sleeves: props.body, trim: props.body } : null));
const playerSprite = useKitSprites(() => PLAYER_SRCS, () => kit.value);
/** Что на карточке варианта `i`: игрок или форма; пусто — поле нарисует текст варианта само. */
function card(i: number): { kit: ReturnType<typeof kitColors>; look: string; fig: ArtKey | null; name: string; num: number; pos: string } {
  const a = task.value.answer;
  const id = a.kind === 'pictures' ? (a.pictures[i] ?? '') : '';
  const name = a.kind === 'choice' || a.kind === 'multi' ? (a.options[i] ?? '') : '';
  const p = playerCard(name);
  return { kit: kitColors(id), look: kitLook(id), fig: p === null ? null : (PLAYER_ART[p.file - 1] ?? null), name, num: p?.num ?? 0, pos: p?.pos ?? '' };
}

// ---------- «Заявка»: все строки заявки на листе; сделанные остаются заполненными, будущие ждут ----------
const rows = computed(() => (props.s.game === 'roster' ? props.s.tasks.map((x) => x.answer).filter((a): a is SelectAnswer => a.kind === 'select') : []));
const NONE: AnswerInput = { kind: 'select', value: [null, null] };
function rowInput(r: number, a: SelectAnswer): AnswerInput {
  return r < props.s.round ? { kind: 'select', value: [...a.correct] } : r === props.s.round ? props.s.input : NONE;
}
</script>

<template>
  <div
    class="forms"
    :class="[s.game, { 'has-zones': showZones, 'has-hands': showHands }]"
  >
    <div
      v-if="s.game === 'squad'"
      class="back turf"
      :style="{ backgroundImage: `linear-gradient(rgb(10 40 20 / 0.3), rgb(10 40 20 / 0.3)), url(${artUrl(BACK[s.game])})` }"
    />
    <img
      v-else
      class="back"
      :class="{ top: s.game === 'roster' }"
      :src="artUrl(BACK[s.game])"
      alt=""
    >
    <div class="ask">
      <img
        class="por"
        :src="artUrl(who === 'ref' ? 'baseRefereeHead' : coach.face)"
        alt=""
      >
      <div>
        <b>{{ who === 'ref' ? t.who.ref : t.who.coach }}</b><span>«{{ formAsk(task) }}»</span>
      </div>
    </div>
    <template v-if="showHands">
      <div
        v-for="h in hands"
        :key="h.side"
        class="hand"
        :class="h.side"
        :style="{ width: `${HAND}px` }"
      >
        <img
          :src="h.src"
          alt=""
        >
        <i
          v-for="d in h.dots"
          :key="d.f"
          class="dot"
          :style="{ left: `${d.left}px`, top: `${d.top}px`, background: `var(--finger-${d.f})` }"
        />
      </div>
    </template>
    <svg
      v-if="showZones"
      class="zones"
      viewBox="0 0 514 54"
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="512"
        height="52"
        rx="10"
        fill="#2c6b36"
        stroke="rgb(255 255 255 / .55)"
        stroke-width="2"
      />
      <rect
        x="6"
        y="11"
        width="14"
        height="32"
        rx="2"
        fill="rgb(255 255 255 / .18)"
        stroke="#fff"
        stroke-width="2"
      />
      <line
        x1="257"
        y1="2"
        x2="257"
        y2="52"
        stroke="rgb(255 255 255 / .3)"
        stroke-width="1.5"
        stroke-dasharray="4 4"
      />
      <path
        v-for="i in 3"
        :key="i"
        :d="`M${106 + (i - 1) * 126} 22H${146 + (i - 1) * 126}M${140 + (i - 1) * 126} 17L${146 + (i - 1) * 126} 22L${140 + (i - 1) * 126} 27`"
        fill="none"
        stroke="rgb(255 255 255 / .7)"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <g
        v-for="z in zonePitch"
        :key="z.id"
        :transform="`translate(${z.x} 20)`"
      >
        <circle
          r="13"
          :fill="chipBody"
          :stroke="chipRim"
          stroke-width="2"
        />
        <text
          y="5"
          text-anchor="middle"
          font-size="14"
          font-weight="800"
          :fill="chipInk"
        >{{ z.ch }}</text>
        <text
          y="27"
          text-anchor="middle"
          font-size="11"
          font-weight="700"
          fill="#ffffff"
        >{{ z.label }}</text>
      </g>
    </svg>
    <div
      v-if="s.game === 'roster'"
      class="rows"
      data-paper
    >
      <div class="th">
        <span
          v-for="c in t.sheetCols"
          :key="c"
        >{{ c }}</span>
      </div>
      <div
        v-for="(a, r) in rows"
        :key="r"
        class="row"
        :class="{ up: r >= 1 }"
      >
        <SelectField
          :answer="a"
          :model-value="rowInput(r, a)"
          :locked="r !== s.round"
          :reveal="r < s.round"
          @update:model-value="onInput"
        />
      </div>
    </div>
    <i
      v-if="s.game === 'roster'"
      class="stamp"
    >{{ t.stamp }}</i>
    <div
      v-else
      class="work"
      data-paper
      @click="onWorkClick"
    >
      <div
        v-if="s.game === 'board'"
        class="scr"
      >
        <AnswerField
          :key="s.round"
          :answer="answer"
          :model-value="s.input"
          :locked="idle"
          @update:model-value="onInput"
        />
      </div>
      <AnswerField
        v-else
        :key="s.round"
        :answer="answer"
        :model-value="s.input"
        :locked="idle"
        digits
        @update:model-value="onInput"
      >
        <template #card="{ index }">
          <span
            v-if="card(index).kit !== null"
            class="kit"
          >
            <span class="shirt">
              <ShirtView
                :kit="card(index).kit!"
                crop
              />
            </span>
            <span class="cap">{{ card(index).look }}</span>
          </span>
          <span
            v-else-if="card(index).fig !== null"
            class="who"
          >
            <img
              class="fig"
              :src="playerSprite(artUrl(card(index).fig!))"
              alt=""
            >
            <b>{{ card(index).name }}</b><i>{{ fill(t.card, { num: String(card(index).num) }) }}</i><span
              v-if="card(index).pos"
              class="pos"
            >{{ card(index).pos }}</span>
          </span>
          <span v-else>{{ card(index).name }}</span>
        </template>
      </AnswerField>
    </div>
    <div
      v-if="!idle"
      class="band"
      :class="{ miss: !!strip }"
    >
      <span
        v-if="strip"
        class="say"
      >✗ {{ strip }}</span>
      <button
        v-if="s.game !== 'pairs' || !!strip"
        type="button"
        class="go"
        :disabled="s.game === 'pairs'"
        @click="emit('act', { type: 'submit' })"
      >
        <template v-if="strip">
          {{ t.missNext }}
        </template>
        <template v-else>
          {{ ru.paper.go }} <kbd>{{ ru.kit.enter }}</kbd>
        </template>
      </button>
    </div>
  </div>
</template>

<style scoped>
.forms { position: absolute; inset: 0; color: var(--paper-text); }
.back { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.back.top { height: auto; inset: -15.57px 0 auto 0; }
.back.turf { background-position: 50% 50%; background-size: 250% auto; }
.ask { position: absolute; left: 12px; top: 8px; z-index: 2; display: flex; align-items: center; gap: 10px; max-width: calc(100% - 24px); padding: 4px 14px 4px 5px; border-radius: 999px; background: rgb(14 16 40 / 0.82); color: #fff; }
.roster .ask { left: 34px; right: 34px; top: 43px; max-width: none; }
.ask b { display: block; font-size: 12px; letter-spacing: 0.4px; text-transform: uppercase; color: #8fe3a8; }
.ask span { display: block; font-size: 15px; font-weight: 600; line-height: 1.2; }
.por { flex: none; width: 44px; height: 44px; border-radius: 50%; object-fit: cover; background: #cfd8e6; box-shadow: 0 0 0 2px rgb(255 255 255 / 0.75); }
.work { position: absolute; left: 0; right: 0; top: 64px; bottom: 46px; display: flex; align-items: center; justify-content: center; }
.work :deep(.field) { margin-top: 0; }
/* «Отбор»: карточки с отступом ≥ 40 px от краёв арены */
.squad .work { align-items: flex-end; padding-bottom: 30px; box-sizing: border-box; }
.work :deep(.pf-opts) { flex-wrap: nowrap; justify-content: center; gap: 8px; padding: 0 12px; }
.work :deep(.pf-opt) { position: relative; flex: 0 0 auto; width: 140px; min-width: 0; padding: 8px 6px 6px; justify-content: center; }
/* «Отбор»: 4–5 карточек делят ширину арены с отступом 40 px по краям (Э8.14; 067 Т22): 4 × 140 + зазоры не влезали, крайние обрезались */
.squad .work :deep(.pf-opts) { box-sizing: border-box; width: 100%; padding: 0 40px; }
.squad .work :deep(.pf-opt) { flex: 1 1 0; width: auto; max-width: 128px; }
/* кружок с номером клавиши — в углу карточки, наполовину за краем (Э8.13); белый фон только у невыбранной (Момент 23) */
.work :deep(.pf-opt .k) { position: absolute; left: -8px; top: -8px; }
.work :deep(.pf-opt:not(.sel) .k) { background: #fff; }
.who, .kit { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 12px; line-height: 1.15; text-align: center; }
.who b { font-size: 15px; }
.who i { font-style: normal; font-weight: 700; font-size: 17px; }
.pos { padding: 1px 6px; border-radius: 999px; background: rgb(14 16 40 / 0.12); font-size: 11px; font-weight: 700; color: #2a2840; }
.fig { display: block; height: 90px; width: auto; }
.shirt { display: block; width: 66px; }
.cap { white-space: normal; }
/* «Табло»: поля и цифры внутри экрана картинки, белые и зелёные, как светодиоды */
.board .work { top: calc(14% + 58px); bottom: 15%; left: 9.5%; right: 9.5%; }
/* строка задания «Табло» — пилюля по центру экрана, над полями (Э8.17) */
.board .ask { left: 9.5%; right: 9.5%; top: 14%; width: fit-content; max-width: 81%; margin: 0 auto; }
.board .work :deep(.expr) { font-size: 19px; flex-wrap: nowrap; align-items: flex-start; }
.board .work :deep(.txt) { height: 42px; line-height: 42px; }
.board .work :deep(.pf-fld),
.board .work :deep(.fld) { min-width: 56px; width: 70px; height: 42px; padding: 0 6px; border-color: #8fe3a8; background: #0b0e14; color: #fff; font-size: 27px; text-align: center; }
.board .work :deep(.sub) { color: #c6d0ef; }
.board .work :deep(.frac .fld) { min-width: 152px; width: 152px; }
.board .work :deep(.frac .fld::placeholder) { font-size: 15px; color: rgb(255 255 255 / 0.62); }
.board .work :deep(.frac .bar-line) { height: 3px; border-radius: 2px; background: #8fe3a8; }
.board .work :deep(.row span), .board .work :deep(.txt) { color: #fff; }
/* «Пары»: в 1-м раунде (`has-hands`) руки прижаты в нижние углы без перехвата кликов; во 2-м (`has-zones`) — мини-схема зон поля */
.pairs { overflow: hidden; }
.pairs .work { z-index: 2; }
.pairs .work :deep(.match) { margin: 0; }
.pairs.has-hands .work { top: 58px; bottom: 82px; }
.pairs.has-zones .work { top: 58px; bottom: 100px; }
.zones { position: absolute; left: 24px; right: 24px; bottom: 48px; z-index: 2; width: calc(100% - 48px); height: 50px; display: block; }
.hand { position: absolute; top: 244px; z-index: 1; pointer-events: none; }
.hand.left { left: 6px; }
.hand.right { right: 6px; }
.hand img { display: block; width: 100%; }
.dot { position: absolute; width: 13px; height: 13px; margin: -6px 0 0 -6px; border-radius: 50%; box-shadow: 0 0 0 2px #fff; }
/* «Заявка»: таблица ниже 2-строчного вопроса, 5 строк выше полосы .band, штамп в свободном правом нижнем углу */
.rows { position: absolute; left: 40px; top: 114px; display: flex; flex-direction: column; color: #2a2840; }
.th, .row :deep(.expr) { display: grid; grid-template-columns: 106px 190px 62px; align-items: center; column-gap: 8px; margin: 0; }
.th { height: 16px; font-size: 11px; text-transform: uppercase; }
.row { position: relative; height: 28px; }
.row :deep(.expr) { height: 28px; font-size: 17px; row-gap: 0; }
.row :deep(.txt) { line-height: 1; }
.row :deep(.sel) { height: 24px; min-width: 40px; width: 100%; padding: 0 6px; font-size: 16px; }
.row :deep(.room) { display: none; }
.row :deep(.menu) { top: 26px; }
.row :deep(.menu li) { max-height: 22px; padding: 0 10px; font-size: 16px; }
.row.up :deep(.menu) { top: auto; bottom: 26px; }
.stamp { position: absolute; right: 32px; bottom: 60px; max-width: 78px; padding: 4px 8px; border: 3px double #1f6e34; border-radius: 8px; font-style: normal; font-size: 12px; font-weight: 800; line-height: 1.2; text-align: center; text-transform: uppercase; color: #1f6e34; opacity: 0.65; transform: rotate(-9deg); }
/* нижняя полоса состояния арены */
.band { position: absolute; left: 0; right: 0; bottom: 0; z-index: 3; display: flex; align-items: center; gap: 12px; height: 46px; padding: 0 14px; }
.band.miss { background: #a32a2f; color: #fff; }
.say { flex: 1; font-size: 17px; font-weight: 800; }
.go { margin-left: auto; padding: 4px 10px; border: 1.5px solid rgb(255 255 255 / 0.4); border-radius: 8px; background: rgb(14 16 40 / 0.55); color: #fff; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; }
.band.miss .go { border-color: transparent; background: transparent; font-size: 15px; }
.go:disabled { cursor: default; }
.go kbd { margin-left: 4px; padding: 1px 5px; border-radius: 4px; background: rgb(255 255 255 / 0.18); font: inherit; font-size: 12px; }
</style>
