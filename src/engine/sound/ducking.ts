/**
 * Умный auto-ducking фоновой петли трибун (Момент 14, 072 Т54): базовый уровень ~22 %, во время активного набора строки
 * плавно уводится до ~12 %, на голе / сейве / свистке даёт короткую волну ~55 % на 1,5 с.
 * Чистые функции: часы `now` передаются снаружи.
 */
import { levelOf, type SoundSettings } from './settings';

export const STANDS_DUCK = {
  /** Базовый уровень петли трибун в матче (вместо прежних 100 %). */
  base: 0.22,
  /** Приглушение во время активного набора строки. */
  typing: 0.12,
  /** Короткая живая волна трибун на голе / сейве / свистке. */
  surge: 0.55,
  /** Длительность волны события, мс. */
  surgeMs: 1500,
  /** Окно активности набора после последнего нажатия клавиши, мс. */
  typingHoldMs: 1200,
  /** Длительность плавного перехода уровня, мс. */
  rampMs: 300,
} as const;

export interface DuckState {
  lastKeyAt: number | null;
  surgeUntil: number | null;
  gain: number;
  updatedAt: number | null;
  rampFrom: number;
  rampAt: number | null;
  rampTarget: number;
}

/** Начальное состояние: спокойный базовый уровень трибун. */
export function initialDuck(): DuckState {
  return {
    lastKeyAt: null,
    surgeUntil: null,
    gain: STANDS_DUCK.base,
    updatedAt: null,
    rampFrom: STANDS_DUCK.base,
    rampAt: null,
    rampTarget: STANDS_DUCK.base,
  };
}

/** Целевой коэффициент громкости трибун в момент `now`. */
export function duckTarget(state: DuckState, now: number): number {
  if (state.surgeUntil !== null && now < state.surgeUntil) return STANDS_DUCK.surge;
  if (state.lastKeyAt !== null && now - state.lastKeyAt < STANDS_DUCK.typingHoldMs) return STANDS_DUCK.typing;
  return STANDS_DUCK.base;
}

/** Есть ли активная фаза (волна, окно набора или незавершённый плавный переход). */
export function duckBusy(state: DuckState, now: number): boolean {
  if (state.surgeUntil !== null && now < state.surgeUntil) return true;
  if (state.lastKeyAt !== null && now - state.lastKeyAt < STANDS_DUCK.typingHoldMs) return true;
  return Math.abs(duckTarget(state, now) - state.gain) >= 0.002;
}

/** Продвинуть плавный коэффициент к целевому на момент `now` (линейный переход ровно за `rampMs`, инвариантный к шагу тика). */
export function stepDuck(state: DuckState, now: number): DuckState {
  const target = duckTarget(state, now);
  if (state.updatedAt === null) {
    return { ...state, gain: target, updatedAt: now, rampFrom: target, rampAt: now, rampTarget: target };
  }
  const changed = Math.abs(target - state.rampTarget) >= 0.0001;
  const rampFrom = changed ? state.gain : state.rampFrom;
  const rampAt = changed || state.rampAt === null ? state.updatedAt : state.rampAt;
  const elapsed = Math.max(0, now - rampAt);
  const p = elapsed >= STANDS_DUCK.rampMs ? 1 : elapsed / STANDS_DUCK.rampMs;
  const raw = rampFrom + (target - rampFrom) * p;
  const gain = Math.abs(target - raw) < 0.002 ? target : raw;
  return { ...state, gain, updatedAt: now, rampFrom, rampAt, rampTarget: target };
}

function retarget(next: DuckState, now: number): DuckState {
  const target = duckTarget(next, now);
  return Math.abs(target - next.rampTarget) >= 0.0001
    ? { ...next, rampFrom: next.gain, rampAt: now, rampTarget: target }
    : next;
}

/** Отметить нажатие клавиши при наборе строки: переводит цель к `typing` (~12 %). */
export function onDuckTyping(state: DuckState, now: number): DuckState {
  return retarget({ ...stepDuck(state, now), lastKeyAt: now }, now);
}

/** Запустить короткую живую волну трибун (~55 % на 1,5 с) на голе / сейве / свистке. */
export function onDuckSurge(state: DuckState, now: number): DuckState {
  const stepped = stepDuck(state, now);
  const until = now + STANDS_DUCK.surgeMs;
  const surgeUntil = stepped.surgeUntil === null ? until : Math.max(stepped.surgeUntil, until);
  return retarget({ ...stepped, surgeUntil }, now);
}

/** Итоговая громкость аудио-канала трибун с учётом настроек устройства и текущего коэффициента ducking. */
export function standsVolume(settings: SoundSettings, duckGain: number): number {
  const base = levelOf(settings, 'stands');
  if (base === 0) return 0;
  return Math.min(1, Math.max(0, base * duckGain));
}
