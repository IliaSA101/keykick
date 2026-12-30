/**
 * Оболочка и части ЭБ (063 Т4, К7): сцена-масштаб, плашки по `status`, строка низа, круговой фокус модалки, охрана на переходе.
 * У каждого теста строка «Ловит:».
 */
import { describe, expect, it, vi } from 'vitest';
import { ENTER_DELAY, cycleIndex, enterAllowed } from '../../src/components/panel/focusCycle';
import { createLayerStack } from '../../src/components/panel/layerStack';
import { clipName, oldVersionUrl } from '../../src/components/shell/footer';
import { logoCanGoSplash } from '../../src/components/shell/logo';
import { STAGE_WIDE_MAX, isNarrowStage, stageInsetOf, stageScale } from '../../src/components/shell/stageScale';
import { offOf, sceneLeftOf } from '../../src/components/home/geometry';
import { headerInsetOf } from '../../src/components/home/useStageWidth';
import { STAGE_MAX, cupOffOf } from '../../src/components/cup/cupGeo';
import { noticeFor, type ShellStatus } from '../../src/components/shell/status';
import { readFileSync } from 'node:fs';
import { breakAddress, breakClockText, breakPathFree, guardBreak, safeBreakFrom } from '../../src/app/break/guard';
import { guardRoute, type EntrySource } from '../../src/app/router/guard';
import { houseLockedOf } from '../../src/app/router/houseLock';
import { safeShopFrom, shopAddress } from '../../src/app/shop/input';
import { emptyDay } from '../../src/engine/day/section';
import type { Status } from '../../src/app/save/session';
import type { EntryInput } from '../../src/engine/players/entry';
import { emptyBreak, type BreakState } from '../../src/engine/break/model';

