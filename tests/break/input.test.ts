/** Браузерный шов перерыва: lifecycle подменён без DOM, слушатели и маршрут проверяются на общем Session. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useBreakInput } from '../../src/app/break/input';
import { createBreakController } from '../../src/app/break/controller';
import type { BreakDisk } from '../../src/app/save/break';
import { storePrefix, type Session } from '../../src/app/save/session';
import { newDevice } from '../../src/app/save/store';
import { emptyBreak, emptyBreakClock } from '../../src/engine/break/model';
import { setup } from '../fixtures/storageKit';

const lifecycle = vi.hoisted(() => ({ mounted: [] as Array<() => void>, unmounted: [] as Array<() => void> }));
const navigation = vi.hoisted(() => ({
  route: { path: '/home', fullPath: '/home' },
  replace: vi.fn(),
}));

vi.mock('vue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue')>();
  return {
    ...actual,
    onMounted: (run: () => void) => lifecycle.mounted.push(run),
    onUnmounted: (run: () => void) => lifecycle.unmounted.push(run),
  };
});
vi.mock('vue-router', () => ({
  useRoute: () => navigation.route,
  useRouter: () => ({ replace: navigation.replace }),
}));

const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
const descriptors = {
  add: Object.getOwnPropertyDescriptor(globalThis, 'addEventListener'),
  remove: Object.getOwnPropertyDescriptor(globalThis, 'removeEventListener'),
};

function emit(type: string, event = new Event(type)): void {
  for (const listener of listeners.get(type) ?? []) {
    if (typeof listener === 'function') listener(event);
    else listener.handleEvent(event);
  }
}

function mount(session: Session): void {
  useBreakInput(session);
  lifecycle.mounted.pop()?.();
}

function unmount(): void {
  lifecycle.unmounted.pop()?.();
}

function fakeSession() {
  const api = {
    action: vi.fn(),
    transition: vi.fn(),
    sync: vi.fn(() => emptyBreak()),
    flush: vi.fn(),
    dispose: vi.fn(),
  };
  return { api, session: { break: api } as unknown as Session };
}

function storage(): Event {
  return Object.assign(new Event('storage'), { key: `${storePrefix()}device` });
}

beforeEach(() => {
  lifecycle.mounted.length = 0;
  lifecycle.unmounted.length = 0;
  navigation.route.path = '/home';
  navigation.route.fullPath = '/home';
  navigation.replace.mockReset();
  listeners.clear();
  Object.defineProperty(globalThis, 'addEventListener', {
    configurable: true,
    value: (type: string, listener: EventListenerOrEventListenerObject) => {
      const group = listeners.get(type) ?? new Set<EventListenerOrEventListenerObject>();
      group.add(listener);
      listeners.set(type, group);
    },
  });
  Object.defineProperty(globalThis, 'removeEventListener', {
    configurable: true,
    value: (type: string, listener: EventListenerOrEventListenerObject) => listeners.get(type)?.delete(listener),
  });
});

afterEach(() => {
  for (const [name, descriptor] of Object.entries(descriptors)) {
    const key = name === 'add' ? 'addEventListener' : 'removeEventListener';
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
});

describe('071 Т65: ввод перерыва в оболочке', () => {
  it('К13 remount с тем же Session сохраняет action/transition и не дублирует DOM listeners', () => {
    // Ловит: unmount App навсегда dispose-ит общий контроллер; повторный mount добавляет второй capture-listener.
    const { store } = setup();
    const settings = { enabled: true, playMinutes: 15, breakMinutes: 5 } as const;
    expect(store.saveDevice({ ...newDevice(), parent: { gate: 'none', break: { settings, clock: emptyBreakClock() } } }, null)).toEqual({ ok: true });
    const disk: BreakDisk = {
      loadDevice: vi.fn(() => store.loadDevice()),
      saveDevice: (device, rev) => store.saveDevice(device, rev),
    };
    let now = 1_800_000_000_000;
    const controller = createBreakController({ disk, now: () => now, schedule: () => () => undefined });
    const action = vi.spyOn(controller, 'action');
    const session = { break: controller } as unknown as Session;
    mount(session);
    unmount();
    emit('keydown');
    expect(action).not.toHaveBeenCalled();
    mount(session);
    now += 1000;
    emit('keydown');
    expect(action).toHaveBeenCalledTimes(1);
    expect(controller.clock.lastAction).toBe(now);
    controller.transition();
    expect(disk.loadDevice).toHaveBeenCalledTimes(2);
    controller.dispose();
  });

  it.each(['/phone', '/f/accepted', '/dev/frame/match'])('К13 storage на %s выходит до sync и чтения устройства', (path) => {
    // Ловит: storage на служебном адресе зовёт sync до route check и читает localStorage вопреки изоляции телефона/стенда.
    const { api, session } = fakeSession();
    navigation.route.path = path;
    navigation.route.fullPath = path;
    mount(session);
    emit('storage', storage());
    expect(api.sync).not.toHaveBeenCalled();
  });

  it('К13 storage на /break синхронизирует состояние без redirect', () => {
    // Ловит: общий breakPathFree отсекает /break до sync, поэтому выключение родителем в другой вкладке не снимает заставку.
    const { api, session } = fakeSession();
    api.sync.mockReturnValue({
      settings: { enabled: true, playMinutes: 15, breakMinutes: 5 },
      clock: { ...emptyBreakClock(), breakUntil: Date.now() + 60_000 },
    });
    navigation.route.path = '/break';
    navigation.route.fullPath = '/break?from=%2Fhome';
    mount(session);
    emit('storage', storage());
    expect(api.sync).toHaveBeenCalledTimes(1);
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it('К13 storage на игровом адресе синхронизирует перерыв', () => {
    // Ловит: ранний выход по ошибке относит игровой адрес к служебным и соседняя вкладка не открывает перерыв.
    const { api, session } = fakeSession();
    mount(session);
    emit('storage', storage());
    expect(api.sync).toHaveBeenCalledTimes(1);
  });
});
