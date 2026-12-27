<script setup lang="ts">
/**
 * Игроки (067 Т13, ТЗ-5.11, 5.12; 076-Р3; Э2К.25, 44): страница-слой поверх Раздевалки, не окно. Сверху лестница рангов (пять плашек),
 * ниже 8 высоких колонок в порядке клавиатуры + компактная нижняя плашка «Большие пальцы · Пробел» (`form.fingers.th`): всего все 10 пальцев рук.
 * Урок прихода и открытые клавиши пальца (кружки с тултипом из `coach`, вкл. `;` в `qwerty-win` и `Shift` у мизинцев) считаются динамически из пакета и раскладки.
 * Рамка — по рангу (юниор — светлая, запас — бронза, основа — серебро, сборная — золото на тёмно-зелёном фоне, звезда — перелив): золото
 * лежит на зелёном, не на синем (049-Р47, ТАБУ). Шапку и закрытие (Esc, ярлык «Назад») держит экран Раздевалки; слой только показывает: записи нет.
 */
import { computed } from 'vue';
import { fill } from '../../app/home/texts';
import { useHomeInput } from '../../app/home/useHomeInput';
import { artUrl, type ArtKey } from '../../art/assets';
import { useKitSprites } from '../../components/home/crowdTint';
import ruCourse from '../../content/courses/ru/course.json';
import { playerKeyTip, playersView, rankLadder, thumbsView, type FingerProgress, type PlayerCard, type PlayerKeyBadge, type PlayerKeyTip } from '../../engine/album/players';
import type { ClubKit } from '../../engine/club/section';
import { emptyCoach, type CoachKeys } from '../../engine/coach/section';
import type { FormState } from '../../engine/form/rank';
import type { Layout } from '../../engine/typing/keymap';
import { ru } from '../../i18n/ru';

const props = defineProps<{ form: FormState; cur: number; kit?: ClubKit | null }>();
const t = ru.album.playersView;
const names = ru.result.purse.rankNames;
const FRAMES = ['plain', 'bronze', 'silver', 'gold', 'shine'] as const;
const { pack, data, player } = useHomeInput();
const coach = computed<CoachKeys>(() => data<CoachKeys>('coach', emptyCoach()));
const layout = computed<Layout>(() => (player.value?.env.course === 'en' ? 'qwerty-win' : ruCourse.layout));
const cards = computed(() => playersView(props.form, props.cur, { layout: layout.value, pack: pack.pack.value?.lessons ?? null, coach: coach.value }));
const thumb = computed(() => thumbsView(props.form));
const ladder = rankLadder();
const sprite = useKitSprites(() => cards.value.map((c) => artUrl(`albumPlayer0${c.fig}` as ArtKey)), () => props.kit);
const fig = (n: number): string => sprite(artUrl(`albumPlayer0${n}` as ArtKey));
const fmtAcc = (acc: number): string => String(acc).replace('.', ',');
function nextLine(c: FingerProgress): string {
  if (c.gate === 'top' || c.next === null) return t.top;
  const name = names[c.rank + 1] ?? '';
  if (c.gate === 'presses') return fill(t.nextPresses, { name, n: c.n, w: c.window });
  if (c.gate === 'confirm') return fill(t.nextConfirm, { name, left: c.confirmLeft, n: c.next });
  return fill(t.next, { name, n: c.next });
}
const tipKey = (key: { id: string; label: string }): string =>
  key.id === 'ShiftLeft' ? t.shiftLeft : key.id === 'ShiftRight' ? t.shiftRight : key.id === 'Space' ? ru.base.mini.space : key.label.toUpperCase();
function formatKeyTip(tip: PlayerKeyTip): string {
  const key = tipKey(tip.key);
  if (tip.kind === 'keyAcc') return fill(t.keyAcc, { key, acc: fmtAcc(tip.acc), n: tip.n, w: tip.w });
  if (tip.kind === 'keyFingerAcc') return fill(t.keyFingerAcc, { key, acc: fmtAcc(tip.acc) });
  return fill(t.keyEmpty, { key });
}
const keyTip = (c: PlayerCard, k: PlayerKeyBadge): string => formatKeyTip(playerKeyTip(c, k));
const thumbTip = computed(() => {
  const th = thumb.value;
  return formatKeyTip(playerKeyTip(th, { id: 'Space', label: th.key, acc: th.acc, presses: th.n }));
});
</script>

