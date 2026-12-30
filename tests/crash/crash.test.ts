/**
 * Перехват сбоев: журнал ≤ 200, безвредное не пугает, окно «первое / позови взрослого», сбой ловится до монтирования (К6).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { parse } from 'vue/compiler-sfc';
import { createCrash, type CrashTarget, type CrashView } from '../../src/app/crash/crash';
import { openCrashDb, persistCrash, type CrashLogDb } from '../../src/app/crash/idb';
import { goHomeNow, readHomeMark, rememberHome } from '../../src/app/crash/home';
import { guardRoute, type EntrySource } from '../../src/app/router/guard';
import { AGAIN_WINDOW_MS, LOG_LIMIT, STACK_LIMIT, TEXT_LIMIT, crashStep, isHarmless, pushEvent, type EventRecord } from '../../src/app/crash/log';
import { createCrashSaver, downloadReport } from '../../src/app/report/collect';
import { createKeyValue, crashHomeKey } from '../../src/app/save/storage';
import { MemStorage } from '../fixtures/storageKit';

const ORIGIN = 'https://iliasa101.github.io';

/** Подставное окно: слушатели по имени события. */
function fakeWindow() {
  const handlers = new Map<string, (e: never) => void>();
  const target: CrashTarget = { addEventListener: (type, fn) => void handlers.set(type, fn) };
  const fire = (type: string, e: object) => (handlers.get(type) as ((e: object) => void) | undefined)?.(e);
  return { target, fire };
}

function make(now = 1_000) {
  const clock = { t: now };
  const homes: number[] = [];
  const crash = createCrash({ now: () => clock.t, origin: ORIGIN, goHome: () => void homes.push(clock.t) });
  const win = fakeWindow();
  crash.listen(win.target);
  return { crash, win, clock, homes };
}

describe('журнал событий', () => {
  // Ловит: журнал растёт без предела (ТЗ-12.15) или режет не старые, а новые записи.
  it('держит последние 200 записей, старые выбрасывает', () => {
    let log: ReturnType<typeof pushEvent> = [];
    for (let i = 0; i < LOG_LIMIT + 5; i++) log = pushEvent(log, { t: i, kind: 'action', text: `e${i}` });
    expect(log).toHaveLength(LOG_LIMIT);
    expect(log[0]?.text).toBe('e5');
    expect(log.at(-1)?.text).toBe(`e${LOG_LIMIT + 4}`);
  });

  // Ловит: огромный стек раздувает журнал (предел 64 КБ в 014 design §6).
  it('режет текст до 300 знаков и стек до 2 КБ; исходный журнал не меняется', () => {
    const before = pushEvent([], { t: 1, kind: 'error', text: 'x'.repeat(1000), stack: 's'.repeat(5000) });
    const rec = before[0];
    expect(rec?.text).toHaveLength(TEXT_LIMIT);
    expect(rec?.stack).toHaveLength(STACK_LIMIT);
    const after = pushEvent(before, { t: 2, kind: 'action', text: 'b' });
    expect(before).toHaveLength(1);
    expect(after).toHaveLength(2);
  });
});

describe('безвредное и шаг окна', () => {
  // Ловит: окно сбоя из-за перерисовки ResizeObserver или расширения браузера.
  it('ResizeObserver, «Script error.» и чужой файл — безвредны; свой файл — нет', () => {
    expect(isHarmless('ResizeObserver loop completed with undelivered notifications.', '', ORIGIN)).toBe(true);
    expect(isHarmless('Script error.', '', ORIGIN)).toBe(true);
    expect(isHarmless('boom', 'chrome-extension://abc/x.js', ORIGIN)).toBe(true);
    expect(isHarmless('boom', `${ORIGIN}/keykick/assets/a.js`, ORIGIN)).toBe(false);
    expect(isHarmless('boom', '', ORIGIN)).toBe(false);
  });

  // Ловит: первое окно показывается как «Позови взрослого» (или наоборот) на границе 30 с.
  it('шаг 2 — только если с «На главную» прошло меньше 30 с', () => {
    expect(crashStep(5_000, null)).toBe(1);
    expect(crashStep(5_000, 4_000)).toBe(2);
    expect(crashStep(4_000 + AGAIN_WINDOW_MS - 1, 4_000)).toBe(2);
    expect(crashStep(4_000 + AGAIN_WINDOW_MS, 4_000)).toBe(1);
  });
});

