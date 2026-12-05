/** Маршрут перерыва (071-Т65-Р5): чистые правила без Vue, DOM и браузерных часов. */
import { breakLeft } from '../../engine/break/clock';
import type { BreakState } from '../../engine/break/model';
import { isFrameRoute } from '../../engine/players/entry';

export interface BreakGuardSource {
  transition(): BreakState;
}

/** Адреса, где ввод не засчитывается и идущий перерыв не закрывает служебную страницу. */
export function breakPathFree(path: string): boolean {
  return path === '/break' || path === '/parent' || path.startsWith('/parent/') || path === '/phone' || path.startsWith('/dev/') || isFrameRoute(`#${path}`);
}

/** Только внутренний адрес, кроме самого перерыва: внешний и протокол-относительный from ведут на Дом. */
export function safeBreakFrom(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/home';
  const path = value.split(/[?#]/, 1)[0];
  return path === '/break' || path === '' ? '/home' : value;
}

export function breakAddress(from: string): string {
  return `/break?from=${encodeURIComponent(from)}`;
}

export function breakClockText(leftMs: number): string {
  const total = Math.max(0, Math.ceil(leftMs / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Вызывается только после обычной охраны: её перенаправления и отмена сохраняют приоритет. */
export function guardBreak(
  to: { path: string; fullPath: string; query?: { from?: unknown } },
  source: BreakGuardSource,
  now: () => number,
): boolean | string {
  if (to.path !== '/break' && breakPathFree(to.path)) return true;
  const state = source.transition();
  const running = breakLeft(state.clock, now(), state.settings) > 0;
  if (to.path === '/break') return running ? true : safeBreakFrom(to.query?.from);
  return running ? breakAddress(to.fullPath) : true;
}