describe('сцена-масштаб (К7)', () => {
  it('К7: 1920×1080 — множитель 1,6875, ширина сцены 1137,78; 1024×640 — единица', () => {
    // Ловит: кадр игры на 1920 не совпадает с макетом ЭБ (множитель и ширина сцены — из stage.css макета).
    const big = stageScale(1920, 1080);
    expect(big.scale).toBeCloseTo(1.6875, 4);
    expect(big.width).toBeCloseTo(1137.78, 2);
    expect(big.height).toBeCloseTo(640, 6);
    expect(stageScale(1024, 640)).toEqual({ scale: 1, width: 1024, height: 640 });
  });

  it('К7: узкое высокое окно считается по ширине, нулевое — единицей', () => {
    // Ловит: сцена шире окна (min заменён на max) или деление на ноль при свёрнутом окне.
    const tall = stageScale(1024, 1000);
    expect(tall.scale).toBe(1);
    expect(tall.height).toBe(1000);
    expect(stageScale(0, 0)).toEqual({ scale: 1, width: 1024, height: 640 });
  });

  it('К10: сцена 1024×640 и 1024×768 — узкая (кадры макета для 1024), 1920×1080 и 1280×720 — нет (кадры для 1920)', () => {
    // Ловит: окна первого запуска берут числа не из того кадра макета: на 1024 окно «Что изменится» уходит за край, на 1920 — съёживается.
    expect(isNarrowStage(stageScale(1024, 640).width)).toBe(true);
    expect(isNarrowStage(stageScale(1024, 768).width)).toBe(true);
    expect(isNarrowStage(stageScale(1920, 1080).width)).toBe(false);
    expect(isNarrowStage(stageScale(1280, 720).width)).toBe(false);
    expect(isNarrowStage(stageScale(0, 0).width)).toBe(true);
  });

  it('К13 Ц2.1: единая рабочая колонна 16:9 (STAGE_WIDE_MAX) — на 1024×640 и 1920×1080 отступ 0, на 1920×920 одинаков (~98.94) для всех игровых экранов и 0 для parent', () => {
    // Ловит: прыжок ширины шапки и рабочей области при переключении экранов на широком окне 1920×920 или сдвиг на 1024×640 / 1920×1080.
    const w1024 = stageScale(1024, 640).width;
    const w1920 = stageScale(1920, 1080).width;
    const wWide = stageScale(1920, 920).width;

    expect(STAGE_WIDE_MAX).toBeCloseTo((1920 * 16) / 27, 6);
    expect(STAGE_MAX).toBe(STAGE_WIDE_MAX);
    expect(stageInsetOf(w1024)).toBe(0);
    expect(stageInsetOf(w1920)).toBe(0);
    expect(stageInsetOf(STAGE_WIDE_MAX + 0.9)).toBe(0);
    expect(stageInsetOf(wWide)).toBeCloseTo(98.94, 2);
    expect(cupOffOf(wWide)).toBe(stageInsetOf(wWide));
    expect(wWide - 2 * stageInsetOf(wWide)).toBeCloseTo(STAGE_WIDE_MAX, 6);
    expect(sceneLeftOf(wWide)).toBeCloseTo(-4.245, 2);
    expect(sceneLeftOf(wWide)).toBe(offOf(wWide) - stageInsetOf(wWide));
    expect(sceneLeftOf(w1920)).toBe(offOf(w1920));
    expect(sceneLeftOf(w1024)).toBe(offOf(w1024));

    const gameRoutes = ['home', 'map', 'cup', 'path', 'club', 'locker', 'shop', 'museum', 'base', 'school', 'match'];
    for (const r of gameRoutes) {
      expect(headerInsetOf(r, w1024), `${r} 1024×640`).toBe(0);
      expect(headerInsetOf(r, w1920), `${r} 1920×1080`).toBe(0);
      expect(headerInsetOf(r, wWide), `${r} 1920×920`).toBeCloseTo(98.94, 2);
      expect(headerInsetOf(r, wWide), `${r} === stageInsetOf`).toBe(stageInsetOf(wWide));
    }
    expect(headerInsetOf('parent', w1024)).toBe(0);
    expect(headerInsetOf('parent', w1920)).toBe(0);
    expect(headerInsetOf('parent', wWide)).toBe(0);
  });

  it('К13 Ц2.1: геометрия STAGE_WIDE_MAX проведена в StageScale, ShellHeader, head.css и сцены 1920×1072 без регрессии на 1024×640 и 1920×1080', () => {
    // Ловит: забытые CSS-переменные сцены, шапка без авто-отступа на /match|/result|/pack, расхождение .kb-head или двойной сдвиг Раздевалки.
    const src = (p: string): string => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
    const stage = src('src/components/shell/StageScale.vue');
    expect(stage).toContain("'--stage-inset': `${stageInsetOf(box.value.width)}px`");
    expect(stage).toContain("'--stage-work-w': `${Math.min(box.value.width, STAGE_WIDE_MAX)}px`");

    const header = src('src/components/shell/ShellHeader.vue');
    expect(header).toContain('props.inset === undefined ? stageInsetOf(stageWidth.value) : props.inset');
    expect(header).toContain('paddingLeft: `${10 + effectiveInset}px`');
    expect(header).toContain('paddingRight: `${8 + effectiveInset}px`');
    expect(header).not.toContain('left: `${effectiveInset}px`');

    const headCss = src('src/styles/kit/head.css');
    expect(headCss).toContain('left: calc(var(--stage-inset, 0px) + 16px);');
    expect(headCss).toContain('right: calc(var(--stage-inset, 0px) + 16px);');
    expect(headCss).toContain('.kb-stats .kb-chip');
    expect(headCss).toContain('min-width: 112px;');

    expect(src('src/components/home/HomeScene.vue')).toContain('stageInsetOf(props.width)');
    expect(src('src/components/home/HomeScene.vue')).toContain('sceneLeftOf(props.width)');
    expect(src('src/screens/museum/MuseumScreen.vue')).toContain('stageInsetOf(width.value)');
    expect(src('src/screens/museum/MuseumScreen.vue')).toContain('sceneLeftOf(width.value)');
    const locker = src('src/screens/album/LockerScreen.vue');
    expect(locker).toContain('stageInsetOf(width.value)');
    // ScreenHead в Раздевалке стоит вне .stagebox, чтобы не получать двойной сдвиг (--stage-inset + left/right .stagebox)
    expect(locker.indexOf('<ScreenHead')).toBeGreaterThan(locker.indexOf('<PlayersView'));
  });
});

