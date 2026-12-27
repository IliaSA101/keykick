/**
 * Окна оболочки поверх экрана меню (068-Р17, 071-Р2/Р3): открытое окно берётся из адреса текущего экрана (`?win=sheet|club`:
 * перезагрузка и «назад» не теряют окно, стенд кадров ставит его фикстурой), числа «Листа лиги» — из разделов сеанса.
 * Подсчёт — в `engine/map/sheet.ts`. Одно окно за раз; Esc — убрать ключ из адреса, экран остаётся тем же.
 */
import { computed, inject, type ComputedRef } from 'vue';
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router';
import { PACKS_YARD } from '../../engine/album/order';
import { albumDef, type Album } from '../../engine/album/section';
import { bestSpeed } from '../../engine/club/card';
import type { CourseProgress } from '../../engine/course/reconcile';
import { recentAccuracy, seasonTimeMs } from '../../engine/day/activity';
import { emptyDay, type Day } from '../../engine/day/section';
import type { Stadium } from '../../engine/home/section';
import { isScreen } from '../../engine/nav';
import { GAMES } from '../../engine/learn/queue';
import { learnDef, type Learn } from '../../engine/learn/section';
import { bronzeCount } from '../../engine/learn/steps';
import { leagueSheet, type LeagueSheet } from '../../engine/map';
import { EMBLEM_FULL, emblemN } from '../../engine/school/medal';
import type { School } from '../../engine/school/section';
import type { useHomeInput } from '../home/useHomeInput';

/** Окна оболочки поверх экранов меню: «Лист лиги» (`sheet`) и «Клуб» (`club`). Награды Двора вынесены на `#/awards` (073 Т5). */
export type HeadWindow = 'sheet' | 'club';
/** Окно из значения адреса или стенда; чужое (в т.ч. старые `stars`/`fans`) — `null` (окна нет). */
export const windowOf = (v: unknown): HeadWindow | null => (v === 'sheet' || v === 'club' ? v : null);

/** Адрес с окном `name` (или без окна — `null`) поверх текущего: остальные ключи адреса остаются. Чистая — тест без роутера. */
export function withWindow(query: LocationQueryRaw, name: HeadWindow | null): LocationQueryRaw {
  const rest = { ...query };
  delete rest.win;
  return name === null ? rest : { ...rest, win: name };
}

/**
 * Куда ведёт пункт меню «Клуб» (071-Р4, 1.1): с экранов Двора (Дом, Карта, Кубок, Путь клуба) — окно `?win=club` на текущем адресе, экран остаётся
 * под ним; с самого `/club` и с экранов вне модели — `null` (адрес решает вызывающий). Остальные ключи адреса сохраняются. Чистая — тест без роутера.
 */
export function clubWindowTo(screen: string, route: { path: string; query: LocationQueryRaw }): { path: string; query: LocationQueryRaw } | null {
  if (screen === 'club' || !isScreen(screen)) return null;
  return { path: route.path, query: withWindow(route.query, 'club') };
}

/** Окно оболочки текущего экрана: какое открыто, открыть, закрыть. Стенд кадра (`kk-home-stand.win`) ставит окно сам. */
export function useHeadWin(): { win: ComputedRef<HeadWindow | null>; open: (name: HeadWindow) => void; swap: (name: HeadWindow) => void; close: () => void } {
  const route = useRoute();
  const router = useRouter();
  const stand = inject<(() => { win?: string } | null) | null>('kk-home-stand', null)?.() ?? null;
  const win = computed(() => windowOf(stand?.win ?? route.query.win));
  return {
    win,
    open: (name) => void router.push({ path: route.path, query: withWindow(route.query, name) }),
    swap: (name) => void router.replace({ path: route.path, query: withWindow(route.query, name) }),
    close: () => void router.replace({ path: route.path, query: withWindow(route.query, null) }),
  };
}

/** Лист лиги: звёзды — из вида Дома (`hv.stars`), остальное — из разделов `album`, `school`, `learn`. */
export function sheetOf(data: ReturnType<typeof useHomeInput>['data'], cur: number, stars: { n: number; of: number }): LeagueSheet {
  return leagueSheet({
    cur,
    parts: {
      stars: { have: stars.n, total: stars.of },
      album: { have: data<Album>('album', albumDef.empty()).shown, total: PACKS_YARD },
      emblem: { have: emblemN(data<School | null>('school', null)?.emblem ?? 0), total: EMBLEM_FULL },
      rights: { have: bronzeCount(data<Learn>(learnDef.name, learnDef.empty())), total: GAMES.length },
    },
  });
}

/** Статистика блока «Твой сезон» в Листе лиги (Момент 11): 6 живых показателей из разделов сеанса. */
export interface SeasonStats {
  matches: number;
  days: number;
  goals: number;
  tasks: number;
  bestSpeed: number;
  accuracy: number | null;
  todayMs: number;
  totalMs: number;
}

export function seasonOf(data: ReturnType<typeof useHomeInput>['data'], today: string): SeasonStats {
  const day = data<Day>('day', emptyDay());
  const stadium = data<Stadium>('stadium', { fans: 0, goals: 0 });
  const school = data<School | null>('school', null);
  const course = data<Pick<CourseProgress, 'lessons' | 'archive'>>('course:ru', { lessons: {}, archive: {} });
  const { todayMs, totalMs } = seasonTimeMs(day, today);
  return {
    matches: day.played,
    days: day.days,
    goals: stadium.goals,
    tasks: school?.solved.length ?? 0,
    bestSpeed: bestSpeed(course),
    accuracy: recentAccuracy(day),
    todayMs,
    totalMs,
  };
}

/**
 * Общее начало обработчика клавиш экрана под шапкой (071 Т1): открытое окно оболочки держит клавиши само,
 * Esc (не удержанный — иначе удержание гонит Дом → дальше) — шаг назад по навигации. `true` — клавиша уже обработана.
 */
export function headKey(e: KeyboardEvent, win: HeadWindow | null, esc: () => void): boolean {
  if (win) return true;
  if (e.key !== 'Escape') return false;
  if (!e.repeat) esc();
  return true;
}
