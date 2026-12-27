/**
 * Поставщик данных Музея (068 Т11, 067-Р1 в, 075 Т6): раздел `cup` (титул) и урок → числа полок;
 * чистые функции витрины и интерактивного фотоальбома «Как строили „Коробку“» (`albumSceneOf`, лента вех, чипы покупок и клавиши).
 */
import cfg from '../../content/yard.json';
import { albumDef, type Album } from '../../engine/album/section';
import { decorOf } from '../../engine/club/decor';
import type { ClubKit } from '../../engine/club/section';
import type { Cup } from '../../engine/cup';
import type { HomeInput } from '../../engine/home';
import { stepAtLesson } from '../../engine/home/stadium';
import { videosOpen, type MuseumData } from '../../engine/museum';
import { ru } from '../../i18n/ru';
import { wornLook } from '../album/locker';
import { headOf, NO_CLUB } from '../head/useHead';
import { sceneOf, type Scene } from '../home/scene';
import { fill } from '../home/texts';

/** Кубок двора взят — только золотой титул; серебро — не победа (ТЗ-8.13, 038-Р10). */
export const cupWonOf = (cup: Cup): boolean => cup.title === 'gold';

export const museumDataOf = (cup: Cup, cur: number): MuseumData => ({ videos: videosOpen(cur, cupWonOf(cup)), cupWon: cupWonOf(cup) });

/** Атрибуты клуба и надетой формы из разделов сеанса для витрины, ТВ и фотоальбома Музея. */
export function museumClubLookOf(
  read: <T>(name: string, fallback: T) => T,
  stars: number,
): { city: string; name: string; kit: ClubKit | null; teamKit: ClubKit | null } {
  const c = read<{ name: string; city: string; kit?: ClubKit }>('club', { name: '', city: '' });
  const kit = c.kit ?? null;
  const teamKit = kit ? wornLook(read<Album>(albumDef.name, albumDef.empty()), kit, stars).kit : null;
  return { city: c.city, name: c.name, kit, teamKit };
}

const FROM_BY_ID = new Map<string, number>(cfg.catalog.map((c) => [c.id, c.from]));
const capFirst = (s: string): string => (s === '' ? '' : s.charAt(0).toUpperCase() + s.slice(1));

/** На какой ступени стройки стадиона (1…10) вещь Лавки с порогом `from` появляется во Дворе. */
export const itemStepOf = (from: number): number => stepAtLesson(from);

/** Состояние входа Дома для кадра `step` (`0` = «День 1 · Пустырь», `1…10` = ступени) с фильтрацией покупок `bought` по порогу `from` и тумблеру `withShop`. */
export function albumInputOf(step: number, input: HomeInput, withShop: boolean): HomeInput {
  const s = Math.max(0, Math.min(cfg.stepsTotal, Math.trunc(step)));
  let cur = 1;
  let end = false;
  if (s >= cfg.stepsTotal) {
    cur = Math.max(cfg.lessons + 1, input.cur);
    end = true;
  } else if (s > 0) {
    const after = cfg.steps[s - 1]?.after ?? 0;
    const nextAfter = cfg.steps[s]?.after ?? cfg.lessons;
    cur = Math.max(after + 1, Math.min(input.cur, nextAfter));
  }
  const bought = !withShop || s === 0
    ? []
    : input.bought.filter((id) => {
        const from = FROM_BY_ID.get(id);
        return from !== undefined && from <= cur;
      });
  let boots = input.boots;
  if (!withShop || s === 0) boots = 'basic';
  else if (boots === 'box' && !bought.includes('boots-box')) boots = undefined;
  else if (boots === 'yard' && !bought.includes('boots-yard')) boots = undefined;
  else if (boots === 'cup' && cur < 19) boots = undefined;
  const currentBuilt = headOf(input, NO_CLUB).view.stadium.built;
  const fans = s === 0 ? 0 : currentBuilt <= 0 ? input.fans : Math.round(input.fans * Math.min(1, s / currentBuilt));
  const papers = cur < cfg.papers.firstCur ? 0 : (input.extras.papers ?? 0);
  const emblemN = s === 0 ? 0 : (input.extras.emblemN ?? 0);
  const filteredStars = s === 0
    ? {}
    : s >= cfg.stepsTotal
      ? input.stars
      : Object.fromEntries(Object.entries(input.stars).filter(([id]) => {
          const n = Number(id.match(/\d+$/u)?.[0] ?? 0);
          return n > 0 && n <= cur;
        }));
  const out: HomeInput = {
    cur,
    day: input.day,
    matchesToday: input.matchesToday,
    played: input.played,
    stars: filteredStars,
    best: input.best,
    coins: input.coins,
    fans,
    bought,
    ...(boots === undefined ? {} : { boots }),
    friendly: input.friendly,
    round: input.round,
    end,
    region: input.region,
    pause5: input.pause5,
    extras: { ...input.extras, papers, ...(s === 0 ? { paperDay: null } : {}), emblemN },
  };
  return out;
}

