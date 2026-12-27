/**
 * Полноэкранный зал «Награды Двора» `#/awards` (073 Т5, Моменты 4, 5 ч. 3, 6; 074 Т3, Момент 13; 076 Т4a, Момент 7): из `milestonesView` собирает
 * сетку 4×3 (10 карточек: 5 вех звёзд до `60 ★`, затем `70 ★ · Золотой стадион` на индексе 5, `80 ★` и `96 ★`, затем 2 вехи болельщиков), данные инспектора 1:1 для любой выбранной карточки,
 * защиту от петли `Esc` (`safeAwardsFrom`) и мягкий редирект старых ссылок `?win=stars|fans`.
 */
import type { LocationQueryRaw } from 'vue-router';
import type { ArtKey } from '../../art/assets';
import type { FanStep, FanStepId, MilestonesView, StarStep, StarStepId } from '../../engine/home/milestones';
import { ru } from '../../i18n/ru';
import { fill } from '../home/texts';
import { withWindow } from './windows';

export type RewardTab = 'stars' | 'fans';

/** Стенд кадров для `#/awards` (лежит в `app/head/`, чтобы `FrameStand.vue` не импортировал из `screens/awards`). */
export interface AwardsStand {
  tab?: RewardTab;
  selected?: number;
}

/** Что нарисовать в превью: форма клуба (призовая или клубная, ракурс спереди/сзади) или картинка (с квадратом 1:1 и перекраской). */
export type Thumb =
  | {
      kind: 'shirt';
      prize: string | null;
      stars: number;
      /** Ракурс по умолчанию: `'back'` для `80 ★` (две звезды на спине), иначе `'front'`. */
      defaultView?: 'front' | 'back';
      /** Показывать переключатель «Спереди / Сзади» в инспекторе `1:1` (формы со знаками на спине: `10 ★`, `80 ★`). */
      flippable?: boolean;
    }
  | {
      kind: 'art';
      /** Прямоугольный арт `520×274` для плитки `3×3`. */
      art: ArtKey;
      /** Квадратный арт `520×520` для инспектора `1:1` (если отличается от плитки). */
      sq?: ArtKey;
      /** Перекрашивать в цвета клуба через `sceneThumbSprite(src, decorOf(kit))` (сцены трибун болельщиков). */
      repaint?: boolean;
      /** Наложение латунной таблички «Идеальный двор» поверх белой тумбы Музея (077-Р3, Момент 13). */
      plaque?: boolean;
    };

export interface Showcase {
  scale: RewardTab;
  lab: string;
  thumb: Thumb;
  title: string;
  sub: string;
  pct: number;
  num: string;
  left: string;
  note: string;
  /** Живой список для инспектора (`70 ★ · Золотой стадион`: 10 ступеней с отметкой позолоты); у прочих нет. */
  list?: { name: string; done: boolean }[];
}

export interface RewardTile {
  id: string;
  scale: RewardTab;
  /** Число на значке: порог звёзд или болельщиков (звезду и значок толпы рисует вид). */
  badge: string;
  name: string;
  where: string;
  foot: string;
  mode: 'done' | 'focus' | 'locked';
  thumb: Thumb;
  /** Полное описание для левого инспектора `1:1` при выборе этой карточки. */
  detail: Showcase;
}

export interface RewardsVm {
  showcase: Showcase;
  defaultIndex: number;
  tiles: RewardTile[];
  cup: boolean;
  allStars: number;
}

const t = ru.rewards;
const NB = String.fromCharCode(160);
/** Число с пробелом-разделителем тысяч, который не переносится: «18 400». */
export const numNb = (n: number): string => n.toLocaleString('ru-RU').replace(/\s/g, NB);

