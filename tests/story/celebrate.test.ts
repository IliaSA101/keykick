/**
 * Праздник после матча (071 Т7, 068-Р15): факты из разницы сохранения до и после, звено `celebrate` цепочки итога, Дом с одним
 * праздником (М4 и метка «новое», без окон), на входе — не больше двух.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { createServer } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createSSRApp, h, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { ENTER_DELAY } from '../../src/components/panel/focusCycle';
import { createNewsNavGuard, newsNavKey } from '../../src/components/story/news';
import { paperFacts, type PaperIn } from '../../src/app/story/paperFacts';
import { paperView, type PaperView } from '../../src/app/story/paperView';
import { emptyCup, recordTour } from '../../src/engine/cup';
import { emptyStory } from '../../src/engine/story/section';
import { ru } from '../../src/i18n/ru';
import { courseLessons } from '../course/yard';
import { afterResult } from '../../src/engine/day/chain';
import { albumDef } from '../../src/engine/album/section';
import { ruCourseDef } from '../../src/engine/course/section';
import { dayDef } from '../../src/engine/day/section';
import { formDef } from '../../src/engine/form/section';
import { houseState, stadiumDef, type HomeInput } from '../../src/engine/home';
import { coachDef } from '../../src/engine/coach/section';
import type { MatchSave } from '../../src/engine/match';
import { walletDef } from '../../src/engine/rewards/section';
import { schoolDef } from '../../src/engine/school/section';
import { celebrateFacts, ENTRY_LIMIT, type CelebrateSnap } from '../../src/engine/story';
import { celebrateOf, clearFestival, festivalFresh, festivalNow, festivalOnEntry, festivalPending, freshHouses, setFestival, stageFestival } from '../../src/app/home/celebrate';
import { providedExtras } from '../../src/app/home/provide';
import { chainNext, READY_STEPS } from '../../src/app/result/chain';

const snap = (over: Partial<CelebrateSnap> = {}): CelebrateSnap => ({ built: 1, golds: 0, milestones: 0, prizes: 0, ranks: 0, ...over });
const ORDER = courseLessons.map((l) => l.id);
const pack = { order: ORDER, friendly: new Set<string>() };
const save = (cur: number): MatchSave => ({
  course: { ...ruCourseDef.empty(), current: ORDER[cur - 1]! }, wallet: walletDef.empty(), day: dayDef.empty(), school: schoolDef.empty(),
  form: formDef.empty(), coach: coachDef.empty(), stadium: stadiumDef.empty(), album: albumDef.empty(),
});
const chain = { album: { packs: 0, shown: 0 }, day: { todayN: 2 } };

afterEach(() => clearFestival());

describe('К1 071 Т7: факты праздника из разницы до и после', () => {
  it('К1: каждая разница даёт свой праздник, равные слепки — никакого (тот же матч дважды не празднуется)', () => {
    // Ловит: праздник от одного состояния, а не от разницы — после F5 и повторного свистка ступень «растёт» снова.
    expect(celebrateFacts(snap(), snap({ built: 2 }))).toMatchObject({ stage: true, gold: false, stadium: false });
    expect(celebrateFacts(snap(), snap({ golds: 1 }))).toMatchObject({ gold: true, stadium: true, stage: false });
    expect(celebrateFacts(snap({ golds: 1 }), snap({ golds: 2 }))).toMatchObject({ gold: true, stadium: false });
    expect(celebrateFacts(snap(), snap({ milestones: 1 }))).toMatchObject({ milestone: true });
    expect(celebrateFacts(snap(), snap({ prizes: 1 }))).toMatchObject({ kit: true });
    expect(celebrateFacts(snap(), snap({ ranks: 1 }))).toMatchObject({ rank: true });
    const same = snap({ built: 3, golds: 2, prizes: 1, ranks: 4, milestones: 2 });
    expect(Object.values(celebrateFacts(same, same)).some(Boolean)).toBe(false);
  });

  it('К1: слепок из сохранения — урок за порогом ступени строит её, тот же урок — нет', () => {
    // Ловит: слепок не видит ступень (номер урока не доходит до `builtOf`) — М4 не играет после матча.
    const f = celebrateOf(pack, '2026-11-20');
    expect(f(save(5), save(6)).stage).toBe(true); // ступень «marking» строится после урока 5
    expect(f(save(6), save(6)).stage).toBe(false);
    expect(f(save(3), save(4)).stage).toBe(false); // внутри ступени ничего не растёт
  });
});

describe('К2 071 Т7: праздник доходит до Дома', () => {
  it('К2: матч, построивший ступень, даёт звено `celebrate` в `afterResult` и в цепочке итога', () => {
    // Ловит: праздник не доходит до Дома — звено есть в движке, но цепочка его пропускает или факты никто не задаёт.
    expect(chainNext(chain, false, null, 0)).toBeNull(); // без праздника звеньев нет
    setFestival(celebrateOf(pack, '2026-11-20')(save(5), save(6)));
    expect(festivalPending()).toBe(true);
    expect(afterResult(chain, { schoolOpen: false, celebrate: festivalPending() }, 0)).toEqual(['celebrate']);
    expect(READY_STEPS).toContain('celebrate');
    expect(chainNext(chain, false, null, 0)).toEqual({ step: 'celebrate', path: '/home' });
    expect(chainNext(chain, false, 'celebrate', 0)).toBeNull();
  });

  it('К2: праздник идёт после пака и перед «Туром»; без праздника «Тур ждёт» как прежде', () => {
    // Ловит: праздник вытесняет пак или тур из цепочки.
    const s = { album: { packs: 2, shown: 1 }, day: { todayN: 1 } };
    expect(chainNext(s, true, null, 0)?.step).toBe('pack');
    expect(chainNext(s, true, 'pack', 0)?.step).toBe('tourWaits');
    setFestival({ stage: true });
    expect(chainNext(s, true, 'pack', 0)?.step).toBe('celebrate');
    expect(chainNext(s, true, 'celebrate', 0)?.step).toBe('tourWaits');
  });

  it('К2: ступень среди показанных — Дом играет М4', () => {
    // Ловит: праздник «ступень» не включает рост на Доме.
    expect(stageFestival()).toBe(false);
    setFestival({ stage: true });
    expect(stageFestival()).toBe(true);
  });
});

describe('К3 071 Т7: на входе в Дом — не больше двух', () => {
  const input = (extras: HomeInput['extras']): HomeInput => ({ cur: 10, day: 3, matchesToday: 1, played: 9, stars: {}, best: 0, coins: 0, fans: 0, bought: [], friendly: false, round: null, end: false, region: false, pause5: false, extras });

  it('К3: три праздника — два показаны, третий метка «новое» на здании', () => {
    // Ловит: все три показаны сразу, либо третий пропал без метки.
    setFestival({ gold: true, milestone: true, kit: true });
    const e = festivalNow();
    expect(e.show).toHaveLength(ENTRY_LIMIT);
    expect(e.show).toEqual(['gold', 'milestone']);
    expect(e.news).toEqual(['kit']);
    expect(festivalFresh()).toEqual(['locker']);
    expect(houseState('locker', input(providedExtras())).mark).toBe('new');
    expect(houseState('school', input(providedExtras())).mark).toBe('');
  });

  it('К3: два праздника — меток нет; метка не перекрывает замок и свою метку здания', () => {
    // Ловит: метка «новое» на закрытом здании и затирание метки «свежая газета».
    setFestival({ stage: true, kit: true });
    expect(festivalFresh()).toEqual([]);
    expect(houseState('locker', input(providedExtras())).mark).toBe('');
    const base = { ...input({ fresh: ['school'] }), day: 1, played: 0, matchesToday: 0 };
    expect(houseState('school', base).lock).not.toBeNull();
    expect(houseState('school', base).mark).toBe('');
    expect(freshHouses(['milestone', 'kit', 'rank'])).toEqual(['museum', 'locker']);
  });
});

describe('К4 071 Т7: перезагрузка не повторяет праздник', () => {
  it('К4: после ухода с Дома (и после F5) праздника нет — звена, метки и роста тоже', () => {
    // Ловит: праздник живёт дольше одного Дома — M4 и метка «новое» повторяются при каждом входе.
    setFestival({ stage: true, gold: true, kit: true });
    expect(festivalNow().show).toHaveLength(2);
    clearFestival(); // Дом ушёл с экрана; после F5 память вкладки пуста так же
    expect(festivalPending()).toBe(false);
    expect(stageFestival()).toBe(false);
    expect(festivalFresh()).toEqual([]);
    expect(providedExtras()).toEqual({});
    expect(chainNext(chain, false, null, 0)).toBeNull();
  });

  it('К4: итог без праздника затирает прежний', () => {
    // Ловит: праздник прошлого матча всплывает после следующего, где ничего не выросло.
    setFestival({ stage: true });
    setFestival(undefined);
    expect(festivalPending()).toBe(false);
  });
});

describe('071 Т14: праздник «форма» от призовых', () => {
  it('Ловит: форма, выданная матчем (p-star1), не доходит до праздника kit', () => {
    // Ловит: `celebrateOf` не видит прибавку `album.prize` из `finishMatch`.
    const lessons = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`ru.yard.z${i}`, { stars: i < 9 ? (3 as const) : (2 as const), best: 0, tries: 1, fails: 0 }]));
    const before = { ...save(5), course: { ...ruCourseDef.empty(), current: ORDER[4]!, lessons } };
    const after = { ...before, album: { ...before.album, prize: ['p-star1'] } };
    expect(celebrateOf(pack, '2026-11-18')(before, after).kit).toBe(true);
    expect(celebrateOf(pack, '2026-11-18')(before, before).kit).toBeFalsy();
  });

  it('Ловит: выдача при входе без праздника kit', () => {
    // Ловит: вход Дома не зовёт праздник на выданное при открытии игрока; затирает праздник итога; зовёт на пустую выдачу.
    festivalOnEntry([]);
    expect(festivalPending()).toBe(false);
    festivalOnEntry(['p-star1']);
    expect(festivalNow().show).toEqual(['kit']);
    setFestival({ stage: true });
    festivalOnEntry(['p-star2']);
    expect(stageFestival()).toBe(true);
  });
});

describe('К2 (076 Т2): 3D-разворот газеты М16, 0,4 с в Музее/Стенгазете, Enter во время разворота и yard-4.mp4', () => {
  const sampleView: PaperView = {
    n: 1,
    pic: 'day1',
    caption: 'Первый день во дворе',
    head: 'Во дворе появился новый клуб!',
    club: 'Сокол',
    city: 'Тверь',
    day: 1,
    notes: [['Первый матч', 'Команда вышла на поле'], ['Тренер рядом', 'Тренер подскажет']],
    rubric: { title: 'Знаток Двора', big: '', text: 'Ещё 10 медалей' },
    next: 'Дальше: урок 2',
    deco: '',
  };
  let server: Awaited<ReturnType<typeof createServer>>;
  let NewsWindow: Component;
  let newsInitialPhase: (o: { context: 'yard' | 'museum' | 'stand'; staticMotion?: boolean; reduced?: boolean }) => string;
  let newsKeyOutcome: (press: { key: string; repeat: boolean; openedAt: number; now: number }, unfolding3d: boolean) => string;

  beforeAll(async () => {
    server = await createServer({
      root: fileURLToPath(new URL('../..', import.meta.url)),
      configFile: false,
      plugins: [vue()],
      define: { __NEXT_TOOLS__: true },
      appType: 'custom',
      logLevel: 'silent',
      optimizeDeps: { noDiscovery: true },
      server: { middlewareMode: true, hmr: false, watch: null },
    });
    const mod = await server.ssrLoadModule('/src/components/story/NewsWindow.vue');
    NewsWindow = mod.default as Component;
    newsInitialPhase = mod.newsInitialPhase as typeof newsInitialPhase;
    newsKeyOutcome = mod.newsKeyOutcome as typeof newsKeyOutcome;
  });
  afterAll(async () => void (await server.close()));

  const renderNews = (props: Record<string, unknown>): Promise<string> =>
    renderToString(createSSRApp({ render: () => h(NewsWindow, { view: sampleView, back: 'home', color: '#2f9a27', ...props }) }));

  it('К13 К2 (076 Т2): NewsWindow играет 3D-разворот М16 в yard, 0,4 с в museum (вкл. archive) и stand, и плоский лист при staticMotion / reduced', async () => {
    // Ловит: запрет props.archive !== true в Музее, отсутствие двустворчатого 3D-разворота во Дворе или дубль листа при staticMotion.
    expect(newsInitialPhase({ context: 'yard' })).toBe('fold3d');
    expect(newsInitialPhase({ context: 'museum' })).toBe('quick');
    expect(newsInitialPhase({ context: 'stand' })).toBe('quick');
    expect(newsInitialPhase({ context: 'yard', staticMotion: true })).toBe('flat');
    expect(newsInitialPhase({ context: 'museum', staticMotion: true })).toBe('flat');
    expect(newsInitialPhase({ context: 'yard', reduced: true })).toBe('flat');

    const yardHtml = await renderNews({ context: 'yard' });
    expect(yardHtml).toContain('nw-book');
    expect(yardHtml).toContain('nw-book-top');
    expect(yardHtml).toContain('nw-book-flap');
    expect(yardHtml).toContain('nw-book-front');
    expect(yardHtml).toContain('nw-book-back');
    expect(yardHtml).toContain('nw-book-crease');
    expect(yardHtml).toContain('aria-hidden="true"');
    expect(yardHtml.match(/class="nw-sheet/g)?.length).toBe(2);

    const yardStatic = await renderNews({ context: 'yard', staticMotion: true });
    expect(yardStatic).not.toContain('nw-book');
    expect(yardStatic).not.toContain('nw-unfold');
    expect(yardStatic.match(/class="nw-sheet/g)?.length).toBe(1);

    const museumArchive = await renderNews({ context: 'museum', back: 'museum', archive: true });
    expect(museumArchive).not.toContain('nw-book');
    expect(museumArchive).toContain('nw-unfold');
    expect(museumArchive.match(/class="nw-sheet/g)?.length).toBe(1);

    const standHtml = await renderNews({ context: 'stand' });
    expect(standHtml).not.toContain('nw-book');
    expect(standHtml).toContain('nw-unfold');
    expect(standHtml.match(/class="nw-sheet/g)?.length).toBe(1);

    const museumStatic = await renderNews({ context: 'museum', back: 'museum', archive: true, staticMotion: true });
    expect(museumStatic).not.toContain('nw-unfold');
    expect(museumStatic).not.toContain('nw-book');
  });

  it('К13 К2 (076 Т2): Enter во время 1,45 с разворота доводит лист до плоского состояния, а следующее Enter закрывает окно', () => {
    // Ловит: двойной Enter с итога матча обрывает газету или Enter во время 3D-разворота закрывает окно вместо доводки до плоского листа.
    expect(newsKeyOutcome({ key: 'Enter', repeat: false, openedAt: 1000, now: 1000 + ENTER_DELAY - 1 }, true)).toBe('ignore');
    expect(newsKeyOutcome({ key: 'Enter', repeat: true, openedAt: 1000, now: 1000 + ENTER_DELAY + 50 }, true)).toBe('ignore');
    expect(newsKeyOutcome({ key: 'Enter', repeat: false, openedAt: 1000, now: 1000 + ENTER_DELAY + 50 }, true)).toBe('finish');
    expect(newsKeyOutcome({ key: 'Enter', repeat: false, openedAt: 1000, now: 1000 + ENTER_DELAY + 200 }, false)).toBe('close');
    expect(newsKeyOutcome({ key: 'Escape', repeat: false, openedAt: 1000, now: 1000 + 10 }, true)).toBe('close');
  });

  it('К13 К2 (076 Т2): news.css и NewsWindow.vue соблюдают эталон М16 (1850px, 1450ms, 172deg, blur только без nw-yard-bg, reduced-motion, звук) и вес yard-4.mp4 ≤ 850 КБ', () => {
    // Ловит: потерю blur на HomeScreen, двойной blur на ResultScreen, забытый reduced-motion или превышение бюджета yard-4.mp4.
    const css = readFileSync(new URL('../../src/components/story/news.css', import.meta.url), 'utf8');
    const winSrc = readFileSync(new URL('../../src/components/story/NewsWindow.vue', import.meta.url), 'utf8');

    expect(css).toContain('perspective: 1850px');
    expect(css).toContain('172deg');
    expect(css).toMatch(/\.nw-book\s*\{[^}]*transform-style:\s*preserve-3d/);
    expect(css).toMatch(/\.nw-book\s*\{[^}]*will-change:\s*transform\s*;/);
    expect(css).not.toMatch(/\.nw-book\s*\{[^}]*will-change:[^;}]*opacity/);
    expect(css).not.toMatch(/@keyframes\s+nw-m16-book\s*\{(?:[^{}]|\{[^}]*\})*opacity\s*:/);
    expect(css).toMatch(/\.nw-book\s*\{[^}]*pointer-events:\s*none/);
    expect(css).toMatch(/\.nw-book\s*\{[^}]*animation:[^;}]*\b1450ms\b/);
    expect(css).toMatch(/\.nw-sheet\.nw-unfold\s*\{[^}]*animation:[^;}]*\b400ms\b/);
    expect(css).toMatch(/\.nw-sheet\.nw-unfold\s*\{[^}]*will-change:\s*transform,\s*opacity/);
    expect(css).toMatch(/\.nw\.ctx-yard\s*\{[\s\S]*?backdrop-filter:\s*blur\(7px\)/);
    expect(css).toMatch(/\.nw\.ctx-yard:has\(\.nw-yard-bg\)\s*\{[\s\S]*?backdrop-filter:\s*none/);
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(winSrc).not.toContain('props.archive !== true');
    expect(winSrc).toContain("playSynth('window')");
    expect(winSrc).toContain('@animationend');
    expect(winSrc).toContain('storyPaperSheet1920');

    const videoBytes = statSync(new URL('../../public/video/yard-4.mp4', import.meta.url)).size;
    expect(videoBytes).toBeGreaterThan(100_000);
    expect(videoBytes).toBeLessThanOrEqual(850 * 1024);
  });

  it('К13 К3 (077 Т3): newsNavKey листает открытые выпуски ← / → без repeat и границ, а NewsWindow показывает пилюли только при issues.length > 1', async () => {
    // Ловит: пролистывание при удержании или за границы, показ пилюль на автопопапе входа / при 1 выпуске, или onSelect в defineEmits.
    expect(newsNavKey({ key: 'ArrowLeft', repeat: false }, 5, [1, 2, 5, 6])).toBe(2);
    expect(newsNavKey({ key: 'ArrowRight', repeat: false }, 5, [1, 2, 5, 6])).toBe(6);
    expect(newsNavKey({ key: 'ArrowLeft', repeat: false }, 1, [1, 2, 5])).toBeNull();
    expect(newsNavKey({ key: 'ArrowRight', repeat: false }, 5, [1, 2, 5])).toBeNull();
    expect(newsNavKey({ key: 'ArrowLeft', repeat: true }, 2, [1, 2, 5])).toBeNull();
    expect(newsNavKey({ key: 'ArrowRight', repeat: false }, 1, [1])).toBeNull();
    expect(newsNavKey({ key: 'ArrowRight', repeat: false }, 1, undefined)).toBeNull();
    expect(newsNavKey({ key: 'Enter', repeat: false }, 2, [1, 2, 5])).toBeNull();

    const popupHtml = await renderNews({ context: 'stand' });
    expect(popupHtml).not.toContain('nw-nav');
    const singleHtml = await renderNews({ context: 'stand', issues: [1] });
    expect(singleHtml).not.toContain('nw-nav');
    const archiveHtml = await renderNews({ context: 'museum', back: 'museum', archive: true, issues: [1, 2, 5] });
    expect(archiveHtml).toContain('nw-nav');
    expect(archiveHtml).toContain('№ 1');
    expect(archiveHtml).toContain('№ 2');
    expect(archiveHtml).toContain('№ 5');
    expect(archiveHtml).toContain('aria-current="page"');

    const winSrc = readFileSync(new URL('../../src/components/story/NewsWindow.vue', import.meta.url), 'utf8');
    expect(winSrc).toMatch(/onSelect\?:\s*\(\(n:\s*number\)\s*=>\s*void\)/);
    expect(winSrc).not.toMatch(/defineEmits<[^>]*select/);
    const onKeySrc = winSrc.slice(winSrc.indexOf('function onKey('));
    expect(onKeySrc.indexOf('heldNav.step(')).toBeGreaterThan(-1);
    expect(onKeySrc.indexOf('heldNav.step(')).toBeLessThan(onKeySrc.indexOf('newsKeyOutcome('));
    const cssLines = readFileSync(new URL('../../src/components/story/news.css', import.meta.url), 'utf8').trimEnd().split('\n').length;
    expect(cssLines).toBeLessThanOrEqual(588);
  });

  it('К13 К3 (077 Т3): комикс № 1, газета № 1, честная заметка № 6 при !groupPassed и Стенгазета в 1 клик без StandCard', () => {
    // Ловит: откат реплики А1 «Завязки», ложную «1/8 Кубка открыта» без выхода из группы или возврат промежуточного попапа StandCard.
    expect(ru.story.comic.coach.intro).toBe('Команда всегда в твоих руках! Восемь полевых мчатся по буквам, а большие пальцы отдают пас Пробелом!');
    expect(ru.story.paper.notes.coach.h).toBe('{coach}: восемь полевых — восемь пальцев на буквах');
    expect('stand' in ru.story).toBe(false);

    const school = { knower: 0, grade: null, tours: [], emblem: 0, solved: [], level: {}, trainerSkip: [] };
    const paperIn: PaperIn = { story: { ...emptyStory(), papers: { '6': { day: 8, shown: false } } }, cup: emptyCup(), school, fans: 400, goals: 12, played: 10, bestSpeed: 40, seed: 1 };
    const opts = { club: 'Прогресс', city: 'Тверь', player: 'Саша', coach: 'Макс', lessonName: (n: number) => `урок-${n}` };
    const waitFacts = paperFacts(6, paperIn);
    expect(waitFacts.groupPassed).toBe(false);
    const waitView = paperView(waitFacts, opts);
    expect(waitView.notes[0]![0]).not.toBe('1/8 Кубка открыта');
    expect(waitView.notes[0]![0]).toContain('группа C');

    const passedCup = recordTour(recordTour(recordTour(emptyCup(), 1, 2, 0), 2, 2, 0), 3, 2, 0);
    const openFacts = paperFacts(6, { ...paperIn, cup: passedCup });
    expect(openFacts.groupPassed).toBe(true);
    expect(paperView(openFacts, opts).notes[0]![0]).toBe('1/8 Кубка открыта');

    expect(existsSync(new URL('../../src/components/story/StandCard.vue', import.meta.url))).toBe(false);
    const homeSrc = readFileSync(new URL('../../src/screens/home/HomeScreen.vue', import.meta.url), 'utf8');
    expect(homeSrc).not.toContain('StandCard');
    expect(homeSrc).toContain(':context="homeNewsContext(input.cur)"');
    expect(homeSrc).toContain('storyStand?.window?.stand === true');
    expect(homeSrc.match(/<NewsWindow\b/g)).toHaveLength(1);
    expect(homeSrc).toContain(':issues="paperFromStand ? released : undefined"');
  });

  it('К13 К3 (077 Т6): старый выпуск со Стенгазеты открывается как архивный, а ArrowLeft шагает строго на 1 выпуск (8→7) и кнопки ≥ 44 px', () => {
    // Ловит: устаревшую строку «Дальше: урок 6…» на старом выпуске со Стенгазеты, двойной шаг ArrowLeft (8→6) или хитбокс кнопок < 44 px.
    const homeSrc = readFileSync(new URL('../../src/screens/home/HomeScreen.vue', import.meta.url), 'utf8');
    expect(homeSrc).toContain('paperFromStand.value && paperN.value !== latestPaper.value');

    const school = { knower: 0, grade: null, tours: [], emblem: 0, solved: [], level: {}, trainerSkip: [] };
    const paperIn: PaperIn = { story: { ...emptyStory(), papers: { '1': { day: 3, shown: true }, '8': { day: 20, shown: true } } }, cup: emptyCup(), school, fans: 400, goals: 12, played: 10, bestSpeed: 40, seed: 1 };
    const opts = { club: 'Прогресс', city: 'Тверь', player: 'Саша', coach: 'Макс', lessonName: (n: number) => `урок-${n}` };
    expect(paperView(paperFacts(1, paperIn), { ...opts, archive: true }).next).toBe(ru.story.paper.next.archive);
    expect(paperView(paperFacts(1, paperIn), { ...opts, archive: false }).next).toContain('урок 6');

    const winSrc = readFileSync(new URL('../../src/components/story/NewsWindow.vue', import.meta.url), 'utf8');
    expect(winSrc).toContain('if (e.defaultPrevented) return;');
    expect(winSrc).toContain('e.stopImmediatePropagation()');
    expect(winSrc).toContain('heldNav.step(');
    const arrowBlock = winSrc.indexOf("e.key === 'ArrowLeft'");
    expect(winSrc.indexOf('heldNav.step(', arrowBlock)).toBeLessThan(winSrc.indexOf('e.preventDefault()', arrowBlock));
    expect(winSrc).toMatch(/\.nw-nav-btn,\s*\.nw-pill\s*\{[^}]*position:\s*relative/);
    expect(winSrc).toMatch(/\.nw-nav-btn::before,\s*\.nw-pill::before\s*\{[^}]*inset:\s*-8px -5px/);
    expect(winSrc).toMatch(/\.nw-nav-btn\s*\{[^}]*min-width:\s*36px/);
    expect(winSrc).toMatch(/\.nw-pill\s*\{[^}]*min-width:\s*36px/);

    const nav = createNewsNavGuard();
    const all = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(nav.step({ key: 'ArrowLeft', repeat: false }, 8, all)).toBe(7);
    expect(nav.step({ key: 'ArrowLeft', repeat: false }, 7, all)).toBeNull();
    nav.release('ArrowLeft');
    expect(nav.step({ key: 'ArrowLeft', repeat: false }, 7, all)).toBe(6);
    expect(nav.step({ key: 'ArrowRight', repeat: false, defaultPrevented: true }, 6, all)).toBeNull();
    nav.clear();
    expect(nav.step({ key: 'ArrowRight', repeat: false }, 6, all)).toBe(7);
  });

  it('К13 М7 (078 Т1): горизонтальный 3D-разворот газеты rotateY 172° → 0° по вертикальному сгибу x = 50 % и 2 колонки оборота', async () => {
    // Ловит: возврат старого вертикального rotateX, сбой автоцентрирования translate3d(-21%, 44px, 0), лишний 3-й <span> оборота или перерост news.css.
    const css = readFileSync(new URL('../../src/components/story/news.css', import.meta.url), 'utf8');
    expect(css).not.toContain('rotateX(');
    expect(css).toMatch(/@keyframes\s+nw-m16-flap\s*\{[\s\S]*?rotateY\(calc\(172deg[\s\S]*?rotateY\(0deg\)/);
    expect(css).toMatch(/@keyframes\s+nw-m16-book\s*\{[\s\S]*?translate3d\(calc\(-21%\s*\*\s*var\(--motion-k,\s*1\)\),\s*calc\(44px\s*\*\s*var\(--motion-k,\s*1\)\),\s*0\)/);
    expect(css).toMatch(/\.nw-book-back\s*\{[^}]*transform:\s*rotateY\(180deg\)/);
    expect(css).toMatch(/\.nw-book-crease\s*\{[^}]*left:\s*50%[^}]*width:\s*24px[^}]*translateX\(-50%\)/);
    expect(css).toMatch(/@keyframes\s+nw-m16-quick\s*\{[\s\S]*?rotateY\(calc\(8deg[\s\S]*?rotateY\(0deg\)/);
    expect(css.trimEnd().split('\n').length).toBeLessThanOrEqual(588);

    const yardHtml = await renderNews({ context: 'yard' });
    const ghost = yardHtml.match(/class="nw-book-back-ghost"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '';
    expect(ghost.match(/<span\b/g)).toHaveLength(2);
  });
});
