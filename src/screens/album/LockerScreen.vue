<script setup lang="ts">
/**
 * Раздевалка (067 Т13, ТЗ-5.2, 5.5, 5.7; Э2К.11–21, 42): слева форма на вешалке («На тебе»), справа стенд альбома: форма клуба, 13 форм
 * альбома, полученные призовые. «Надеть» — только у собранной и полученной (`lockerWear`), запись через сеанс (статус не `ok` — закрыто,
 * сбой записи — причина на экране, `saveFail`); повтор на уже надетой ничего не пишет. «Рассмотреть» — окно крупно, «Игроки» — карточки рангов.
 * «Имя и номер ›» — окно клуба (`useClubEdit`), бутсы — по купленному (`bootPairs`). Esc — Дом (окно закрывает себя само). Вторая вкладка (`readonly`) — только просмотр.
 */
import { computed, inject, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { BOOT_ART, BOOT_SILVER, lookOf, wornLook } from '../../app/album/locker';
import { useClubEdit } from '../../app/club/edit';
import { fill } from '../../app/home/texts';
import { useHead } from '../../app/head/useHead';
import { useHomeInput } from '../../app/home/useHomeInput';
import { saveFail } from '../../app/school/gate';
import { shopAddress } from '../../app/shop/input';
import { artUrl } from '../../art/assets';
import SceneFill from '../../components/home/SceneFill.vue';
import { useStageWidth } from '../../components/home/useStageWidth';
import { stageInsetOf } from '../../components/shell/stageScale';
import ClubEditWindow from '../../components/club/ClubEditWindow.vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import KitChip from '../../components/kit/KitChip.vue';
import KitPanel from '../../components/kit/KitPanel.vue';
import ScreenHead from '../../components/league/ScreenHead.vue';
import { allBootSlots, CLUB_KIT_ID, lockerView, lockerWear, lockerWearBoots, milestoneDeco, ownsCupBoots, wornBootsOf, type BootSlot, type Hanger } from '../../engine/album/locker';
import { albumDef, type Album } from '../../engine/album/section';
import { cupDef, type Cup } from '../../engine/cup';
import { clubDef, type Club } from '../../engine/club/section';
import { COACHES, DEFAULT_COACH } from '../../engine/club/start';
import { shopDef, type Shop } from '../../engine/shop/section';
import { emptyForm, type FormState } from '../../engine/form/rank';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';
import KitView from './KitView.vue';
import LockerCard from './LockerCard.vue';
import LockerHanger from './LockerHanger.vue';
import PlayersView from './PlayersView.vue';

const t = ru.album.locker;
const router = useRouter();
// ширина сцены в базовых px (1138 на 1920, 1024 на узком окне): от неё — ось шкафчика и левый край стенда (Э2К.11/.12)
const width = useStageWidth();
// широкое окно (4.20/4.22, Ц2.1): рабочая область и шкафчик стоят в единой колонне 16:9 по центру, края — размытое продолжение
const off = computed(() => stageInsetOf(width.value));
const axis = computed(() => Math.round(451 * 0.597 - (width.value > 1024 ? 4.2 : 0)));
const standLeft = computed(() => (width.value > 1024 ? 432 : 358));
const { session, input, data } = useHomeInput();
const club = computed<Club>(() => data<Club>('club', clubDef.empty()));
const album = computed<Album>(() => data<Album>(albumDef.name, albumDef.empty()));
const shop = computed<Shop>(() => data<Shop>(shopDef.name, shopDef.empty()));
const cup = computed(() => data<Cup>(cupDef.name, cupDef.empty()));
const cupWon = computed(() => ownsCupBoots(cup.value));
const bootSlots = computed(() => allBootSlots(shop.value.bought, album.value.boots, cupWon.value));
const wornId = computed(() => wornBootsOf(shop.value, album.value, cup.value));
const wornBootsUrl = computed(() => artUrl(BOOT_ART[wornId.value]));
const silver = computed(() => wornId.value === 'cup');
const coach = computed(() => (COACHES.some((c) => c.id === club.value.coach) ? club.value.coach : DEFAULT_COACH));
const edit = useClubEdit(session, club, coach);
const form = computed<FormState>(() => data<FormState>('form', emptyForm()));
const view = computed(() => lockerView(album.value));
const headData = useHead(input);
const editable = computed(() => session.status.value === 'ok');
const back = computed(() => ({ name: club.value.backName, number: club.value.backNumber }));
const worn = computed(() => lookOf(album.value.worn, club.value.kit));
// отделка надетой: у «Звёздных» своя (кант, блик, звёзды), у прочих — кант вехи по звёздам ребёнка (ТЗ-4.3); одно место с матчем и итогом
const stars = computed(() => headData.value?.view.stars.n ?? 0);
const shelfDeco = computed(() => milestoneDeco(stars.value));
const deco = computed(() => wornLook(album.value, club.value.kit, stars.value).deco);
const prizeDeco = (id: string) => ({ ...shelfDeco.value, ...lookOf(id, club.value.kit).deco });
// сдвиг сцены и край правой стойки в базовых px макета: на 1920 — (4,2; 154,5), на 1024 — (0; 150)
const wide = computed(() => width.value > 1024);
// стенд кадров (только разработка): открытое окно и фокус карточки; в игре поставщика нет, их открывает ребёнок
const stand = inject<(() => { view?: 'kit' | 'players'; start?: string; picked?: string }) | null>('kk-locker-stand', null)?.() ?? null;
/** Вход по щелчку на игроке Дома (071 Т9): сразу «Игроки»; Esc и ярлык шапки из них — обратно на Дом, а не в Раздевалку. */
const fromHome = useRoute().query.view === 'players';
const mode = ref<'stand' | 'view' | 'players' | 'edit'>(stand?.view === 'kit' ? 'view' : stand?.view === 'players' || fromHome ? 'players' : 'stand');
const viewId = ref(stand?.start ?? '');
/** Карточка в фокусе (кнопки — только у неё): в игре на открытии никакой (067-Р139); DEV-кадр может задать её, дальше — куда ребёнок щёлкнул или дошёл Tab. */
const picked = ref<string | null>(stand?.picked ?? null);
/** Одна запись раздела `album` по итогу «Надеть» (форма или пара): отказ и повтор — без записи; сбой записи — причина на экране. */
function commit(r: { ok: boolean; album: Album; changed: boolean }): void {
  if (!r.ok || !r.changed) return;
  fail.value = saveFail(session.save({ [albumDef.name]: r.album })) ?? '';
}
/** «Надеть» пару бутс или перейти в Лавку за неполученной парой (Момент 2). */
function onBootClick(b: BootSlot): void {
  if (b.owned) {
    if (editable.value) commit(lockerWearBoots(album.value, shop.value.bought, cupWon.value, b.id));
  } else if (b.source === 'shop') {
    void router.push(shopAddress('/locker'));
  }
}
const bootLabel = (b: BootSlot): string => (b.owned ? (b.worn ? `${t.boots[b.id]} · ${t.boots.on}` : t.boots[b.id]) : b.source === 'shop' ? `${t.boots[b.id]} · ${t.boots.inShop}` : t.boots.forCup);
const bootAria = (b: BootSlot): string => fill(b.owned ? t.boots.pick : b.source === 'shop' ? t.boots.shopAria : t.boots.cupAria, { name: t.boots[b.id] });
/** Причина, по которой «Надеть» не записалось (закрыто или сбой записи); пусто — всё хорошо. */
const fail = ref('');

/** «Надеть»: форма уже на тебе — записи нет (двойной Enter); несобранная — отказ; иначе одна запись раздела `album`. */
function wear(id: string | null): void {
  if (editable.value) commit(lockerWear(album.value, id));
}
/** «Имя и номер ›»: окно «Твой клуб» над Раздевалкой (то же, что «Изменить» в Клубе); «Сохранить» пишет клуб и возвращает в Раздевалку, отказ записи окно не закрывает. */
function openEdit(): void {
  if (!editable.value) return;
  edit.open();
  mode.value = 'edit';
}
function saveClub(): void {
  if (edit.save()) mode.value = 'stand';
}
function show(id: string): void {
  viewId.value = id;
  mode.value = 'view';
}
const needText = (h: Hanger): string => plural(h.need, { one: fill(ru.home.peek.left.one, { n: h.need }), few: fill(ru.home.peek.left.few, { n: h.need }), many: fill(ru.home.peek.left.many, { n: h.need }), other: fill(ru.home.peek.left.many, { n: h.need }) });
const nameOf = (h: Hanger): string => lookOf(h.id, club.value.kit).name ?? '';
function onKey(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.key !== 'Escape') return; // окно («Рассмотреть», «Имя и номер ›») уже закрыло себя этим Esc
  if (mode.value === 'stand') void router.push('/home');
  else if (mode.value === 'players') leavePlayers();
}
/** Из «Игроков»: назад в Раздевалку, а если пришли с Дома — на Дом. */
function leavePlayers(): void {
  if (fromHome) void router.push('/home');
  else mode.value = 'stand';
}
/** Ярлык шапки: в Раздевалке — «Дом», на странице игроков — назад в Раздевалку (Esc делает то же). */
function onChip(): void {
  if (mode.value === 'players') leavePlayers();
  else void router.push('/home');
}
onMounted(() => globalThis.addEventListener('keydown', onKey));
onUnmounted(() => globalThis.removeEventListener('keydown', onKey));
</script>

