/**
 * Хранилище строк (060 design §3, 059 С-19): единственное место, где живут localStorage и sessionStorage.
 * Любой отказ — результатом, не исключением. Хранилище внедряется: тест подменяет `Backend`.
 */

import { prefix, type Channel } from '../../engine/release/keys';
import { DEVICE_FMT, DEVICE_KIND, deviceProblems } from '../../engine/save/device';

/** Что нужно от хранилища: подмножество `Storage`, годное для подмены в тесте. */
export type Backend = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

/** `quota` — места нет; `denied` — доступа нет (режим без хранилища, запрет, сбой); `absent` — ключа нет. */
export type StorageErr = 'quota' | 'denied' | 'absent';

export interface Fail<E extends string> {
  ok: false;
  err: E;
}

/** Результат с полезным значением. */
export type Got<T, E extends string = StorageErr> = { ok: true; value: T } | Fail<E>;
/** Результат без значения. */
export type Done<E extends string = StorageErr> = { ok: true } | Fail<E>;

/** Ключи вкладки собираются здесь же: выбор игрока и недоставленный кубковый пак не дублируют литералы в экранах. */
export const tabKey = (prefix: string): string => `${prefix}tab`;
export const cupPackKey = (prefix: string, pid: string): string => `${prefix}cupPack.${pid}`;

export interface KeyValue {
  read(key: string): Got<string>;
  write(key: string, value: string): Done;
  /** Удаление ключа, которого нет, — успех. */
  remove(key: string): Done;
  /** Ключи, начинающиеся с `prefix`; порядок не определён. */
  keys(prefix: string): Got<string[], 'denied'>;
}

/** Ошибка записи — квота? Имена и коды у браузеров разные (Chrome, Safari, старый Firefox). */
function isQuota(e: unknown): boolean {
  if (typeof e !== 'object' || e === null) return false;
  const { name, code } = e as { name?: unknown; code?: unknown };
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014;
}

const DENIED = { ok: false, err: 'denied' } as const;

/** Обёртка над хранилищем; `backend === undefined` (хранилища нет) — всё `denied`. */
export function createKeyValue(backend: Backend | undefined): KeyValue {
  return {
    read(key) {
      if (!backend) return DENIED;
      try {
        const v = backend.getItem(key);
        return v === null ? { ok: false, err: 'absent' } : { ok: true, value: v };
      } catch {
        return DENIED;
      }
    },
    write(key, value) {
      if (!backend) return DENIED;
      try {
        backend.setItem(key, value);
        return { ok: true };
      } catch (e) {
        return isQuota(e) ? { ok: false, err: 'quota' } : DENIED;
      }
    },
    remove(key) {
      if (!backend) return DENIED;
      try {
        backend.removeItem(key);
        return { ok: true };
      } catch {
        return DENIED;
      }
    },
    keys(prefix) {
      if (!backend) return DENIED;
      try {
        const found: string[] = [];
        for (let i = 0; i < backend.length; i++) {
          const k = backend.key(i);
          if (k !== null && k.startsWith(prefix)) found.push(k);
        }
        return { ok: true, value: found };
      } catch {
        return DENIED;
      }
    },
  };
}

/** Постоянное хранилище браузера. Само обращение к `localStorage` может бросить (запрет cookies) — тогда `undefined`. */
export function browserLocal(): Backend | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}

/** IndexedDB браузера или `null`, если её нет (приватный режим, старый браузер); не бросает (065-Р30). */
export function browserIdb(): IDBFactory | null {
  try {
    return globalThis.indexedDB ?? null;
  } catch {
    return null;
  }
}

/** Имя базы журнала матчей: префикс как у ключей хранилища (мажор + канал) — `keykick2.journal`, `keykick2-next.journal`. */
export function journalDbName(major: number, channel: Channel): string {
  return `${prefix(major, channel)}journal`;
}

/** Имя отдельной базы журнала ошибок (069-Р6): версия базы матчей и формат сохранения не меняются. */
export function crashDbName(major: number, channel: Channel): string {
  return `${prefix(major, channel)}crashlog`;
}

/** Метка недавнего «На главную» из окна сбоя: своя у мажорной версии и канала (014 design §7). */
export function crashHomeKey(major: number, channel: Channel): string {
  return `${prefix(major, channel)}crash.home`;
}

/** Хранилище вкладки (только `<p>tab`). */
export function browserSession(): Backend | undefined {
  try {
    return sessionStorage;
  } catch {
    return undefined;
  }
}

/** Итог автоподхвата ключей канала `/next/` при первом запуске релиза `/keykick/` (076-Р5, К5). */
export type AdoptResult =
  | { kind: 'skipped'; reason: 'channel' | 'exists' | 'denied' | 'no-source' | 'invalid-source' }
  | { kind: 'adopted'; copied: number; copiesCopied: number }
  | { kind: 'failed'; err: 'quota' | 'denied' };

