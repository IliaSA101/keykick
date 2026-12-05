/**
 * Чистые часы перерыва: активны промежутки между действиями не длиннее четырёх минут.
 * Пауза не короче выбранного отдыха — уже отдых. Назначенный перерыв не обрывает тайм:
 * его начинает `startBreakIfDue` на следующем переходе экрана. Входные объекты не мутируются.
 */
import { DAY_MS, IDLE_MS, MINUTE_MS, type BreakClock, type BreakSettings } from './model';

export { IDLE_MS, MINUTE_MS } from './model';
export type { BreakClock, BreakSettings } from './model';

const validNow = (now: number): boolean => Number.isFinite(now) && now >= 0;

/** Сколько осталось перерыва, мс. Обратные часы не растягивают его дольше выбранной длины. */
export function breakLeft(clock: BreakClock, now: number, settings: BreakSettings): number {
  if (!settings.enabled || clock.breakUntil === null || !validNow(now) || !validNow(clock.breakUntil)) return 0;
  return Math.max(0, Math.min(clock.breakUntil - now, settings.breakMinutes * MINUTE_MS));
}

/** Действие ребёнка: прибавляет только короткий неотрицательный промежуток с прошлого действия. */
export function recordAction(clock: BreakClock, now: number, settings: BreakSettings): BreakClock {
  if (!validNow(now) || breakLeft(clock, now, settings) > 0) return clock;
  // После перерыва (или когда родитель его выключил) сеанс начинается заново: отдых игрой не считается.
  const last = clock.breakUntil === null ? clock.lastAction : null;
  const gap = last === null ? null : now - last;
  let { sinceBreak, breakDue } = clock;
  if (gap !== null && gap >= 0 && gap <= IDLE_MS) {
    sinceBreak = Math.min(DAY_MS, sinceBreak + gap);
  } else if (gap !== null && gap >= settings.breakMinutes * MINUTE_MS) {
    sinceBreak = 0;
    breakDue = false;
  }
  if (settings.enabled && sinceBreak >= settings.playMinutes * MINUTE_MS) breakDue = true;
  return { lastAction: now, sinceBreak, breakDue, breakUntil: null };
}

/** Переход экрана: начинает только назначенный перерыв. */
export function startBreakIfDue(clock: BreakClock, now: number, settings: BreakSettings): BreakClock {
  if (!validNow(now)) return clock;
  if (!settings.enabled) return clock.breakDue ? { ...clock, breakDue: false } : clock;
  if (!clock.breakDue || breakLeft(clock, now, settings) > 0) return clock;
  return { ...clock, breakDue: false, sinceBreak: 0, breakUntil: now + settings.breakMinutes * MINUTE_MS };
}

/** Кончившийся перерыв снимается; следующее действие начнёт новый сеанс. */
export function finishBreakIfOver(clock: BreakClock, now: number, settings: BreakSettings): BreakClock {
  if (!validNow(now) || clock.breakUntil === null || breakLeft(clock, now, settings) > 0) return clock;
  return { ...clock, breakUntil: null, lastAction: null };
}

/** Выключение снимает перерыв; укорочение игры назначает его сразу, если время уже набралось. */
export function applyBreakSettings(clock: BreakClock, settings: BreakSettings): BreakClock {
  if (!settings.enabled) return { ...clock, breakDue: false, breakUntil: null };
  const due = clock.breakDue || clock.sinceBreak >= settings.playMinutes * MINUTE_MS;
  return due === clock.breakDue ? clock : { ...clock, breakDue: due };
}