<template>
  <section
    class="players"
    :aria-label="t.title"
  >
    <div class="lad">
      <div
        v-for="l in ladder"
        :key="l.rank"
        class="ls"
        :class="FRAMES[l.rank]"
      >
        <em class="rank">{{ names[l.rank] }}</em>
        <div class="linfo">
          <span>{{ l.rank === 0 ? fill(t.ladderJunior, { n: l.to }) : fill(t.ladderFrom, { n: l.from }) }}</span>
          <small
            v-if="l.fullWindow"
            class="lnote"
          >{{ fill(t.fromPresses, { w: l.window }) }}</small>
        </div>
      </div>
    </div>
    <div class="pad">
      <article
        v-for="c in cards"
        :key="c.finger"
        class="pc"
        :class="[FRAMES[c.rank], { off: !c.here }]"
      >
        <div class="keys">
          <template v-if="c.keys.length > 0">
            <span
              v-for="k in c.keys"
              :key="k.id"
              class="key"
              :class="{ multi: c.keys.length > 1, wide: k.service }"
              :title="keyTip(c, k)"
            >{{ k.label }}</span>
          </template>
          <span
            v-else
            class="key"
            :title="fill(t.keyEmpty, { key: c.key.toUpperCase() })"
          >{{ c.key }}</span>
        </div>
        <img
          class="fig"
          :src="fig(c.fig)"
          alt=""
        >
        <b>{{ c.pos }}</b>
        <small>{{ c.here ? fill(ru.shop.from, { n: c.from }) : fill(t.comes, { n: c.from }) }}</small>
        <div
          v-if="c.here"
          class="bot"
        >
          <em class="rank">{{ names[c.rank] }}</em>
          <div class="bar">
            <u :style="{ width: `${Math.round(c.fill * 100)}%` }" />
          </div>
          <span class="now">{{ c.acc === null ? fill(t.set, { n: c.n, w: c.window }) : fill(t.now, { acc: fmtAcc(c.acc) }) }}</span>
          <small>{{ nextLine(c) }}</small>
          <small
            v-if="c.kept"
            class="kept"
          >{{ t.kept }}</small>
        </div>
      </article>
    </div>
    <article
      class="thumb-bar"
      :class="FRAMES[thumb.rank]"
      :aria-label="t.thumbsTitle"
    >
      <span
        class="space-key"
        :title="thumbTip"
      >{{ ru.base.mini.space }}</span>
      <b class="tname">{{ t.thumbsTitle }}</b>
      <em class="rank">{{ names[thumb.rank] }}</em>
      <div class="bar tbar">
        <u :style="{ width: `${Math.round(thumb.fill * 100)}%` }" />
      </div>
      <span class="now">{{ thumb.acc === null ? fill(t.set, { n: thumb.n, w: thumb.window }) : fill(t.now, { acc: fmtAcc(thumb.acc) }) }}</span>
      <small class="tnext">{{ nextLine(thumb) }}</small>
      <small
        v-if="thumb.kept"
        class="kept"
      >{{ t.kept }}</small>
    </article>
  </section>
</template>

