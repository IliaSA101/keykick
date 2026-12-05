/**
 * Переезд на матч (065 Т8, 054 «Управление»): первый матч двора — в гостях (автобус едет к ним), следующий — дома (к нам едет
 * автобус соперника). Автобус — по Enter на Карте или со входа «На матч» (`?travel=1`, 065-Р188); матч — по концу езды или клавише. Ракурс — по направлению движения по карте (Э2.42: 6 ракурсов + зеркало).
 */
import cfg from '../../content/map-yard.json';
import { isAway, stageOf, streetName, streetOf } from '../home/yard';

export type BusMode = 'idle' | 'away' | 'incoming';
export interface Travel {
  lesson: number;
  stage: number;
  street: string;
  /** В гостях: автобус едет от нашего двора к ним; дома — от них к нам. */
  away: boolean;
  bus: Exclude<BusMode, 'idle'>;
}

export const travelOf = (lesson: number): Travel => {
  const away = isAway(lesson);
  return { lesson, stage: stageOf(lesson), street: streetName(streetOf(lesson)), away, bus: away ? 'away' : 'incoming' };
};

/**
 * Шаг переезда (065-Р188, 071-Р6; заменил два нажатия 065-Р170): Enter на Карте запускает езду (`ride` — автобус и плашка «Едем…»),
 * конец езды или любая клавиша, кроме Esc, ведёт в матч, Esc в езде — остаться на Карте (`idle`). «Меньше движения» — езды нет,
 * Enter ведёт в матч сразу. После `match` всё холостое: двойной Enter и повторы дают один матч. Ключ `end` — таймер экрана.
 * Холостое нажатие (другая клавиша на Карте; Esc вне езды — его разбирает экран: окно, пузырь, Дом) состояния не меняет.
 */
export type TravelPhase = 'idle' | 'ride' | 'match';
export type TravelGo = 'match' | null;
export type TravelPress = 'enter' | 'escape' | 'other' | 'end';
/** Базовая длина первого переезда, мс (`content/map-yard.json`, одно место, 071-Р5). */
export const RIDE_MS: number = cfg.RIDE_MS;
/** Сырая евклидова длина маршрута до двора `stage`: длительность зависит только от пути, без экранного масштаба. */
const routeLength = (stage: number): number => cfg.route.slice(0, stage).reduce((total, seg) => total + seg.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0]! - seg[i]![0]!, p[1]! - seg[i]![1]!), 0), 0);
const FIRST_ROUTE_LENGTH = routeLength(1);
/** Постоянная скорость по полной длине маршрута; без аргумента `stage` — совместимость с первым отрезком. «Меньше движения» — 0. */
export const rideMs = (reduced: boolean, stage = 1): number => (reduced ? 0 : Math.round(RIDE_MS * routeLength(stage) / FIRST_ROUTE_LENGTH));
export function travelKey(phase: TravelPhase, key: TravelPress, reduced = false): { phase: TravelPhase; go: TravelGo } {
  if (phase === 'match') return { phase, go: null };
  if (phase === 'idle') return key === 'enter' ? (reduced ? { phase: 'match', go: 'match' } : { phase: 'ride', go: null }) : { phase, go: null };
  return key === 'escape' ? { phase: 'idle', go: null } : { phase: 'match', go: 'match' };
}

export type BusView = 'front' | 'front34' | 'side' | 'back34' | 'back';
const FACING: Record<number, { view: BusView; flip: boolean }> = {
  0: { view: 'side', flip: false },
  1: { view: 'front34', flip: false },
  2: { view: 'front', flip: false },
  3: { view: 'front34', flip: true },
  4: { view: 'side', flip: true },
  [-4]: { view: 'side', flip: true },
  [-3]: { view: 'back34', flip: true },
  [-2]: { view: 'back', flip: false },
  [-1]: { view: 'back34', flip: false },
};
/** Ракурс автобуса и зеркало по вектору движения (экранные оси: y вниз). Нулевой вектор — ракурс спереди. */
export function busFacing(dx: number, dy: number): { view: BusView; flip: boolean } {
  if (dx === 0 && dy === 0) return { view: 'front', flip: false };
  return FACING[Math.round((Math.atan2(dy, dx) / Math.PI) * 4)]!;
}