describe('перехват (К6)', () => {
  // К6: ловит — сбой до подписки окна теряется (белый экран): окно обязано появиться при подписке.
  it('К6 сбой до монтирования не теряется: окно появляется, как только его подписали', () => {
    const { crash, win } = make();
    win.fire('error', { message: 'бросок при оценке модуля', filename: `${ORIGIN}/keykick/assets/index.js`, error: new Error('бросок при оценке модуля') });
    expect(crash.crashed()).toBe(true);
    const seen: CrashView[] = [];
    crash.setPresenter((v) => seen.push(v));
    expect(seen).toHaveLength(1);
    expect(seen[0]?.step).toBe(1);
    expect(seen[0]?.events[0]?.text).toBe('бросок при оценке модуля');
  });

  // К6: ловит — необработанное обещание и errorHandler Vue не доходят до журнала.
  it('К6 unhandledrejection и сбой Vue попадают в журнал и показывают окно', () => {
    const { crash, win } = make();
    const seen: CrashView[] = [];
    crash.setPresenter((v) => seen.push(v));
    win.fire('unhandledrejection', { reason: new Error('промис') });
    crash.report('vue', new Error('компонент'));
    expect(crash.events().map((e) => `${e.kind}:${e.text}`)).toEqual(['rejection:промис', 'vue:компонент']);
    expect(seen).toHaveLength(2);
  });

  // Ловит: безвредная ошибка (расширение) показывает окно ребёнку.
  it('безвредное пишется в журнал, окна нет', () => {
    const { crash, win } = make();
    win.fire('error', { message: 'ResizeObserver loop limit exceeded', filename: '' });
    expect(crash.events()).toHaveLength(1);
    expect(crash.crashed()).toBe(false);
  });

  // Ловит: после «На главную» повторный сбой снова «первый» — ребёнок не получает кнопку файла.
  it('«На главную» запоминает время; сбой сразу после — шаг 2', () => {
    const { crash, clock, homes } = make(10_000);
    crash.goHome();
    expect(homes).toEqual([10_000]);
    clock.t = 12_000;
    const seen: CrashView[] = [];
    crash.setPresenter((v) => seen.push(v));
    crash.report('vue', new Error('снова'));
    expect(seen.at(-1)?.step).toBe(2);
  });

  // К7: ловит — метка живёт только в старом crash: после обязательного reload второй сбой снова показывает первое окно без выгрузки.
  it('К7 «На главную» → reload → восстановление метки: второй сбой отдаёт оба события в выгрузку', () => {
    const backend = new MemStorage();
    const storage = createKeyValue(backend);
    const key = crashHomeKey(2, 'next');
    let now = 10_000;
    const boot = () => {
      const crash = createCrash({
        now: () => now,
        origin: ORIGIN,
        goHome: (at) => rememberHome(storage, key, at),
      });
      crash.restoreLastHome(readHomeMark(storage, key, now));
      return crash;
    };

    const first = boot();
    first.report('vue', new Error('первый сбой'));
    expect(first.current()?.step).toBe(1);
    first.goHome();
    expect(backend.getItem(key)).toBe('10000');

    now = 12_000;
    const second = boot();
    second.restore(first.events());
    second.report('vue', new Error('второй сбой'));
    expect(second.current()?.step).toBe(2);
    const exported: string[][] = [];
    second.onSaveFile((events) => exported.push(events.map((event) => event.text)));
    second.requestSaveFile();
    expect(exported).toEqual([['первый сбой', 'второй сбой']]);
  });

  // Ловит: старая или битая метка навсегда включает второе окно; закрытое хранилище роняет перехват при загрузке.
  it('К7 метка «На главную» устаревает и очищается, недоступный sessionStorage не бросает', () => {
    const backend = new MemStorage();
    const storage = createKeyValue(backend);
    const key = crashHomeKey(2, 'next');
    backend.setItem(key, String(10_000 - AGAIN_WINDOW_MS));
    expect(readHomeMark(storage, key, 10_000)).toBeNull();
    expect(backend.getItem(key)).toBeNull();

    backend.setItem(key, 'не-время');
    expect(readHomeMark(storage, key, 10_000)).toBeNull();
    expect(backend.getItem(key)).toBeNull();

    const denied = createKeyValue(undefined);
    expect(() => rememberHome(denied, key, 10_000)).not.toThrow();
    expect(readHomeMark(denied, key, 10_000)).toBeNull();
  });

  // Ловит: кнопка «Сохранить файл ошибки» молчит — заглушка-событие должна дойти до подписчика (его делает Т11).
  it('«Сохранить файл ошибки» — событие с журналом для подписчика', () => {
    const { crash } = make();
    crash.report('vue', new Error('x'));
    const got: number[] = [];
    crash.onSaveFile((events) => got.push(events.length));
    crash.requestSaveFile();
    expect(got).toEqual([1]);
  });

  // К6: ловит — перехват перестал быть первым импортом main.ts (бросок при оценке App.vue дал бы белый экран).
  it('К6 первый импорт main.ts — перехват из src/app/crash/', () => {
    const main = readFileSync(join(import.meta.dirname, '../../src/main.ts'), 'utf8');
    const first = /^\s*import\s+(?:[^'"]*from\s+)?['"]([^'"]+)['"]/m.exec(main.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''));
    expect(first?.[1]).toMatch(/^\.\/app\/crash\//);
  });
});

describe('постоянный журнал и файл отчёта (К7)', () => {
  /** Минимальный IndexedDB: запросы и завершение транзакции асинхронны, обрезку выполняет только настоящий адаптер. */
  function fakeCrashIdb() {
    type Request<T> = { result: T; error: Error | null; onsuccess: (() => void) | null; onerror: (() => void) | null };
    const rows: { key: number; event: EventRecord }[] = [];
    let nextKey = 0;

    const transaction = () => {
      let pending = 0;
      const request = <T>(read: () => T): Request<T> => {
        const req: Request<T> = { result: undefined as T, error: null, onsuccess: null, onerror: null };
        pending += 1;
        queueMicrotask(() => {
          req.result = read();
          req.onsuccess?.();
          pending -= 1;
          if (pending === 0) queueMicrotask(() => tx.oncomplete?.());
        });
        return req;
      };
      const store = {
        add: (event: EventRecord) => request(() => {
          nextKey += 1;
          rows.push({ key: nextKey, event: structuredClone(event) });
          return nextKey;
        }),
        getAllKeys: () => request(() => rows.map((row) => row.key)),
        delete: (key: number) => request(() => {
          const at = rows.findIndex((row) => row.key === key);
          if (at >= 0) rows.splice(at, 1);
        }),
        getAll: () => request(() => structuredClone(rows.map((row) => row.event))),
      };
      const tx = {
        error: null,
        oncomplete: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onabort: null as (() => void) | null,
        objectStore: () => store,
      };
      return tx;
    };
    const db = {
      objectStoreNames: { contains: () => false },
      createObjectStore: () => ({}),
      transaction,
    };
    const openRequest = {
      result: db,
      error: null,
      onupgradeneeded: null as (() => void) | null,
      onsuccess: null as (() => void) | null,
      onerror: null as (() => void) | null,
    };
    const factory = {
      open: () => {
        queueMicrotask(() => {
          openRequest.onupgradeneeded?.();
          openRequest.onsuccess?.();
        });
        return openRequest;
      },
    } as unknown as IDBFactory;
    return factory;
  }

  /** Подмена без обрезки: восстановление проверяется отдельно от настоящего адаптера IndexedDB. */
  function memoryCrashDb() {
    let rows: EventRecord[] = [];
    const db: CrashLogDb = {
      all: () => Promise.resolve(structuredClone(rows)),
      put: (event) => {
        rows = [...rows, structuredClone(event)];
        return Promise.resolve();
      },
    };
    return { db, rows: () => rows };
  }

  // Ловит: записи до перезагрузки теряются или первая подписка не сбрасывает ошибки, накопленные до открытия базы.
  it('К7 журнал восстанавливается после перезагрузки и дописывает новые ошибки', async () => {
    const db = memoryCrashDb();
    const first = make();
    first.crash.report('vue', new Error('до перезагрузки'));
    const flushed = await persistCrash(first.crash, db.db);
    await flushed();

    const second = make();
    const flushedSecond = await persistCrash(second.crash, db.db);
    expect(second.crash.events().map((e) => e.text)).toEqual(['до перезагрузки']);
    second.crash.report('error', new Error('после перезагрузки'));
    await flushedSecond();
    expect(db.rows().map((e) => e.text)).toEqual(['до перезагрузки', 'после перезагрузки']);
  });

  // Ловит: быстрый второй put обгоняет отложенный первый, а flush завершается до конца очереди.
  it('К7 медленные записи идут по одной и сохраняют порядок событий', async () => {
    const started: string[] = [];
    const pending: Array<() => void> = [];
    const db: CrashLogDb = {
      all: () => Promise.resolve([]),
      put: (event) => new Promise<void>((resolve) => {
        started.push(event.text);
        pending.push(resolve);
      }),
    };
    const { crash } = make();
    const flushMicrotasks = async (): Promise<void> => {
      for (let i = 0; i < 4; i++) await Promise.resolve();
    };
    const flushed = await persistCrash(crash, db);
    crash.note('action', 'первое');
    crash.note('action', 'второе');
    crash.note('action', 'третье');
    await flushMicrotasks();
    expect(started).toEqual(['первое']);
    pending.shift()?.();
    await flushMicrotasks();
    expect(started).toEqual(['первое', 'второе']);
    pending.shift()?.();
    await flushMicrotasks();
    expect(started).toEqual(['первое', 'второе', 'третье']);
    pending.shift()?.();
    await flushed();
  });

  // Ловит: настоящий openCrashDb.put оставляет 201 запись или удаляет свежие ошибки вместо самых старых.
  it('К7 настоящий адаптер IndexedDB после 205 ошибок оставляет ровно 200 последних записей', async () => {
    const db = await openCrashDb(fakeCrashIdb(), 'crash-test');
    expect(db).not.toBeNull();
    if (!db) throw new Error('crash db missing');
    for (let i = 0; i < LOG_LIMIT + 5; i++) await db.put({ t: i, kind: 'action', text: `e${i}` });
    const rows = await db.all();
    expect(rows).toHaveLength(LOG_LIMIT);
    expect(rows[0]?.text).toBe('e5');
    expect(rows.at(-1)?.text).toBe(`e${LOG_LIMIT + 4}`);
  });

  // Ловит: кнопка окна сбоя не скачивает общий отчёт или не передаёт его имя обратно в окно; повторный клик качает второй файл.
  it('К7 «Сохранить файл ошибки» скачивает отчёт, показывает имя и игнорирует повтор во время записи', async () => {
    const files: { name: string; text: string }[] = [];
    const shown: string[] = [];
    const save = createCrashSaver(
      () => downloadReport({
        meta: {
          made: '2026-11-24T01:23:45.000Z', app: '2.0.0', channel: 'release', base: '/keykick/', route: '#/home',
          browser: { ua: 'Browser', lang: 'ru', window: [1024, 640], screen: [1920, 1080], dpr: 1 },
        },
        save: () => 'save-text', matches: () => [], events: () => [{ t: 1, kind: 'error', text: 'boom' }],
      }, (name, text) => {
        files.push({ name, text });
        return true;
      }),
      (name) => shown.push(name),
    );
    await Promise.all([save(), save()]);
    expect(files.map((f) => f.name)).toEqual(['keykick-report-2026-11-24-0123.json']);
    expect(JSON.parse(files[0]?.text ?? '{}')).toMatchObject({ kind: 'keykick-report', save: 'save-text' });
    expect(shown).toEqual(['keykick-report-2026-11-24-0123.json']);
  });

  // Ловит: окно не связано с saver, имя файла не возвращается в render, двойной клик запускает вторую выгрузку.
  it('К7 mountCrashWindow: клик скачивает файл и показывает savedAs, двойной клик — один файл', async () => {
    type Props = { onSaveFile: () => void; savedAs?: string | null };
    type Rendered = { props: Props };
    let rendered: Rendered | undefined;
    const files: string[] = [];
    const name = 'keykick-report-2026-11-24-0123.json';
    let complete = (): void => {};
    const download = vi.fn(() => new Promise<{ ok: true; name: string }>((resolve) => {
      complete = () => {
        files.push(name);
        resolve({ ok: true, name });
      };
    }));
    const nodes = new Map<string, { id: string }>();
    vi.stubGlobal('document', {
      getElementById: (id: string) => nodes.get(id) ?? null,
      createElement: () => ({ id: '' }),
      body: { append: (node: { id: string }) => void nodes.set(node.id, node) },
    });
    vi.doMock('vue', async (orig) => ({
      ...(await orig<typeof import('vue')>()),
      h: (_type: unknown, props: Props): Rendered => ({ props }),
      createApp: (component: { render: () => Rendered }) => ({
        config: {},
        mount: () => {
          rendered = component.render();
        },
        unmount: () => {},
      }),
    }));
    vi.doMock('../../src/app/report/collect', async (orig) => ({
      ...(await orig<typeof import('../../src/app/report/collect')>()),
      downloadReport: download,
    }));
    vi.doMock('../../src/screens/system/CrashWindow.vue', () => ({ default: {} }));
    const props = (): Props => {
      if (!rendered) throw new Error('crash window not rendered');
      return rendered.props;
    };
    try {
      const { mountCrashWindow } = await import('../../src/screens/system/mountCrash');
      const { crash } = make();
      crash.goHome();
      crash.report('vue', new Error('повторный сбой'));
      const view = crash.current();
      if (!view) throw new Error('crash view missing');
      mountCrashWindow(crash, view);
      props().onSaveFile();
      props().onSaveFile();
      expect(download).toHaveBeenCalledTimes(1);
      complete();
      await Promise.resolve();
      await Promise.resolve();
      expect(files).toEqual([name]);
      expect(props().savedAs).toBe(name);
    } finally {
      vi.doUnmock('../../src/screens/system/CrashWindow.vue');
      vi.doUnmock('../../src/app/report/collect');
      vi.doUnmock('vue');
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});

describe('«На главную» из окна сбоя (К6)', () => {
  /** Подставное окно: присваивание hash — «разбудили роутер», replaceState и reload — по порядку. */
  function homeWindow() {
    const calls: string[] = [];
    return {
      calls,
      win: {
        history: { replaceState: (_s: unknown, _u: string, url: string) => void calls.push(`replace:${url}`) },
        location: {
          reload: () => void calls.push('reload'),
          set hash(v: string) {
            calls.push(`hash:${v}`);
          },
        },
      },
    };
  }

  // К6: ловит — «На главную» ставит адрес присваиванием `location.hash`: роутер просыпается, охрана при сбое отменяет переход,
  // vue-router откатывает адрес назад, перезагрузка пропадает — кнопка от настоящего Enter и клика «ничего не делает» (проход тестировщик 18.11).
  it('К6 адрес Дома ставится replaceState (роутер не будится), потом reload', () => {
    const { win, calls } = homeWindow();
    goHomeNow(win);
    expect(calls).toEqual(['replace:#/home', 'reload']);
  });

  // К6: ловит — при сбое охрана не пускает на /home (отмена), поэтому путь «через роутер» к Дому закрыт и держаться за него нельзя.
  it('К6 при сбое охрана отменяет переход на /home — значит, окно идёт мимо роутера', async () => {
    const src: EntrySource = {
      entryState: () => ({ device: 'ok', players: ['a'], tabPid: 'a', player: 'ok' }),
      choose: () => Promise.resolve(),
    };
    expect(await guardRoute({ path: '/home', fullPath: '/home' }, src, () => true)).toBe(false);
  });

  // К6: ловит — boot.ts вернул `location.hash = …` (или другой путь через роутер) вместо goHomeNow.
  it('К6 boot.ts: «На главную» идёт через goHomeNow, без присваивания location.hash', () => {
    const boot = readFileSync(join(import.meta.dirname, '../../src/app/crash/boot.ts'), 'utf8').replace(/\/\/.*$/gm, '');
    expect(boot).toContain('goHomeNow(window)');
    expect(boot).not.toMatch(/location\.hash\s*=/);
  });

  // Ловит: общий localStorage переносит второе окно в другую вкладку без собственного «На главную».
  it('К7 boot.ts держит метку только в sessionStorage вкладки', () => {
    const boot = readFileSync(join(import.meta.dirname, '../../src/app/crash/boot.ts'), 'utf8').replace(/\/\/.*$/gm, '');
    expect(boot).toContain('createKeyValue(browserSession())');
    expect(boot).not.toContain('browserLocal');
  });

  // Ловит: постоянный ключ переносит второе окно между release/next и мажорными версиями.
  it('К7 ключ метки различает канал и мажорную версию', () => {
    expect(crashHomeKey(2, 'next')).toBe('keykick2-next.crash.home');
    expect(crashHomeKey(2, 'release')).toBe('keykick2.crash.home');
    expect(crashHomeKey(3, 'next')).toBe('keykick3-next.crash.home');
    expect(new Set([crashHomeKey(2, 'next'), crashHomeKey(2, 'release'), crashHomeKey(3, 'next')]).size).toBe(3);
  });

  // К7: ловит — функции метки проверены, но настоящий boot их не зовёт, поэтому после reload снова первое окно.
  it('К7 boot.ts пишет метку перед goHomeNow и восстанавливает её при создании crash', () => {
    const boot = readFileSync(join(import.meta.dirname, '../../src/app/crash/boot.ts'), 'utf8').replace(/\/\/.*$/gm, '');
    expect(boot).toMatch(/rememberHome\(session, homeKey, at\);[\s\S]*goHomeNow\(window\)/);
    expect(boot).toContain('crash.restoreLastHome(readHomeMark(session, homeKey, Date.now()))');
  });

  it('К13 М5 (078 Т1): CrashWindow на step === 1 показывает «Сохранить файл ошибки» рядом с «На главную» и подтверждение savedAs до основной ветки', () => {
    // Ловит: потерю кнопки файла ошибки в 1-м окне сбоя или скрытие подтверждения savedAs за веткой step === 1.
    const src = readFileSync(join(import.meta.dirname, '../../src/screens/system/CrashWindow.vue'), 'utf8');
    const ast = parse(src).descriptor.template?.ast;
    type Node = { tag?: string; loc?: { source: string }; children?: Node[]; props?: Array<{ name: string; arg?: { content: string }; exp?: { content: string } }> };
    const find = (n: Node | undefined, tag: string): Node | undefined =>
      n?.tag === tag ? n : n?.children?.map((c) => find(c, tag)).find(Boolean);
    const modal = find(ast as Node | undefined, 'KitModal');
    const branches = (modal?.children ?? []).filter((c) => c.tag === 'template');
    expect(branches).toHaveLength(3);
    const dir = (n: Node, name: string) => n.props?.find((p) => p.name === name)?.exp?.content;
    // Ветка 1: подтверждение savedAs идёт ДО основной ветки шага 1 (работает и на step === 1, и на step === 2).
    expect(dir(branches[0]!, 'if')).toBe('savedAs');
    expect(branches[0]!.loc?.source).toContain('✓');
    expect(branches[0]!.loc?.source).toContain('ru.system.again.saved');
    expect(branches[0]!.loc?.source).toContain('savedAs');
    // Ветка 2: шаг 1 содержит главную «На главную · Enter» и вторичную «Сохранить файл ошибки» (@click="emit('saveFile')").
    expect(dir(branches[1]!, 'else-if')).toBe('step === 1');
    const step1Src = branches[1]!.loc?.source ?? '';
    expect(step1Src).toContain('ru.system.crash.home');
    expect(step1Src).toContain("emit('home')");
    expect(step1Src).toContain('ru.system.again.saveFile');
    expect(step1Src).toContain("emit('saveFile')");
  });

  it('К13 М5 (078 Т1): mountCrashWindow на step === 1 обрабатывает saveFile и прокидывает savedAs', async () => {
    // Ловит: saveFile не срабатывает на первом сбое (step === 1) или не обновляет savedAs.
    type Props = { step: 1 | 2; onSaveFile: () => void; savedAs?: string | null };
    let rendered: { props: Props } | undefined;
    const name = 'keykick-report-step1.json';
    const download = vi.fn(() => Promise.resolve({ ok: true as const, name }));
    const nodes = new Map<string, { id: string }>();
    vi.stubGlobal('document', {
      getElementById: (id: string) => nodes.get(id) ?? null,
      createElement: () => ({ id: '' }),
      body: { append: (node: { id: string }) => void nodes.set(node.id, node) },
    });
    vi.doMock('vue', async (orig) => ({
      ...(await orig<typeof import('vue')>()),
      h: (_type: unknown, props: Props) => ({ props }),
      createApp: (component: { render: () => { props: Props } }) => ({
        config: {},
        mount: () => { rendered = component.render(); },
        unmount: () => {},
      }),
    }));
    vi.doMock('../../src/app/report/collect', async (orig) => ({
      ...(await orig<typeof import('../../src/app/report/collect')>()),
      downloadReport: download,
    }));
    vi.doMock('../../src/screens/system/CrashWindow.vue', () => ({ default: {} }));
    try {
      const { mountCrashWindow } = await import('../../src/screens/system/mountCrash');
      const { crash } = make();
      crash.report('vue', new Error('первый сбой'));
      const view = crash.current();
      expect(view?.step).toBe(1);
      mountCrashWindow(crash, view!);
      rendered!.props.onSaveFile();
      await Promise.resolve();
      await Promise.resolve();
      expect(download).toHaveBeenCalledTimes(1);
      expect(rendered!.props.step).toBe(1);
      expect(rendered!.props.savedAs).toBe(name);
    } finally {
      vi.doUnmock('../../src/screens/system/CrashWindow.vue');
      vi.doUnmock('../../src/app/report/collect');
      vi.doUnmock('vue');
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});