const ADOPT_COPY_SUFFIX = /^player\.[^.]+\.c[1-5]$/;

function validAdoptDevice(raw: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return false;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  const obj = parsed as Record<string, unknown>;
  if (obj.kind !== DEVICE_KIND || typeof obj.fmt !== 'number' || !Number.isInteger(obj.fmt) || obj.fmt < 1) return false;
  if (obj.fmt > DEVICE_FMT) return false;
  return !deviceProblems(obj);
}

function rollbackAdopt(kv: KeyValue, keys: readonly string[]): void {
  for (let i = keys.length - 1; i >= 0; i--) kv.remove(keys[i]!);
}

/**
 * Атомарный неразрушающий перенос `keykick<N>-next.* → keykick<N>.*` при первом запуске корня `/keykick/` (076-Р5, К5).
 * Срабатывает строго на `release`, при отсутствующем `device` и пустом пространстве `keykick<N>.`, и валидном источнике `keykick<N>-next.device`.
 * Сначала пишутся обязательные ключи (`player.<pid>`, `trash.<pid>`, `cupPack.<pid>`), затем `device` последним как маркер фиксации;
 * при любом сбое обязательной записи все записанные ключи откатываются через `kv.remove`. После фиксации best-effort копируются `.c1..c5`.
 * Ключи источника `keykick<N>-next.*` и первой версии `keykick.*` (и соседних каналов/мажоров) не трогаются никогда.
 */
export function adoptNextToRelease(kv: KeyValue, major: number, channel: Channel): AdoptResult {
  if (channel !== 'release') return { kind: 'skipped', reason: 'channel' };
  const dstPrefix = prefix(major, 'release');
  const srcPrefix = prefix(major, 'next');

  const dstDevice = kv.read(`${dstPrefix}device`);
  if (dstDevice.ok) return { kind: 'skipped', reason: 'exists' };
  if (dstDevice.err !== 'absent') return { kind: 'skipped', reason: 'denied' };

  const dstKeys = kv.keys(dstPrefix);
  if (!dstKeys.ok) return { kind: 'skipped', reason: 'denied' };
  if (dstKeys.value.length > 0) return { kind: 'skipped', reason: 'exists' };

  const srcDevice = kv.read(`${srcPrefix}device`);
  if (!srcDevice.ok) return { kind: 'skipped', reason: srcDevice.err === 'absent' ? 'no-source' : 'denied' };
  if (!validAdoptDevice(srcDevice.value)) return { kind: 'skipped', reason: 'invalid-source' };

  const srcKeys = kv.keys(srcPrefix);
  if (!srcKeys.ok) return { kind: 'skipped', reason: 'denied' };

  const mandatory: string[] = [];
  const copies: string[] = [];
  for (const key of srcKeys.value) {
    if (!key.startsWith(srcPrefix)) continue;
    const suffix = key.slice(srcPrefix.length);
    if (suffix === 'device' || suffix === 'tab' || suffix.startsWith('crash.')) continue;
    if (ADOPT_COPY_SUFFIX.test(suffix)) {
      copies.push(suffix);
    } else if (suffix.startsWith('player.') || suffix.startsWith('trash.') || suffix.startsWith('cupPack.')) {
      mandatory.push(suffix);
    }
  }
  mandatory.sort();
  copies.sort();

  const written: string[] = [];
  for (const suffix of mandatory) {
    const got = kv.read(`${srcPrefix}${suffix}`);
    if (!got.ok) {
      rollbackAdopt(kv, written);
      return { kind: 'failed', err: got.err === 'quota' ? 'quota' : 'denied' };
    }
    const dstKey = `${dstPrefix}${suffix}`;
    const put = kv.write(dstKey, got.value);
    if (!put.ok) {
      rollbackAdopt(kv, written);
      return { kind: 'failed', err: put.err === 'quota' ? 'quota' : 'denied' };
    }
    written.push(dstKey);
  }

  const putDevice = kv.write(`${dstPrefix}device`, srcDevice.value);
  if (!putDevice.ok) {
    rollbackAdopt(kv, written);
    return { kind: 'failed', err: putDevice.err === 'quota' ? 'quota' : 'denied' };
  }

  let copiesCopied = 0;
  for (const suffix of copies) {
    const got = kv.read(`${srcPrefix}${suffix}`);
    if (!got.ok) continue;
    if (kv.write(`${dstPrefix}${suffix}`, got.value).ok) copiesCopied++;
  }
  return { kind: 'adopted', copied: written.length + 1, copiesCopied };
}