describe('плашки сеанса (К7)', () => {
  it('К7: у каждого состояния кроме ok есть плашка; busy называет игрока', () => {
    // Ловит: состояние сеанса без плашки — запись молча не идёт, ребёнок не знает почему (З1).
    const all: ShellStatus[] = ['ok', 'busy', 'readonly', 'quota', 'conflict', 'broken'];
    expect(noticeFor('ok', 'Миша')).toBeNull();
    for (const s of all.filter((x) => x !== 'ok')) expect(noticeFor(s, 'Миша')?.text.length).toBeGreaterThan(0);
    expect(noticeFor('busy', 'Миша')?.text).toBe('Миша уже играет в другой вкладке');
    expect(noticeFor('busy', '')?.text).not.toContain('undefined');
    // Ловит: отказ часов перерыва молчит либо затирает более важный conflict/quota игрока.
    expect(noticeFor('ok', 'Миша', true)?.text).toContain('время перерыва');
    expect(noticeFor('conflict', 'Миша', true)?.text).toBe(noticeFor('conflict', 'Миша')?.text);
    expect(noticeFor('quota', 'Миша', true)?.text).toBe(noticeFor('quota', 'Миша')?.text);
  });

  it('К7: значения ShellStatus совпадают со Status моста сохранения', () => {
    // Ловит: мост добавил состояние, а оболочка о нём не знает (тип разошёлся) — vue-tsc краснеет на присваивании.
    const fromSession: ShellStatus = 'conflict' satisfies Status;
    const toSession: Status = fromSession;
    expect(toSession).toBe('conflict');
  });
});

describe('строка низа', () => {
  it('имя длиннее 20 знаков урезается по знакам с многоточием; адрес старой версии — от адреса сборки', () => {
    // Ловит: «Александра … ·» (css-многоточие после пробела) и ссылку «Старая версия» мимо /keykick/v1/.
    expect(clipName('Миша')).toBe('Миша');
    expect(clipName('Александра Македонская Вторая')).toBe('Александра Македонск…');
    expect(oldVersionUrl('/keykick/')).toBe('/keykick/v1/');
    expect(oldVersionUrl('/keykick/next/')).toBe('/keykick/v1/');
    expect(oldVersionUrl('/keykick/v2/')).toBe('/keykick/v1/');
    expect(oldVersionUrl('/keykick/v10/')).toBe('/keykick/v1/');
    expect(oldVersionUrl('/')).toBe('/v1/');
    expect(oldVersionUrl('/keykick/', 'Саша')).toBe('/keykick/v1/?player=%D0%A1%D0%B0%D1%88%D0%B0');
    expect(oldVersionUrl('/keykick/v2/', 'Саша')).toBe('/keykick/v1/?player=%D0%A1%D0%B0%D1%88%D0%B0');
    expect(oldVersionUrl('/keykick/next/', '   ')).toBe('/keykick/v1/');
  });
});

describe('фокус модалки (К7)', () => {
  it('К7: Tab идёт по кругу вперёд и назад, из-за окна — на край, пустое окно — −1', () => {
    // Ловит: фокус уходит из модалки на страницу под затемнением (Tab после последней кнопки).
    expect(cycleIndex(3, 0, false)).toBe(1);
    expect(cycleIndex(3, 2, false)).toBe(0);
    expect(cycleIndex(3, 0, true)).toBe(2);
    expect(cycleIndex(3, 1, true)).toBe(0);
    expect(cycleIndex(3, -1, false)).toBe(0);
    expect(cycleIndex(3, -1, true)).toBe(2);
    expect(cycleIndex(1, 0, false)).toBe(0);
    expect(cycleIndex(0, -1, false)).toBe(-1);
  });
});

describe('Enter в цепочке окон (К10)', () => {
  const at = (now: number, repeat = false) => enterAllowed({ repeat, openedAt: 1000, now, delay: ENTER_DELAY });

  it('К10: быстрый двойной Enter и удержание не проходят в только что открытое окно', () => {
    // Ловит: второй Enter двойного нажатия на «Выбрать» попадал на «Дальше» и проскакивал приветствие.
    expect(at(1000)).toBe(false);
    expect(at(1000 + ENTER_DELAY - 1)).toBe(false);
    expect(at(1000 + ENTER_DELAY)).toBe(true);
    expect(at(5000, true)).toBe(false); // держат клавишу: повтор не считается
    expect(at(5000)).toBe(true);
  });
});