<template>
  <main
    v-if="input"
    class="locker"
  >
    <SceneFill
      :active="off > 0"
      :src="artUrl('albumLockerIn')"
    />
    <div
      class="stagebox"
      :style="{ left: `${off}px`, right: `${off}px` }"
    >
      <img
        class="scene"
        :src="artUrl('albumLockerIn')"
        alt=""
        :class="{ blur: mode === 'players', 'scene-soft-edge': off > 0 }"
      >
      <div class="scrim" />
      <LockerHanger
        v-if="mode !== 'players'"
        :cx="axis"
        :ox="wide ? 4.2 : 0"
        :rod-end="wide ? 154.5 : 150"
        :kit="worn.kit"
        :deco="deco"
        :back="back"
        :name="worn.plate ?? worn.name ?? t.clubName"
        :boots="wornBootsUrl"
        :silver="silver"
        :static-motion="stand !== null"
        @view="show(album.worn ?? CLUB_KIT_ID)"
      />
      <span
        v-if="mode !== 'players'"
        class="chipn"
        :style="{ left: `${axis - 52}px` }"
      >
        <KitChip
          sm
          :disabled="!editable"
          @click="openEdit"
        >{{ t.nameNumber }}</KitChip>
      </span>
      <span
        v-if="mode !== 'players'"
        class="chipv"
        :style="{ left: `${axis - 52}px` }"
      >
        <KitChip
          sm
          @click="show(album.worn ?? CLUB_KIT_ID)"
        >{{ t.viewChip }}</KitChip>
      </span>
      <KitPanel
        v-if="mode !== 'players'"
        soft
        class="stand"
        :style="{ left: `${standLeft}px` }"
      >
        <header>
          <h2>{{ t.standHead }}</h2>
          <span>{{ fill(t.albumCount, { n: view.parts, all: view.total, full: view.full, of: view.kits.length }) }}</span>
          <em v-if="view.foilFrom">{{ fill(t.foilNote, { from: view.foilFrom, to: view.kits.length }) }}</em>
          <div class="head-acts">
            <KeyButton
              v-if="view.pending > 0"
              primary
              md
              @click="router.push('/pack')"
            >
              {{ fill(t.openPack, { n: view.pending }) }}
            </KeyButton>
            <KeyButton
              md
              @click="mode = 'players'"
            >
              {{ ru.parent.players.title }}
            </KeyButton>
          </div>
        </header>
        <p class="pack-rule">
          {{ t.partsRule }}
        </p>
        <p
          v-if="fail"
          class="fail"
          role="alert"
        >
          {{ fail }}
        </p>
        <p
          v-else-if="!editable"
          class="muted"
        >
          {{ t.readonly }}
        </p>
        <!-- «N из 3» в `foot` — общая строка (у звёзд результата та же): `ru.result.starsOf`, второй копии в альбоме нет -->
        <ul class="grid g7">
          <LockerCard
            v-for="h in view.kits"
            :key="h.id"
            :kit="lookOf(h.id, club.kit).kit"
            :deco="shelfDeco"
            :label="nameOf(h)"
            :title="nameOf(h)"
            :have="h.have"
            :foil="h.foil"
            :foot="h.state === 'locked' ? fill(ru.result.starsOf, { n: h.have.filter(Boolean).length }) : t.done"
            :more="h.state === 'locked' ? (h.have.some(Boolean) ? needText(h) : t.locked) : ''"
            :state="h.state"
            :focus="picked === h.id"
            :can-view="h.state !== 'locked'"
            :editable="editable"
            @pick="picked = h.id"
            @wear="wear(h.id)"
            @view="show(h.id)"
          />
          <LockerCard
            :kit="club.kit"
            :deco="shelfDeco"
            :label="t.clubName"
            :title="t.clubName"
            :have="[true, true, true]"
            :foot="t.clubSub"
            :state="view.clubWorn ? 'worn' : 'wearable'"
            :focus="picked === 'club'"
            can-view
            :editable="editable"
            @pick="picked = 'club'"
            @wear="wear(null)"
            @view="show(CLUB_KIT_ID)"
          />
        </ul>
        <p class="sub">
          {{ t.prizeHead }}<span>{{ t.prizeSub }}</span>
        </p>
        <ul class="grid g6">
          <LockerCard
            v-for="h in view.prizes"
            :key="h.id"
            :kit="lookOf(h.id, club.kit).kit"
            :deco="prizeDeco(h.id)"
            :back="h.id === 'p-star2' ? back : null"
            :label="nameOf(h)"
            :title="nameOf(h)"
            prize
            :why="lookOf(h.id, club.kit).why"
            :have="h.have"
            :foot="h.state === 'locked' ? t.prizeNone : t.prizeHave"
            :state="h.state"
            :focus="picked === h.id"
            :can-view="h.state !== 'locked'"
            :editable="editable"
            @pick="picked = h.id"
            @wear="wear(h.id)"
            @view="show(h.id)"
          />
        </ul>
        <div class="boots">
          <span class="lab">{{ t.boots.head }}</span>
          <button
            v-for="b in bootSlots"
            :key="b.id"
            type="button"
            class="bt"
            :class="{ on: b.worn, locked: !b.owned, link: !b.owned && b.source === 'shop' }"
            :disabled="b.owned ? !editable : b.source !== 'shop'"
            :aria-pressed="b.owned ? b.worn : undefined"
            :aria-label="bootAria(b)"
            @click="onBootClick(b)"
          >
            <img
              :src="artUrl(BOOT_ART[b.id])"
              :style="b.owned && b.id === 'cup' ? { filter: BOOT_SILVER } : undefined"
              alt=""
            >
            <i>{{ bootLabel(b) }}</i>
          </button>
        </div>
      </KitPanel>
      <PlayersView
        v-if="mode === 'players'"
        :form="form"
        :cur="input?.cur ?? 1"
        :kit="worn.kit"
      />
    </div>
    <ScreenHead
      class="lhead"
      :title="mode === 'players' ? ru.album.playersView.title : ru.home.houses.locker"
      :chips="[`${ru.kit.back} · ${ru.kit.esc}`]"
      :input="input"
      sub="club"
      @chip="onChip"
    />
    <KitView
      v-if="mode === 'view'"
      :ids="view.allViewable"
      :start="viewId"
      :worn="album.worn"
      :club="club.kit"
      :boots="wornBootsUrl"
      :silver="silver"
      :back="back"
      :stars="headData?.view.stars.n ?? 0"
      :editable="editable"
      @wear="wear"
      @close="mode = 'stand'"
    />
    <ClubEditWindow
      v-if="mode === 'edit'"
      v-model:draft="edit.draft"
      @save="saveClub"
      @cancel="mode = 'stand'"
    />
  </main>
