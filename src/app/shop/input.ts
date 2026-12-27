/**
 * Вход экрана Лавки (067 Т12, ТЗ-3.6–3.10, 3.15; кадры Э2К.01–04): вещи каталога Двора в четырёх состояниях и мечта. Чистые функции
 * от входа Дома (`HomeInput`: урок, монеты, купленное — одно место, `app/home/input.ts`); покупка — `engine/shop/buy` (единственное
 * списание, `ref` покупки не даёт второго списания при двойном Enter). Ни хранилища, ни часов, ни Vue.
 */
import yard from '../../content/yard.json';
import { dreamOf, type HomeInput } from '../../engine/home';
import type { Wallet } from '../../engine/rewards/section';
import { ru } from '../../i18n/ru';
import { safeFromPath } from '../head/rewards';
import { buy, type BuyResult } from '../../engine/shop/buy';
import type { Shop } from '../../engine/shop/section';

/** `bought` — куплено · `can` — хватает монет · `save` — не хватает («ещё N») · `later` — ещё рано («с урока N»). */
export type ItemState = 'bought' | 'can' | 'save' | 'later';

export interface ShopItem {
  id: string;
  name: string;
  price: number;
  from: number;
  state: ItemState;
  /** Куплена ранее, но при ручном откате урока назад её ступень ещё не открыта (`cur < from`, Момент 22). */
  waiting: boolean;
  /** Сколько монет не хватает (0, если хватает). */
  left: number;
}

export interface ShopView {
  items: ShopItem[];
  /** Мечта (ТЗ-3.7); нет — всё куплено. */
  dream: ShopItem | null;
  /** Всё для двора куплено. */
  all: boolean;
}

export function shopView(i: HomeInput): ShopView {
  const items = yard.catalog.map((c): ShopItem => {
    const owned = i.bought.includes(c.id);
    const state: ItemState = owned ? 'bought' : i.cur < c.from ? 'later' : i.coins >= c.price ? 'can' : 'save';
    return { id: c.id, name: c.name, price: c.price, from: c.from, state, waiting: owned && i.cur < c.from, left: Math.max(0, c.price - i.coins) };
  });
  const d = dreamOf(i);
  const dream = d.kind === 'done' ? null : (items.find((x) => x.id === d.item) ?? null);
  return { items, dream, all: items.every((x) => x.state === 'bought') };
}

/** Что записать после «Купить»: разделы `wallet` и `shop`; не куплено (рано, мало монет, уже куплено) — записывать нечего. */
export function buyPatch(have: { wallet: Wallet; shop: Shop }, id: string, cur: number): { ok: BuyResult; patch: { wallet: Wallet; shop: Shop } | null } {
  const r = buy(have, id, { cur });
  return { ok: r.ok, patch: r.ok === 'ok' ? { wallet: r.save.wallet, shop: r.save.shop } : null };
}

/** Сумма в монетах с неразрывным пробелом: «30 монет» не рвётся на две строки. */
export const coin = (n: number): string => `${n}${String.fromCharCode(160)}${ru.shop.coin}`;

/** Разбивает строку с символом монеты `ru.shop.coin` на части для вставки `CoinIcon` (24.11 п. 5). */
export const coinParts = (text: string): string[] => text.split(ru.shop.coin);

/** Безопасный адрес возврата из Лавки (072 Т35, Момент 10; 073): только внутренний путь, не `/shop` и не `/awards`; иначе `/home`. */
export const safeShopFrom = (value: unknown): string => safeFromPath(value, ['/shop', '/awards']);

/** 10 дворовых превью Лавки, перекрашиваемых в цвета клуба (Момент 20); 2 пары бутс (`boots-yard`, `boots-box`) сохраняют свои цвета. */
export const SHOP_DECOR_IDS: ReadonlySet<string> = new Set([
  'gate-sticker',
  'center-circle',
  'seats-club',
  'net-flags',
  'graffiti',
  'drum',
  'banner',
  'garland',
  'goal-anim',
  'yard-whole',
]);
export const isShopDecorId = (id: string): boolean => SHOP_DECOR_IDS.has(id);

/** Адрес Лавки с источником перехода из `ScreenHead`; для `/home` и самой Лавки лишний query не вешаем. */
export function shopAddress(from: string): string {
  const safe = safeShopFrom(from);
  return safe === '/home' ? '/shop' : `/shop?from=${encodeURIComponent(safe)}`;
}

export interface ShopSelection {
  /** Выбранная вещь для инспектора слева; `null` — сводный вид «Всё для двора куплено». */
  item: ShopItem | null;
  /** Индекс выбранной карточки в `view.items` или `-1` для сводного вида. */
  index: number;
}

/**
 * Выбор вещи для левого инспектора Лавки (073 Т4):
 * явно кликнутая/выбранная стрелками карточка → иначе текущая «Мечта» → иначе `-1` (сводный вид `yard-whole`).
 */
export function resolveShopSelection(view: ShopView, pickedId: string | null): ShopSelection {
  if (pickedId !== null) {
    const idx = view.items.findIndex((x) => x.id === pickedId);
    if (idx >= 0) return { item: view.items[idx]!, index: idx };
  }
  if (view.dream !== null) {
    const idx = view.items.findIndex((x) => x.id === view.dream!.id);
    if (idx >= 0) return { item: view.items[idx]!, index: idx };
  }
  return { item: null, index: -1 };
}

export type ShopBadgeKind = 'dream' | 'bought' | 'later' | 'can';

/** Статус-бейдж выбранной вещи для `#lab` инспектора слева (073 Т4). */
export function shopBadgeKind(item: ShopItem, dreamId: string | null): ShopBadgeKind {
  if (item.id === dreamId) return 'dream';
  if (item.state === 'bought') return 'bought';
  if (item.state === 'later') return 'later';
  return 'can';
}