describe('071 Т65: охрана перерыва и безопасный возврат', () => {
  const running: BreakState = {
    settings: { enabled: true, playMinutes: 15, breakMinutes: 5 },
    clock: { lastAction: null, sinceBreak: 0, breakDue: false, breakUntil: 5000 },
  };
  const source = (state: BreakState) => ({ transition: vi.fn(() => state) });

  it('К13 игровой переход начинает/проверяет перерыв, служебные адреса не блокируются и не читаются', () => {
    // Ловит: активный перерыв пускает в игру; /parent, /phone и стенд попадают на /break и мешают взрослому или фикстуре.
    const active = source(running);
    expect(guardBreak({ path: '/home', fullPath: '/home?x=1' }, active, () => 1000)).toBe('/break?from=%2Fhome%3Fx%3D1');
    expect(active.transition).toHaveBeenCalledTimes(1);
    for (const path of ['/parent', '/phone', '/dev/kit', '/dev/frame/home', '/f/home']) {
      const free = source(running);
      expect(guardBreak({ path, fullPath: path }, free, () => 1000), path).toBe(true);
      expect(free.transition).not.toHaveBeenCalled();
      expect(breakPathFree(path)).toBe(true);
    }
  });

  it('К13 /break остаётся только до нуля, затем уходит на внутренний from; внешний и сам /break запрещены', () => {
    // Ловит: открытый редирект, петля /break→/break и зависшая заставка после окончания; обычный игровой переход без перерыва пускается.
    expect(guardBreak({ path: '/break', fullPath: '/break', query: { from: '/map?x=1' } }, source(running), () => 1000)).toBe(true);
    expect(guardBreak({ path: '/break', fullPath: '/break', query: { from: '/map?x=1' } }, source(running), () => 5000)).toBe('/map?x=1');
    expect(guardBreak({ path: '/home', fullPath: '/home' }, source(running), () => 5000)).toBe(true);
    for (const from of ['https://evil.example', '//evil.example', 'javascript:alert(1)', '/break', '/break?from=/home', '/\\evil', ['/home']]) {
      expect(safeBreakFrom(from), String(from)).toBe('/home');
    }
    expect(safeBreakFrom('/school/tour?x=1')).toBe('/school/tour?x=1');
    expect(safeBreakFrom(undefined)).toBe('/home');
    expect(breakAddress('/map?x=1')).toBe('/break?from=%2Fmap%3Fx%3D1');
  });

  it('К13 таймер показывает mm:ss с округлением вверх и нулём', () => {
    // Ловит: «5:3» вместо «05:03», отрицательное время или возврат на секунду раньше нуля.
    expect(breakClockText(303_000)).toBe('05:03');
    expect(breakClockText(1000)).toBe('00:01');
    expect(breakClockText(0)).toBe('00:00');
    expect(breakClockText(-1)).toBe('00:00');
  });

  it('конец перерыва не вызывает повторный переход на служебных адресах; выключенный пустой state пускает в игру', () => {
    // Ловит: disabled/default state неожиданно считается активным и открывает заставку на первом запуске.
    expect(guardBreak({ path: '/start', fullPath: '/start' }, source(emptyBreak()), () => 0)).toBe(true);
    expect(guardBreak({ path: '/break', fullPath: '/break' }, source(emptyBreak()), () => 0)).toBe('/home');
  });
});