<style scoped>
/* числа — единицы макета Э2К (collection-e.css, collection-e-players.css): контейнер с 96 (ниже шапки ScreenHead), лестница 96+8=104, колонки 96+66=162 высотой 420, полоса Пробела 96+494=590 высотой 42 */
.players { position: absolute; left: 0; right: 0; top: 96px; bottom: 0; z-index: 5; color: var(--text); }
.lad { position: absolute; left: 16px; right: 16px; top: 8px; display: flex; gap: 10px; z-index: 4; }
.ls { box-sizing: border-box; flex: 1 1 0; height: 46px; display: flex; align-items: center; justify-content: center; gap: 10px; border-radius: 13px; background: #1a1c45; border: 3px solid #d8dbe6; box-shadow: 0 8px 18px #0006; }
.linfo { display: flex; flex-direction: column; align-items: flex-start; line-height: 1.05; }
.linfo > span { font-size: 14px; font-weight: 800; white-space: nowrap; }
.lnote { font-size: 10px; color: var(--text-muted); white-space: nowrap; }
.gold .lnote { color: #d7f2e1; }
.ls .rank { font-size: 14px; padding: 2px 14px; }
.pad { position: absolute; left: 16px; right: 16px; top: 66px; height: 420px; display: flex; gap: 6px; z-index: 4; }
.pc { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 8px 6px; border-radius: 16px; background: #1a1c45; border: 3px solid #d8dbe6; text-align: center; box-shadow: 0 12px 26px #0007; }
.pc:nth-child(4) { margin-right: 20px; }
.pc.off { opacity: 0.55; }
.pc b { font-size: 13px; line-height: 1.15; margin-top: 4px; min-height: 30px; display: flex; align-items: flex-start; justify-content: center; text-wrap: balance; }
.pc small { font-size: 11px; color: var(--text-muted); }
.keys { position: absolute; left: 6px; right: auto; top: 6px; z-index: 2; display: flex; flex-direction: column; gap: 3px; align-items: flex-start; }
.key { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: #fff; color: #0d0e22; font-weight: 900; font-size: 15px; cursor: help; }
.key.multi { width: 22px; height: 22px; font-size: 13px; }
.key.wide { width: auto; padding: 0 6px; border-radius: 11px; font-size: 10px; letter-spacing: -0.02em; }
.fig { display: block; height: 196px; width: auto; max-width: 100%; margin-top: 2px; object-fit: contain; filter: drop-shadow(0 6px 6px #0008); }
.bot { margin-top: auto; align-self: stretch; display: flex; flex-direction: column; align-items: center; gap: 2px; height: 104px; }
.bot > * { flex-shrink: 0; }
.thumb-bar { position: absolute; left: 16px; right: 16px; top: 494px; height: 42px; box-sizing: border-box; z-index: 4; display: flex; align-items: center; gap: 10px; padding: 0 14px; border-radius: 13px; background: #1a1c45; border: 3px solid #d8dbe6; box-shadow: 0 8px 18px #0006; }
.space-key { flex-shrink: 0; height: 24px; padding: 0 10px; border-radius: 8px; display: inline-grid; place-items: center; background: #fff; color: #0d0e22; font-weight: 900; font-size: 12px; cursor: help; }
.tname { font-size: 13px; font-weight: 800; white-space: nowrap; }
.tnext { font-size: 11px; color: var(--text-muted); white-space: nowrap; }
.rank { font-style: normal; font-weight: 900; text-transform: uppercase; border-radius: 9px; background: #d8dbe6; color: #0d0e22; padding: 2px 12px; font-size: 14px; }
.bar { align-self: stretch; height: 8px; margin: 5px 4px 2px; border-radius: 5px; background: #22265b; overflow: hidden; }
.bar.tbar { flex: 1 1 80px; min-width: 56px; max-width: 240px; align-self: center; margin: 0; }
.bar u { display: block; height: 100%; background: #7fdca2; }
.now { font-size: 13px; font-weight: 800; white-space: nowrap; }
.kept { color: #7fdca2; font-size: 11px; white-space: nowrap; }
.bronze { border-color: #b8733a; }
.silver { border-color: transparent; background: linear-gradient(#1a1c45, #1a1c45) padding-box, linear-gradient(135deg, #8f96a3, #2d3176 38%, #a2a8b4 62%, #2a2d6e) border-box; }
.gold { border-color: #e2b23a; background: #14532f; }
.shine { border-color: transparent; background: linear-gradient(#1a1c45, #1a1c45) padding-box, linear-gradient(135deg, #ff8fc2, #6fe3a0, #ffffff, #ff8fc2) border-box; }
.bronze .rank { background: #b8733a; color: #fff; }
.silver .rank { background: linear-gradient(135deg, #7d8491, #2d3176 55%, #8d94a1); color: #fff; }
.gold .rank { background: #e2b23a; color: #2a1d00; }
.shine .rank { background: linear-gradient(135deg, #ff8fc2, #6fe3a0, #ffffff); color: #0d0e22; }
.gold .bar { background: #0a2b19; }
.gold small, .gold .kept { color: #d7f2e1; }
</style>
