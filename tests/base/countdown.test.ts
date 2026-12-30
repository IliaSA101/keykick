/**
 * Предстартовый отсчёт 3 · 2 · 1 (078 М8), спина Чеканки (078 М3) и единый контур изученных букв cur - 1 (078 М2).
 * Отдельный файл: tests/base/games.test.ts (599) и tests/learn/learn.test.ts (586) у потолка 600 строк.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { createServer, type Plugin } from 'vite';
import { createRenderer, createSSRApp, h, nextTick, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { keepyBackPrint } from '../../src/app/base/keepy';
import { ru } from '../../src/i18n/ru';

const read = (p: string): string => readFileSync(join(process.cwd(), p), 'utf8');

type CountdownKeyActionFn = (press: {
  key: string;
  code: string;
  repeat: boolean;
  openedAt: number;
  now: number;
  guardMs: number;
  popoverOpen: boolean;
}) => 'pass' | 'consume' | 'skip';

interface FakeNode {
  tag: string;
  text: string;
  children: FakeNode[];
  parent: FakeNode | null;
}

const makeNode = (tag: string, text = ''): FakeNode => ({ tag, text, children: [], parent: null });
const nodeText = (n: FakeNode): string => (n.tag === '#text' ? n.text : n.children.map(nodeText).join(''));

const testRenderer = createRenderer<FakeNode, FakeNode>({
  createElement: (tag) => makeNode(tag),
  createText: (text) => makeNode('#text', text),
  createComment: (text) => makeNode('#comment', text),
  setText: (node, text) => void (node.text = text),
  setElementText: (node, text) => {
    node.children = [makeNode('#text', text)];
  },
  insert: (child, parent, anchor) => {
    child.parent = parent;
    const at = anchor ? parent.children.indexOf(anchor) : -1;
    if (at >= 0) parent.children.splice(at, 0, child);
    else parent.children.push(child);
  },
  remove: (child) => {
    if (!child.parent) return;
    const at = child.parent.children.indexOf(child);
    if (at >= 0) child.parent.children.splice(at, 1);
    child.parent = null;
  },
  parentNode: (node) => node.parent,
  nextSibling: (node) => {
    if (!node.parent) return null;
    return node.parent.children[node.parent.children.indexOf(node) + 1] ?? null;
  },
  patchProp: () => {},
});

function createKeyEnv(initialPopover = false): {
  popoverOpen: boolean;
  listenerCount: () => number;
  dispatch: (e: { key: string; code?: string; repeat?: boolean }) => { prevented: boolean; stopped: boolean };
  restore: () => void;
} {
  const listeners = new Set<(e: KeyboardEvent) => void>();
  const origAdd = Object.getOwnPropertyDescriptor(globalThis, 'addEventListener');
  const origRemove = Object.getOwnPropertyDescriptor(globalThis, 'removeEventListener');
  const origDoc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const env = {
    popoverOpen: initialPopover,
    listenerCount: () => listeners.size,
    dispatch: (e: { key: string; code?: string; repeat?: boolean }) => {
      let prevented = false;
      let stopped = false;
      const evt = {
        key: e.key,
        code: e.code ?? '',
        repeat: e.repeat ?? false,
        preventDefault: () => void (prevented = true),
        stopPropagation: () => void (stopped = true),
      } as unknown as KeyboardEvent;
      for (const fn of [...listeners]) fn(evt);
      return { prevented, stopped };
    },
    restore: () => {
      if (origAdd) Object.defineProperty(globalThis, 'addEventListener', origAdd);
      else Reflect.deleteProperty(globalThis, 'addEventListener');
      if (origRemove) Object.defineProperty(globalThis, 'removeEventListener', origRemove);
      else Reflect.deleteProperty(globalThis, 'removeEventListener');
      if (origDoc) Object.defineProperty(globalThis, 'document', origDoc);
      else Reflect.deleteProperty(globalThis, 'document');
    },
  };
  Object.defineProperty(globalThis, 'addEventListener', {
    configurable: true,
    value: (type: string, fn: (e: KeyboardEvent) => void) => {
      if (type === 'keydown') listeners.add(fn);
    },
  });
  Object.defineProperty(globalThis, 'removeEventListener', {
    configurable: true,
    value: (type: string, fn: (e: KeyboardEvent) => void) => {
      if (type === 'keydown') listeners.delete(fn);
    },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      querySelector: (sel: string) => (sel === '[aria-expanded="true"]' && env.popoverOpen ? {} : null),
    },
  });
  return env;
}

describe('К13 (078 М8): GameCountdown и подключение к играм на время', () => {
  let server: Awaited<ReturnType<typeof createServer>>;
  let GameCountdown: Component;
  let countdownKeyAction: CountdownKeyActionFn;

  beforeAll(async () => {
    const rawVue = vue();
    const clientVue: Plugin = {
      ...rawVue,
      transform(code, id, options) {
        const fn = typeof rawVue.transform === 'function' ? rawVue.transform : rawVue.transform?.handler;
        return fn?.call(this, code, id, { ...options, moduleType: options?.moduleType ?? 'js', ssr: false });
      },
    };
    server = await createServer({
      root: fileURLToPath(new URL('../..', import.meta.url)),
      configFile: false,
      plugins: [
        {
          name: 'noop-style-for-test',
          enforce: 'pre',
          load: (id) => (id.includes('type=style') || id.endsWith('.css') ? '' : null),
        },
        clientVue,
      ],
      define: { __NEXT_TOOLS__: true },
      appType: 'custom',
      logLevel: 'silent',
      optimizeDeps: { noDiscovery: true },
      server: { middlewareMode: true, hmr: false, watch: null },
    });
    const mod = await server.ssrLoadModule('/src/components/learn/GameCountdown.vue');
    GameCountdown = mod.default as Component;
    countdownKeyAction = mod.countdownKeyAction as CountdownKeyActionFn;
  });
  afterAll(async () => void (await server.close()));

  it('К13 GameCountdown.vue: countdownKeyAction проверяет Space/Enter, защиту 300 мс, repeat и открытый поповер', () => {
    // Ловит: инверсию >= guardMs → < guardMs, пропуск по repeat, перехват клавиш поверх открытого поповера или чужих клавиш.
    expect(countdownKeyAction({ key: 'Enter', code: 'Enter', repeat: false, openedAt: 1000, now: 1299, guardMs: 300, popoverOpen: false })).toBe('consume');
    expect(countdownKeyAction({ key: ' ', code: 'Space', repeat: false, openedAt: 1000, now: 1299, guardMs: 300, popoverOpen: false })).toBe('consume');
    expect(countdownKeyAction({ key: 'Enter', code: 'Enter', repeat: false, openedAt: 1000, now: 1300, guardMs: 300, popoverOpen: false })).toBe('skip');
    expect(countdownKeyAction({ key: ' ', code: 'Space', repeat: false, openedAt: 1000, now: 1300, guardMs: 300, popoverOpen: false })).toBe('skip');
    expect(countdownKeyAction({ key: 'Enter', code: 'Enter', repeat: true, openedAt: 1000, now: 2000, guardMs: 300, popoverOpen: false })).toBe('consume');
    expect(countdownKeyAction({ key: ' ', code: 'Space', repeat: false, openedAt: 1000, now: 2000, guardMs: 300, popoverOpen: true })).toBe('pass');
    expect(countdownKeyAction({ key: 'Enter', code: 'Enter', repeat: false, openedAt: 1000, now: 2000, guardMs: 300, popoverOpen: true })).toBe('pass');
    expect(countdownKeyAction({ key: 'a', code: 'KeyA', repeat: false, openedAt: 1000, now: 2000, guardMs: 300, popoverOpen: false })).toBe('pass');
    expect(ru.learn.countdown.hint).toBe('Руки на клавиши · Пробел или Enter — сразу старт');
  });

  it('К13 GameCountdown.vue: staticMotion = true мгновенно зовёт done без таймеров и оверлея', async () => {
    // Ловит: удаление раннего finish() при staticMotion = true или показ оверлея на стенде кадров.
    vi.useFakeTimers();
    const env = createKeyEnv();
    try {
      const done = vi.fn();
      const root = makeNode('div');
      const app = testRenderer.createApp({ render: () => h(GameCountdown, { staticMotion: true, onDone: done }) });
      app.mount(root);
      expect(done).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
      expect(env.listenerCount()).toBe(0);
      app.unmount();
      const html = await renderToString(createSSRApp({ render: () => h(GameCountdown, { staticMotion: true }) }));
      expect(html).not.toContain('data-countdown');
    } finally {
      env.restore();
      vi.useRealTimers();
    }
  });

  it('К13 GameCountdown.vue: защита 300 мс, игнор repeat и поповера, пропуск Space/Enter и ход 3·2·1 по 800 мс', async () => {
    // Ловит: инверсию >= props.guardMs → < props.guardMs прямо в onKey, срыв пропуска по Space/Enter и неверные шаги 800 мс.
    vi.useFakeTimers();
    const env = createKeyEnv();
    try {
      const doneSpace = vi.fn();
      const rootSpace = makeNode('div');
      const appSpace = testRenderer.createApp({ render: () => h(GameCountdown, { onDone: doneSpace }) });
      appSpace.mount(rootSpace);
      expect(nodeText(rootSpace)).toContain('3');

      vi.advanceTimersByTime(299);
      expect(env.dispatch({ key: 'Enter', code: 'Enter' })).toEqual({ prevented: true, stopped: true });
      expect(doneSpace).toHaveBeenCalledTimes(0);

      vi.advanceTimersByTime(1);
      expect(env.dispatch({ key: ' ', code: 'Space', repeat: true })).toEqual({ prevented: true, stopped: true });
      expect(doneSpace).toHaveBeenCalledTimes(0);

      env.popoverOpen = true;
      expect(env.dispatch({ key: ' ', code: 'Space' })).toEqual({ prevented: false, stopped: false });
      expect(env.dispatch({ key: 'Enter', code: 'Enter' })).toEqual({ prevented: false, stopped: false });
      expect(doneSpace).toHaveBeenCalledTimes(0);

      env.popoverOpen = false;
      expect(env.dispatch({ key: ' ', code: 'Space' })).toEqual({ prevented: true, stopped: true });
      expect(doneSpace).toHaveBeenCalledTimes(1);
      expect(env.listenerCount()).toBe(0);
      appSpace.unmount();

      const doneEnter = vi.fn();
      const rootEnter = makeNode('div');
      const appEnter = testRenderer.createApp({ render: () => h(GameCountdown, { onDone: doneEnter }) });
      appEnter.mount(rootEnter);
      vi.advanceTimersByTime(300);
      expect(env.dispatch({ key: 'Enter', code: 'Enter' })).toEqual({ prevented: true, stopped: true });
      expect(doneEnter).toHaveBeenCalledTimes(1);
      appEnter.unmount();

      const doneTimer = vi.fn();
      const rootTimer = makeNode('div');
      const appTimer = testRenderer.createApp({ render: () => h(GameCountdown, { onDone: doneTimer }) });
      appTimer.mount(rootTimer);
      vi.advanceTimersByTime(800);
      await nextTick();
      expect(nodeText(rootTimer)).toContain('2');
      expect(doneTimer).toHaveBeenCalledTimes(0);
      vi.advanceTimersByTime(800);
      await nextTick();
      expect(nodeText(rootTimer)).toContain('1');
      expect(doneTimer).toHaveBeenCalledTimes(0);
      vi.advanceTimersByTime(800);
      expect(doneTimer).toHaveBeenCalledTimes(1);
      expect(env.listenerCount()).toBe(0);
      appTimer.unmount();
    } finally {
      env.restore();
      vi.useRealTimers();
    }
  });

  it('К13 GameCountdown.vue: размонтирование снимает слушатель и таймер без вызова done', () => {
    // Ловит: утечку listener/timer и запоздалый emit('done') после закрытия окна по Esc во время отсчёта.
    vi.useFakeTimers();
    const env = createKeyEnv();
    try {
      const done = vi.fn();
      const app = testRenderer.createApp({ render: () => h(GameCountdown, { onDone: done }) });
      app.mount(makeNode('div'));
      expect(env.listenerCount()).toBe(1);
      app.unmount();
      expect(env.listenerCount()).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
      vi.advanceTimersByTime(3000);
      expect(done).toHaveBeenCalledTimes(0);
    } finally {
      env.restore();
      vi.useRealTimers();
    }
  });

  it('К13 useFunRun + игры Базы: countdown включён в Keepy/Keeper/Free, выключен в Memo; Mini запускает отсчёт после тактики в goMatch', () => {
    // Ловит: тиканье raf или раздачу до @done, отсчёт в Мемори, срыв Э4.50/51 без проверки stand или старт launch() до отсчёта в Мини-футболе.
    const runSrc = read('src/screens/fun/useFunRun.ts');
    expect(runSrc).toContain('countdown?: boolean');
    expect(runSrc).toContain('counting');
    expect(runSrc).toContain('finishCountdown');
    expect(runSrc).toContain('o.countdown === true && o.stand === undefined');
    expect(runSrc).toMatch(/function finishCountdown[\s\S]*?startDeal\(\)/);

    for (const file of ['src/screens/keepy/Keepy.vue', 'src/screens/keeper/Keeper.vue', 'src/screens/free/Free.vue']) {
      const src = read(file);
      expect(src, file).toContain('countdown: true');
      expect(src, file).toContain('GameCountdown');
      expect(src, file).toContain(':static-motion="stand !== undefined"');
      expect(src, file).toContain('@done="run.finishCountdown"');
    }

    const memoSrc = read('src/screens/memo/Memo.vue');
    expect(memoSrc).not.toContain('countdown: true');
    expect(memoSrc).not.toContain('GameCountdown');

    const miniSrc = read('src/screens/mini/Mini.vue');
    expect(miniSrc).toContain('GameCountdown');
    expect(miniSrc).toContain(':static-motion="stand !== undefined"');
    expect(miniSrc).toContain('@done="onCountdownDone"');
    expect(miniSrc).toMatch(/function goMatch[\s\S]*?counting\.value = true/);
    expect(miniSrc).toMatch(/function onCountdownDone[\s\S]*?launch\(pendingSeed, run\.clock\(\)\)/);
  });

  it('К13 LearnWindow: отсчёт для 6 клавиатурных игр на секундомер, без mouse и pairs, beginLearn строго в @done, автопропуск при frozenNow', () => {
    // Ловит: отсчёт на мышиных играх mouse/pairs, старт секундомера до @done, игнор Escape или пропуск игровых клавиш во время отсчёта.
    const src = read('src/components/learn/LearnWindow.vue');
    expect(src).toContain('GameCountdown');
    expect(src).toContain("new Set(['arrows', 'tab', 'keyboard', 'squad', 'board', 'roster'])");
    expect(src).toContain('props.frozenNow === undefined && COUNTDOWN_GAMES.has(cur.value.game)');
    expect(src).toContain(':static-motion="frozenNow !== undefined"');
    expect(src).toContain('@done="finishCountdown"');
    expect(src).toMatch(/function finishCountdown[\s\S]*?startPlay\(\)/);
    expect(src).toContain("f.value.step === 'start' && !counting.value");
    expect(src).toContain("f.value.step === 'play' || counting.value");
    expect(src).toMatch(/function finishCountdown\(\): void \{[^}]*startPlay\(\);\s*\}/);
    expect(src).toMatch(/if \(counting\.value\)[\s\S]*?e\.key === 'Escape'[\s\S]*?emit\('close'\)/);
  });
});

describe('К13 (078 М3): спина Чеканки из профиля клуба', () => {
  it('К13 keepyBackPrint: фолбэк при пустом имени/нулевом номере, верхний регистр, номер 7 и 12, автокегль 16/13/10', () => {
    // Ловит: зашитое «САША 7» вместо имени/номера ребёнка, потерю фолбэка и неверный кегль длинного 10–12-буквенного имени.
    expect(keepyBackPrint('', 0)).toEqual({ name: ru.base.keepy.back.name, num: ru.base.keepy.back.num, nameSize: 16 });
    expect(keepyBackPrint('   ', undefined)).toEqual({ name: ru.base.keepy.back.name, num: ru.base.keepy.back.num, nameSize: 16 });
    expect(keepyBackPrint('ася', 7)).toEqual({ name: 'АСЯ', num: '7', nameSize: 16 });
    expect(keepyBackPrint('максим', 12)).toEqual({ name: 'МАКСИМ', num: '12', nameSize: 16 });
    expect(keepyBackPrint('александр', 0)).toEqual({ name: 'АЛЕКСАНДР', num: ru.base.keepy.back.num, nameSize: 13 });
    expect(keepyBackPrint('александра', 10)).toEqual({ name: 'АЛЕКСАНДРА', num: '10', nameSize: 10 });
    expect(keepyBackPrint('александрина', 7)).toEqual({ name: 'АЛЕКСАНДРИНА', num: '7', nameSize: 10 });
  });

  it('К13 Keepy.vue читает clubOf(sections.value) и передаёт backName/backNumber в KeepyScene.vue через keepyBackPrint; обводка и лопатки', () => {
    // Ловит: обход keepyBackPrint, потерю обводки shirtInk(kit).outline на белом рукаве реглан и старую позицию back на stand/knee.
    const keepy = read('src/screens/keepy/Keepy.vue');
    const scene = read('src/screens/keepy/KeepyScene.vue');
    const geo = read('src/screens/keepy/keepyGeo.ts');
    expect(keepy).toContain('clubOf(sections.value)');
    expect(keepy).toContain(':back-name="club.backName"');
    expect(keepy).toContain(':back-number="club.backNumber"');
    expect(scene).toContain('keepyBackPrint(props.backName, props.backNumber)');
    expect(scene).toContain('backName?: string');
    expect(scene).toContain('backNumber?: number');
    expect(scene).toContain('backInk.outline');
    expect(scene).toContain('-webkit-text-stroke: 2.5px');
    expect(scene).toContain('paint-order: stroke fill');
    expect(geo).toContain('back: [65, 170]');
    expect(geo).toContain('back: [61, 165]');
  });
});

describe('К13 (078 М2): единый источник изученных букв на Базе, в FunShell, Доме и Минуте тренера', () => {
  it('К13 FunShell, BaseScreen, HomeScreen и CoachScreen используют learnedLessonNo/minuteLesson с stars, не ломая breakCtx.lesson = cur', () => {
    // Ловит: расхождение букв между экранами, двойной -1 в minuteLesson или сдвиг порогов открытия игр Базы.
    const fun = read('src/screens/fun/FunShell.vue');
    expect(fun).toContain('learnedLessonNo(i.cur, i.stars)');
    expect(fun).toContain('directMini ? Math.max(4, learnedNo) : learnedNo');
    expect(fun).toContain('lesson: i.cur');

    const base = read('src/screens/base/BaseScreen.vue');
    expect(base).toContain('minuteLesson(pack.pack.value, input.value.cur, input.value.stars)');
    expect(base).toContain('n: input.value.cur');
    expect(base).toContain('lesson: l.n');

    const home = read('src/screens/home/HomeScreen.vue');
    expect(home).toContain('minuteLesson(pack.pack.value, i.cur, i.stars)');

    const coach = read('src/screens/coach/CoachScreen.vue');
    expect(coach).toContain('minuteLesson(pack.pack.value, input.value.cur, input.value.stars)');
  });
});