/**
 * Чистый снимок сцены Двора для витрины, ТВ и кадра `step` фотоальбома Музея (075-Р6):
 * всегда передаёт `decorOf(kit)` (защита ТАБУ на красных/бордовых и синих флагах), фильтрует `bought` по `from` и отключает контуры `showSoon = false`.
 */
export function albumSceneOf(step: number, input: HomeInput, kit: ClubKit | null, withShop: boolean, seed = 1): Scene {
  const stepIn = albumInputOf(step, input, withShop);
  const v = headOf(stepIn, NO_CLUB).view;
  return sceneOf(stepIn, v, seed, decorOf(kit), false);
}

interface AlbumStep {
  step: number;
  title: string;
  pill: string;
}

/** Открытые вехи фотоальбома: Кадр 0 «День 1 · Пустырь» + построенные ступени `1…built`. */
export function albumStepsOf(built: number): AlbumStep[] {
  const max = Math.max(0, Math.min(cfg.stepsTotal, Math.trunc(built)));
  const out: AlbumStep[] = [{ step: 0, title: ru.museum.albumStep0, pill: ru.museum.albumStep0 }];
  for (let s = 1; s <= max; s++) {
    if (s === cfg.stepsTotal) {
      out.push({ step: s, title: fill(ru.museum.albumStepN, { n: s, name: ru.museum.albumOpening }), pill: fill(ru.museum.albumPillN, { n: s, name: ru.museum.albumOpeningPill }) });
    } else {
      const id = cfg.steps[s - 1]?.id ?? '';
      const full = capFirst(ru.home.steps[id] ?? id);
      const short = ru.museum.albumShortSteps[id] ?? full;
      out.push({ step: s, title: fill(ru.museum.albumStepN, { n: s, name: full }), pill: fill(ru.museum.albumPillN, { n: s, name: short }) });
    }
  }
  return out;
}

export interface AlbumShopChip {
  id: string;
  short: string;
  name: string;
  step: number;
  note: string;
}

/** Чипы купленных игроком вещей Лавки в порядке каталога с привязкой к ступени появления `step` и подписью места. */
export function albumShopChipsOf(bought: readonly string[]): AlbumShopChip[] {
  const owned = new Set(bought);
  return cfg.catalog
    .filter((c) => owned.has(c.id))
    .map((c) => ({
      id: c.id,
      short: ru.home.items[c.id] ?? c.short,
      name: c.name,
      step: itemStepOf(c.from),
      note: fill(ru.museum.albumShopNote, {
        name: capFirst(c.name),
        where: ru.shop.where[c.id] ?? '',
        from: fill(ru.shop.from, { n: c.from }),
      }),
    }));
}

/** Клавиши полноэкранного фотоальбома: `← / →` листают кадры `0…maxStep`, `Escape` закрывает только альбом. */
export function albumKey(key: string, step: number, maxStep: number): { kind: 'close' } | { kind: 'step'; step: number } | null {
  if (key === 'Escape') return { kind: 'close' };
  const top = Math.max(0, Math.trunc(maxStep));
  if (key === 'ArrowLeft') return { kind: 'step', step: Math.max(0, step - 1) };
  if (key === 'ArrowRight') return { kind: 'step', step: Math.min(top, step + 1) };
  return null;
}

/** Реакция `MuseumScreen.onKey` на `Escape`: уходить из Музея в Дом можно только когда все внутренние окна (включая фотоальбом) закрыты. */
export function museumEscAction(state: { paperOpen: boolean; comicOpen: boolean; videoOpen: boolean; albumOpen: boolean }): 'home' | 'ignore' {
  return !state.paperOpen && !state.comicOpen && !state.videoOpen && !state.albumOpen ? 'home' : 'ignore';
}
