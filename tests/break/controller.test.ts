/**
 * Контроллер перерыва (071 Т65, Р4): отдельная подготовка с ручными часами и планировщиком, без DOM и Vue.
 * У каждого теста строка «Ловит:».
 */
import { describe, expect, it } from 'vitest';
import { createBreakController, TRAILING_WRITE_MS, type BreakError, type BreakScheduler } from '../../src/app/break/controller';
import { loadBreak, saveBreakClock, saveBreakSettings, type BreakDisk } from '../../src/app/save/break';
import { newDevice, type SaveErr } from '../../src/app/save/store';
import { recordAction, startBreakIfDue } from '../../src/engine/break/clock';
import { emptyBreak, emptyBreakClock, type BreakClock, type BreakSettings, type BreakState } from '../../src/engine/break/model';
import { P, setup } from '../fixtures/storageKit';

const T0 = 1_800_000_000_000;
const MINUTE = 60_000;
const on: BreakSettings = { enabled: true, playMinutes: 15, breakMinutes: 5 };
const enabledState = (clock: BreakClock = emptyBreakClock()): BreakState => ({ settings: on, clock });

function harness(initial: BreakState = enabledState(), onError?: (error: BreakError | null) => void) {
  const { store, open, mem } = setup();
  expect(store.saveDevice({ ...newDevice(), parent: { gate: 'none', break: initial } }, null)).toEqual({ ok: true });
  let now = T0;
  let writes = 0;
  let writeError: SaveErr | null = null;
  let beforeWrite: (() => void) | undefined;
  const disk: BreakDisk = {
    loadDevice: () => store.loadDevice(),
    saveDevice: (device, rev) => {
      writes += 1;
      beforeWrite?.();
      if (writeError) return { ok: false, err: writeError };
      return store.saveDevice(device, rev);
    },
  };
  let pending: { run: () => void; delay: number; active: boolean } | null = null;
  let cancellations = 0;
  const schedule: BreakScheduler = (run, delay) => {
    const item = { run, delay, active: true };
    pending = item;
    return () => {
      cancellations += 1;
      item.active = false;
      if (pending === item) pending = null;
    };
  };
  const controller = createBreakController({ disk, now: () => now, schedule, ...(onError ? { onError } : {}) });
  return {
    controller,
    disk,
    mem,
    other: open(),
    get writes() { return writes; },
    get pending() { return pending; },
    get cancellations() { return cancellations; },
    set now(value: number) { now = value; },
    set writeError(value: SaveErr | null) { writeError = value; },
    set beforeWrite(value: (() => void) | undefined) { beforeWrite = value; },
    fire() {
      const item = pending;
      if (!item) return;
      pending = null;
      item.run();
    },
  };
}

function dueClock(): BreakClock {
  let clock = emptyBreakClock();
  for (let minute = 0; minute <= 15; minute += 1) clock = recordAction(clock, T0 + minute * MINUTE, on);
  return clock;
}