describe('охрана входа на переходе (К9)', () => {
  const src = (state: Partial<ReturnType<EntrySource['entryState']>>, choose = vi.fn(() => Promise.resolve())): EntrySource & { choose: typeof choose } => ({
    entryState: (): Pick<EntryInput, 'device' | 'players' | 'tabPid' | 'player'> => ({ device: 'ok', players: ['a'], tabPid: 'a', player: 'ok', ...state }),
    choose,
  });
  const to = (p: string): { path: string; fullPath: string } => ({ path: p, fullPath: p });

  it('К9: пустое устройство ведёт на #/start, родитель и /dev/* пускаются всегда', async () => {
    // Ловит: пустой Дом без игрока (З2) или охрана, закрывающая родителю вход.
    const empty = src({ device: 'absent', players: [], tabPid: undefined, player: 'none' });
    expect(await guardRoute(to('/home'), empty, () => false)).toBe('/start');
    expect(await guardRoute(to('/parent'), empty, () => false)).toBe(true);
    expect(await guardRoute(to('/dev/kit'), empty, () => false)).toBe(true);
  });

  it('К9: единственный игрок выбирается сам, и вход пускает; при сбое переход отменён', async () => {
    // Ловит: вкладка без игрока попадает на Дом без `choose`; переход идёт поверх окна сбоя.
    const one = src({ tabPid: undefined, player: 'none' });
    let chosen = false;
    one.entryState = (): Pick<EntryInput, 'device' | 'players' | 'tabPid' | 'player'> => ({ device: 'ok', players: ['a'], tabPid: chosen ? 'a' : undefined, player: chosen ? 'ok' : 'none' });
    const choose = vi.fn(() => {
      chosen = true;
      return Promise.resolve();
    });
    one.choose = choose;
    expect(await guardRoute(to('/home'), one, () => false)).toBe(true);
    expect(choose).toHaveBeenCalledWith('a');
    expect(await guardRoute(to('/home'), src({}), () => true)).toBe(false);
  });

  it('071 Т11: закрытое здание по адресу ведёт на Дом, открытое и не-здание — пускает; стенд кадра мимо', async () => {
    // Ловит: `#/school`, `#/museum`, `#/coach` в 1-й день открывают закрытое здание (Г.36, ТЗ-1.9).
    const closed = vi.fn((p: string) => Promise.resolve(p !== '/locker' && p !== '/home'));
    for (const path of ['/school', '/school/tour', '/museum', '/coach', '/base']) expect(await guardRoute(to(path), src({}), () => false, () => false, closed), path).toBe('/home');
    expect(await guardRoute(to('/home'), src({}), () => false, () => false, () => Promise.resolve(false))).toBe(true);
    expect(await guardRoute(to('/dev/kit'), src({}), () => false, () => false, () => Promise.resolve(true))).toBe(true);
  });

  it('071 Т11 (071-Р19): `/coach` пускает при закрытой Базе, `/base` и `/school` — нет; игрока нет — всё свободно', async () => {
    // Ловит: «Минута тренера» из итога матча (ResultScreen → `/coach`) уходит на Дом, пока База закрыта (ТЗ-2.9).
    const facts = () => Promise.resolve({ order: ['a', 'b'], friendly: new Set<string>() });
    const player = { kind: 'ok' as const, pid: 'p', env: { sections: { day: { data: emptyDay() } } } as never };
    const locked = houseLockedOf(player, '2026-11-21', facts);
    expect(await guardRoute(to('/coach'), src({}), () => false, () => false, locked)).toBe(true);
    expect(await guardRoute(to('/base'), src({}), () => false, () => false, locked)).toBe('/home');
    expect(await guardRoute(to('/school'), src({}), () => false, () => false, locked)).toBe('/home');
    expect(await guardRoute(to('/school'), src({}), () => false, () => false, houseLockedOf({ kind: 'none' }, '2026-11-21', facts))).toBe(true);
  });

  it('071 Т11: роутер передаёт охране замок здания — в обоих вызовах `guardRoute`', () => {
    // Ловит: из `router/index.ts` убрали `houseLocked` — замок есть, но по адресу не стережёт (параметр охраны необязателен).
    const code = readFileSync(new URL('../../src/app/router/index.ts', import.meta.url), 'utf8');
    const calls = code.split('\n').filter((l) => l.includes('guardRoute('));
    expect(calls.length).toBe(2);
    for (const l of calls) expect(l, l).toContain('houseLocked');
    expect(code).toContain('houseLockedOf(');
  });

  it('К14: телефон — «Открой на компьютере» до всего, сохранение не читается и не трогается; на компьютере #/phone ведёт домой', async () => {
    // Ловит: телефон открывает хранилище (`entryState`, `choose` берёт замок и пишет `tabPid`) или попадает на #/start, #/parent, Дом.
    const choose = vi.fn(() => Promise.resolve());
    const spy = src({}, choose);
    const entryState = vi.spyOn(spy, 'entryState');
    for (const path of ['/home', '/start', '/parent', '/']) expect(await guardRoute(to(path), spy, () => false, () => true)).toBe('/phone');
    expect(await guardRoute(to('/phone'), spy, () => false, () => true)).toBe(true);
    expect(await guardRoute(to('/home'), spy, () => true, () => true)).toBe(false);
    expect(entryState).not.toHaveBeenCalled();
    expect(choose).not.toHaveBeenCalled();
    expect(await guardRoute(to('/phone'), spy, () => false, () => false)).toBe('/home');
  });
});


describe('верхний слой: popover над KitModal (071 Т13, ревью)', () => {
  it('К1 071 Т13: первый Esc и Tab обрабатывает только popover SoundButton/PlayerMenu, второй Esc — модалка', () => {
    // Ловит: capture KitModal под меню закрывает оба слоя и перехватывает Tab; общий usePopover обоих меню должен быть выше.
    const layers = createLayerStack();
    const modal = {};
    const popover = {};
    const seen: string[] = [];
    layers.claim(modal);
    layers.claim(popover);
    expect(layers.hasAbove(modal)).toBe(true);
    expect(layers.hasAbove(popover)).toBe(false);
    const esc = { key: 'Escape' };
    expect(layers.handle(modal, esc, () => seen.push('modal'))).toBe(false);
    expect(layers.handle(popover, esc, () => {
      seen.push('popover');
      layers.release(popover);
    })).toBe(true);
    expect(seen).toEqual(['popover']);
    expect(layers.hasAbove(modal)).toBe(false);
    expect(layers.handle(modal, esc, () => seen.push('modal'))).toBe(true);
    expect(seen).toEqual(['popover', 'modal']);

    layers.claim(popover);
    const tab = { key: 'Tab' };
    expect(layers.handle(modal, tab, () => seen.push('modal-tab'))).toBe(false);
    expect(layers.handle(popover, tab, () => seen.push('popover-tab'))).toBe(true);
    expect(seen.at(-1)).toBe('popover-tab');
    layers.release(popover);
    layers.release(modal);
    expect(layers.handle(modal, esc, () => seen.push('stale'))).toBe(false);
  });
});


