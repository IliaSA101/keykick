/**
 * Контроллер перерыва (071-Т65-Р4): действия копятся в памяти, обычные часы пишутся trailing раз в 30 секунд.
 * Переходные состояния сохраняются сразу. Часы, планировщик и минимальный шов устройства приходят снаружи;
 * DOM, Vue, маршрутов и слушателей здесь нет. Все операции синхронные, поэтому `flush` годится для `pagehide`.
 */
import { applyBreakSettings, breakLeft, finishBreakIfOver, recordAction, startBreakIfDue } from '../../engine/break/clock';
import { emptyBreak, type BreakClock, type BreakSettings, type BreakState } from '../../engine/break/model';
import { loadBreak, saveBreakClock, type BreakDisk, type BreakRead, type BreakWrite } from '../save/break';

export const TRAILING_WRITE_MS = 30_000;

/** Возвращённая функция отменяет отложенный вызов; браузерная обёртка связывает setTimeout/clearTimeout. */
export type BreakScheduler = (run: () => void, delayMs: number) => () => void;
export type BreakError = Extract<BreakWrite, { ok: false }>['err'];

export interface BreakControllerOptions {
  disk: BreakDisk;
  now: () => number;
  schedule: BreakScheduler;
  /** Реактивный шов Session: вызывается при появлении, смене и снятии ошибки. */
  onError?: (error: BreakError | null) => void;
  /** Session откладывает чтение до init/действия; standalone по умолчанию читает сразу. */
  readOnCreate?: boolean;
}

export interface BreakController {
  readonly settings: BreakSettings;
  readonly clock: BreakClock;
  /** Последний отказ чтения/записи; успешная синхронизация или запись снимает его. */
  readonly error: BreakError | null;
  /** Действие ребёнка; новый `breakDue` пишется немедленно, остальное — по trailing. */
  action: () => BreakState;
  /** Переход экрана: перечитывает устройство, начинает назначенный или завершает истёкший перерыв. */
  transition: () => BreakState;
  /** Внешнее `storage`-обновление; Session может передать уже прочитанный снимок, чтобы init не читал Device дважды. */
  sync: (snapshot?: BreakRead) => BreakState;
  /** Синхронная запись dirty; без изменений и при принятом чужом перерыве возвращает null. */
  flush: () => BreakWrite | null;
  dispose: () => void;
}

const running = (state: BreakState, now: number): boolean => breakLeft(state.clock, now, state.settings) > 0;
const sameClock = (a: BreakClock, b: BreakClock): boolean =>
  a.lastAction === b.lastAction && a.sinceBreak === b.sinceBreak && a.breakDue === b.breakDue && a.breakUntil === b.breakUntil;

/** Свежий due сохраняем, но не возвращаем его поверх уже начатого локально перерыва. */
const withFreshSettings = (local: BreakClock, fresh: BreakState): BreakClock => {
  const adjusted = applyBreakSettings(local, fresh.settings);
  return { ...adjusted, breakDue: adjusted.breakDue || (local.breakUntil === null && fresh.clock.breakDue) };
};

