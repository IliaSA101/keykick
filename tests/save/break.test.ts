/**
 * Перерыв (071 Т65, Р3): чистые часы без истории по дням и безопасная запись `device.parent.break`.
 * Отдельная подготовка от `storage.test.ts`: большинство проверок — чистые функции без хранилища;
 * хранилище здесь в памяти. У каждого теста строка «Ловит:».
 */
import { describe, expect, it } from 'vitest';
import { loadBreak, saveBreakClock, saveBreakSettings, type BreakDisk } from '../../src/app/save/break';
import { createStore, newDevice } from '../../src/app/save/store';
import {
  breakLeft,
  applyBreakSettings,
  finishBreakIfOver,
  IDLE_MS,
  MINUTE_MS,
  recordAction,
  startBreakIfDue,
  type BreakClock,
  type BreakSettings,
} from '../../src/engine/break/clock';
import { BREAK_MINUTES, PLAY_MINUTES, defaultBreakSettings, emptyBreak, emptyBreakClock } from '../../src/engine/break/model';
import { parseBreak, parseBreakClock, parseBreakSettings } from '../../src/engine/break/parse';
import { deviceProblems, type Device } from '../../src/engine/save/device';
import { createKeyValue } from '../../src/app/save/storage';
import { P, setup } from '../fixtures/storageKit';

const T0 = 1_800_000_000_000;
const on: BreakSettings = { enabled: true, playMinutes: 15, breakMinutes: 5 };

/** Действия каждую минуту, начиная с T0; первое действие только открывает сеанс. */
function play(total: number, settings = on, start = emptyBreakClock()): BreakClock {
  let out = start;
  for (let t = 0; t <= total; t += MINUTE_MS) out = recordAction(out, T0 + t, settings);
  return out;
}

