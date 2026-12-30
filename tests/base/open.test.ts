/** К5 (067 Т6): открытие игр на интерес, лимит дня, раздел `base` (ТЗ-7.10, 7.12, 10.1). */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { createServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createSSRApp, h, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import accepted from '../fixtures/accepted/base.s27.json';
import cfg from '../../src/content/base.json';
import { stageScale } from '../../src/components/shell/stageScale';
import { finishFun } from '../../src/engine/base/finish';
import { baseView, FUN_IDS, type BaseCtx } from '../../src/engine/base/open';
import { baseDef, type Base } from '../../src/engine/base/section';
import { baseCtxOf, baseScreen, funName, gameGate, recordSignText, startWhenText } from '../../src/app/base/run';
import { baseNavDirOf, baseTargetKey, defaultBaseTarget, initialBaseTarget, isBaseNavBlocked, moveBaseTarget, parseBaseTargetKey, rememberBaseTarget, resetBaseTarget } from '../../src/app/base/nav';
import { homeInputOf } from '../../src/app/home/input';
import { houseState, type HomeInput } from '../../src/engine/home';
import { emptyCup, recordTour } from '../../src/engine/cup';
import { emptyDay } from '../../src/engine/day/section';
import { memoFound } from '../../src/app/base/memo';
import type { MemoState } from '../../src/engine/base/games/memo';
import { ru } from '../../src/i18n/ru';

const learn = { games: {}, recent: [] };
const ctx = (p: Partial<BaseCtx> = {}): BaseCtx => ({ day: '2026-11-19', cur: 1, open: true, matchesToday: 1, cupPlayed: false, ...p });
const empty = (): Base => baseDef.empty();
const openIds = (b: Base, c: BaseCtx): string[] => baseView(b, learn, c).fun.filter((f) => f.open).map((f) => f.id);

describe('К5 · открытие игр (ТЗ-7.12)', () => {
  it('Ловит: id игр навсегда — пять, из контента', () => {
    expect(FUN_IDS).toEqual(['keepy', 'mini', 'free', 'memo', 'keeper']);
  });

  it('Р287 знак рекорда: у всех пяти игр есть своя единица, окончание меняется по числу', () => {
    expect(recordSignText('mini', 2)).toBe('РЕКОРД · 2 ПОБЕДЫ ПОДРЯД');
    expect(recordSignText('free', 2)).toBe('РЕКОРД · 2 ГОЛА');
    expect(recordSignText('keepy', 14)).toBe('РЕКОРД · 14 УДАРОВ');
    expect(recordSignText('memo', 18)).toBe('РЕКОРД · 18 ХОДОВ');
    expect(recordSignText('keeper', 15)).toBe('РЕКОРД · 15 МЯЧЕЙ');
    expect(recordSignText('keepy', 1)).toBe('РЕКОРД · 1 УДАР');
    expect(recordSignText('keeper', 2)).toBe('РЕКОРД · 2 МЯЧА');
  });

  it('Р287 знак рекорда в итоге Мини и Мемори: кегль ≥ 12 px на 1024 и 1920, круг масштабируется без уменьшения', () => {
    // Ловит: широкий viewBox при прежней внешней ширине незаметно уменьшает и текст, и круг.
    const source = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    const sign = source('src/screens/fun/RecordSign.vue');
    const viewWidth = Number(sign.match(/viewBox="[^"]*?\s(\d+)\s\d+"/)?.[1]);
    const fontSize = Number(sign.match(/<text[^>]*font-size="(\d+)"/)?.[1]);
    expect(sign).toContain('<circle');
    expect(viewWidth).toBeGreaterThan(0);
    expect(fontSize).toBeGreaterThan(0);
    for (const screen of ['src/screens/mini/Mini.vue', 'src/screens/memo/Memo.vue']) {
      const outerWidth = Number(source(screen).match(/\.sg \{ width: (\d+)px;/)?.[1]);
      const localScale = outerWidth / viewWidth;
      // Половина viewBox — одновременно порог читаемости и рост круга относительно сжатого варианта.
      expect(localScale, screen).toBeGreaterThanOrEqual(0.5);
      for (const viewport of [{ w: 1024, h: 640 }, { w: 1920, h: 1080 }]) {
        expect(fontSize * localScale * stageScale(viewport.w, viewport.h).scale, `${screen}: ${viewport.w}×${viewport.h}`).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it('Р287 длинная лента Мини: весь текст «2 ПОБЕДЫ ПОДРЯД» помещается с полями, лента не шире viewBox', () => {
    const sign = readFileSync(new URL('../../src/screens/fun/RecordSign.vue', import.meta.url), 'utf8');
    const viewWidth = Number(sign.match(/viewBox="[^"]*?\s(\d+)\s\d+"/)?.[1]);
    const fontSize = Number(sign.match(/<text[^>]*font-size="(\d+)"/)?.[1]);
    const ribbonWidth = Number(sign.match(/<rect[^>]*width="(\d+)"/)?.[1]);
    // Верхняя оценка ширины Noto Sans Bold: 0,72 кегля на знак у самой длинной подписи.
    const textWidth = recordSignText('mini', 2).length * fontSize * 0.72;
    expect(ribbonWidth - 16).toBeGreaterThanOrEqual(textWidth);
    expect(ribbonWidth).toBeLessThanOrEqual(viewWidth);
  });

  it('Ловит: веха — урок пройден: Мемори после 14, Вратарь после 21, Штрафной — только с матчем Кубка', () => {
    expect(openIds(empty(), ctx({ cur: 1 }))).toEqual(['keepy']);
    expect(openIds(empty(), ctx({ cur: 4 }))).toEqual(['keepy', 'mini']);
    expect(openIds(empty(), ctx({ cur: 15 }))).toEqual(['keepy', 'mini', 'memo']);
    expect(openIds(empty(), ctx({ cur: 15, cupPlayed: true }))).toEqual(['keepy', 'mini', 'free', 'memo']);
    expect(openIds(empty(), ctx({ cur: 22, cupPlayed: true }))).toEqual(FUN_IDS);
  });

  it('Ловит: без стенда Штрафной закрыт до Кубка и открыт после реально сыгранного матча; прямой адрес использует факт карточки Базы', () => {
    const order = Array.from({ length: 10 }, (_, n) => `lesson-${n + 1}`);
    const sections = {
      course: { current: order[9]!, lessons: Object.fromEntries(order.slice(0, 9).map((id) => [id, { stars: 1 as const, best: 0, tries: 1, done: '2026-11-19' }])), archive: {}, leaguesDone: {} },
      day: { ...emptyDay(), played: 10, days: 3, today: '2026-11-19', todayN: 1, last: 0 },
      wallet: { coins: 0, rest: 0, paid: [] },
      stadium: { fans: 0, goals: 0 },
    };
    const facts = { order, friendly: new Set<string>() };
    const at = (cup: ReturnType<typeof emptyCup>) => {
      const input = homeInputOf({ ...sections, cup }, facts, {}, '2026-11-19');
      const view = baseView(empty(), learn, baseCtxOf(input, '2026-11-19'));
      const learnCtx = { now: 0, day: '2026-11-19', lesson: input.cur, tour: 0, speeds: [], learned: [] };
      return { card: view.fun.find((f) => f.id === 'free')?.open, gate: gameGate('free', view, learnCtx) };
    };
    // Один только номер урока 10 игру не открывает; поражение первого матча Кубка тоже записывает `cup.first`.
    expect(at(emptyCup())).toEqual({ card: false, gate: { kind: 'base' } });
    expect(at(recordTour(emptyCup(), 1, 0, 1))).toEqual({ card: true, gate: { kind: 'fun', id: 'free' } });
  });

  it('Ловит: граница вехи строгая — cur 3: Мини закрыт, 14: Мемори закрыт, 21: Вратарь закрыт (мутант > → >=)', () => {
    expect(openIds(empty(), ctx({ cur: 3 }))).not.toContain('mini');
    expect(openIds(empty(), ctx({ cur: 14, cupPlayed: true }))).not.toContain('memo');
    expect(openIds(empty(), ctx({ cur: 21, cupPlayed: true }))).not.toContain('keeper');
    expect(openIds(empty(), ctx({ cur: 21, cupPlayed: true }))).toContain('memo');
  });

  it('К1 Ловит: База закрыта по замку — все игры закрыты; при открытой Базе утром без матча дня (mt=0) игры на интерес открыты без afterMatch', () => {
    expect(openIds(empty(), ctx({ open: false }))).toEqual([]);
    const v = baseView(empty(), learn, ctx({ cur: 22, cupPlayed: true, matchesToday: 0 }));
    expect(v.fun.every((f) => f.open && f.wait === null)).toBe(true);
    expect(baseView(empty(), learn, ctx({ cur: 1, matchesToday: 0 })).fun[1]?.wait).toBe('later');
  });

  it('Ловит: «новая» — веха есть, игру ещё не видели; рекорд виден', () => {
    const b: Base = { ...empty(), seen: ['keepy'], records: { keepy: { n: 7, day: '2026-11-18' } } };
    const v = baseView(b, learn, ctx({ cur: 4 }));
    expect(v.fun.map((f) => f.newMark)).toEqual([false, true, false, false, false]);
    expect(v.fun[0]?.record?.n).toBe(7);
    expect(v.fun[1]?.record).toBeNull();
  });
});

describe('К4 · без суточного лимита после 1-го матча дня (074 Момент 21)', () => {
  let n = 0;
  const play = (b: Base, id: string, day = '2026-11-19'): Base => finishFun({ base: b }, { id, score: 5, run: `r${n++}` }, { day }).save.base;

  it('К4 Ловит: после 1-го матча дня 3-я и следующие игры на интерес открыты и записывают рекорд за 0 монет', () => {
    let b = empty();
    b = play(b, 'keepy');
    b = play(b, 'keepy');
    const v = baseView(b, learn, ctx({ cur: 4 }));
    expect(v.fun.filter((f) => f.open).map((f) => f.id)).toEqual(['keepy', 'mini']);
    expect(v.fun.every((f) => f.wait === null || f.wait === 'later')).toBe(true);
    const third = finishFun({ base: b }, { id: 'keepy', score: 99, run: 'r99' }, { day: '2026-11-19' });
    expect(third.view).toEqual({ score: 99, record: 'beaten', coins: 0 });
    expect(third.save.base.records.keepy?.n).toBe(99);
    expect(third.save.base.today).toBe(2);
    expect(baseDef.check(third.save.base)).toEqual([]);
    expect(play(b, 'keepy', '2026-11-20').today).toBe(1);
  });
});

describe('К5 · контент base.json (ТЗ-7.12)', () => {
  it('Ловит: kind ∈ {base, lesson, cup}, better ∈ {high, low}, id без повторов (К5)', () => {
    for (const g of cfg.games) {
      expect(['base', 'lesson', 'cup']).toContain(g.open.kind);
      expect(['high', 'low']).toContain(g.better);
    }
    expect(new Set(cfg.games.map((g) => g.id)).size).toBe(cfg.games.length);
  });
});

describe('К5 · раздел base принимает только id из контента', () => {
  it('Ловит: чужой id игры в рекордах и «видел» — ошибка', () => {
    expect(baseDef.check({ day: null, today: 0, records: { keepy: { n: 3, day: '2026-11-19' } }, lastN: {}, played: [], last: null, seen: ['memo'] })).toEqual([]);
    expect(baseDef.check({ day: null, today: 0, records: { nope: { n: 3, day: '2026-11-19' } }, lastN: {}, played: [], last: null, seen: [] })).toEqual(['records']);
    expect(baseDef.check({ day: null, today: 0, records: {}, lastN: {}, played: [], last: null, seen: ['nope'] })).toEqual(['seen']);
  });
  const ok = (): Record<string, unknown> => ({ ...empty() });
  it('Ловит: границы полей — played с чужим id, last с run не строкой или пустым, дата 30 февраля в рекорде и в lastN, чужой id и нецелое в lastN (К5)', () => {
    expect(baseDef.check({ ...ok(), played: ['nope'] })).toEqual(['played']);
    expect(baseDef.check({ ...ok(), last: { run: 5, id: 'keepy' } })).toEqual(['last']);
    expect(baseDef.check({ ...ok(), last: { run: '', id: 'keepy' } })).toEqual(['last']);
    expect(baseDef.check({ ...ok(), last: { run: 'a', id: 'nope' } })).toEqual(['last']);
    expect(baseDef.check({ ...ok(), records: { keepy: { n: 1, day: '2026-02-30' } } })).toEqual(['records']);
    expect(baseDef.check({ ...ok(), lastN: { nope: { n: 1 } } })).toEqual(['lastN']);
    expect(baseDef.check({ ...ok(), lastN: { free: { n: 1, t: 47.3 } } })).toEqual(['lastN']);
    expect(baseDef.check({ ...ok(), lastN: { free: { n: -1 } } })).toEqual(['lastN']);
    expect(baseDef.check({ ...ok(), lastN: { free: { n: 2, t: 47 } } })).toEqual([]);
  });
});

describe('К5 · вид игры: сыграна сегодня, последний счёт', () => {
  it('Ловит: сыграна вчера — сегодня не «сыграна»; сыграна сегодня — «сыграна» (К5)', () => {
    const b = finishFun({ base: empty() }, { id: 'keepy', score: 4, run: 'p1' }, { day: '2026-11-18' }).save.base;
    expect(baseView(b, learn, ctx({ cur: 4 })).fun[0]?.played).toBe(false);
    expect(baseView(b, learn, ctx({ cur: 4, day: '2026-11-18' })).fun[0]?.played).toBe(true);
  });

  it('Ловит: «в прошлый раз» хранится по каждой игре, не одна на все; «последняя — рекорд» считается (Э4.08)', () => {
    let b = finishFun({ base: empty() }, { id: 'keepy', score: 9, run: 'q1' }, { day: '2026-11-19' }).save.base;
    b = finishFun({ base: b }, { id: 'mini', score: 3, run: 'q2' }, { day: '2026-11-19' }).save.base;
    const v = baseView(b, learn, ctx({ cur: 4 })).fun;
    expect(v[0]?.last).toEqual({ n: 9 });
    expect(v[0]?.lastRecord).toBe(true);
    expect(v[4]?.last).toBeNull();
    b = finishFun({ base: { ...b, today: 0 } }, { id: 'keepy', score: 5, run: 'q3' }, { day: '2026-11-19' }).save.base;
    const w = baseView(b, learn, ctx({ cur: 4 })).fun;
    expect(w[0]?.last).toEqual({ n: 5 });
    expect(w[0]?.record?.n).toBe(9);
    expect(w[0]?.lastRecord).toBe(false);
    expect(w[1]?.last).toEqual({ n: 3 });
  });
});

describe('К22 · имя закрытой игры', () => {
  it('К22 закрытая игра — название без клавиш («Вратарь»), открытая — полное; у игр без клавиш в названии разницы нет', () => {
    expect(funName('keeper', true)).toBe('Вратарь');
    expect(funName('keeper', false)).toBe('Вратарь «фыва олдж»');
    expect(funName('free', true)).toBe(funName('free', false));
  });
});

describe('К33 · порядок форм в итоге Мемори (067 Т22, Р228)', () => {
  it('К33 форма, которой нет в наборе сохранения, встаёт по порядку альбома (после набора), клуб — последним', () => {
    const card = (key: string, kit: string) => ({ key, kit, face: 'done' as const });
    const kits = ['sand', 'strawberry', 'club', 'scarlet', 'tangerine'];
    const s = { cards: kits.flatMap((k, i) => [card(`a${i}`, k), card(`b${i}`, k)]), up: [], shownAt: 0, moves: 5, done: true } as unknown as MemoState;
    expect(memoFound(s, ['club', 'scarlet', 'tangerine'])).toEqual(['scarlet', 'tangerine', 'strawberry', 'sand', 'club']);
  });
});

describe('К5 Т26 · повторные старты пяти игр', () => {
  it('К5 Т26 · Ловит: цели повторных стартов дословно совпадают с принятыми кадрами', () => {
    expect(ru.base.keepy.goal).toBe('Держи мяч в воздухе и набери больше ударов подряд.');
    expect(ru.base.mini.goal).toBe('Победи в матче {time} — серия побед вырастет.');
    expect(ru.base.free.goal).toBe('Набери 5 слов и забей как можно больше голов.');
    expect(ru.base.memo.goal).toBe('Найди все пары за меньшее число ходов.');
    expect(ru.base.keeper.goal).toBe('Отбей как можно больше мячей из 20.');
  });
});

describe('К5 Т26 · даты повторных стартов base.s27', () => {
  it.each([
    { id: 'keepy', when: 'в четверг' },
    { id: 'mini', when: '12 дн. назад' },
    { id: 'free', when: 'во вторник' },
    { id: 'memo', when: '7 дн. назад' },
    { id: 'keeper', when: 'в пятницу' },
  ] as const)('К5 Т26 · Ловит: $id — относительная дата рекорда без префикса «рекорд»', ({ id, when }) => {
    expect(startWhenText(accepted.sections.base.records[id].day, accepted.clock.day)).toBe(when);
  });
});

describe('К5 Т26 · реальный рендер общего старта', () => {
  let server: Awaited<ReturnType<typeof createServer>>;
  let start: Component;

  beforeAll(async () => {
    server = await createServer({
      root: fileURLToPath(new URL('../..', import.meta.url)), configFile: false, plugins: [vue()], define: { __NEXT_TOOLS__: true },
      appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null },
    });
    start = (await server.ssrLoadModule('/src/screens/fun/FunStart.vue')).default as Component;
  });
  afterAll(async () => void (await server.close()));

  const render = (best: { n: number; day: string } | null): Promise<string> => renderToString(createSSRApp({
    render: () => h(start, {
      title: ru.base.fun.keepy.name,
      goal: 'Держи мяч в воздухе и набери больше ударов подряд.',
      best,
      text: best === null ? ru.base.recordNone : '35 ударов подряд',
      today: '2026-11-19',
      quiet: true,
    }, { default: () => h('p', { class: 'full-rules' }, ru.base.keepy.lead) }),
  }));

  it('К5 Т26 · Ловит: без рекорда остаются полные правила, без ссылки и сокращённой цели', async () => {
    const html = await render(null);
    expect(html).toContain(ru.base.keepy.lead);
    expect(html).toContain(ru.base.recordNone);
    expect(html).not.toContain('Как играть');
    expect(html).not.toContain('Держи мяч в воздухе и набери больше ударов подряд.');
  });

  it('К5 Т26 · Ловит: с рекордом видны цель, крупный блок числа и даты, кнопка правил; полные правила свёрнуты', async () => {
    const html = await render({ n: 35, day: '2026-11-16' });
    expect(html).toContain('Держи мяч в воздухе и набери больше ударов подряд.');
    expect(html).toContain('35 ударов подряд');
    expect(html).toContain('в понедельник');
    expect(html).not.toContain('Сегодня: игра');
    expect(html).toContain('Как играть');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('class="rec best"');
    expect(html).not.toContain(ru.base.keepy.lead);
  });
});

describe('К4 074 Т4 · Момент 18 и 21: кнопки, 3D-иконки 8 учебных игр и Вратарь на Базе', () => {
  const src = (rel: string): string => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');

  it('К4 Момент 18: ровно одна primary-кнопка, 8 3D-миниатюр 38×38 и силуэт Вратаря baseKeeperDive', () => {
    const funCards = src('src/screens/base/FunCards.vue');
    expect(funCards).toContain("keeper: 'baseKeeperDive'");
    expect(funCards).toContain(':quiet="primary !== f.id"');
    expect(funCards).not.toContain('wait.tomorrow');
    const learnList = src('src/screens/base/LearnList.vue');
    for (const key of ['learnIconPassArrows', 'learnIconPassMouse', 'learnIconTabDefenders', 'learnIconKeyboardBuild', 'learnIconSquadPick', 'learnIconScoreboard', 'learnIconMatchSheet', 'learnIconPairs']) {
      expect(learnList, key).toContain(key);
    }
    expect(learnList).toContain('width: 38px; height: 38px;');
    expect(learnList).toContain('opacity: 0.42');
    const panel = src('src/components/coach/MinutePanel.vue');
    expect(panel).toContain(':quiet="!primary"');
    expect(panel).toContain('height: 56px;');
    expect(panel).toContain('display: inline-grid; place-items: center;');
  });
});

describe('К1 076-Р1 · База утром без матча дня и метка «новое»', () => {
  const homeIn = (o: Partial<HomeInput> = {}): HomeInput => ({
    cur: 6, day: 3, matchesToday: 0, played: 5, stars: {}, best: 0, coins: 0, fans: 0, bought: [],
    friendly: false, round: null, end: false, region: false, pause5: false, extras: {}, ...o,
  });

  it('К1 Ловит: утром 3-го дня (mt=0, played<8) База и Школа открыты без «после матча», у Базы горит «новое»; при played>=8 метки нет', () => {
    expect(houseState('base', homeIn({ day: 3, matchesToday: 0, played: 5 }))).toEqual({ lock: null, sub: null, mark: 'new' });
    expect(houseState('base', homeIn({ day: 3, matchesToday: 1, played: 5 }))).toEqual({ lock: null, sub: null, mark: 'new' });
    expect(houseState('base', homeIn({ day: 3, matchesToday: 0, played: 8 }))).toEqual({ lock: null, sub: null, mark: '' });
    expect(houseState('base', homeIn({ day: 4, matchesToday: 0, played: 5 }))).toEqual({ lock: null, sub: null, mark: '' });
    expect(houseState('base', homeIn({ day: 2, matchesToday: 0, played: 5 })).lock).toEqual({ key: 'matches', n: 3, alt: 'next' });
    expect(houseState('base', homeIn({ day: 2, matchesToday: 0, played: 8 })).lock).toBeNull();
    expect(houseState('school', homeIn({ day: 3, matchesToday: 0, played: 5 }))).toEqual({ lock: null, sub: { key: 'emblem', n: 0 }, mark: '' });
    expect(readFileSync(new URL('../../src/screens/base/FunCards.vue', import.meta.url), 'utf8')).not.toContain('afterMatch');
  });
});

describe('К1 077-Р1 · 2D-навигация на #/base, память последней игры и светлая рамка фокуса', () => {
  const fullView = () => baseScreen(
    undefined,
    ctx({ cur: 25, cupPlayed: true }),
    { now: 0, day: '2026-11-19', lesson: 25, tour: 18, speeds: [], learned: ['ф', 'ы', 'в', 'а', 'о', 'л', 'д', 'ж', 'п', 'р'] },
  );
  const earlyView = () => baseScreen(
    undefined,
    ctx({ cur: 4, cupPlayed: false }),
    { now: 0, day: '2026-11-19', lesson: 4, tour: 0, speeds: [], learned: [] },
  );

  it('К1 (077-Р1) Ловит: 2D-переходы ← → ↑ ↓ между верхним рядом 5 игр, сеткой 2×4 учебных и Минутой тренера с пропуском закрытых', () => {
    const full = fullView();
    expect(baseNavDirOf('ArrowLeft')).toBe('left');
    expect(baseNavDirOf('ArrowRight')).toBe('right');
    expect(baseNavDirOf('ArrowUp')).toBe('up');
    expect(baseNavDirOf('ArrowDown')).toBe('down');
    expect(baseNavDirOf('Enter')).toBeNull();

    // Верхний ряд → влево/вправо → вниз в левую/правую колонку учебных и Минуту тренера
    expect(moveBaseTarget(full, { kind: 'fun', id: 'keepy' }, 'right')).toEqual({ kind: 'fun', id: 'mini' });
    expect(moveBaseTarget(full, { kind: 'fun', id: 'mini' }, 'left')).toEqual({ kind: 'fun', id: 'keepy' });
    expect(moveBaseTarget(full, { kind: 'fun', id: 'keepy' }, 'down')).toEqual({ kind: 'learn', id: 'arrows' });
    expect(moveBaseTarget(full, { kind: 'fun', id: 'free' }, 'down')).toEqual({ kind: 'learn', id: 'mouse' });
    expect(moveBaseTarget(full, { kind: 'fun', id: 'keeper' }, 'down')).toEqual({ kind: 'minute' });

    // Сетка 2×4 учебных игр: вниз, вправо/влево, в Минуту и вверх в верхний ряд
    expect(moveBaseTarget(full, { kind: 'learn', id: 'arrows' }, 'down')).toEqual({ kind: 'learn', id: 'tab' });
    expect(moveBaseTarget(full, { kind: 'learn', id: 'arrows' }, 'right')).toEqual({ kind: 'learn', id: 'mouse' });
    expect(moveBaseTarget(full, { kind: 'learn', id: 'mouse' }, 'left')).toEqual({ kind: 'learn', id: 'arrows' });
    expect(moveBaseTarget(full, { kind: 'learn', id: 'mouse' }, 'right')).toEqual({ kind: 'minute' });
    expect(moveBaseTarget(full, { kind: 'learn', id: 'arrows' }, 'up')).toEqual({ kind: 'fun', id: 'keepy' });
    expect(moveBaseTarget(full, { kind: 'learn', id: 'mouse' }, 'up')).toEqual({ kind: 'fun', id: 'free' });

    // Из Минуты тренера: влево → правая колонка учебных, вверх → правый край верхнего ряда
    expect(moveBaseTarget(full, { kind: 'minute' }, 'left')).toEqual({ kind: 'learn', id: 'mouse' });
    expect(moveBaseTarget(full, { kind: 'minute' }, 'up')).toEqual({ kind: 'fun', id: 'keeper' });

    // Пропуск закрытых на раннем уроке (открыты keepy, mini и только первые учебные + Минута)
    const early = earlyView();
    expect(moveBaseTarget(early, { kind: 'fun', id: 'mini' }, 'right')).toEqual({ kind: 'fun', id: 'mini' });
    expect(moveBaseTarget(early, { kind: 'minute' }, 'up')).toEqual({ kind: 'fun', id: 'mini' });
    // Ключи DOM-маркировки туда-обратно
    expect(parseBaseTargetKey(baseTargetKey({ kind: 'fun', id: 'memo' }))).toEqual({ kind: 'fun', id: 'memo' });
    expect(parseBaseTargetKey(baseTargetKey({ kind: 'learn', id: 'pairs' }))).toEqual({ kind: 'learn', id: 'pairs' });
    expect(parseBaseTargetKey(baseTargetKey({ kind: 'minute' }))).toEqual({ kind: 'minute' });
    expect(parseBaseTargetKey('bad:id')).toBeNull();
  });

  it('К1 (077-Р1) Ловит: память последней игры в модульном ref без sessionStorage, откат на firstOpen при закрытой цели и отключение на стенде', () => {
    const full = fullView();
    const early = earlyView();
    resetBaseTarget();
    expect(initialBaseTarget(full, true, false)).toEqual(defaultBaseTarget(full, true));

    rememberBaseTarget({ kind: 'learn', id: 'pairs' });
    expect(initialBaseTarget(full, true, false)).toEqual({ kind: 'learn', id: 'pairs' });
    // На стенде кадров память игнорируется (Э4.01–07 не зависят от порядка съёмки)
    expect(initialBaseTarget(full, true, true)).toEqual(defaultBaseTarget(full, true));
    // Если сохранённая цель закрыта в другом профиле — откат на firstOpen
    expect(initialBaseTarget(early, true, false)).toEqual(defaultBaseTarget(early, true));
    // Если Минута тренера отключена — откат на firstOpen
    rememberBaseTarget({ kind: 'minute' });
    expect(initialBaseTarget(full, false, false)).toEqual(defaultBaseTarget(full, false));
    resetBaseTarget();
  });

  it('К1 (077-Р1) Ловит: BaseScreen/FunCards/LearnList/MinutePanel подключают focusin, inject(..., null), светлую рамку фокуса без ТАБУ и подсказку', () => {
    const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
    const baseSrc = read('src/screens/base/BaseScreen.vue');
    const funSrc = read('src/screens/base/FunCards.vue');
    const learnSrc = read('src/screens/base/LearnList.vue');
    const minuteSrc = read('src/components/coach/MinutePanel.vue');
    const navSrc = read('src/app/base/nav.ts');

    expect(navSrc).not.toContain('sessionStorage');
    expect(baseSrc).toContain("inject<(() => { board?: boolean; cup?: boolean }) | null>('kk-base-stand', null)");
    expect(baseSrc).toContain('@focusin=');
    expect(baseSrc).toContain('t.navHint');
    expect(ru.base.navHint).toBe('← → ↑ ↓ · Tab — выбрать');
    expect(funSrc).toContain('data-base-nav');
    expect(learnSrc).toContain('data-base-nav');
    expect(minuteSrc).toContain('data-base-nav="minute"');
    // Светлая бело-мятная рамка фокуса (.selected), никакого жёлтого/золотого вокруг синих карточек (ТАБУ!)
    for (const [name, src] of [['FunCards', funSrc], ['LearnList', learnSrc], ['MinutePanel', minuteSrc]] as const) {
      const sel = src.match(/\.selected\s*\{[^}]*\}/)?.[0] ?? '';
      expect(sel, name).toContain('#6ce39a');
      expect(sel, name).not.toMatch(/#ff[a-e0-9]|#f[24]c|gold|yellow/i);
    }
  });

  it('К1 (077-Р1) Ловит: гард onKey Базы игнорирует стрелки и Enter в полях ввода, поповерах и открытых модалках', () => {
    class FakeElement {
      constructor(private readonly match: string | null = null) {}
      closest(selector: string): object | null {
        return this.match !== null && selector.includes(this.match) ? {} : null;
      }
    }
    class FakeInput extends FakeElement {}
    class FakeTextArea extends FakeElement {}
    class FakeSelect extends FakeElement {}
    vi.stubGlobal('Element', FakeElement);
    vi.stubGlobal('HTMLInputElement', FakeInput);
    vi.stubGlobal('HTMLTextAreaElement', FakeTextArea);
    vi.stubGlobal('HTMLSelectElement', FakeSelect);
    const noModal = { querySelector: () => null };
    const withModal = { querySelector: (sel: string) => (sel === '[aria-modal="true"]' ? {} : null) };
    try {
      const plain = new FakeElement(null) as unknown as EventTarget;
      expect(isBaseNavBlocked(plain, noModal)).toBe(false);
      // При отсутствии document (SSR/node) гард не блокирует клавиши из-за undefined !== null.
      expect(isBaseNavBlocked(plain, undefined)).toBe(false);
      expect(isBaseNavBlocked(null, noModal)).toBe(false);
      expect(isBaseNavBlocked(new FakeInput() as unknown as EventTarget, noModal)).toBe(true);
      expect(isBaseNavBlocked(new FakeTextArea() as unknown as EventTarget, noModal)).toBe(true);
      expect(isBaseNavBlocked(new FakeSelect() as unknown as EventTarget, noModal)).toBe(true);
      for (const sel of ['[aria-modal="true"]', '.sound-menu', '.kb-who-panel']) {
        expect(isBaseNavBlocked(new FakeElement(sel) as unknown as EventTarget, noModal), sel).toBe(true);
      }
      expect(isBaseNavBlocked(plain, withModal)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
    const baseSrc = readFileSync(new URL('../../src/screens/base/BaseScreen.vue', import.meta.url), 'utf8');
    const boardIdx = baseSrc.indexOf('if (board.value) return;');
    const guardIdx = baseSrc.indexOf('if (isBaseNavBlocked(e.target)) return;');
    const dirIdx = baseSrc.indexOf('const dir = baseNavDirOf(e.key);');
    expect(boardIdx).toBeGreaterThan(-1);
    expect(guardIdx).toBeGreaterThan(boardIdx);
    expect(dirIdx).toBeGreaterThan(guardIdx);
  });
});