describe('все capture-окна в общем стеке (071 Т13, повторное ревью)', () => {
  it('К1 071 Т13: Rights/Learn/News/Video/Warmup используют слой, ComicWindow передаёт клавиши своему KitModal', () => {
    // Ловит: отдельный capture window закрывает подложку вместе с popover; у комикса второй слой отнимает Tab у KitModal.
    const standalone = ['break/RightsCard.vue', 'learn/LearnWindow.vue', 'story/NewsWindow.vue', 'story/TitleVideo.vue', 'day/Warmup.vue'];
    for (const file of standalone) {
      const code = readFileSync(new URL(`../../src/components/${file}`, import.meta.url), 'utf8');
      expect(code, file).toContain('useLayerKeys(onKey)');
      expect(code, file).not.toContain("addEventListener('keydown', onKey, true)");
    }
    const comic = readFileSync(new URL('../../src/components/story/ComicWindow.vue', import.meta.url), 'utf8');
    expect(comic).toContain(':key-handler="onKey"');
    expect(comic).not.toContain("addEventListener('keydown', onKey, true)");
    const modal = readFileSync(new URL('../../src/components/panel/KitModal.vue', import.meta.url), 'utf8');
    expect(modal).toContain('props.keyHandler?.(e)');
  });
});


describe('шапка первого запуска (067 Т22, Р288)', () => {
  const source = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

  it('К13 067 Т22: на всех шагах /start есть логотип и звук, но нет навигации, меню игрока и окон оболочки; стенд повторяет игру', () => {
    // Ловит: /start снова остаётся совсем без шапки либо получает обычное меню, через которое можно уйти посреди создания клуба;
    // отдельно ловит расхождение живого маршрута и кадра фикстуры (шаги new/load/club/coach/greet используют один маршрут).
    expect(source('src/app/router/routes.ts')).toContain("meta: id === 'start' ? { bare: true, firstRun: true } : { bare: true }");
    const app = source('src/App.vue');
    expect(app).toContain('v-if="!bare || firstRun"');
    expect(app).toContain(':first-run="firstRun"');
    expect(app).toContain('<HeadWindows v-if="!firstRun" />');

    const header = source('src/components/shell/ShellHeader.vue');
    expect(header).toContain('class="logo"');
    expect(header).toContain('<SoundButton />');
    expect(header).toContain('<nav\n      v-if="!firstRun"');
    expect(header).toContain('<PlayerMenu v-if="!match && !firstRun" />');

    const stand = source('src/screens/frame/FrameStand.vue');
    expect(stand).toContain(':first-run="firstRun"');
    expect(stand).toContain('<HeadWindows v-if="view && !firstRun" />');
    expect(stand).toContain('rec.meta.firstRun === true');
  });

  it('К13 067 Т22: у «Выбрать» и выбранной карточки тренера обводка белая, не золотая', () => {
    // Ловит: выбор тренера потерял класс on-blue (золотая кайма главной кнопки) или белый фокус/рамку карточки.
    const pick = source('src/components/club/CoachPick.vue');
    expect(pick).toContain('class="pick on-blue"');
    expect(pick).toContain('.pick :deep(.key-btn.primary:focus-visible)');
    expect(pick).toContain('outline-color: #fff');
    const card = source('src/components/club/CoachCard.vue');
    expect(card).toContain('.ccard.sel');
    expect(card).toContain('border-color: #fff');
  });
});

