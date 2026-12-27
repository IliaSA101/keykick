<script setup lang="ts">
/**
 * Лавка двора (067 Т12, ТЗ-3.6–3.10; витрина-инспектор 1:1 — 073 Т4, Момент 3):
 * над размытым двором ребёнка (067-Р13) на общем каркасе `ShowcaseLayout` — слева живой инспектор
 * выбранной вещи (по умолчанию текущая «Мечта», а когда всё куплено — сводный вид `yard-whole`),
 * справа сетка 4×3 из 11 кликабельных карточек. Стрелки и Enter делегированы `ShowcaseLayout`;
 * «Купить N ●» на карточке справа открывает подтверждение в 1 шаг; Esc — возврат на экран-источник.
 */
import { computed, inject, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { fill } from '../../app/home/texts';
import { useHomeInput } from '../../app/home/useHomeInput';
import { buyPatch, coin, coinParts, resolveShopSelection, safeShopFrom, shopBadgeKind, shopView, type ShopItem } from '../../app/shop/input';
import HomeBackdrop from '../../components/home/HomeBackdrop.vue';
import { useStageWidth } from '../../components/home/useStageWidth';
import CoinIcon from '../../components/kit/CoinIcon.vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import ScreenHead from '../../components/league/ScreenHead.vue';
import { isNarrowStage } from '../../components/shell/stageScale';
import ShowcaseLayout from '../../components/showcase/ShowcaseLayout.vue';
import { clubDef, type Club } from '../../engine/club/section';
import type { Wallet } from '../../engine/rewards/section';
import { shopDef, type Shop } from '../../engine/shop/section';
import { ru } from '../../i18n/ru';
import ShopConfirm from './ShopConfirm.vue';
import ShopGrid from './ShopGrid.vue';
import ShopThumb from './ShopThumb.vue';

const t = ru.shop;
const W = useStageWidth();
const route = useRoute();
const router = useRouter();
const backTo = computed(() => safeShopFrom(route.query.from));
const goBack = (): void => void router.push(backTo.value);
const { session, input, data } = useHomeInput();
const club = computed<Club>(() => data<Club>('club', clubDef.empty()));
const view = computed(() => (input.value ? shopView(input.value) : null));
/** 1024: узкий инспектор 226 px и компактные карточки справа. */
const narrow = computed(() => isNarrowStage(W.value));
const editable = computed(() => session.status.value === 'ok');
/** Стенд кадров: вещь, чьё подтверждение открыто на кадре (Э2К.03); в игре — null. */
const stand = inject<(() => { ask?: string }) | null>('kk-shop-stand', null)?.() ?? null;
const asking = ref<ShopItem | null>(null);
const pickedId = ref<string | null>(null);
const selection = computed(() => (view.value ? resolveShopSelection(view.value, pickedId.value) : { item: null, index: -1 }));
const selected = computed(() => selection.value.item);

const badge = computed(() => {
  const item = selected.value;
  if (!item) return { kind: 'bought' as const, text: t.allLabel };
  const kind = shopBadgeKind(item, view.value?.dream?.id ?? null);
  if (kind === 'dream') return { kind, text: t.dreamLabel };
  if (kind === 'bought') return { kind, text: item.waiting ? fill(t.boughtLater, { n: item.from }) : t.bought };
  if (kind === 'later') return { kind, text: fill(t.from, { n: item.from }) };
  return { kind, text: t.availableLabel };
});

watch(view, (v) => {
  if (v && stand?.ask !== undefined && asking.value === null) asking.value = v.items.find((x) => x.id === stand.ask && x.state === 'can') ?? null;
}, { immediate: true });

function onSelect(index: number): void {
  const item = view.value?.items[index];
  if (item) pickedId.value = item.id;
}
function onActivate(): void {
  if (selected.value?.state === 'can') ask(selected.value.id);
}
function ask(id: string): void {
  if (!editable.value) return;
  const found = view.value?.items.find((x) => x.id === id && x.state === 'can') ?? null;
  if (!found) return;
  if (view.value?.dream?.id !== found.id) pickedId.value = found.id;
  asking.value = found;
}
/** Только что купленный предмет (Ц2.8, 300 мс): подпрыг карточки без блокировки ввода и без запуска на стенде. */
const justBought = ref<string | null>(null);
let boughtTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
/** «Купить» в окне: одна запись wallet + shop; не вышло (рано, мало монет, уже куплено) — окно просто закрывается. */
function confirm(): void {
  const item = asking.value;
  asking.value = null;
  if (!item || !input.value) return;
  const r = buyPatch({ wallet: data<Wallet>('wallet', { coins: 0, rest: 0, paid: [] }), shop: data<Shop>(shopDef.name, shopDef.empty()) }, item.id, input.value.cur);
  if (r.patch && session.save(r.patch).ok && stand === null) {
    justBought.value = item.id;
    globalThis.clearTimeout(boughtTimer);
    boughtTimer = globalThis.setTimeout(() => void (justBought.value = null), 340);
  }
}
function onKey(e: KeyboardEvent): void {
  if (e.defaultPrevented) return; // окно покупки уже закрыло себя этим Esc
  if (e.key === 'Escape' && asking.value === null) goBack();
}
onMounted(() => globalThis.addEventListener('keydown', onKey));
onUnmounted(() => {
  globalThis.clearTimeout(boughtTimer);
  globalThis.removeEventListener('keydown', onKey);
});
</script>

<template>
  <main class="shop">
    <HomeBackdrop
      v-if="input"
      mode="scene"
      :input="input"
      :kit="club.kit"
    />
    <ScreenHead
      :title="t.title"
      :chips="[`${ru.kit.back} · ${ru.kit.esc}`]"
      :input="input"
      sub="club"
      :coins-link="false"
      @chip="goBack"
    />
    <ShowcaseLayout
      v-if="view && input"
      :count="view.items.length"
      :cols="4"
      :selected-index="selection.index"
      :narrow="narrow"
      :modal-open="asking !== null"
      @select="onSelect"
      @activate="onActivate"
    >
      <template #lab>
        <span
          class="badge"
          :class="badge.kind"
        >{{ badge.text }}</span>
      </template>
      <template #preview>
        <ShopThumb
          :id="selected ? selected.id : 'yard-whole'"
          square
          :off="selected?.state === 'later'"
          :kit="club.kit"
          :club-city="club.city"
          :club-name="club.name"
        />
      </template>
      <template #info>
        <template v-if="selected">
          <h2 class="title">
            {{ selected.name }}
          </h2>
          <p class="desc">
            {{ t.desc[selected.id] ?? t.where[selected.id] }}
          </p>
          <template v-if="selected.state !== 'bought'">
            <div class="bar">
              <u :style="{ width: `${Math.min(100, Math.round((input.coins / selected.price) * 100))}%` }" />
            </div>
            <p class="num">
              <template
                v-for="(p, i) in coinParts(selected.state === 'can' ? fill(t.dreamCan, { price: coin(selected.price) }) : fill(t.dreamSaved, { coins: coin(input.coins), price: selected.price }))"
                :key="i"
              >
                <CoinIcon
                  v-if="i"
                  :size="14"
                />{{ p }}
              </template>
            </p>
            <p
              v-if="selected.state !== 'can'"
              class="muted"
            >
              <template
                v-for="(p, i) in coinParts(selected.state === 'later' ? fill(input.coins >= selected.price ? t.dreamEnoughFrom : t.from, { n: selected.from }) : fill(t.dreamSaving, { n: coin(selected.left) }))"
                :key="i"
              >
                <CoinIcon
                  v-if="i"
                  :size="13"
                />{{ p }}
              </template>
            </p>
          </template>
          <p
            v-else
            class="muted"
          >
            {{ t.where[selected.id] }}
          </p>
        </template>
        <template v-else>
          <h2 class="title">
            {{ t.allTitle }}
          </h2>
          <p class="desc">
            {{ t.allText }}
          </p>
        </template>
      </template>
      <template #action>
        <KeyButton
          v-if="selected && selected.state === 'can'"
          primary
          md
          v-bind="asking ? {} : { sub: ru.kit.enter }"
          :state="editable ? undefined : 'off'"
          @click="ask(selected.id)"
        >
          {{ t.buy }} {{ selected.price }}&nbsp;<CoinIcon :size="15" />
        </KeyButton>
        <p class="tiny">
          {{ ru.showcase.navHint }}
        </p>
      </template>
      <ShopGrid
        :items="view.items"
        :dream="view.dream?.id ?? null"
        :selected-index="selection.index"
        :locked="!editable"
        :height="narrow ? 52 : 70"
        :focus="asking?.id"
        :just-bought="justBought"
        :static-motion="stand !== null"
        :kit="club.kit"
        :club-city="club.city"
        :club-name="club.name"
        @select="onSelect"
        @buy="ask"
      />
    </ShowcaseLayout>
    <ShopConfirm
      v-if="asking && input"
      :item="asking"
      :coins="input.coins"
      :kit="club.kit"
      :club-city="club.city"
      :club-name="club.name"
      @buy="confirm"
      @close="asking = null"
    />
  </main>
</template>

<style scoped>
.shop { position: absolute; inset: 0; overflow: hidden; }
.badge.later { color: #c9c6ec; }
.badge.can { color: #f6d57a; }
.title { margin: 2px 0 0; font-size: 20px; line-height: 1.15; }
.desc { margin: 2px 0 0; font-size: 13px; line-height: 1.32; color: var(--text-muted); }
.muted { margin: 0; font-size: 12.5px; color: var(--text-muted); }
.tiny { margin: 0; font-size: 11px; color: var(--text-muted); }
.num { margin: 2px 0 0; font-size: 13px; font-weight: 800; }
.bar { height: 8px; margin: 5px 0 2px; border-radius: 5px; background: #22265b; overflow: hidden; }
.bar u { display: block; height: 100%; background: #7fdca2; }
</style>
