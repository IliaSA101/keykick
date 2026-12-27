/**
 * Правила Дома (065-Т5, 065-Р11): перенос `tools/mock-map/home-rules.mjs` в чистые функции «вход → ключи и числа».
 * Равенство с макетом на всех состояниях `S` и `kids.json` держит `tests/home/rules.test.ts` (К5).
 * Главная кнопка — одна на экран: ранний неначатый раунд Кубка; иначе следующий урок; после 32 — «В Район» или «За звёздами».
 */
import cfg from '../../content/yard.json';
import type { CupCard, Dream, HomeInput, HouseId, HouseView, MainAction, ShopOffer } from './input';
import { isAway, isControl, isHomeRound, lessonsOf, stageOf, streetOf, YARD_LESSONS } from './yard';

const starsOf = (i: HomeInput, lesson: number): number => i.stars[lesson] ?? 0;

/** Сколько звёзд не хватает двору, где ★★★ ещё нет: «приглашение к золоту» (ТЗ-4.8). */
export function goldHint(i: HomeInput): { missing: number; from: number; to: number } {
  const first = Array.from({ length: YARD_LESSONS }, (_, k) => k + 1).find((l) => starsOf(i, l) < 3) ?? 1;
  const ls = lessonsOf(stageOf(first));
  return { missing: ls.reduce((a, l) => a + 3 - Math.min(3, starsOf(i, l)), 0), from: ls[0]!, to: ls[ls.length - 1]! };
}

/** Какая карточка Кубка на Доме (ТЗ-1.5); `round` — раунд на главной кнопке. */
export function cupCard(i: HomeInput): CupCard {
  if (i.round !== null) return { key: 'flag', flag: i.round, final: i.round === cfg.rounds[cfg.rounds.length - 1], afterWarmup: i.pause5 };
  if (i.end) return { key: 'ours' };
  return i.extras.cup ? { key: 'provided', data: i.extras.cup } : { key: 'before' };
}

/** Главная кнопка Дома (023-Р32, Б1 с правкой pass3). */
export function mainAction(i: HomeInput): MainAction {
  const n = i.cur;
  if (i.round !== null && !i.pause5) {
    return { kind: 'round', flag: i.round, home: isHomeRound(i.round), street: streetOf(i.round), nextLesson: n > YARD_LESSONS ? null : n };
  }
  if (n > YARD_LESSONS) {
    if (i.region) return { kind: 'region', cup: i.end ? 'ours' : i.extras.silver === true ? 'silver' : 'waits' };
    const hint = goldHint(i);
    return hint.missing === 0 ? { kind: 'done' } : { kind: 'stars', ...hint };
  }
  return {
    kind: 'lesson',
    lesson: n,
    control: isControl(n),
    friendly: i.friendly,
    home: !isAway(n),
    street: streetOf(n),
    best: i.best,
    warm: i.pause5,
    waitingFlag: i.pause5 ? i.round : null,
  };
}

/** Мечта в шапке (ТЗ-10.1, Момент 17): в день 1 — наклейка, пока не куплена; дальше ближайшая некупленная вещь дороже порога. Процент накопления всегда честный. */
export function dreamOf(i: HomeInput): Dream {
  const first = cfg.catalog[0];
  const pick = i.day === 1 && first && !i.bought.includes(first.id) ? first : cfg.catalog.find((c) => c.price > cfg.dream.above && !i.bought.includes(c.id));
  if (!pick) return { kind: 'done', pct: 100 };
  const pct = Math.min(100, Math.round((i.coins / pick.price) * 100));
  if (i.cur < pick.from) return { kind: 'locked', item: pick.id, from: pick.from, pct };
  if (i.coins >= pick.price) return { kind: 'buy', item: pick.id, pct: 100 };
  return { kind: 'save', item: pick.id, left: pick.price - i.coins, pct };
}

/** Есть ли в Лавке на текущем уроке хотя бы одна открытая некупленная вещь, на которую уже хватает монет (точка-индикатор на чипе монет, Момент 17). */
export function canBuyAnyShop(i: HomeInput): boolean {
  return cfg.catalog.some((c) => i.cur >= c.from && !i.bought.includes(c.id) && i.coins >= c.price);
}

/**
 * Доп. подсказка чипа монет о доступной открытой вещи Лавки (Момент 17):
 * 1) открытая некупленная вещь, на которую уже хватает монет (отличная от уже открытой Мечты);
 * 2) иначе при закрытой Мечте — ближайшая открытая некупленная вещь, до которой копить меньше, чем до Мечты.
 */
