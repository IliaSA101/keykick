/**
 * Тексты Дома из вида (`homeView`): ключи и числа → строки i18n. Чистые функции: экран подставляет готовое и ничего не считает.
 * Правила — `tools/mock-map/home-rules.mjs` (главная кнопка, замки), `home-parts.mjs` (табло, замок). Склонения — `i18n/plural`.
 */
import ruLeagues from '../../content/courses/ru/leagues.json';
import type { LeagueFrame } from '../../content/schema/leagues';
import yard from '../../content/yard.json';
import type { HomeInput, HouseView } from '../../engine/home';
import type { HomeView } from '../../engine/home/view';
import { streetName, streetOf } from '../../engine/home';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';

const t = ru.home;
const NB = ' ';
const num = (n: number): string => n.toLocaleString('ru-RU').replace(/\s/g, NB);

/** Подстановка `{x}` в строку i18n. */
export const fill = (s: string, vars: Record<string, string | number>): string => s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));

/** Число новых букв следующей лиги из каркаса курса (`leagues.json`); по умолчанию — следующая после `yard` (`district`). */
export function nextLeagueNewKeys(frames: readonly LeagueFrame[] = ruLeagues as LeagueFrame[], afterId = 'yard'): number {
  const i = frames.findIndex((f) => f.id === afterId);
  return (i >= 0 ? frames[i + 1]?.newKeys : undefined) ?? 0;
}

/** Склонение «N новых букв» для анонсов следующей лиги на Доме, Карте, Пути и в газете (076-Р3). */
export const newLettersVars = (n: number): { n: number; letters: string } => ({ n, letters: plural(n, t.newLetters) });

/** Анонс следующей лиги («12 новых букв и новые игры»): единая функция для Дома, Карты и Пути. */
export const regionAnnounceText = (n: number = nextLeagueNewKeys()): string => fill(t.regionAnnounce, newLettersVars(n));

/** Подстановка без двойных ёлочек `««…` / `…»»` (072 Т37): если значение уже содержит ёлочки, внешние `«{key}»` не добавляются. */
export function fillNoDoubleQuotes(tpl: string, vars: Record<string, string | number>, key = 'name'): string {
  const val = String(vars[key] ?? '');
  const safe = val.includes('«') || val.includes('»')
    ? tpl.replace(` «{${key}}»`, ` · {${key}}`).replace(`«{${key}}»`, `{${key}}`)
    : tpl;
  return fill(safe, vars);
}

/** «двор на <улица>» с неразрывным пробелом после «двор»: подпись не рвётся после первого слова. `street` — улица в родительном падеже. */
export const rivalName = (street: string): string => fill(t.rival, { street }).replace(' ', NB);
const whereOf = (home: boolean, street: number): string => fill(home ? t.homeGame : t.away, { rival: rivalName(streetName(street)) });

export interface MainText {
  /** Лента над кнопкой; вторая строка — метка вида урока. */
  lead: string;
  /** Вторая строка ленты без метки (конец Двора): отдельная часть, а не перенос по ширине. */
  lead2?: string;
  tag: { text: string; kind: '' | 'nt' } | null;
  action: string;
  where: string;
  /** Рекорд — отдельной строкой. */
  record: string;
}

/** Текст главной карточки по `MainAction`; `lessonName` — название урока из пакета. */
export function mainText(v: HomeView, lessonName: (n: number) => string): MainText {
  const m = v.main;
  const none = { tag: null, record: '' };
  if (m.kind === 'round') {
    const where = whereOf(m.home, m.street);
    const flag = t.flags[m.flag] ?? '';
    return { ...none, lead: fill(t.cupLead, { flag }), action: t.go, where: m.nextLesson === null ? where : `${where}${NB}·${NB}${fill(t.thenLesson, { n: m.nextLesson })}` };
  }
  if (m.kind === 'region') return { ...none, lead: fill(t.regionLead, { cup: m.cup === 'ours' ? '' : m.cup === 'silver' ? t.cupSilver : t.cupWaits }), action: t.region, where: fill(t.regionWhere, newLettersVars(nextLeagueNewKeys())) };
  if (m.kind === 'done') return { ...none, lead: t.doneLead, lead2: t.doneLead2, action: t.doneAction, where: t.doneWhere };
  if (m.kind === 'stars') return { ...none, lead: t.starsLead, action: t.stars2, where: fill(t.starsWhere, { missing: m.missing, from: m.from, to: m.to }) };
  const where = whereOf(m.home, m.street);
  const record = m.best > 0 ? fill(t.record, { n: m.best, signs: plural(m.best, t.signs) }) : '';
  const flag = m.waitingFlag === null ? '' : (t.flags[m.waitingFlag] ?? '');
  const tag = m.control ? { text: t.control, kind: '' as const } : m.friendly ? { text: t.friendly, kind: 'nt' as const } : null;
  return { lead: fill(t.lesson, { n: m.lesson, name: lessonName(m.lesson) }), tag, action: t.go, where: m.warm ? (flag === '' ? t.warm : fill(t.warmCup, { flag })) : where, record: m.warm ? '' : record };
}

