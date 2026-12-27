/** Постоянный журнал ошибок (069-Р6): своя IndexedDB, версия 1, автоинкрементный ключ и последние 200 записей. */
import { done, wrap } from '../persistence/idb';
import type { Crash } from './crash';
import { LOG_LIMIT, type EventRecord } from './log';

const STORE = 'events';

export interface CrashLogDb {
  all(): Promise<EventRecord[]>;
  put(event: EventRecord): Promise<void>;
}

/** `null` — IndexedDB нет: журнал остаётся в памяти. Фабрику передаёт вызывающий, поэтому базу можно подменить тестом. */
export function openCrashDb(factory: IDBFactory | null | undefined, dbName: string): Promise<CrashLogDb | null> {
  if (!factory) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const open = factory.open(dbName, 1);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains(STORE)) open.result.createObjectStore(STORE, { autoIncrement: true });
    };
    open.onerror = () => reject(open.error ?? new Error('crash idb open'));
    open.onsuccess = () => {
      const db = open.result;
      resolve({
        all: async () => wrap(db.transaction(STORE, 'readonly').objectStore(STORE).getAll() as IDBRequest<EventRecord[]>, 'crash idb'),
        put: (event) => {
          const tx = db.transaction(STORE, 'readwrite');
          const store = tx.objectStore(STORE);
          store.add(event);
          const keys = store.getAllKeys();
          keys.onsuccess = () => {
            for (const key of keys.result.slice(0, -LOG_LIMIT)) store.delete(key);
          };
          keys.onerror = () => tx.abort();
          return done(tx, 'crash idb');
        },
      });
    };
  });
}

/**
 * Восстанавливает прошлое и подписывает дозапись. Первая подписка внутри `crash.onEvent` сбрасывает накопленное с загрузки.
 * Записи идут последовательно, чтобы обрезка и порядок не зависели от скорости транзакций; отказ записи не роняет игру.
 * Возвращает функцию ожидания уже поставленных в очередь записей (для теста и аккуратного завершения).
 */
export function persistCrash(crash: Crash, db: CrashLogDb): Promise<() => Promise<void>> {
  return db.all().then((previous) => {
    crash.restore(previous);
    let queue = Promise.resolve();
    crash.onEvent((event) => {
      queue = queue.then(() => db.put(event)).catch(() => {});
    });
    return () => queue;
  });
}
