/**
 * Связка догрузки с браузером (067 Т23): `new Image()` с низким приоритетом и адресом `BASE_URL` + файл, молчание на стенде
 * кадров `/dev/`, игрок не открылся — без ошибки. `Image` подделан, сеанс и пакет — подставлены; модуль берётся заново на каждый тест
 * (очередь и «уже запрошено» живут в модуле).
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { artFiles, artUrl } from '../../src/art/assets';

const order = Array.from({ length: 32 }, (_, i) => `ru.yard.l${i + 1}`);
const done = Object.fromEntries(order.slice(0, 9).map((id) => [id, { stars: 3, best: 0, tries: 1, done: '2026-11-10' }]));
const player = { value: { kind: 'ok', pid: 'p1', env: { sections: { 'course:ru': { data: { current: order[9], lessons: done, archive: {}, leaguesDone: {} } }, shop: { data: { bought: [] } } } } } as unknown };

const loadResultScreen = vi.fn<() => Promise<unknown>>(() => Promise.resolve({}));

vi.mock('../../src/app/save/session', () => ({ useSession: () => ({ player }) }));
vi.mock('../../src/app/packs/usePack', () => ({ lessonOrder: () => Promise.resolve(order) }));
vi.mock('../../src/app/router/routes', () => ({ loadResultScreen }));

interface Fake { src: string; fetchPriority?: string; onload?: () => void; onerror?: () => void }
let images: Fake[] = [];
const okPlayer = player.value;

beforeEach(() => {
  images = [];
  player.value = okPlayer;
  loadResultScreen.mockReset();
  loadResultScreen.mockImplementation(() => Promise.resolve({}));
  vi.resetModules();
  vi.stubGlobal('Image', class {
    fetchPriority?: string;
    onload?: () => void;
    onerror?: () => void;
    private url = '';
    constructor() { images.push(this); }
    get src(): string { return this.url; }
    set src(v: string) { this.url = v; queueMicrotask(() => this.onload?.()); }
  });
  vi.stubGlobal('requestIdleCallback', (run: () => void) => run());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock('../../src/app/save/session');
});

const flush = async (): Promise<void> => {
  for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 0));
};

describe('догрузка и браузер', () => {
  it('К23-5 приоритет: каждая картинка очереди — fetchPriority low (не мешает экрану)', async () => {
    const { onRoute } = await import('../../src/app/preload/browser');
    await onRoute('home', {}, '/home');
    await flush();
    expect(images.length).toBeGreaterThan(0);
    expect(images.map((i) => i.fetchPriority)).toEqual(images.map(() => 'low'));
  });

  it('К23-5 адрес: src = BASE_URL + файл, как у artUrl; графика самого Дома не грузится, соседи — да', async () => {
    const { onRoute } = await import('../../src/app/preload/browser');
    await onRoute('home', {}, '/home');
    await flush();
    const srcs = images.map((i) => i.src);
    expect(srcs).toContain(artUrl('albumMuseumIn'));
    expect(srcs).toContain(import.meta.env.BASE_URL + 'art/map/bus-side.webp');
    expect(srcs.every((s) => s.startsWith(import.meta.env.BASE_URL))).toBe(true);
    expect(srcs).not.toContain(artUrl('baseSashaStand')); // Чеканка — сосед Базы: глубина 1, с Дома её нет
    expect(artFiles.albumMuseumIn).toBeTruthy();
  });

  it('К23-5 стенд кадров /dev/ — загрузок нет', async () => {
    const { onRoute } = await import('../../src/app/preload/browser');
    await onRoute('home', {}, '/dev/frame/home');
    await flush();
    expect(images).toEqual([]);
  });

  it('К23-5 игрок не открылся (kind bad): без ошибки; урок неизвестен — Дом как на первом уроке', async () => {
    player.value = { kind: 'bad', pid: 'p1' };
    const { onRoute } = await import('../../src/app/preload/browser');
    await expect(onRoute('home', {}, '/home')).resolves.toBeUndefined();
    await flush();
    expect(images.length).toBeGreaterThan(0);
  });

  it('К8 (074 Т8): preloadMatch прогревает чанк MatchScreen и графику матча при !isWeak, молчит в простое при weak и сразу стартует при immediate', async () => {
    // Ловит: MatchScreen.vue не прогревается в простое на Доме/Карте/Кубке или не стартует немедленно при запуске автобуса.
    const { preloadMatch, registerMatchLoader } = await import('../../src/app/preload/browser');
    const loadMatch = vi.fn(() => Promise.resolve({ default: {} }));
    registerMatchLoader(loadMatch);

    await preloadMatch();
    await flush();
    expect(loadMatch).toHaveBeenCalledTimes(1);
    const srcs = images.map((i) => i.src);
    expect(srcs).toContain(artUrl('matchBgB'));
    expect(srcs).toContain(artUrl('ball'));

    // Повторный вызов переиспользует уже запущенный промис чанка
    await preloadMatch({ immediate: true });
    expect(loadMatch).toHaveBeenCalledTimes(1);
  });

  it('К8 (074 Т8): при слабой сети (saveData) preloadMatch в простое молчит, а immediate запускает чанк без idle', async () => {
    vi.stubGlobal('navigator', { connection: { saveData: true } });
    const idleSpy = vi.fn((run: () => void) => run());
    vi.stubGlobal('requestIdleCallback', idleSpy);
    const { preloadMatch, registerMatchLoader } = await import('../../src/app/preload/browser');
    const loadMatch = vi.fn(() => Promise.resolve({ default: {} }));
    registerMatchLoader(loadMatch);

    await preloadMatch();
    await flush();
    expect(loadMatch).not.toHaveBeenCalled();
    expect(idleSpy).not.toHaveBeenCalled();
    expect(images).toEqual([]);

    await preloadMatch({ immediate: true });
    expect(loadMatch).toHaveBeenCalledTimes(1);
    expect(idleSpy).not.toHaveBeenCalled();
  });

  it('К4 (075 Т4): preloadMatch без tasks не тянет банк задач на холодном старте, а с tasks: true прогревает loadTasks()', async () => {
    // Ловит: вызов loadTasks() из холодного preloadMatch() на Доме (возврат чанка tasks-*.js в старт #/home) или отсутствие прогрева на PickCard.
    const loadTasksSpy = vi.fn(() => Promise.resolve([]));
    vi.doMock('../../src/app/school/tasksBank', () => ({ loadTasks: loadTasksSpy }));
    const { preloadMatch, registerMatchLoader } = await import('../../src/app/preload/browser');
    registerMatchLoader(() => Promise.resolve({ default: {} }));

    await preloadMatch();
    await flush();
    expect(loadTasksSpy).not.toHaveBeenCalled();

    await preloadMatch({ immediate: true, tasks: true });
    expect(loadTasksSpy).toHaveBeenCalledTimes(1);
    vi.doUnmock('../../src/app/school/tasksBank');
  });

  it('К13 М5 (078 Т1): preloadMatch прогревает loadResultScreen из routes.ts рядом с MatchScreen, кэширует успех и повторяет после сбоя', async () => {
    // Ловит: отсутствие прогрева ResultScreen.vue (моргание сети на уроке ломает экран итога) или вечное кэширование отказа сети.
    const routesSrc = readFileSync(new URL('../../src/app/router/routes.ts', import.meta.url), 'utf8');
    expect(routesSrc).toMatch(/export const loadResultScreen\s*=.*import\(['"]\.\.\/\.\.\/screens\/result\/ResultScreen\.vue['"]\)/);
    expect(routesSrc).toMatch(/path:\s*'\/result'[\s\S]*?component:\s*loadResultScreen/);

    let failOnce = true;
    loadResultScreen.mockImplementation(() => (failOnce ? ((failOnce = false), Promise.reject(new Error('net'))) : Promise.resolve({ default: {} })));
    const { preloadMatch, registerMatchLoader } = await import('../../src/app/preload/browser');
    registerMatchLoader(() => Promise.resolve({ default: {} }));

    await preloadMatch({ immediate: true });
    expect(loadResultScreen).toHaveBeenCalledTimes(1);
    // После ошибки сети кэш сброшен — повторный прогрев пробует снова
    await preloadMatch({ immediate: true });
    expect(loadResultScreen).toHaveBeenCalledTimes(2);
    // После успеха промис кэшируется — третьего запроса нет
    await preloadMatch({ immediate: true });
    expect(loadResultScreen).toHaveBeenCalledTimes(2);
  });
});