describe('072 Т35 (Ц3.2): единые шапки, честный возврат Лавки и «Закрыть · Esc» в модалках', () => {
  const source = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

  it('К13 072 Т35: честный возврат Лавки помнит экран-источник, не допускает /shop→/shop и внешних адресов', () => {
    // Ловит: возврат из Лавки всегда на /home, петлю /shop?from=/shop и открытый редирект.
    expect(shopAddress('/school')).toBe('/shop?from=%2Fschool');
    expect(shopAddress('/locker?view=players')).toBe('/shop?from=%2Flocker%3Fview%3Dplayers');
    expect(shopAddress('/base')).toBe('/shop?from=%2Fbase');
    expect(shopAddress('/home')).toBe('/shop');
    expect(shopAddress('/shop')).toBe('/shop');
    expect(shopAddress('/shop?from=/school')).toBe('/shop');

    expect(safeShopFrom('/school')).toBe('/school');
    expect(safeShopFrom('/locker?view=players')).toBe('/locker?view=players');
    expect(safeShopFrom(undefined)).toBe('/home');
    for (const bad of ['', '/shop', '/shop?x=1', 'https://evil.example', '//evil.example', '/\\evil', ['/school']]) {
      expect(safeShopFrom(bad), String(bad)).toBe('/home');
    }
    expect(source('src/components/league/ScreenHead.vue')).toContain('shopAddress(originFrom.value)');
    expect(source('src/components/league/ScreenHead.vue')).toContain('router.replace');
    expect(source('src/screens/shop/ShopScreen.vue')).toContain('safeShopFrom(route.query.from)');
  });

  it('К13 072 Т35: единая правая кнопка «Назад · Esc» во всех зданиях и играх Базы, исключение — TourScreen; Школа без «Дом › »', () => {
    // Ловит: возврат разнобоя «Дом · Esc» / «На Базу · Esc», потерю «Выйти из тура» и лишний префикс «Дом › » в Школе.
    const screens = [
      'src/screens/shop/ShopScreen.vue',
      'src/screens/awards/AwardsScreen.vue',
      'src/screens/album/LockerScreen.vue',
      'src/screens/school/SchoolScreen.vue',
      'src/screens/museum/MuseumScreen.vue',
      'src/screens/base/BaseScreen.vue',
      'src/screens/coach/CoachScreen.vue',
    ];
    for (const file of screens) {
      const code = source(file);
      expect(code, file).toContain('`${ru.kit.back} · ${ru.kit.esc}`');
      expect(code, file).not.toContain('`${ru.frame.menu.home} · ${ru.kit.esc}`');
      expect(code, file).not.toContain('`${ru.learn.end.base} · ${ru.kit.esc}`');
    }
    expect(source('src/screens/fun/FunHead.vue')).toContain('{{ ru.kit.back }} · {{ ru.kit.esc }}');
    expect(source('src/screens/school/TourScreen.vue')).toContain('{{ t.exit }} <kbd>{{ ru.kit.esc }}</kbd>');
    expect(source('src/screens/school/SchoolScreen.vue')).toContain(':title="ru.home.houses.school"');
    expect(source('src/screens/school/SchoolScreen.vue')).not.toContain('ru.frame.menu.home} ›');
  });

  it('К13 072 Т35: системная кнопка «Закрыть · Esc» в шапке HandsHelpModal (+ .seg 44px) и в активном раунде LearnWindow', () => {
    // Ловит: пропажу кнопки закрытия мышью в #head справки, узкую 8px зону клика .seg и слепую зону в play-шаге LearnWindow.
    const help = source('src/components/keyboard/HandsHelpModal.vue');
    expect(help).toContain('<template #head>');
    expect(help).toContain('{{ ru.kit.close }}');
    expect(help).toContain('.seg::before');
    expect(help).toContain('height: 44px;');

    const learn = source('src/components/learn/LearnWindow.vue');
    expect(learn).toContain("v-if=\"f.step === 'play'\"");
    expect(learn).toContain('{{ ru.kit.close }}');
  });

  it('К13 072 Т36: кликабельный логотип в ShellHeader ведёт на #/ вне матча/тура/раунда и заблокирован в игре; PlayerMenu открывает общее окно «Что нового»', () => {
    // Ловит: логотип не кликается с Дома/Карты, выкидывает ребёнка посреди матча/тура/мини-игры или пункт «Что нового» в PlayerMenu снова стал неактивной строкой.
    for (const r of ['home', 'map', 'cup', 'path', 'club', 'locker', 'shop', 'museum', 'school', 'base', 'coach']) {
      expect(logoCanGoSplash({ match: false, firstRun: false, routeName: r }), r).toBe(true);
    }
    expect(logoCanGoSplash({ match: true, firstRun: false, routeName: 'match' })).toBe(false);
    expect(logoCanGoSplash({ match: false, firstRun: true, routeName: 'start' })).toBe(false);
    for (const active of ['match', 'school-tour', 'school-kicks', 'base-game']) {
      expect(logoCanGoSplash({ match: false, firstRun: false, routeName: active }), active).toBe(false);
    }

    const header = source('src/components/shell/ShellHeader.vue');
    expect(header).toContain('href="#/"');
    expect(header).toContain('logoCanGoSplash');
    expect(header).toContain('ru.frame.logoHome');

    const menu = source('src/components/shell/PlayerMenu.vue');
    expect(menu).toContain('openWhatsNew');
    expect(menu).not.toContain('class="ver"');

    const modal = source('src/components/versions/WhatsNewModal.vue');
    expect(modal).toContain('<template #head>');
    expect(modal).toContain('{{ ru.kit.close }}');
    expect(modal).toContain('{{ ru.home.buildingClose }}');
  });
});