/** Безопасный внутренний адрес возврата (073): отвергает чужие/протокольные URL и перечисленные пути `exclude`; иначе `/home`. */
export function safeFromPath(value: unknown, exclude: readonly string[]): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/home';
  const path = value.split(/[?#]/, 1)[0] ?? '';
  return path === '' || exclude.includes(path) ? '/home' : value;
}

/** Безопасный адрес возврата из `#/awards` (073 Т5): отвергает `/awards`, `/shop` и чужие пути; по умолчанию `/home`. */
export const safeAwardsFrom = (value: unknown): string => safeFromPath(value, ['/awards', '/shop']);

/** Вкладка наград из query-параметра: `'fans'` или `'stars'` по умолчанию. */
export const awardsTabOf = (value: unknown): RewardTab => (value === 'fans' ? 'fans' : 'stars');

/** Query для перехода на `#/awards` с сохранением исходного `from` (для `/home` лишний `from` не пишем). */
export function awardsQuery(tab: RewardTab, from: unknown): { tab: RewardTab; from?: string } {
  const safe = safeAwardsFrom(from);
  return safe === '/home' ? { tab } : { tab, from: safe };
}

/** Мягкий редирект старых ссылок `?win=stars|fans` на полноэкранный `#/awards` с сохранением исходного экрана. */
export function legacyAwardsRedirect(to: {
  path: string;
  query: LocationQueryRaw;
}): { path: '/awards'; query: { tab: RewardTab; from?: string }; replace: true } | null {
  const w = to.query.win;
  if (w !== 'stars' && w !== 'fans') return null;
  const rest = withWindow(to.query, null);
  const qs = new URLSearchParams(
    Object.entries(rest).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : [])),
  ).toString();
  const origin = qs ? `${to.path}?${qs}` : to.path;
  return { path: '/awards', query: awardsQuery(w, origin), replace: true };
}

const STAR_THUMB: Record<StarStepId, (stars: number) => Thumb> = {
  chest: (stars) => ({ kind: 'shirt', prize: null, stars, defaultView: 'front', flippable: true }),
  kant: (stars) => ({ kind: 'shirt', prize: null, stars }),
  form1: (stars) => ({ kind: 'shirt', prize: 'p-star1', stars }),
  sector: () => ({ kind: 'art', art: 'awardStarSector', sq: 'awardStarSectorSq' }),
  sparks: () => ({ kind: 'art', art: 'awardEntrySparks', sq: 'awardEntrySparksSq' }),
  form2: (stars) => ({ kind: 'shirt', prize: 'p-star2', stars, defaultView: 'back', flippable: true }),
  plaque: () => ({ kind: 'art', art: 'albumMuseumGold', plaque: true }),
};

const FAN_THUMB: Record<FanStepId, Thumb> = {
  stand: { kind: 'art', art: 'awardFullStand', sq: 'awardFullStandSq', repaint: true },
  sector: { kind: 'art', art: 'shopYardWhole', sq: 'shopYardWholeSq', repaint: true },
};

/** Превью «Золотого стадиона»: слои золотых ступеней Карты (`e2b-gold-*.webp`) — старшая позолоченная, до первой — первая. */
const GOLD_ART: readonly ArtKey[] = ['mapGold1', 'mapGold2', 'mapGold3', 'mapGold4', 'mapGold5', 'mapGold6', 'mapGold7', 'mapGold8', 'mapGold9', 'mapGold10'];
export const goldThumb = (ms: MilestonesView): Thumb => {
  const top = ms.gold.steps.reduce((a, s) => (s.gold ? s.k : a), 1);
  return { kind: 'art', art: GOLD_ART[top - 1] ?? 'mapGold1' };
};

const pct = (n: number, to: number): number => (to > 0 ? Math.max(0, Math.min(100, Math.round((n / to) * 100))) : 100);

/** Индекс карточки `70 ★ · Золотой стадион` в сетке 4×3 (между `60 ★` на индексе 4 и `80 ★` на индексе 6). */
const GOLD_INDEX = 5;

/** Ближайшая цель шкалы звёзд — «Золотой стадион» (`60..69 ★`, т. е. первые 5 вех до `60 ★` получены, а `gold` ещё закрыт). */
const isGoldNext = (ms: MilestonesView): boolean => !ms.gold.open && ms.stars.steps.slice(0, GOLD_INDEX).every((s) => s.state === 'done');