describe('071 Т65: чистые часы перерыва', () => {
  it('по умолчанию выключен; варианты — 10/15/20/25 и 3/5/10 минут', () => {
    // Ловит: перерыв снова включён по умолчанию или настройки принимают произвольные числа.
    expect(defaultBreakSettings()).toEqual({ enabled: false, playMinutes: 15, breakMinutes: 5 });
    expect(PLAY_MINUTES).toEqual([10, 15, 20, 25]);
    expect(BREAK_MINUTES).toEqual([3, 5, 10]);
    expect(play(20 * MINUTE_MS, defaultBreakSettings()).breakDue).toBe(false);
    expect(emptyBreak()).toEqual({ settings: defaultBreakSettings(), clock: emptyBreakClock() });
  });

  it('промежуток ровно 4 минуты засчитывается, дольше — нет; вход не мутируется', () => {
    // Ловит: строгое `< 4` теряет граничное время, а `<=` на другой границе считает сон игрой; мутация портит прошлый снимок.
    const first = recordAction(emptyBreakClock(), T0, on);
    const before = { ...first };
    const exact = recordAction(first, T0 + IDLE_MS, on);
    expect(exact.sinceBreak).toBe(IDLE_MS);
    expect(first).toEqual(before);
    const over = recordAction(first, T0 + IDLE_MS + 1, on);
    expect(over.sinceBreak).toBe(0);
    expect(over.lastAction).toBe(T0 + IDLE_MS + 1);
  });

  it('длинная пауза не короче выбранного отдыха сбрасывает накопленное, но не добавляет его', () => {
    // Ловит: пять минут без действий засчитаны как игра; короткая неактивность между 4 и 5 минутами случайно обнуляет счёт.
    const before = play(2 * MINUTE_MS);
    const rested = recordAction(before, T0 + 7 * MINUTE_MS, on);
    expect(rested.sinceBreak).toBe(0);
    expect(rested.breakDue).toBe(false);
    const idle = recordAction(before, T0 + 6.5 * MINUTE_MS, on);
    expect(idle.sinceBreak).toBe(2 * MINUTE_MS);
    expect(idle.breakDue).toBe(false);
  });

  it('набранный перерыв только назначается: тайм сам не обрывается', () => {
    // Ловит: recordAction сразу ставит breakUntil и прерывает печать посреди тайма.
    expect(play(14 * MINUTE_MS).breakDue).toBe(false);
    const due = play(15 * MINUTE_MS);
    expect(due.breakDue).toBe(true);
    expect(due.breakUntil).toBeNull();
    expect(breakLeft(due, T0 + 15 * MINUTE_MS, on)).toBe(0);
    const later = recordAction(due, T0 + 16 * MINUTE_MS, on);
    expect(later.breakDue).toBe(true);
    expect(later.breakUntil).toBeNull();
  });

  it('переход начинает только назначенный перерыв; точный конец снимает его, действия внутри не считаются', () => {
    // Ловит: перерыв начинается без breakDue, не кончается на границе или его минуты добавляются к активному времени.
    const end = T0 + 15 * MINUTE_MS;
    const due = play(15 * MINUTE_MS);
    const running = startBreakIfDue(due, end, on);
    expect(running).toMatchObject({ breakDue: false, sinceBreak: 0, breakUntil: end + 5 * MINUTE_MS });
    expect(startBreakIfDue(play(MINUTE_MS), end, on).breakUntil).toBeNull();
    expect(breakLeft(running, end + MINUTE_MS, on)).toBe(4 * MINUTE_MS);
    expect(recordAction(running, end + MINUTE_MS, on)).toBe(running);
    expect(finishBreakIfOver(running, end + MINUTE_MS, on)).toBe(running);
    const done = finishBreakIfOver(running, end + 5 * MINUTE_MS, on);
    expect(done).toMatchObject({ breakUntil: null, lastAction: null });
    const after = recordAction(running, end + 5 * MINUTE_MS + 1, on);
    expect(after.sinceBreak).toBe(0);
    expect(after.breakUntil).toBeNull();
  });

  it('смена настроек: выключение снимает перерыв, более короткая игра назначает его сразу', () => {
    // Ловит: выключенный перерыв продолжает идти; уменьшение порога не действует до следующего действия.
    const running = startBreakIfDue(play(15 * MINUTE_MS), T0 + 15 * MINUTE_MS, on);
    const cleared = applyBreakSettings(running, { ...on, enabled: false });
    expect(cleared).toMatchObject({ breakDue: false, breakUntil: null });
    expect(breakLeft(running, T0 + 16 * MINUTE_MS, { ...on, enabled: false })).toBe(0);
    const twelve = play(12 * MINUTE_MS);
    expect(applyBreakSettings(twelve, { ...on, playMinutes: 10 }).breakDue).toBe(true);
    expect(applyBreakSettings(twelve, on)).toBe(twelve);
  });

  it('NaN игнорируется, обратные часы не растят активное время и не растягивают перерыв', () => {
    // Ловит: NaN попадает в сохранение (JSON превращает его в null), отрицательный gap вычитается, перевод часов назад даёт бесконечный перерыв.
    const before = play(MINUTE_MS);
    expect(recordAction(before, Number.NaN, on)).toBe(before);
    expect(recordAction(before, Number.POSITIVE_INFINITY, on)).toBe(before);
    const backwards = recordAction(before, T0 - 1000, on);
    expect(backwards.sinceBreak).toBe(MINUTE_MS);
    const running = startBreakIfDue(play(15 * MINUTE_MS), T0 + 15 * MINUTE_MS, on);
    expect(breakLeft(running, T0 - 86_400_000, on)).toBe(5 * MINUTE_MS);
    expect(breakLeft(running, Number.NaN, on)).toBe(0);
    expect(startBreakIfDue(play(15 * MINUTE_MS), Number.NaN, on).breakUntil).toBeNull();
    expect(finishBreakIfOver(running, Number.NaN, on)).toBe(running);
  });

  it('разбор: мусор безопасно становится default/empty, годные поля и круг JSON сохраняются', () => {
    // Ловит: `__proto__`, массив, NaN, отрицательные и неразрешённые значения проходят в часы; битое поле роняет остальные.
    for (const raw of [null, undefined, 5, 'x', true, []]) expect(parseBreak(raw)).toEqual(emptyBreak());
    expect(parseBreakSettings({ enabled: 'да', playMinutes: 17, breakMinutes: 4 })).toEqual(defaultBreakSettings());
    expect(parseBreakSettings({ enabled: true, playMinutes: 20, breakMinutes: 10 })).toEqual({ enabled: true, playMinutes: 20, breakMinutes: 10 });
    expect(parseBreakClock({ lastAction: -1, sinceBreak: Number.NaN, breakDue: 'да', breakUntil: Infinity, __proto__: { polluted: true } })).toEqual(emptyBreakClock());
    expect(parseBreakClock({ lastAction: 12.9, sinceBreak: 30, breakDue: true, breakUntil: 50 })).toEqual({ lastAction: 12, sinceBreak: 30, breakDue: true, breakUntil: 50 });
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    const state = { settings: on, clock: play(15 * MINUTE_MS) };
    expect(parseBreak(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });
});

describe('071 Т65: форма устройства', () => {
  it('старое устройство без break валидно и читается как default/empty; незнакомые поля не мешают', () => {
    // Ловит: обязательное новое поле ломает все старые сохранения; чтение подставляет undefined вместо безопасных часов.
    const { store } = setup();
    const old = { ...newDevice(), parent: { gate: 'pin', exported: '2026-11-20', future: 1 }, bin: { p2: '2026-11-21' }, future: 'keep' } as Device;
    expect(store.saveDevice(old, null)).toEqual({ ok: true });
    expect(store.loadDevice()).toEqual({ kind: 'ok', device: old });
    expect(loadBreak(store)).toEqual({ ok: true, value: emptyBreak() });
  });

  it('невалидные settings/clock отклоняются, а gate/exported/bin и незнакомые поля остаются допустимыми', () => {
    // Ловит: NaN, отрицательное время, произвольная длина или отсутствующий clock записаны как «годные» и потом ломают загрузку.
    const base = newDevice();
    const good = { settings: on, clock: emptyBreakClock(), future: true };
    expect(deviceProblems({ ...base, parent: { gate: 'pin', exported: '2026-11-20', break: good }, bin: { p1: '2026-11-21' }, future: 1 })).toBe(false);
    const bad = [
      null,
      [],
      {},
      { settings: on },
      { clock: emptyBreakClock() },
      { settings: { ...on, playMinutes: 17 }, clock: emptyBreakClock() },
      { settings: { ...on, enabled: 'да' }, clock: emptyBreakClock() },
      { settings: on, clock: { ...emptyBreakClock(), sinceBreak: -1 } },
      { settings: on, clock: { ...emptyBreakClock(), lastAction: Number.NaN } },
      { settings: on, clock: { ...emptyBreakClock(), breakUntil: 'завтра' } },
      { settings: on, clock: { ...emptyBreakClock(), breakDue: 1 } },
    ];
    for (const value of bad) expect(deviceProblems({ ...base, parent: { gate: 'none', break: value } })).toBe(true);
    const { store, mem } = setup();
    expect(store.saveDevice({ ...base, parent: { gate: 'none', break: bad[7] } } as Device, null)).toEqual({ ok: false, err: 'invalid', why: ['device'] });
    expect(mem.map.has(`${P}device`)).toBe(false);
  });
});

describe('071 Т65: запись состояния на устройстве', () => {
  function storedDevice(mem: ReturnType<typeof setup>['mem']): Device {
    return JSON.parse(mem.map.get(`${P}device`) ?? '{}') as Device;
  }

  it('после 12 минут снижение порога до 10 сохраняет breakDue, а переход начинает перерыв', () => {
    // Ловит: saveBreakSettings меняет только settings, поэтому сохранённые часы не назначают перерыв до следующего действия.
    const { store, open, mem } = setup();
    const twelve = play(12 * MINUTE_MS);
    const base = { ...newDevice(), parent: { gate: 'none', break: { settings: on, clock: twelve } } };
    expect(store.saveDevice(base, null)).toEqual({ ok: true });
    const shorter = { ...on, playMinutes: 10 } as const;
    expect(saveBreakSettings(store, shorter)).toEqual({ ok: true });
    const saved = loadBreak(open());
    expect(saved).toEqual({ ok: true, value: { settings: shorter, clock: { ...twelve, breakDue: true } } });
    if (!saved.ok) return;
    expect(startBreakIfDue(saved.value.clock, T0 + 12 * MINUTE_MS, saved.value.settings)).toMatchObject({
      breakDue: false,
      breakUntil: T0 + 17 * MINUTE_MS,
    });
    expect(storedDevice(mem).rev).toBe(1);
  });

  it('выключение и быстрое включение не возвращают старый перерыв; каждая смена пишется один раз', () => {
    // Ловит: повторное включение оставляет прежний breakUntil; настройки и часы пишутся отдельно и дают лишний rev.
    const { store, open, mem } = setup();
    const running = startBreakIfDue(play(15 * MINUTE_MS), T0 + 15 * MINUTE_MS, on);
    const oldUntil = running.breakUntil;
    expect(oldUntil).toBe(T0 + 20 * MINUTE_MS);
    const base = { ...newDevice(), parent: { gate: 'none', break: { settings: on, clock: running } } };
    expect(store.saveDevice(base, null)).toEqual({ ok: true });
    let loads = 0;
    const revisions: { next: number; expected: number }[] = [];
    const disk: BreakDisk = {
      loadDevice: () => {
        loads += 1;
        return store.loadDevice();
      },
      saveDevice: (next, rev) => {
        revisions.push({ next: next.rev, expected: rev ?? -1 });
        return store.saveDevice(next, rev);
      },
    };
    expect(saveBreakSettings(disk, { ...on, enabled: false })).toEqual({ ok: true });
    expect(loads).toBe(1);
    expect(revisions).toEqual([{ next: 1, expected: 0 }]);
    expect(storedDevice(mem).parent.break).toEqual({
      settings: { ...on, enabled: false },
      clock: { ...running, breakDue: false, breakUntil: null },
    });
    expect(saveBreakSettings(disk, on)).toEqual({ ok: true });
    expect(loads).toBe(2);
    expect(revisions).toEqual([{ next: 1, expected: 0 }, { next: 2, expected: 1 }]);
    expect(storedDevice(mem).rev).toBe(2);
    const saved = loadBreak(open());
    expect(saved).toEqual({ ok: true, value: { settings: on, clock: { ...running, breakDue: false, breakUntil: null } } });
    if (!saved.ok || oldUntil === null) return;
    expect(breakLeft(saved.value.clock, oldUntil - 1, saved.value.settings)).toBe(0);
    expect(startBreakIfDue(saved.value.clock, oldUntil - 1, saved.value.settings)).toBe(saved.value.clock);
  });

  it('настройки и часы пишутся с rev+1 и переживают новое чтение; players/bin/exported/gate сохранены', () => {
    // Ловит: запись собирает устройство заново и стирает детей/корзину/выгрузку; запись часов затирает только что сменённые настройки.
    const { store, open, mem } = setup();
    const base = {
      ...newDevice(),
      players: [{ pid: 'p1', order: 0 }],
      bin: { p2: '2026-11-20' },
      parent: { gate: 'pin', exported: '2026-11-21', future: { keep: true } },
      future: 'keep',
    } as Device;
    expect(store.saveDevice(base, null)).toEqual({ ok: true });
    expect(saveBreakSettings(store, on)).toEqual({ ok: true });
    const clock = play(15 * MINUTE_MS);
    expect(saveBreakClock(store, clock)).toEqual({ ok: true });
    expect(loadBreak(open())).toEqual({ ok: true, value: { settings: on, clock } });
    const after = storedDevice(mem);
    expect(after.rev).toBe(2);
    expect(after.players).toEqual(base.players);
    expect(after.bin).toEqual(base.bin);
    expect(after.parent).toMatchObject({ gate: 'pin', exported: '2026-11-21', future: { keep: true } });
    expect((after as Device & { future?: string }).future).toBe('keep');
  });

  it('conflict: чужой rev, игроки, корзина и выгрузка остаются на диске, повторной записи поверх нет', () => {
    // Ловит: обработчик конфликта повторяет запись с null/новым rev и затирает соседнюю вкладку вместе с players/bin/exported.
    const { store, open, mem } = setup();
    const base = { ...newDevice(), players: [{ pid: 'p1', order: 0 }], parent: { gate: 'pin', exported: '2026-11-20' } } as Device;
    expect(store.saveDevice(base, null)).toEqual({ ok: true });
    const other = open();
    const racing: BreakDisk = {
      loadDevice: () => store.loadDevice(),
      saveDevice: (next, rev) => {
        const latest = other.loadDevice();
        if (latest.kind === 'ok') {
          other.saveDevice({ ...latest.device, rev: latest.device.rev + 1, players: [{ pid: 'p2', order: 0 }], bin: { p1: '2026-11-25' }, parent: { ...latest.device.parent, exported: '2026-11-26' } }, latest.device.rev);
        }
        return store.saveDevice(next, rev);
      },
    };
    expect(saveBreakSettings(racing, on)).toEqual({ ok: false, err: 'conflict' });
    const after = storedDevice(mem);
    expect(after.rev).toBe(1);
    expect(after.players).toEqual([{ pid: 'p2', order: 0 }]);
    expect(after.bin).toEqual({ p1: '2026-11-25' });
    expect(after.parent).toMatchObject({ gate: 'pin', exported: '2026-11-26' });
    expect(after.parent.break).toBeUndefined();
  });

  it('readonly и denied: сырое не меняется; отсутствующее устройство не создаётся настройкой', () => {
    // Ловит: более новый device или отказ доступа перезаписывается default/empty; настройка до первого игрока создаёт пустой клуб.
    const { store, mem } = setup();
    expect(loadBreak(store)).toEqual({ ok: true, value: emptyBreak() });
    expect(saveBreakSettings(store, on)).toEqual({ ok: false, err: 'absent' });
    expect(mem.map.has(`${P}device`)).toBe(false);
    const newer = JSON.stringify({ ...newDevice(), fmt: 2, players: [{ pid: 'p1', order: 0 }] });
    mem.map.set(`${P}device`, newer);
    expect(loadBreak(store)).toEqual({ ok: false, err: 'readonly' });
    expect(saveBreakSettings(store, on)).toEqual({ ok: false, err: 'readonly' });
    expect(mem.map.get(`${P}device`)).toBe(newer);
    mem.map.set(`${P}device`, JSON.stringify(newDevice()));
    mem.failRead = true;
    expect(loadBreak(store)).toEqual({ ok: false, err: 'denied' });
    expect(saveBreakClock(store, emptyBreakClock())).toEqual({ ok: false, err: 'denied' });
    expect(mem.map.get(`${P}device`)).toBe(JSON.stringify(newDevice()));
    mem.failRead = false;
    mem.failWrite = 'SecurityError';
    expect(saveBreakSettings(store, on)).toEqual({ ok: false, err: 'denied' });
    expect(mem.map.get(`${P}device`)).toBe(JSON.stringify(newDevice()));
  });

  it('невалидная запись не проходит на диск', () => {
    // Ловит: app API обходит deviceProblems и сохраняет NaN/неподдерживаемый интервал.
    const { store, mem } = setup();
    expect(store.saveDevice(newDevice(), null)).toEqual({ ok: true });
    const before = mem.map.get(`${P}device`);
    expect(saveBreakSettings(store, { ...on, playMinutes: 17 } as unknown as BreakSettings)).toEqual({ ok: false, err: 'invalid', why: ['device'] });
    expect(saveBreakClock(store, { ...emptyBreakClock(), sinceBreak: Number.NaN })).toEqual({ ok: false, err: 'invalid', why: ['device'] });
    expect(mem.map.get(`${P}device`)).toBe(before);
  });

  it('тип диска совместим с настоящим createStore без скрытых зависимостей от Vue и маршрутов', () => {
    // Ловит: минимальный API случайно требует весь Transfer/session, хотя ему нужны только loadDevice/saveDevice.
    const mem = new Map<string, string>();
    const backend = {
      get length() { return mem.size; },
      key: (i: number) => [...mem.keys()][i] ?? null,
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
    const store: BreakDisk = createStore({ prefix: P, local: createKeyValue(backend) });
    expect(loadBreak(store)).toEqual({ ok: true, value: emptyBreak() });
  });
});