export function createBreakController(options: BreakControllerOptions): BreakController {
  const { disk, now, schedule } = options;
  let state = emptyBreak();
  let dirty = false;
  let conflictLocked = false;
  let disposed = false;
  let initialPending = options.readOnCreate === false;
  let error: BreakError | null = null;
  let cancelTrailing: (() => void) | null = null;

  function reportError(next: BreakError | null): void {
    if (error === next) return;
    error = next;
    options.onError?.(next);
  }

  function view(): BreakState {
    return { settings: { ...state.settings }, clock: { ...state.clock } };
  }

  function cancelScheduled(): void {
    const cancel = cancelTrailing;
    cancelTrailing = null;
    cancel?.();
  }

  function readFresh(notify = true): BreakRead {
    const got = loadBreak(disk);
    // Во время flush успешное чтение ещё не означает успешную запись: не гасим notice между двумя отказами.
    if (!got.ok) reportError(got.err);
    else if (notify) reportError(null);
    return got;
  }

  function readInitial(): BreakRead | undefined {
    if (!initialPending) return undefined;
    initialPending = false;
    return readFresh();
  }

  function accept(fresh: BreakState): void {
    state = fresh;
  }

  function scheduleTrailing(): void {
    if (disposed || !dirty || cancelTrailing !== null) return;
    cancelTrailing = schedule(() => {
      cancelTrailing = null;
      flush();
    }, TRAILING_WRITE_MS);
  }

  function flush(): BreakWrite | null {
    cancelScheduled();
    if (disposed || !dirty) return null;
    const got = readFresh(false);
    if (!got.ok) return got;
    // Выключение и чужой отдых сильнее локального stale-snapshot: ни то ни другое не перезаписываем.
    if (!got.value.settings.enabled || running(got.value, now())) {
      accept(got.value);
      dirty = false;
      reportError(null);
      return null;
    }
    // Равные часы уже сохранены соседней вкладкой: принимаем свежее без новой записи и rev.
    if (sameClock(state.clock, got.value.clock)) {
      accept(got.value);
      dirty = false;
      reportError(null);
      return null;
    }
    // Настройки и остальное устройство берутся свежими; saveBreakClock ещё раз проверит rev перед самой записью.
    state = { settings: got.value.settings, clock: withFreshSettings(state.clock, got.value) };
    const saved = saveBreakClock(disk, state.clock);
    if (!saved.ok) {
      reportError(saved.err);
      // До явного sync/transition старый снимок нельзя снова сделать dirty и записать с новым rev.
      if (saved.err === 'conflict') {
        dirty = false;
        conflictLocked = true;
      }
      return saved;
    }
    dirty = false;
    reportError(null);
    return saved;
  }

  function action(): BreakState {
    if (disposed || conflictLocked) return view();
    const initial = readInitial();
    if (initial) {
      if (!initial.ok) return view();
      accept(initial.value);
    }
    if (!state.settings.enabled) return view();
    const next = recordAction(state.clock, now(), state.settings);
    if (sameClock(next, state.clock)) return view();
    const dueNow = next.breakDue && !state.clock.breakDue;
    const breakEnded = state.clock.breakUntil !== null && next.breakUntil === null;
    state = { ...state, clock: next };
    dirty = true;
    if (dueNow || breakEnded) flush();
    else scheduleTrailing();
    return view();
  }

  function transition(): BreakState {
    if (disposed) return view();
    const got = readInitial() ?? readFresh();
    if (!got.ok) return view();
    conflictLocked = false;
    const fresh = got.value;
    const at = now();
    if (!fresh.settings.enabled || running(fresh, at)) {
      accept(fresh);
      dirty = false;
      cancelScheduled();
      return view();
    }
    const base = dirty ? withFreshSettings(state.clock, fresh) : fresh.clock;
    state = { settings: fresh.settings, clock: base };
    const hadBreak = base.breakUntil !== null;
    let next = finishBreakIfOver(base, at, fresh.settings);
    // Истёкший перерыв только завершается: новый на этом же переходе не начинается.
    if (!hadBreak) next = startBreakIfDue(next, at, fresh.settings);
    if (next === base) return view();
    state = { ...state, clock: next };
    dirty = true;
    flush();
    return view();
  }

  function sync(snapshot?: BreakRead): BreakState {
    if (disposed) return view();
    if (snapshot) initialPending = false;
    const got = snapshot ?? readInitial() ?? readFresh();
    if (snapshot) reportError(got.ok ? null : got.err);
    if (!got.ok) return view();
    conflictLocked = false;
    const at = now();
    if (!dirty || !got.value.settings.enabled || running(got.value, at)) {
      accept(got.value);
      if (!got.value.settings.enabled || running(got.value, at)) {
        dirty = false;
        cancelScheduled();
      }
    }
    return view();
  }

  if (!initialPending) {
    const initial = readFresh();
    if (initial.ok) accept(initial.value);
  }

  return {
    get settings() { return { ...state.settings }; },
    get clock() { return { ...state.clock }; },
    get error() { return error; },
    action,
    transition,
    sync,
    flush,
    dispose() {
      disposed = true;
      cancelScheduled();
    },
  };
}
