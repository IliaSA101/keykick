/**
 * Трекер активного времени игры по 4 категориям (Момент 11, 071-Т65-Р6) и живая статистика сезона.
 * Чистые функции без Vue/DOM/Date.now: время и дата приходят снаружи.
 */
import { ACTIVITY_KINDS, addActivity, type ActivityKind, type Day } from './section';

/** Порог простоя: после 4 минут без действий время не идёт (`ru.parent.time.hint`). */
export const ACTIVITY_IDLE_MS = 4 * 60_000;
/** Интервал сброса накопленных дельт в сохранение. */
export const ACTIVITY_FLUSH_MS = 30_000;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const RECENT_ACC_N = 5;

export type PendingActivity = Record<ActivityKind, number>;

export interface ActivityState {
  kind: ActivityKind | null;
  lastAt: number | null;
  pending: PendingActivity;
}

const zeroPending = (): PendingActivity => ({ print: 0, school: 0, study: 0, fun: 0 });

export const createActivityState = (): ActivityState => ({
  kind: null,
  lastAt: null,
  pending: zeroPending(),
});

/** Категория активности по маршруту и режиму (`override` — для модальной учебной игры в перерыве матча или на Базе). */
export function activityKindOf(path: string, query?: Readonly<Record<string, unknown>>, override: ActivityKind | null = null): ActivityKind | null {
  if (override !== null) return override;
  if (path === '/match' || path === '/cup' || path === '/coach') return 'print';
  if (path === '/school' || path.startsWith('/school/')) return 'school';
  if (path === '/base') return query?.play ? 'study' : null;
  if (path.startsWith('/base/')) return 'fun';
  return null;
}

/** Зафиксировать действие ввода в момент `now`: интервал ≤ 4 мин в той же категории идёт в копилку. */
export function activityAction(state: ActivityState, kind: ActivityKind | null, now: number): ActivityState {
  if (kind === null) return { ...state, kind: null, lastAt: null };
  if (state.kind !== kind || state.lastAt === null) return { ...state, kind, lastAt: now };
  const delta = now - state.lastAt;
  if (delta <= 0 || delta > ACTIVITY_IDLE_MS) return { ...state, lastAt: now };
  return {
    kind,
    lastAt: now,
    pending: { ...state.pending, [kind]: state.pending[kind] + delta },
  };
}

/** Смена маршрута/режима: доначисляем хвост прежней категории (если не было простоя) и ждём первого ввода в новой. */
export function activitySwitch(state: ActivityState, nextKind: ActivityKind | null, now: number): ActivityState {
  if (state.kind === nextKind) return state;
  let pending = state.pending;
  if (state.kind !== null && state.lastAt !== null) {
    const delta = now - state.lastAt;
    if (delta > 0 && delta <= ACTIVITY_IDLE_MS) {
      pending = { ...pending, [state.kind]: pending[state.kind] + delta };
    }
  }
  return { kind: nextKind, lastAt: null, pending };
}

/** Сбросить накопленные дельты в раздел `day` через `addActivity`. */
export function activityFlush(
  state: ActivityState,
  day: Day,
  dayStr: string,
  hour: number,
): { day: Day; state: ActivityState; changed: boolean } {
  let next = day;
  let changed = false;
  for (const kind of ACTIVITY_KINDS) {
    const ms = state.pending[kind];
    if (ms > 0) {
      const updated = addActivity(next, dayStr, kind, ms, hour);
      if (updated !== next) {
        next = updated;
        changed = true;
      }
    }
  }
  return {
    day: next,
    state: changed ? { ...state, pending: zeroPending() } : state,
    changed,
  };
}

/** Средняя точность последних матчей (до 5 последних), целые проценты 0…100; матчей нет — `null`. */
export function recentAccuracy(day: Pick<Day, 'acc' | 'history'>): number | null {
  const fromHistory = (day.history ?? []).flatMap((h) => h.acc);
  let samples = fromHistory.slice(-RECENT_ACC_N);
  if (samples.length === 0 && day.acc) {
    const stages = Object.keys(day.acc).sort((a, b) => Number(a) - Number(b));
    samples = stages.flatMap((k) => day.acc?.[k] ?? []).slice(-RECENT_ACC_N);
  }
  if (samples.length === 0) return null;
  const avg = samples.reduce((sum, v) => sum + v, 0) / samples.length;
  return Math.round(avg / 10);
}

/** Время в игре за сегодня и всего (мс): берём максимум между `day.history` (4 категории) и `todayMs`/`typedMs`. */
export function seasonTimeMs(
  day: Pick<Day, 'history' | 'todayMs' | 'msDay' | 'typedMs'>,
  today: string,
): { todayMs: number; totalMs: number } {
  const sum4 = (ms: readonly number[]): number => ms.reduce((a, b) => a + b, 0);
  const hist = day.history ?? [];
  const histToday = sum4(hist.find((h) => h.day === today)?.ms ?? []);
  const histTotal = hist.reduce((sum, h) => sum + sum4(h.ms), 0);
  const typedToday = day.msDay === today ? (day.todayMs ?? 0) : 0;
  const typedTotal = day.typedMs ?? 0;
  return { todayMs: Math.max(histToday, typedToday), totalMs: Math.max(histTotal, typedTotal) };
}

/** Формат длительности для детской статистики: `0 мин`, `< 1 мин`, `N мин`, `H ч M мин`. */
export function formatDuration(ms: number, units: { min: string; hour: string }): string {
  if (!Number.isFinite(ms) || ms <= 0) return `0 ${units.min}`;
  if (ms < MINUTE) return `< 1 ${units.min}`;
  if (ms < HOUR) {
    const mins = Math.round(ms / MINUTE);
    return mins >= 60 ? `1 ${units.hour}` : `${mins} ${units.min}`;
  }
  const hours = Math.floor(ms / HOUR);
  const mins = Math.round((ms % HOUR) / MINUTE);
  if (mins === 60) return `${hours + 1} ${units.hour}`;
  return mins > 0 ? `${hours} ${units.hour} ${mins} ${units.min}` : `${hours} ${units.hour}`;
}
