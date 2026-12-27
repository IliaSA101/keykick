/** Безопасный разбор состояния перерыва и проверка новых полей записи устройства. */
import {
  BREAK_MINUTES,
  DAY_MS,
  PLAY_MINUTES,
  defaultBreakSettings,
  emptyBreak,
  emptyBreakClock,
  type BreakClock,
  type BreakSettings,
  type BreakState,
} from './model';

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const validTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

function time(value: unknown): number | null {
  return validTime(value) ? Math.floor(value) : null;
}

function milliseconds(value: unknown): number {
  const parsed = time(value);
  return parsed === null ? 0 : Math.min(parsed, DAY_MS);
}

/** Битое поле — пустое, остальные живут; незнакомые поля не читаются и никуда не копируются. */
export function parseBreakSettings(value: unknown): BreakSettings {
  const fallback = defaultBreakSettings();
  if (!isObject(value)) return fallback;
  const playMinutes = PLAY_MINUTES.find((minutes) => minutes === value.playMinutes);
  const breakMinutes = BREAK_MINUTES.find((minutes) => minutes === value.breakMinutes);
  return {
    enabled: typeof value.enabled === 'boolean' ? value.enabled : fallback.enabled,
    playMinutes: playMinutes ?? fallback.playMinutes,
    breakMinutes: breakMinutes ?? fallback.breakMinutes,
  };
}

export function parseBreakClock(value: unknown): BreakClock {
  if (!isObject(value)) return emptyBreakClock();
  return {
    lastAction: time(value.lastAction),
    sinceBreak: milliseconds(value.sinceBreak),
    breakDue: value.breakDue === true,
    breakUntil: time(value.breakUntil),
  };
}

/** Старое устройство без `break` и любой мусор читаются как default/empty, без записи на диск. */
export function parseBreak(value: unknown): BreakState {
  if (!isObject(value)) return emptyBreak();
  return { settings: parseBreakSettings(value.settings), clock: parseBreakClock(value.clock) };
}

/** `true` — поле `device.parent.break` негодно. Самого поля может не быть; незнакомые поля разрешены. */
export function breakProblems(value: unknown): boolean {
  if (!isObject(value) || !isObject(value.settings) || !isObject(value.clock)) return true;
  const settings = value.settings;
  const clock = value.clock;
  if (typeof settings.enabled !== 'boolean') return true;
  if (!PLAY_MINUTES.some((minutes) => minutes === settings.playMinutes)) return true;
  if (!BREAK_MINUTES.some((minutes) => minutes === settings.breakMinutes)) return true;
  if (clock.lastAction !== null && !validTime(clock.lastAction)) return true;
  if (!validTime(clock.sinceBreak) || clock.sinceBreak > DAY_MS) return true;
  if (typeof clock.breakDue !== 'boolean') return true;
  return clock.breakUntil !== null && !validTime(clock.breakUntil);
}