/** Карточка Кубка: название, состояние, строка. */
export function cupText(v: HomeView): { state: string; sub: string } {
  const c = v.cup;
  if (c.key === 'flag') return { state: c.final ? t.cup.waitsFinal : fill(t.cup.waitsFlag, { flag: t.flags[c.flag] ?? '' }), sub: c.afterWarmup ? t.cup.afterWarm : t.cup.mainButton };
  if (c.key === 'ours') return { state: t.cup.ours, sub: t.cup.again };
  if (c.key === 'provided') return { state: c.data.key, sub: String(c.data.params?.sub ?? '') };
  return { state: t.cup.before, sub: t.cup.look };
}

/** Подписи таблички здания: строки и метка. */
export function houseText(h: HouseView): { rows: string[]; mark: string } {
  const mark = h.mark === 'new' ? t.markNew : h.mark === 'freshPaper' ? t.markPaper : '';
  if (h.lock) {
    if (h.lock.key === 'firstPaper') return { rows: [fill(t.firstPaper, { n: h.lock.n })], mark };
    const alt = h.lock.alt === 'day3' ? t.lockDay3 : t.lockNext;
    const n = h.lock.n;
    return { rows: fill(t.lockMatches, { n, matches: plural(n, t.matchesForms), alt }).split('|'), mark };
  }
  const s = h.sub;
  if (!s) return { rows: [], mark };
  const evText = s.event?.key === 'pendingPack' ? fill(ru.album.locker.openPack, { n: s.event.params?.n ?? 1 }) : (s.event?.key ?? '');
  const rows = s.key === 'afterMatch' ? [t.afterMatch] : s.key === 'tourWaits' ? [t.tourWaits] : s.key === 'emblem' ? [fill(t.emblem, { n: s.n ?? 0 })] : s.key === 'goldAward' ? [t.goldAward] : [evText];
  return { rows, mark };
}

/** Строка табличке стадиона: что дальше, и подпись к табло. */
export function stadiumText(v: HomeView, i: HomeInput): { line: string; note: string } {
  const g = v.stadium.ghost;
  const line = i.end ? t.built : g ? fill(t.next, { name: t.steps[g.id] ?? '', n: g.lesson }) : t.nextOpening;
  const tb = v.stadium.tablo;
  if (tb.kind === 'none') return { line, note: '' };
  const goal = tb.goal;
  const note = tb.kind === 'fans' ? (goal ? fill(t.tabloFansGoal, { n: num(tb.n) }) : t.tabloFans) : goal ? fill(t.tabloOverGoal, { n: num(tb.n) }) : t.tabloOver;
  return { line, note };
}

/** Мечта в шапке: подсказка (включая доступную открытую покупку Лавки, Момент 17), доля копилки и точка-индикатор `canBuy`. */
export function dreamText(v: HomeView): { text: string; pct: number; canBuy: boolean } {
  const d = v.dream;
  let base: string;
  let pct: number;
  if (d.kind === 'done') {
    base = t.dream.done;
    pct = 100;
  } else {
    const name = t.items[d.item] ?? d.item;
    if (d.kind === 'locked') {
      base = fill(t.dream.locked, { name, from: d.from });
      pct = d.pct;
    } else if (d.kind === 'buy') {
      base = fill(t.dream.buy, { name });
      pct = 100;
    } else {
      base = fill(t.dream.save, { name, left: d.left });
      pct = d.pct;
    }
  }
  const offer = v.shopOffer;
  if (!offer) return { text: base, pct, canBuy: v.canBuyShop };
  const offerName = t.items[offer.item] ?? offer.item;
  const extra = offer.canBuy ? fill(t.dream.openBuy, { name: offerName }) : fill(t.dream.openSave, { name: offerName, left: offer.left });
  return { text: `${base}\n${extra}`, pct, canBuy: v.canBuyShop };
}

/** Улица двора-соперника урока — для окна «что построят» и подсказок. */
export const streetOfLesson = (lesson: number): string => streetName(streetOf(lesson));
export const stepsOf = yard.steps;

/** Надпись на экране табло (макет compose_layers: «КУБОК» у пройденного Двора, счёт «3:1» с купленной анимацией гола, иначе число). */
export function tabloLine(tb: HomeView['stadium']['tablo'], cur: number): string {
  if (cur >= 33) return t.tabloCup;
  if (tb.goal) return t.tabloGoal;
  return `${tb.kind === 'over' ? '+' : ''}${num(tb.n)}`;
}
