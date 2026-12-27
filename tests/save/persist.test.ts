/**
 * «Защитить сохранение» (063-Р8) и атомарный автоподхват `keykick2-next.* → keykick2.*` (076-Р5, К5).
 * У каждого теста строка «Ловит:».
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createPersist, type PersistApi } from '../../src/app/save/persist';
import { adoptNextToRelease, createKeyValue, type Backend, type KeyValue } from '../../src/app/save/storage';
import { DEVICE_FMT, DEVICE_KIND } from '../../src/engine/save/device';
import { APP_VERSION } from '../../src/engine/save/envelope';
import { shortVersionOf } from '../../src/engine/versions/news';
import { ru } from '../../src/i18n/ru';

describe('persist.ts — «Защитить сохранение» (063-Р8)', () => {
  const api = (persisted: boolean, grants: boolean) => {
    const calls: string[] = [];
    let now = persisted;
    const fake: PersistApi = {
      persist: () => {
        calls.push('persist');
        now = grants;
        return Promise.resolve(grants);
      },
      persisted: () => {
        calls.push('persisted');
        return Promise.resolve(now);
      },
    };
    return { fake, calls };
  };

  it('К4: state не просит защиту — только спрашивает; request просит и отвечает итогом persisted()', async () => {
    // Ловит: проверка состояния вызывает persist() (Firefox спросит разрешение у ребёнка при открытии); итог берётся из ответа persist(), а не из persisted().
    const { fake, calls } = api(false, true);
    const persist = createPersist(fake);
    expect(await persist.state()).toBe('not-persisted');
    expect(calls).toEqual(['persisted']);
    expect(await persist.request()).toBe('persisted');
    expect(calls).toEqual(['persisted', 'persist', 'persisted']);
  });

  it('К4: браузер отказал — not-persisted; повторная кнопка при уже защищённом — persisted', async () => {
    // Ловит: отказ браузера показывается как успех; защищённое хранилище при повторном нажатии «ломается».
    expect(await createPersist(api(false, false).fake).request()).toBe('not-persisted');
    expect(await createPersist(api(true, true).fake).request()).toBe('persisted');
  });

  it('К4: нет API или он бросает/отклоняется — unsupported, ничего не бросается', async () => {
    // Ловит: старый браузер или запрет роняют страницу родителя исключением из persist()/persisted().
    const boom: PersistApi = {
      persist: () => Promise.reject(new Error('x')),
      persisted: () => {
        throw new Error('y');
      },
    };
    for (const persist of [createPersist(undefined), createPersist(boom)]) {
      expect(await persist.state()).toBe('unsupported');
      expect(await persist.request()).toBe('unsupported');
    }
  });
});

function memoryBackend(seed: Record<string, string> = {}): { backend: Backend; map: Map<string, string> } {
  const map = new Map<string, string>(Object.entries(seed));
  const backend: Backend = {
    get length() {
      return map.size;
    },
    key: (i) => Array.from(map.keys())[i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
  return { backend, map };
}

const validDevice = JSON.stringify({
  kind: DEVICE_KIND,
  fmt: DEVICE_FMT,
  rev: 3,
  players: [{ pid: 'p1', order: 0 }],
  uiLang: 'ru',
  sound: { master: 0.8 },
  parent: { gate: 'none' },
  lastPid: 'p1',
});

describe('adoptNextToRelease и витринная метка Беты (076-Р5, К5)', () => {
  it('К5: успешный перенос keykick2-next.* → keykick2.* (device последним, tab/crash.* пропущены, next сохранён)', () => {
    // Ловит: запись device раньше профилей (полупрофиль при обрыве), перенос служебных tab/crash.*, стирание keykick2-next.* или повторный перенос поверх уже перенесённого.
    const seed: Record<string, string> = {
      'keykick2-next.device': validDevice,
      'keykick2-next.player.p1': '{"pid":"p1","name":"Саша"}',
      'keykick2-next.player.c1': '{"pid":"c1","name":"Костя"}',
      'keykick2-next.trash.p2': '{"pid":"p2","name":"Миша"}',
      'keykick2-next.cupPack.p1': '{"pack":1}',
      'keykick2-next.player.p1.c1': '{"copy":1}',
      'keykick2-next.player.p1.c5': '{"copy":5}',
      'keykick2-next.tab': 'p1',
      'keykick2-next.crash.home': '12345',
    };
    const { backend, map } = memoryBackend(seed);
    const base = createKeyValue(backend);
    const writes: string[] = [];
    const kv: KeyValue = {
      ...base,
      write(key, value) {
        writes.push(key);
        return base.write(key, value);
      },
    };

    const res = adoptNextToRelease(kv, 2, 'release');
    expect(res).toEqual({ kind: 'adopted', copied: 5, copiesCopied: 2 });

    // device записан строго после обязательных ключей (вкл. игрока с pid='c1') и до авто-копий .c1..c5
    const devIdx = writes.indexOf('keykick2.device');
    expect(devIdx).toBe(4);
    expect(writes.slice(0, devIdx).sort()).toEqual([
      'keykick2.cupPack.p1',
      'keykick2.player.c1',
      'keykick2.player.p1',
      'keykick2.trash.p2',
    ]);
    expect(writes.slice(devIdx + 1).sort()).toEqual([
      'keykick2.player.p1.c1',
      'keykick2.player.p1.c5',
    ]);

    // Данные перенесены байт в байт, служебные ключи пропущены
    expect(map.get('keykick2.device')).toBe(validDevice);
    expect(map.get('keykick2.player.p1')).toBe(seed['keykick2-next.player.p1']);
    expect(map.get('keykick2.trash.p2')).toBe(seed['keykick2-next.trash.p2']);
    expect(map.get('keykick2.cupPack.p1')).toBe(seed['keykick2-next.cupPack.p1']);
    expect(map.get('keykick2.player.p1.c1')).toBe(seed['keykick2-next.player.p1.c1']);
    expect(map.get('keykick2.player.p1.c5')).toBe(seed['keykick2-next.player.p1.c5']);
    expect(map.has('keykick2.tab')).toBe(false);
    expect(map.has('keykick2.crash.home')).toBe(false);

    // Исходные ключи keykick2-next.* не удаляются и не меняются
    for (const [k, v] of Object.entries(seed)) {
      expect(map.get(k), k).toBe(v);
    }

    // Повторный запуск на заполненном релизе ничего не пишет
    writes.length = 0;
    expect(adoptNextToRelease(kv, 2, 'release')).toEqual({ kind: 'skipped', reason: 'exists' });
    expect(writes).toEqual([]);
  });

  it('К5: 100 % изоляция v1 и чужих пространств (keykick.*, keykick-next.*, keykick3.* байт в байт не тронуты)', () => {
    // Ловит: чтение, перезапись или удаление ключей первой версии v1 или соседних каналов/мажоров.
    const foreign: Record<string, string> = {
      'keykick.save.p1': '{"v1":"progress"}',
      'keykick.device': '{"v1":"dev"}',
      'keykick-next.x': 'legacy-next',
      'keykick3.x': 'future-v3',
    };
    const { backend, map } = memoryBackend({
      ...foreign,
      'keykick2-next.device': validDevice,
      'keykick2-next.player.p1': '{"pid":"p1"}',
    });
    const base = createKeyValue(backend);
    const touched: string[] = [];
    const kv: KeyValue = {
      read(k) {
        touched.push(`r:${k}`);
        return base.read(k);
      },
      write(k, v) {
        touched.push(`w:${k}`);
        return base.write(k, v);
      },
      remove(k) {
        touched.push(`d:${k}`);
        return base.remove(k);
      },
      keys: (p) => base.keys(p),
    };

    expect(adoptNextToRelease(kv, 2, 'release')).toEqual({ kind: 'adopted', copied: 2, copiesCopied: 0 });
    for (const [k, v] of Object.entries(foreign)) {
      expect(map.get(k), k).toBe(v);
      expect(touched.some((op) => op.endsWith(`:${k}`)), k).toBe(false);
    }
  });

  it('К5: отказ при живом keykick2.device, channel !== release, denied, наличии любого keykick2.* ключа или невалидном источнике', () => {
    // Ловит: затирание живого релиза, срабатывание на канале /next/, продолжение при denied или перенос битого device.
    const nextSeed = {
      'keykick2-next.device': validDevice,
      'keykick2-next.player.p1': '{"pid":"p1"}',
    };

    // channel !== 'release'
    {
      const { backend, map } = memoryBackend(nextSeed);
      expect(adoptNextToRelease(createKeyValue(backend), 2, 'next')).toEqual({ kind: 'skipped', reason: 'channel' });
      expect(map.has('keykick2.device')).toBe(false);
    }

    // живой keykick2.device
    {
      const existing = JSON.stringify({ ...JSON.parse(validDevice), rev: 99 });
      const { backend, map } = memoryBackend({ ...nextSeed, 'keykick2.device': existing });
      expect(adoptNextToRelease(createKeyValue(backend), 2, 'release')).toEqual({ kind: 'skipped', reason: 'exists' });
      expect(map.get('keykick2.device')).toBe(existing);
      expect(map.has('keykick2.player.p1')).toBe(false);
    }

    // denied при чтении keykick2.device
    {
      const deniedKv = createKeyValue(undefined);
      expect(adoptNextToRelease(deniedKv, 2, 'release')).toEqual({ kind: 'skipped', reason: 'denied' });
    }

    // любой существующий ключ keykick2.* (даже без device)
    {
      const { backend, map } = memoryBackend({ ...nextSeed, 'keykick2.player.p9': '{"pid":"p9"}' });
      expect(adoptNextToRelease(createKeyValue(backend), 2, 'release')).toEqual({ kind: 'skipped', reason: 'exists' });
      expect(map.has('keykick2.device')).toBe(false);
      expect(map.has('keykick2.player.p1')).toBe(false);
    }

    // нет keykick2-next.device
    {
      const { backend, map } = memoryBackend({ 'keykick2-next.player.p1': '{"pid":"p1"}' });
      expect(adoptNextToRelease(createKeyValue(backend), 2, 'release')).toEqual({ kind: 'skipped', reason: 'no-source' });
      expect(map.has('keykick2.player.p1')).toBe(false);
    }

    // битый JSON или чужой kind в keykick2-next.device
    for (const bad of ['{broken', JSON.stringify({ kind: 'other', fmt: 1, rev: 0, players: [], uiLang: 'ru', sound: {}, parent: { gate: 'none' } })]) {
      const { backend, map } = memoryBackend({ 'keykick2-next.device': bad, 'keykick2-next.player.p1': '{"pid":"p1"}' });
      expect(adoptNextToRelease(createKeyValue(backend), 2, 'release')).toEqual({ kind: 'skipped', reason: 'invalid-source' });
      expect(map.has('keykick2.device')).toBe(false);
      expect(map.has('keykick2.player.p1')).toBe(false);
    }
  });

  it('К5: откат при quota посередине и на device, затем успешный повтор; quota на .c1..c5 не откатывает перенос', () => {
    // Ловит: битый полупрофиль в keykick2.* после сбоя квоты, блокирующий повторный перенос; откат здорового переноса из-за авто-копии .c1..c5.
    const seed: Record<string, string> = {
      'keykick2-next.device': validDevice,
      'keykick2-next.player.p1': '{"pid":"p1"}',
      'keykick2-next.trash.p2': '{"pid":"p2"}',
      'keykick2-next.cupPack.p1': '{"pack":1}',
      'keykick2-next.player.p1.c1': '{"copy":1}',
    };

    // 1) Сбой quota на втором обязательном ключе → полный откат, затем повтор после освобождения места
    {
      const { backend, map } = memoryBackend(seed);
      const base = createKeyValue(backend);
      let quotaFailOn: string | null = 'keykick2.player.p1';
      const kv: KeyValue = {
        ...base,
        write(k, v) {
          if (k === quotaFailOn) return { ok: false, err: 'quota' };
          return base.write(k, v);
        },
      };

      expect(adoptNextToRelease(kv, 2, 'release')).toEqual({ kind: 'failed', err: 'quota' });
      expect(base.keys('keykick2.')).toEqual({ ok: true, value: [] });
      expect(map.get('keykick2-next.device')).toBe(validDevice);

      quotaFailOn = null;
      expect(adoptNextToRelease(kv, 2, 'release')).toEqual({ kind: 'adopted', copied: 4, copiesCopied: 1 });
      expect(map.get('keykick2.device')).toBe(validDevice);
      expect(map.get('keykick2.player.p1')).toBe(seed['keykick2-next.player.p1']);
    }

    // 2) Сбой quota при записи keykick2.device → все обязательные ключи откатываются, затем повтор успешен
    {
      const { backend, map } = memoryBackend(seed);
      const base = createKeyValue(backend);
      let failDevice = true;
      const kv: KeyValue = {
        ...base,
        write(k, v) {
          if (failDevice && k === 'keykick2.device') return { ok: false, err: 'quota' };
          return base.write(k, v);
        },
      };

      expect(adoptNextToRelease(kv, 2, 'release')).toEqual({ kind: 'failed', err: 'quota' });
      expect(base.keys('keykick2.')).toEqual({ ok: true, value: [] });

      failDevice = false;
      expect(adoptNextToRelease(kv, 2, 'release')).toEqual({ kind: 'adopted', copied: 4, copiesCopied: 1 });
      expect(map.get('keykick2.device')).toBe(validDevice);
    }

    // 3) Сбой quota на авто-копии .c1 после успешного device → перенос зафиксирован, отката нет
    {
      const { backend, map } = memoryBackend(seed);
      const base = createKeyValue(backend);
      const kv: KeyValue = {
        ...base,
        write(k, v) {
          if (k.endsWith('.c1')) return { ok: false, err: 'quota' };
          return base.write(k, v);
        },
      };

      expect(adoptNextToRelease(kv, 2, 'release')).toEqual({ kind: 'adopted', copied: 4, copiesCopied: 0 });
      expect(map.get('keykick2.device')).toBe(validDevice);
      expect(map.get('keykick2.player.p1')).toBe(seed['keykick2-next.player.p1']);
      expect(map.has('keykick2.player.p1.c1')).toBe(false);
    }
  });

  it('К5: ошибка denied на обязательном ключе и на keykick2.device возвращает err: denied и полностью откатывает записанные keykick2.*', () => {
    // Ловит: подмену кода ошибки denied на quota; оставление полупрофиля в keykick2.* при запрете записи.
    const seed: Record<string, string> = {
      'keykick2-next.device': validDevice,
      'keykick2-next.player.p1': '{"pid":"p1"}',
      'keykick2-next.trash.p2': '{"pid":"p2"}',
      'keykick2-next.cupPack.p1': '{"pack":1}',
      'keykick2-next.player.p1.c1': '{"copy":1}',
    };

    // 1) denied на обязательном ключе после записи первого обязательного ключа (cupPack.p1)
    {
      const { backend, map } = memoryBackend(seed);
      const base = createKeyValue(backend);
      const written: string[] = [];
      const kv: KeyValue = {
        ...base,
        write(k, v) {
          if (k === 'keykick2.player.p1') return { ok: false, err: 'denied' };
          const res = base.write(k, v);
          if (res.ok) written.push(k);
          return res;
        },
      };

      expect(adoptNextToRelease(kv, 2, 'release')).toEqual({ kind: 'failed', err: 'denied' });
      expect(written).toEqual(['keykick2.cupPack.p1']);
      expect(base.keys('keykick2.')).toEqual({ ok: true, value: [] });
      expect(map.get('keykick2-next.device')).toBe(validDevice);
    }

    // 2) denied на записи keykick2.device после записи всех обязательных ключей
    {
      const { backend, map } = memoryBackend(seed);
      const base = createKeyValue(backend);
      const written: string[] = [];
      const kv: KeyValue = {
        ...base,
        write(k, v) {
          if (k === 'keykick2.device') return { ok: false, err: 'denied' };
          const res = base.write(k, v);
          if (res.ok) written.push(k);
          return res;
        },
      };

      expect(adoptNextToRelease(kv, 2, 'release')).toEqual({ kind: 'failed', err: 'denied' });
      expect(written.sort()).toEqual([
        'keykick2.cupPack.p1',
        'keykick2.player.p1',
        'keykick2.trash.p2',
      ]);
      expect(base.keys('keykick2.')).toEqual({ ok: true, value: [] });
      expect(map.get('keykick2-next.device')).toBe(validDevice);
    }
  });

  it('К5: источник с fmt > DEVICE_FMT отклоняется без записи в keykick2.*', () => {
    // Ловит: перенос данных от более новой версии формата на старую сборку корня с риском поломки формата.
    const newerDevice = JSON.stringify({ ...JSON.parse(validDevice), fmt: DEVICE_FMT + 1 });
    const { backend, map } = memoryBackend({
      'keykick2-next.device': newerDevice,
      'keykick2-next.player.p1': '{"pid":"p1"}',
      'keykick2-next.player.p1.c1': '{"copy":1}',
    });
    const base = createKeyValue(backend);
    const writes: string[] = [];
    const kv: KeyValue = {
      ...base,
      write(k, v) {
        writes.push(k);
        return base.write(k, v);
      },
    };

    expect(adoptNextToRelease(kv, 2, 'release')).toEqual({ kind: 'skipped', reason: 'invalid-source' });
    expect(writes).toEqual([]);
    expect(base.keys('keykick2.')).toEqual({ ok: true, value: [] });
    expect(map.get('keykick2-next.device')).toBe(newerDevice);
  });

  it('К5: витринная подпись «v2.0 Бета» при строго числовых APP_VERSION и shortVersionOf, заголовок «Что нового в версии 2.0 Бета»', () => {
    // Ловит: замену APP_VERSION строкой с «Бета» (ломает compareVersions), пропажу витринной подписи или двойной префикс «версии v2.0 Бета» в WhatsNewModal.
    expect(APP_VERSION).toBe('2.0.0');
    expect(shortVersionOf(APP_VERSION)).toBe('2.0');
    expect(ru.system.versionLabel.replace('{ver}', shortVersionOf(APP_VERSION))).toBe('v2.0 Бета');
    expect(ru.system.whatsNew.version.replace('{ver}', shortVersionOf(APP_VERSION))).toBe('2.0 Бета');
    expect(
      ru.system.whatsNew.title.replace('{version}', ru.system.whatsNew.version.replace('{ver}', shortVersionOf(APP_VERSION))),
    ).toBe('Что нового в версии 2.0 Бета');

    const source = (p: string): string => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
    for (const file of [
      'src/screens/start/SplashScreen.vue',
      'src/components/shell/PlayerMenu.vue',
    ]) {
      expect(source(file), file).toContain('ru.system.versionLabel');
    }
    const whatsNewSrc = source('src/components/versions/WhatsNewModal.vue');
    expect(whatsNewSrc).toContain('ru.system.whatsNew.version');
    expect(whatsNewSrc).not.toContain('ru.system.versionLabel');
    // Автоподхват подключён в useSession строго до createStore
    const sessionSrc = source('src/app/save/session.ts');
    const adoptCall = sessionSrc.indexOf('adoptNextToRelease(');
    const storeCall = sessionSrc.indexOf('createStore(', adoptCall);
    expect(adoptCall).toBeGreaterThan(0);
    expect(storeCall).toBeGreaterThan(adoptCall);
  });
});