/** Карточка `70 ★ · Золотой стадион` (074 Т3, Момент 13; 076 Т4a, Момент 7): статус «золотых: K из 10» и живой список ступеней в инспекторе. */
export function goldTile(ms: MilestonesView, stepName: (id: string) => string, focus = false): RewardTile {
  const g = ms.gold;
  const x = t.gold;
  const vars = { k: g.n, all: g.of, from: g.from };
  const thumb = goldThumb(ms);
  const left = Math.max(0, g.from - ms.stars.n);
  return {
    id: 'gold',
    scale: 'stars',
    badge: String(g.from),
    name: x.name,
    where: x.where,
    foot: g.open ? fill(x.foot, vars) : fill(t.starLeft, { n: left }),
    mode: g.open ? 'done' : focus ? 'focus' : 'locked',
    thumb,
    detail: {
      scale: 'stars',
      lab: g.open ? t.lab.got : focus ? t.lab.stars : t.lab.starsLocked,
      thumb,
      title: x.title,
      sub: x.sub,
      pct: g.open ? pct(g.n, g.of) : pct(ms.stars.n, g.from),
      num: g.open ? fill(x.num, vars) : fill(t.starNum, { n: ms.stars.n, to: g.from, left }),
      left: !g.open ? fill(x.foot, vars) : g.n >= g.of ? x.all : fill(x.left, { n: g.of - g.n }),
      note: fill(x.note, vars),
      list: g.steps.map((s) => ({ name: s.id === null ? x.last : stepName(s.id), done: s.gold })),
    },
  };
}

/** Индекс карточки по умолчанию для вкладки: ближайшая неоткрытая веха или последняя открытая; сетка `4×3` (076 Т4a): `goldTile` на индексе 5 (`70 ★`). */
export function defaultSelectedIndex(ms: MilestonesView, tab: RewardTab): number {
  const starsLen = ms.stars.steps.length + 1;
  const at = (k: number): number => (k >= GOLD_INDEX ? k + 1 : k);
  if (tab === 'stars') {
    if (isGoldNext(ms)) return GOLD_INDEX;
    const idx = ms.stars.next ? ms.stars.steps.findIndex((s) => s.id === ms.stars.next?.id) : -1;
    return idx >= 0 ? at(idx) : Math.max(0, starsLen - 1);
  }
  const idx = ms.fans.next ? ms.fans.steps.findIndex((s) => s.id === ms.fans.next?.id) : -1;
  return starsLen + (idx >= 0 ? idx : Math.max(0, ms.fans.steps.length - 1));
}

function starDetail(ms: MilestonesView, step: StarStep, vars: Record<string, string | number>, isNext: boolean, allDone: boolean): Showcase {
  const x = t.stars[step.id];
  const done = ms.stars.steps.filter((s) => s.state === 'done').length;
  const isDone = step.state === 'done';
  const lab = isDone ? (allDone ? t.lab.starsDone : t.lab.got) : isNext ? t.lab.stars : t.lab.starsLocked;
  const num = isDone
    ? fill(t.starAllNum, { n: allDone ? ms.stars.n : step.stars })
    : fill(t.starNum, { n: ms.stars.n, to: step.stars, left: Math.max(0, step.stars - ms.stars.n) });
  return {
    scale: 'stars',
    lab,
    thumb: STAR_THUMB[step.id](step.stars),
    title: fill('title' in x ? x.title : x.name, vars),
    sub: fill(x.sub, vars),
    note: fill(x.note, vars),
    pct: isDone ? 100 : pct(ms.stars.n, step.stars),
    num,
    left: allDone ? t.starAll : fill(t.starOpen, { k: done, all: ms.stars.steps.length }),
  };
}

