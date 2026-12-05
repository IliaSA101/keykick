/**
 * Настройки звука на устройстве (071-Р8): читаются из `device.sound` при первом обращении, пишутся в запись устройства
 * через хранилище (`saveDevice` с `rev`), переживают F5. Шов — `SoundDisk`: настоящее хранилище браузера или двойник теста.
 * Устройства ещё нет (ни одного игрока) или оно битое / новее — настройки живут в памяти вкладки, диск не трогаем.
 */
import { ref, type Ref } from 'vue';
import { soundFrom, withSound, type SoundSettings } from '../../engine/sound/settings';
import { storePrefix } from '../save/session';
import { browserLocal, createKeyValue } from '../save/storage';
import { createStore, type Store } from '../save/store';

export type SoundDisk = Pick<Store, 'loadDevice' | 'saveDevice'>;

export interface SoundEvents {
  /** Подписка на запись устройства другой вкладкой; возвращает снятие listener. */
  onStorage(listener: () => void): () => void;
}

export interface SoundPrefs {
  settings: Readonly<Ref<SoundSettings>>;
  /** Меняет часть настроек и пишет в устройство. Диск отказал — настройка остаётся в памяти вкладки. */
  set(patch: Partial<SoundSettings>): void;
  /** Перечитать из устройства (другая вкладка могла поменять). */
  reload(): void;
  /** Снять listener второй вкладки (смена общего экземпляра, стенд, тест). */
  dispose(): void;
}

function browserEvents(): SoundEvents | undefined {
  if (typeof globalThis.addEventListener !== 'function') return undefined;
  return {
    onStorage(listener) {
      globalThis.addEventListener('storage', listener);
      return () => globalThis.removeEventListener('storage', listener);
    },
  };
}

export function createSoundPrefs(disk: SoundDisk | undefined, events: SoundEvents | undefined = browserEvents()): SoundPrefs {
  const settings = ref(soundFrom(undefined)) as Ref<SoundSettings>;
  function reload(): void {
    try {
      const got = disk?.loadDevice();
      if (got?.kind === 'ok') settings.value = soundFrom(got.device.sound);
    } catch {
      // Диск недоступен — остаётся то, что в памяти.
    }
  }
  function set(patch: Partial<SoundSettings>): void {
    try {
      const got = disk?.loadDevice();
      // Основа — диск (другая вкладка могла поменять соседнее поле), иначе память вкладки.
      const base = got?.kind === 'ok' ? soundFrom(got.device.sound) : settings.value;
      settings.value = soundFrom({ ...base, ...patch });
      if (got?.kind === 'ok') disk?.saveDevice(withSound(got.device, settings.value), got.device.rev);
    } catch {
      settings.value = soundFrom({ ...settings.value, ...patch });
      // Запись не вышла — звук уже изменён в памяти, игра идёт.
    }
  }
  reload();
  const dispose = disk !== undefined && events !== undefined ? events.onStorage(reload) : () => undefined;
  return { settings, set, reload, dispose };
}

let shared: SoundPrefs | undefined;

/** Общие настройки вкладки на хранилище браузера (тот же префикс ключей, что у сеанса). */
export function useSoundPrefs(): SoundPrefs {
  shared ??= createSoundPrefs(browserDisk());
  return shared;
}

/** Подменяет общие настройки (тесты); `undefined` — сбросить. */
export function setSoundPrefs(p: SoundPrefs | undefined): void {
  shared?.dispose();
  shared = p;
}

function browserDisk(): SoundDisk | undefined {
  const local = browserLocal();
  if (local === undefined) return undefined;
  return createStore({ prefix: storePrefix(), local: createKeyValue(local) });
}