export function openShopOffer(i: HomeInput, dream: Dream = dreamOf(i)): ShopOffer | null {
  const open = cfg.catalog.filter((c) => i.cur >= c.from && !i.bought.includes(c.id));
  if (open.length === 0) return null;
  const dreamOpenId = dream.kind === 'buy' || dream.kind === 'save' ? dream.item : null;
  const buyable = open.find((c) => i.coins >= c.price && c.id !== dreamOpenId);
  if (buyable) return { item: buyable.id, canBuy: true, left: 0 };
  if (dream.kind !== 'locked') return null;
  const dreamItem = cfg.catalog.find((c) => c.id === dream.item);
  if (!dreamItem) return null;
  const dreamLeft = Math.max(0, dreamItem.price - i.coins);
  const nearer = open
    .filter((c) => c.id !== dream.item && c.price - i.coins > 0 && c.price - i.coins < dreamLeft)
    .sort((a, b) => a.price - b.price)[0];
  return nearer ? { item: nearer.id, canBuy: false, left: nearer.price - i.coins } : null;
}

/** Свежий выпуск газеты — «вышел сегодня» (023-Р35а): живёт до конца дня вехи и после первого матча дня. */
export const paperFresh = (i: HomeInput): boolean => i.extras.paperDay != null && i.extras.paperDay === i.day && i.matchesToday >= 1;

/** С этого урока метка свежего выпуска живёт на Стенгазете Дома, а не в Музее (049-Р37) — порог стенда, одно место. */
export const PAPER_MARK_HOME_CUR = 31;
/** Метка «свежий» в Музее: выпуск свежий и урок до порога (с него метка — на Стенгазете Дома). */
export const paperFreshMark = (i: HomeInput): boolean => paperFresh(i) && i.cur < PAPER_MARK_HOME_CUR;
/** Музей уже отсылает к Стенгазете Дома (подпись «свежий — на Стенгазете»). */
export const paperMarkOnHome = (i: HomeInput): boolean => i.cur >= PAPER_MARK_HOME_CUR;

/** Табличка «Район строится» над аркой: с урока 25; в конце Двора (главная — «На карту», 068-Р9) её нет — то же сообщает нижняя карточка. */
export const regionSignShown = (i: HomeInput, main: MainAction): boolean => i.cur >= 25 && main.kind !== 'done';

/** Табличка здания (Б3, 35, 41, 42): замок ТЗ-1.9, «после матча», событие дня, эмблема, метка; метка «новое» от праздника (071 Т7) — на открытое здание без своей метки. */
export function houseState(id: HouseId, i: HomeInput): HouseView {
  const h = houseBase(id, i);
  return i.extras.fresh?.includes(id) === true && h.lock === null && h.mark === '' ? { ...h, mark: 'new' } : h;
}

function houseBase(id: HouseId, i: HomeInput): HouseView {
  const none: HouseView = { lock: null, sub: null, mark: '' };
  const ev = i.extras.events?.[id];
  const mt = i.matchesToday;
  if (id === 'school') {
    const { day, matches } = cfg.locks.school;
    const left = matches - i.played;
    // как у Базы (ТЗ-10.1, 048-Р32): открывает день ИЛИ матчи — 4 матча в 1-й день тоже
    // метка «новое» — только если вчера Школа была закрыта: на входе 2-го дня без матчей `played` — итог 1-го дня (071 Т11)
    if (i.day < day && left > 0) return { ...none, lock: { key: 'matches', n: left, alt: 'next' } };
    if (mt === 0) return { ...none, sub: { key: 'afterMatch' }, mark: i.day === cfg.locks.newMarkDay.school && left > 0 ? 'new' : '' };
    return { ...none, sub: ev ? { key: 'event', event: ev } : i.extras.tourWaits === true ? { key: 'tourWaits' } : { key: 'emblem', n: i.extras.emblemN ?? 0 } };
  }
  if (id === 'locker') return { ...none, sub: ev ? { key: 'event', event: ev } : null };
  if (id === 'base') {
    const { day, matches } = cfg.locks.base;
    const left = matches - i.played;
    if (i.day < day && left > 0) return { ...none, lock: { key: 'matches', n: left, alt: i.day < 2 ? 'day3' : 'next' } };
    // без ежедневного «после матча» (076-Р1 Момент 1); метка «новое» на 3-й день — если вчера База была закрыта (`left > 0`, как у Школы)
    return { ...none, sub: ev ? { key: 'event', event: ev } : null, mark: i.day === cfg.locks.newMarkDay.base && left > 0 ? 'new' : '' };
  }
  if (i.end) return { ...none, sub: { key: 'goldAward' } };
  if ((i.extras.papers ?? 0) < 1) return { ...none, lock: { key: 'firstPaper', n: cfg.papers.firstCur - 1, alt: null } };
  return { ...none, sub: ev ? { key: 'event', event: ev } : null, mark: paperFreshMark(i) ? 'freshPaper' : '' };
}

/** Замок ТЗ-1.9 одной функцией: «Школа» и «База» открыты. */
export const systemOpen = (id: 'school' | 'base', i: HomeInput): boolean => houseState(id, i).lock === null;