</template>

<style scoped>
/* числа — единицы макета Э2К (collection-e.css, collection-e-locker.css): сцена по левому верху, стенд справа от шкафчика; шкафчик сцены — слева */
.locker { position: absolute; inset: 0; overflow: hidden; color: var(--text); }
.stagebox { position: absolute; top: 0; bottom: 0; overflow: hidden; }
.lhead { z-index: 6; }
.scene { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: left top; }
.scene.blur { filter: blur(9px) brightness(0.52) saturate(0.85); transform: scale(1.06); }
.scrim { position: absolute; inset: 0 0 auto; height: 170px; background: linear-gradient(#000d 0, #000b 55%, #0000); pointer-events: none; }
.stand { position: absolute; right: 16px; top: 88px; bottom: 20px; z-index: 4; padding: 9px 12px; box-sizing: border-box; display: flex; flex-direction: column; gap: 6px; overflow: hidden; }
.stand header { display: flex; align-items: baseline; gap: 10px; }
.stand h2 { margin: 0; font-size: 16px; }
.stand header > span, .stand header > em { font-size: 11px; font-style: normal; color: var(--text-muted); }
.head-acts { margin-left: auto; align-self: center; display: flex; align-items: center; gap: 6px; }
.pack-rule { flex: none; margin: 0; color: var(--text-muted); font-size: 11px; line-height: 14px; white-space: nowrap; }
.muted { margin: 0; color: var(--text-muted); font-size: 12px; }
.fail { margin: 0; color: #ffb4a8; font-weight: 700; }
.sub { flex: none; line-height: 1.2; margin: 0; display: flex; align-items: baseline; gap: 10px; font-size: 16px; font-weight: 800; }
.sub span { font-size: 11px; font-weight: 400; color: var(--text-muted); }
.grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
/* высоты рядов — по кадру Э2К.11 (альбом 412, призовые 241 из 1920); внизу строка бутсов (62 из 1920) */
.g7 { grid-template-columns: repeat(7, 1fr); flex: 412 1 0; min-height: 0; grid-auto-rows: 1fr; gap: 7px; }
.g6 { grid-template-columns: repeat(6, 1fr); flex: 241 1 0; min-height: 0; }
.chipn { position: absolute; top: 182px; z-index: 5; }
.chipv { position: absolute; top: 580px; z-index: 5; }
/* строка бутсов — Э2К.11 (.ce-boots): все 4 пары (Момент 2); свои в цвете, неполученные силуэтами */
.boots { flex: none; display: flex; flex-wrap: nowrap; align-items: center; justify-content: space-between; gap: 4px; padding: 5px 8px; border-radius: 10px; background: #1a1c45; max-width: 100%; box-sizing: border-box; }
.lab { font-size: 11px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: #9fe3b8; flex-shrink: 0; }
.bt { display: flex; align-items: center; gap: 3px; font: inherit; font-size: 10.5px; color: var(--text-muted); background: none; border: 0; padding: 2px 3px; border-radius: 8px; cursor: pointer; white-space: nowrap; min-width: 0; }
.bt:disabled { cursor: default; }
.bt:focus-visible { outline: 2px solid #7fdca2; outline-offset: 1px; }
.bt img { height: 22px; width: auto; flex-shrink: 0; }
.bt i { font-style: normal; color: #d6d8e2; }
.bt.on, .bt.on i { color: #7fdca2; font-weight: 800; }
.bt.on img { filter: drop-shadow(0 0 6px #7fdca2); }
.bt.locked img { filter: brightness(0) invert(0.32) sepia(1) hue-rotate(190deg) saturate(2); opacity: 0.78; }
.bt.locked i { color: #9a9cab; }
.bt.link:hover i { color: #d6d8e2; text-decoration: underline; }
</style>