describe('071 Т65 Р4: контроллер активности и отложенной записи', () => {
  it('выключенный перерыв не считает действия, не планирует и не пишет', () => {
    // Ловит: capture-ввод при enabled:false меняет часы, создаёт trailing-таймер или запись устройства.
    const h = harness(emptyBreak());
    h.controller.action();
    h.now = T0 + MINUTE;
    h.controller.action();
    h.controller.transition();
    expect(h.controller.clock).toEqual(emptyBreakClock());
    expect(h.controller.flush()).toBeNull();
    expect(h.pending).toBeNull();
    expect(h.writes).toBe(0);
  });

  it('короткие действия живут в памяти до trailing, затем ровно одна запись', () => {
    // Ловит: запись на каждое действие, сброс таймера каждым действием или повторная запись неизменённого dirty.
    const h = harness();
    h.controller.action();
    h.now = T0 + 1000;
    h.controller.action();
    h.now = T0 + 2000;
    h.controller.action();
    expect(h.controller.clock).toMatchObject({ lastAction: T0 + 2000, sinceBreak: 2000 });
    expect(h.pending?.delay).toBe(TRAILING_WRITE_MS);
    expect(h.writes).toBe(0);
    h.fire();
    expect(h.writes).toBe(1);
    expect(loadBreak(h.other)).toEqual({ ok: true, value: enabledState(h.controller.clock) });
    expect(h.controller.flush()).toBeNull();
    expect(h.writes).toBe(1);
  });

  it('новый breakDue сохраняется немедленно и отменяет отложенную запись', () => {
    // Ловит: назначенный перерыв ждёт trailing и теряется при закрытии, либо после немедленной записи срабатывает лишний таймер.
    const h = harness();
    for (let minute = 0; minute <= 15; minute += 1) {
      h.now = T0 + minute * MINUTE;
      h.controller.action();
    }
    expect(h.controller.clock.breakDue).toBe(true);
    expect(h.writes).toBe(1);
    expect(h.pending).toBeNull();
    expect(loadBreak(h.other)).toEqual({ ok: true, value: enabledState(dueClock()) });
  });

  it('transition начинает назначенный перерыв, на границе завершает его и возвращает актуальное состояние', () => {
    // Ловит: переход не пишет начало/конец сразу, начинает перерыв без breakDue или продлевает уже истёкший.
    const h = harness(enabledState(dueClock()));
    const started = h.controller.transition();
    expect(started.clock).toEqual({ ...dueClock(), breakDue: false, sinceBreak: 0, breakUntil: T0 + 5 * MINUTE });
    expect(h.controller.clock).toEqual(started.clock);
    expect(h.controller.settings).toEqual(on);
    expect(h.writes).toBe(1);
    h.now = T0 + 5 * MINUTE;
    const finished = h.controller.transition();
    expect(finished.clock).toMatchObject({ breakUntil: null, lastAction: null });
    expect(h.writes).toBe(2);
    expect(loadBreak(h.other)).toEqual({ ok: true, value: finished });
  });

  it('flush принимает чужой идущий перерыв и не затирает его локальным dirty', () => {
    // Ловит: отложенный stale-snapshot поверх чужого breakUntil; повторный отменённый trailing снова пишет старое.
    const h = harness();
    h.controller.action();
    const running = startBreakIfDue(dueClock(), T0 + 15 * MINUTE, on);
    expect(saveBreakClock(h.other, running)).toEqual({ ok: true });
    h.now = T0 + 16 * MINUTE;
    expect(h.controller.flush()).toBeNull();
    expect(h.controller.clock).toEqual(running);
    expect(h.writes).toBe(0);
    expect(h.pending).toBeNull();
    h.fire();
    expect(h.writes).toBe(0);
  });

  it('conflict отдаётся наружу без повтора старого снимка с новым rev', () => {
    // Ловит: обработчик conflict тут же перечитывает rev и повторяет запись, затирая соседнюю вкладку; повторный flush делает ещё одну попытку.
    const h = harness();
    h.controller.action();
    h.beforeWrite = () => {
      const latest = h.other.loadDevice();
      if (latest.kind === 'ok') h.other.saveDevice({ ...latest.device, rev: latest.device.rev + 1, players: [{ pid: 'p2', order: 0 }] }, latest.device.rev);
    };
    expect(h.controller.flush()).toEqual({ ok: false, err: 'conflict' });
    expect(h.controller.error).toBe('conflict');
    expect(h.writes).toBe(1);
    expect(h.controller.flush()).toBeNull();
    expect(h.writes).toBe(1);
    const latest = h.other.loadDevice();
    expect(latest).toMatchObject({ kind: 'ok', device: { rev: 1, players: [{ pid: 'p2', order: 0 }] } });
  });

  it.each(['quota', 'readonly', 'denied'] as const)('%s передаётся наружу и остаётся доступен в error', (err) => {
    // Ловит: контроллер проглатывает отказ хранилища или подменяет его общим conflict.
    const h = harness();
    h.controller.action();
    h.writeError = err;
    expect(h.controller.flush()).toEqual({ ok: false, err });
    expect(h.controller.error).toBe(err);
  });

  it('внешнее обновление без dirty принимается, с обычным dirty не складывается и не теряется', () => {
    // Ловит: storage-обновление затирает локальную активность или два счётчика вкладок суммируются.
    const h = harness();
    const foreign = { ...emptyBreakClock(), lastAction: T0 + 4000, sinceBreak: 4000 };
    expect(saveBreakClock(h.other, foreign)).toEqual({ ok: true });
    expect(h.controller.sync().clock).toEqual(foreign);
    h.now = T0 + 5000;
    h.controller.action();
    const local = h.controller.clock;
    expect(saveBreakClock(h.other, { ...foreign, lastAction: T0 + 6000, sinceBreak: 9000 })).toEqual({ ok: true });
    expect(h.controller.sync().clock).toEqual(local);
    expect(h.controller.clock.sinceBreak).toBe(5000);
    expect(h.writes).toBe(0);
  });

  it('внешний идущий перерыв принимается всегда, даже с локальным dirty', () => {
    // Ловит: sync сохраняет локальные часы важнее чужого перерыва, поэтому оверлей не открывается в этой вкладке.
    const h = harness();
    h.controller.action();
    const running = startBreakIfDue(dueClock(), T0 + 15 * MINUTE, on);
    expect(saveBreakClock(h.other, running)).toEqual({ ok: true });
    h.now = T0 + 16 * MINUTE;
    expect(h.controller.sync()).toEqual(enabledState(running));
    expect(h.pending).toBeNull();
    expect(h.controller.flush()).toBeNull();
    expect(h.writes).toBe(0);
  });

  it('pagehide-flush синхронно пишет dirty, dispose отменяет trailing и делает методы холостыми', () => {
    // Ловит: pagehide откладывает запись в уже недоступный таймер; dispose оставляет таймер, который пишет после размонтирования.
    const h = harness();
    h.controller.action();
    expect(h.controller.flush()).toEqual({ ok: true });
    expect(h.writes).toBe(1);
    h.now = T0 + 1000;
    h.controller.action();
    expect(h.pending).not.toBeNull();
    h.controller.dispose();
    expect(h.pending).toBeNull();
    h.fire();
    h.controller.action();
    h.controller.transition();
    expect(h.controller.flush()).toBeNull();
    expect(h.writes).toBe(1);
  });

  it('повтор действия с тем же timestamp после записи не создаёт новый dirty и rev', () => {
    // Ловит: recordAction вернул равные часы новым объектом, а контроллер принял ссылочное отличие за изменение.
    const h = harness();
    h.controller.action();
    expect(h.controller.flush()).toEqual({ ok: true });
    expect(h.writes).toBe(1);
    const before = h.controller.clock;
    h.controller.action();
    expect(h.controller.clock).toEqual(before);
    expect(h.pending).toBeNull();
    expect(h.controller.flush()).toBeNull();
    expect(h.writes).toBe(1);
  });

  it('onError сообщает новую ошибку и снятие, не дублируя неизменную', () => {
    // Ловит: Session не узнаёт об отказе без не реактивного error либо повторный flush перезаписывает notice одинаковыми событиями.
    const seen: (BreakError | null)[] = [];
    const h = harness(enabledState(), (error) => seen.push(error));
    h.controller.action();
    h.writeError = 'quota';
    expect(h.controller.flush()).toEqual({ ok: false, err: 'quota' });
    expect(h.controller.flush()).toEqual({ ok: false, err: 'quota' });
    h.writeError = null;
    expect(h.controller.flush()).toEqual({ ok: true });
    expect(seen).toEqual(['quota', null]);
  });

  it('без изменений transition, sync и flush не делают записей', () => {
    // Ловит: каждый переход или storage-событие увеличивает rev при равных часах.
    const h = harness();
    expect(h.controller.transition().clock).toEqual(emptyBreakClock());
    expect(h.controller.sync().clock).toEqual(emptyBreakClock());
    expect(h.controller.flush()).toBeNull();
    expect(h.writes).toBe(0);
    const raw = h.mem.map.get(`${P}device`);
    h.controller.transition();
    expect(h.mem.map.get(`${P}device`)).toBe(raw);
  });

  it.each(['sync', 'transition'] as const)('К13 после conflict действие не воскрешает старый снимок, %s снимает блокировку', (unlock) => {
    // Ловит: следующее действие снова поднимает dirty и затирает чужие часы, либо явная синхронизация не снимает блокировку.
    const h = harness();
    h.controller.action();
    const foreign = { ...emptyBreakClock(), lastAction: T0 + 4000, sinceBreak: 4000 };
    h.beforeWrite = () => {
      expect(saveBreakClock(h.other, foreign)).toEqual({ ok: true });
    };
    expect(h.controller.flush()).toEqual({ ok: false, err: 'conflict' });
    h.beforeWrite = undefined;
    h.now = T0 + 1000;
    h.controller.action();
    expect(h.controller.flush()).toBeNull();
    expect(h.writes).toBe(1);
    expect(loadBreak(h.other)).toEqual({ ok: true, value: enabledState(foreign) });
    expect(h.controller[unlock]()).toEqual(enabledState(foreign));
    h.now = T0 + 5000;
    h.controller.action();
    expect(h.controller.clock).toMatchObject({ lastAction: T0 + 5000, sinceBreak: 5000 });
    expect(h.controller.flush()).toEqual({ ok: true });
    expect(h.writes).toBe(2);
  });

  it.each([
    ['с предварительным flush', true],
    ['без предварительного flush', false],
  ])('К13 transition применяет свежий порог к локальным часам %s', (_label, flushFirst) => {
    // Ловит: stale-snapshot со старым порогом 15 минут затирает или не принимает breakDue, назначенный родителем при пороге 10 минут.
    const h = harness();
    for (let minute = 0; minute <= 12; minute += 4) {
      h.now = T0 + minute * MINUTE;
      h.controller.action();
    }
    const local = h.controller.clock;
    expect(local).toMatchObject({ sinceBreak: 12 * MINUTE, breakDue: false });
    expect(saveBreakClock(h.other, local)).toEqual({ ok: true });
    const shorter: BreakSettings = { ...on, playMinutes: 10 };
    expect(saveBreakSettings(h.other, shorter)).toEqual({ ok: true });
    if (flushFirst) {
      expect(h.controller.flush()).toEqual({ ok: true });
      expect(h.controller.settings).toEqual(shorter);
      expect(h.controller.clock.breakDue).toBe(true);
      expect(loadBreak(h.other)).toEqual({ ok: true, value: { settings: shorter, clock: { ...local, breakDue: true } } });
    }
    const started = h.controller.transition();
    expect(started.settings).toEqual(shorter);
    expect(started.clock).toMatchObject({ breakDue: false, sinceBreak: 0, breakUntil: T0 + 17 * MINUTE });
    expect(h.pending).toBeNull();
    expect(h.writes).toBe(flushFirst ? 2 : 1);
    expect(loadBreak(h.other)).toEqual({ ok: true, value: started });
  });

  it('К13 равные свежие часы принимаются без записи и роста rev', () => {
    // Ловит: одинаковый timestamp в двух вкладках всё равно пишется повторно и увеличивает rev.
    const h = harness();
    h.controller.action();
    const local = h.controller.clock;
    expect(saveBreakClock(h.other, local)).toEqual({ ok: true });
    expect(h.controller.flush()).toBeNull();
    expect(h.controller.clock).toEqual(local);
    expect(h.writes).toBe(0);
    expect(loadBreak(h.other)).toEqual({ ok: true, value: enabledState(local) });
    expect(h.other.loadDevice()).toMatchObject({ kind: 'ok', device: { rev: 1 } });
  });

  it.each([
    ['на границе', 5 * MINUTE],
    ['после границы', 5 * MINUTE + 1000],
  ])('К13 действие %s конца перерыва сразу сохраняет breakUntil:null', (_label, offset) => {
    // Ловит: конец перерыва остаётся только в памяти до trailing и теряется при закрытии вкладки.
    const h = harness(enabledState(startBreakIfDue(dueClock(), T0 + 15 * MINUTE, on)));
    h.now = T0 + 15 * MINUTE + offset;
    const finished = h.controller.action();
    expect(finished.clock).toMatchObject({ breakUntil: null, lastAction: T0 + 15 * MINUTE + offset });
    expect(h.writes).toBe(1);
    expect(h.pending).toBeNull();
    expect(loadBreak(h.other)).toEqual({ ok: true, value: finished });
  });
});