describe('073 Т6 (Ц5.5): золотая кайма, 3 роли кнопок с :hover и двухрежимный SoundMenu', () => {
  const source = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

  it('К13 073 Т6 (Момент 8 ч. 1): все главные зелёные кнопки .key-btn.primary держат золотую кайму #f4c24a без до-В1 правила белой каймы', () => {
    // Ловит: возврат костыля 11.11 с белой каймой `.key-btn.primary` внутри `.panel`/`.pop`/`.on-blue`/`.sc-main`.
    const css = source('src/styles/kit/buttons.css');
    expect(css).toContain('0 0 0 3px #f4c24a');
    expect(css).not.toContain(':is(.panel, .kb-event, .kb-bub, .pop, .on-blue, .sc-main) .key-btn.primary');
  });

  it('К13 073 Т6 (Момент 7): единый живой :hover под @media (hover: hover) в ките и шапке, закрытые .lock без подсветки', () => {
    // Ловит: пропажу @media (hover: hover) (залипание тача / сдвиг покоя) или подсветку закрытых .lock объектов.
    const files = [
      'src/styles/kit/buttons.css',
      'src/styles/kit/header.css',
      'src/styles/kit/head.css',
      'src/styles/kit/places.css',
      'src/styles/kit/cupcard.css',
      'src/styles/kit/coach.css',
      'src/screens/start/SplashPanel.vue',
      'src/screens/start/SplashScreen.vue',
      'src/components/shell/PlayerMenu.vue',
    ];
    for (const file of files) {
      expect(source(file), file).toContain('@media (hover: hover)');
    }
    expect(source('src/styles/kit/places.css')).toContain('button.kb-place:not(.lock):not(:disabled):hover');
    expect(source('src/styles/kit/head.css')).toContain('.kb-stats .st.link:hover');
    expect(source('src/styles/kit/head.css')).toContain('.kb-stats .co.shop.link:hover');
    expect(source('src/styles/kit/head.css')).toContain('.kb-stats .fa.link:hover');
    expect(source('src/styles/kit/cupcard.css')).toContain('button.kb-cupcard:not(:disabled):hover');
    expect(source('src/styles/kit/coach.css')).toContain('.kb-bub .x:hover');
  });

  it('К13 073 Т6 (Момент 9): двухрежимный SoundMenu (~300px) — быстрый ↔ Уровни, Esc закрывает всё меню, повторное открытие в быстром режиме', () => {
    // Ловит: сломанное переключение quick ↔ levels, потерю размонтирования поповера при закрытии (повторное открытие в «Уровнях») или ломку одиночного KitToggle.
    const menu = source('src/components/shell/SoundMenu.vue');
    expect(menu).toContain("ref<'quick' | 'levels'>('quick')");
    expect(menu).toContain('width: 300px;');
    expect(menu).toContain("switchMode('levels')");
    expect(menu).toContain("switchMode('quick')");
    expect(menu).toContain('<SoundLevels');
    expect(menu).toContain('full');

    const levels = source('src/components/sound/SoundLevels.vue');
    expect(levels).toContain('ru.kit.back');
    expect(levels).toContain('ru.sound.levels');
    expect(levels).toContain('type="range"');

    const btn = source('src/components/shell/SoundButton.vue');
    expect(btn).toContain('<SoundMenu v-if="open && !show" />');
    expect(btn).toContain('usePopover(root, button)');

    const toggle = source('src/components/kit/KitToggle.vue');
    expect(toggle).toContain('full?: boolean');
    const toggleCss = source('src/styles/kit/toggle.css');
    expect(toggleCss).toContain('.toggle.full');
    expect(toggleCss).toContain('justify-content: space-between;');
  });
});
