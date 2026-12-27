/**
 * Модель перерыва (071-Т65-Р3): настройки родителя и часы общие на устройство.
 * Истории по дням и категориям здесь нет; часы приходят параметрами в чистые функции.
 */
export const MINUTE_MS = 60_000;
export const DAY_MS = 24 * 60 * MINUTE_MS;
/** Без действий дольше — промежуток не считается активной игрой. */
export const IDLE_MS = 4 * MINUTE_MS;

export const PLAY_MINUTES = [10, 15, 20, 25] as const;
export const BREAK_MINUTES = [3, 5, 10] as const;
export type PlayMinutes = (typeof PLAY_MINUTES)[number];
export type BreakMinutes = (typeof BREAK_MINUTES)[number];

export interface BreakSettings {
  enabled: boolean;
  playMinutes: PlayMinutes;
  breakMinutes: BreakMinutes;
}

export interface BreakClock {
  /** Время последнего действия, мс от эпохи; null — сеанса нет. */
  lastAction: number | null;
  /** Активное время с прошлого перерыва, мс. */
  sinceBreak: number;
  /** Время набралось; перерыв начнётся только на переходе экрана. */
  breakDue: boolean;
  /** Конец идущего перерыва, мс от эпохи; null — перерыва нет. */
  breakUntil: number | null;
}

export interface BreakState {
  settings: BreakSettings;
  clock: BreakClock;
}

/** Выключен по умолчанию (ТЗ-10.6, 018-Р30): перерыв включает родитель. */
export function defaultBreakSettings(): BreakSettings {
  return { enabled: false, playMinutes: 15, breakMinutes: 5 };
}

export function emptyBreakClock(): BreakClock {
  return { lastAction: null, sinceBreak: 0, breakDue: false, breakUntil: null };
}

export function emptyBreak(): BreakState {
  return { settings: defaultBreakSettings(), clock: emptyBreakClock() };
}