function fanDetail(ms: MilestonesView, step: FanStep, vars: Record<string, string | number>, isNext: boolean, allDone: boolean): Showcase {
  const x = t.fans[step.id];
  const isDone = step.state === 'done';
  const lab = isDone ? (allDone ? t.lab.fansDone : t.lab.got) : isNext ? t.lab.fans : t.lab.fansLocked;
  const leftFans = Math.max(0, step.fans - ms.fans.n);
  const needStars = step.needStars === null ? 0 : Math.max(0, step.needStars - ms.stars.n);
  const left = isDone
    ? allDone
      ? t.fanAll
      : t.got
    : needStars > 0 && leftFans === 0
      ? fill(t.fanOnlyStars, { need: needStars })
      : needStars > 0
        ? fill(t.fanLeftNeed, { left: numNb(leftFans), need: needStars })
        : step.id === 'sector'
          ? fill(t.fanLeftOk, { left: numNb(leftFans), n: ms.stars.n, need: step.needStars ?? 0 })
          : fill(t.fanLeft, { left: numNb(leftFans) });
  return {
    scale: 'fans',
    lab,
    thumb: FAN_THUMB[step.id],
    title: fill(x.name, vars),
    sub: fill(x.sub, vars),
    note: fill(x.note, vars),
    pct: isDone ? 100 : pct(ms.fans.n, step.fans),
    num: isDone ? fill(t.fanAllNum, { n: numNb(ms.fans.n) }) : fill(t.fanNum, { n: numNb(ms.fans.n), to: numNb(step.fans) }),
    left,
  };
}

export function rewardsOf(ms: MilestonesView, tab: RewardTab, club: string, stepName: (id: string) => string = (id) => id): RewardsVm {
  const last = ms.fans.steps[ms.fans.steps.length - 1];
  const sector = ms.fans.steps.find((s) => s.id === 'sector');
  const vars = { club, total: numNb(last?.fans ?? 0), need: sector?.needStars ?? 0 };
  const goldNext = isGoldNext(ms);
  const focus = tab === 'stars' ? (goldNext ? null : ms.stars.next?.id) : ms.fans.next?.id;
  const allStarsDone = ms.stars.next === null;
  const allFansDone = ms.fans.next === null;

  const starTiles = ms.stars.steps.map((s): RewardTile => {
    const x = t.stars[s.id];
    const isNext = !goldNext && s.id === ms.stars.next?.id;
    return {
      id: s.id,
      scale: 'stars',
      badge: String(s.stars),
      name: fill(x.name, vars),
      where: fill(x.where, vars),
      foot: s.state === 'done' ? t.got : fill(t.starLeft, { n: s.stars - ms.stars.n }),
      mode: s.state === 'done' ? 'done' : s.id === focus && tab === 'stars' ? 'focus' : 'locked',
      thumb: STAR_THUMB[s.id](s.stars),
      detail: starDetail(ms, s, vars, isNext, allStarsDone),
    };
  });

  const fanTiles = ms.fans.steps.map((s): RewardTile => {
    const x = t.fans[s.id];
    const needy = s.needStars !== null && ms.stars.n < s.needStars;
    const isNext = s.id === ms.fans.next?.id;
    return {
      id: s.id,
      scale: 'fans',
      badge: numNb(s.fans),
      name: fill(x.name, vars),
      where: fill(x.where, vars),
      foot: s.state === 'done' ? t.got : fill(needy ? t.fanFootNeed : t.fanFoot, { n: numNb(ms.fans.n), to: numNb(s.fans), need: s.needStars ?? 0 }),
      mode: s.state === 'done' ? 'done' : s.id === focus && tab === 'fans' ? 'focus' : 'locked',
      thumb: FAN_THUMB[s.id],
      detail: fanDetail(ms, s, vars, isNext, allFansDone),
    };
  });

  const tiles = [
    ...starTiles.slice(0, GOLD_INDEX),
    goldTile(ms, stepName, tab === 'stars' && goldNext),
    ...starTiles.slice(GOLD_INDEX),
    ...fanTiles,
  ];
  const defaultIndex = defaultSelectedIndex(ms, tab);
  const showcase = tiles[defaultIndex]!.detail;
  return { showcase, defaultIndex, tiles, cup: ms.stadiumFull, allStars: ms.stars.steps.length };
}
