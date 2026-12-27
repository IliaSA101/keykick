/**
 * Стенд кадров матча (065 Т9г): `frameRun` доигрывает матч верной печатью по строке исходов — чистая функция, без браузера.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { computed, createSSRApp, ref, shallowRef, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import vue from '@vitejs/plugin-vue';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { courseLessons, dictionary } from '../course/yard';
import { frameRun } from '../../src/app/match/frame';
import { createMatchKeyHandler, PENALTY_ENTER_GUARD_MS } from '../../src/app/match/keys';
import { attackStatusOf } from '../../src/app/match/statusView';
import { quiet } from '../../src/app/match/effects';
import { buildStart } from '../../src/app/match/run';
import type { RunningMatch } from '../../src/engine/match';
import { viewOf, withPenaltySheet, withShow } from '../../src/screens/match/view';
import { cupSceneProps } from '../../src/app/cup/groupView';
import { TEAMS } from '../../src/engine/cup';
import { clubDef } from '../../src/engine/club/section';
import type { CupMatchInfo } from '../../src/app/cup/run';
import { rivalName } from '../../src/app/home/texts';
import { cardOf } from '../../src/app/result/card';
import { nextHelpStep } from '../../src/components/keyboard/handsHelpSteps';
import { ru } from '../../src/i18n/ru';
import type { ResultView } from '../../src/engine/match';
import { homeView } from '../../src/engine/home';
import { sceneOf } from '../../src/app/home/scene';

const start = (n: number) => buildStart(courseLessons.find((l) => l.n === n)!, 51932, dictionary);
const at = (n: number, spec: Parameters<typeof frameRun>[1]): RunningMatch => {
  const s = frameRun(start(n), spec).state;
  if (s.phase === 'idle') throw new Error('матч не начат');
  return s;
};
/** Сколько атак разминки у урока (по плану). */
const warmOf = (n: number): string => 'k'.repeat(at(n, { outcomes: '' }).plan.filter((a) => a.phase === 'warmup').length);

describe('К-Т9г: frameRun — матч до нужного места', () => {
  it('К-Т9г: пустая строка исходов — начало разминки, счёта нет', () => {
    const s = at(3, { outcomes: '' });
    expect(s.phase).toBe('warmup');
    expect(s.typing?.pos).toBe(0);
    expect(s.score).toEqual({ me: 0, opp: 0 });
  });

  it('К-Т9г: разминка + «gc» — атака 3 из 3 первого тайма, счёт 1 : 1 (Э1.03)', () => {
    const warm = warmOf(3);
    const s = at(3, { outcomes: `${warm}gc` });
    expect(s.phase).toBe('half1');
    expect(s.score).toEqual({ me: 1, opp: 1 });
    expect(viewOf(s).detail).toBe('Атака 3 из 3');
    expect(s.log.map((a) => a.outcome)).toEqual([...Array.from({ length: warm.length }, () => null), 'goal', 'concede']);
  });

  it('К4.2 Э1.13: overlay кадра открывает выход поверх паузы и останавливает матч', () => {
    // Ловит: фикстура доигрывает матч, но молча теряет принятое окно; нижний слой нужен Esc обратно в паузу.
    const run = frameRun(start(3), { outcomes: `${warmOf(3)}ggc`, overlay: 'quit' });
    expect(run.overlay).toBe('quit');
    expect(run.below).toBe('pause');
    expect(run.state).toMatchObject({ paused: true });
  });

  it('К-Т9г: «s» — вратарь отбил (одна ошибка), счёт не меняется', () => {
    const s = at(3, { outcomes: `${warmOf(3)}s` });
    expect(s.log.at(-1)?.outcome).toBe('save');
    expect(s.score).toEqual({ me: 0, opp: 0 });
  });

  it('К-Т9г: until «reach» — цель не под пальцем, «space» — пробел (Э1.04, Э1.05)', () => {
    const reach = viewOf(at(15, { outcomes: `${warmOf(15)}g`, until: 'reach' }));
    expect(['KeyG', 'KeyH', 'Quote']).toContain(reach.target?.code);
    const sp = viewOf(at(3, { outcomes: warmOf(3), until: 'space' }));
    expect(sp.target?.code).toBe('Space');
  });

  it('К-Т9г: цели нет в атаке урока — ошибка, а не тихий кадр', () => {
    expect(() => at(3, { outcomes: `${warmOf(3)}g`, until: 'reach' })).toThrow(/target in the attack/);
  });

  it('К-Т9г: исход не к фазе («g» в разминке) — ошибка, а не тихий кадр', () => {
    expect(() => frameRun(start(3), { outcomes: 'g' })).toThrow(/does not fit/);
  });

  it('К-Т9г: перерыв и пенальти не зависают — доигрывается до 2-го тайма', () => {
    const s0 = at(3, { outcomes: '' });
    const n = (p: string): number => s0.plan.filter((a) => a.phase === p).length;
    const s = at(3, { outcomes: `${warmOf(3)}${'g'.repeat(n('half1'))}gg` });
    expect(['half2', 'penalty']).toContain(s.phase);
    expect(s.half1.me).toBe(n('half1'));
  });
});

describe('К13 Р160: frameRun — стоп в перерыве (окно учебной игры, Э8)', () => {
  it('К13 Р160: toBreak — матч стоит в перерыве со счётом 1 : 0, на уроках учебных игр', () => {
    // Ловит: кадр игры на фоне вступления или «Второго тайма» вместо перерыва (в шапке «Разминка 0 : 0», а не «Перерыв 1 : 0»).
    for (const n of [1, 2, 3, 6, 9, 12, 18, 24]) {
      const s = at(n, { outcomes: '', toBreak: true });
      expect(s.phase, `урок ${n}`).toBe('break');
      expect(s.score, `урок ${n}`).toEqual({ me: 1, opp: 0 });
      expect(s.typing).toBeNull();
    }
  });

  it('К13 Э1.16, 29, 30: исходы на весь первый тайм («ggc») с toBreak — перерыв со счётом 2 : 1, а не второй тайм', () => {
    // Ловит: `frameRun` проходит перерыв внутри строки исходов и бросает «no break before phase half2» — кадр стенда «Ой, что-то сломалось».
    const s = at(3, { outcomes: `${warmOf(3)}ggc`, toBreak: true });
    expect(s.phase).toBe('break');
    expect(s.score).toEqual({ me: 2, opp: 1 });
  });

  it('К13: исход после перерыва с toBreak — ошибка, а не молчаливая потеря', () => {
    // Ловит: `toBreak` обрезает лишние исходы (`ggcgg`) без ошибки — кадр собирается не с тем, что записано в фикстуре.
    expect(() => at(3, { outcomes: `${warmOf(3)}ggcgg`, toBreak: true })).toThrow(/after break/);
  });
});

describe('К7: frameRun — пенальти (Э1.18, Э1.19)', () => {
  const half1 = (n: number): number => at(n, { outcomes: '' }).plan.filter((a) => a.phase === 'half1').length;
  /** Разминка, 1-й тайм «ggcs…» и первая чистая атака 2-го тайма — именно после неё матч предлагает пенальти. */
  const upTo = (n: number): string => `${warmOf(n)}${'ggcs'.slice(0, half1(n))}${'g'.repeat(Math.max(0, half1(n) - 4))}g`;

  it('К7: penalty «ask» — матч стоит на пенальти, без «Не бить»; счёт включает гол чистой атаки', () => {
    // Ловит: кадр листа, где пенальти пропущено само (экран получает 2-й тайм вместо листа).
    const s = at(3, { outcomes: upTo(3), penalty: 'ask' });
    expect(s.phase).toBe('penalty');
    expect(s.penalty).toEqual({ offered: true, scored: false });
    expect(s.score).toEqual({ me: 3, opp: 1 });
  });

  it('К7: penalty «hit» — гол с пенальти: 4 : 1, матч дальше во 2-м тайме', () => {
    const s = at(3, { outcomes: upTo(3), penalty: 'hit' });
    expect(s.phase).toBe('half2');
    expect(s.penalty).toEqual({ offered: true, scored: true });
    expect(s.score).toEqual({ me: 3, opp: 1 }); // печать — 3 гола, пенальти идёт отдельно (звезду не даёт, М4)
    expect(viewOf(s).score).toEqual({ me: 4, opp: 1 }); // а табло показывает общий счёт (Э1.19: «Счёт матча 4 : 1»)
  });

  it('К22: пока лист пенальти открыт, справа на табло «Пенальти», а не «Атака N из M» (Э1.19), слева — «2-й тайм»', () => {
    const v = viewOf(at(3, { outcomes: upTo(3), penalty: 'hit' }));
    expect(v.detail).toMatch(/^Атака \d из \d$/); // без листа — номер атаки, как до правки
    const open = withPenaltySheet(v);
    expect(open.detail).toBe('Пенальти');
    expect(open.phase).toBe('2-й тайм');
    expect(open.score).toEqual({ me: 4, opp: 1 });
  });

  it('К7: без поля penalty пенальти пропускается, как раньше (старые кадры не меняются)', () => {
    const s = at(3, { outcomes: upTo(3) });
    expect(s.phase).toBe('half2');
    expect(s.penalty).toEqual({ offered: true, scored: false });
  });

  it('К7: penalty, а пенальти не наступило — ошибка, а не тихий кадр', () => {
    expect(() => at(3, { outcomes: warmOf(3), penalty: 'ask' })).toThrow(/no penalty/);
  });
});

describe('К-Р96: стенд подставляет текст кадра', () => {
  const base = (): ReturnType<typeof viewOf> => viewOf(at(3, { outcomes: '' }));
  const keys = at(3, { outcomes: '' }).keymap;

  it('К-Р96: без show вид не меняется; со show — строка, продолжение, номер строки и цель из кадра', () => {
    // Ловит: подстановка, которая не доходит до вида (кадр снова показывает строки курса) или портит вид без show.
    expect(withShow(base(), undefined, keys)).toEqual(base());
    const v = withShow(base(), { text: 'ав ол', pos: 3, next: ['ла ов'], row: { n: 2, of: 4 }, target: 'KeyJ' }, keys);
    expect(v.typed).toEqual({ text: 'ав ол', pos: 3 });
    expect(v.next).toEqual(['ла ов']);
    expect(v.line).toEqual({ n: 2, of: 4 });
    expect(v.target?.code).toBe('KeyJ');
    expect(v.target?.finger).toBe('правый указательный');
    expect(v.phase).toBe(base().phase);
  });

  it('К-Р96: цель — пробел: большой палец нужной руки; неизвестная клавиша — ошибка, а не тихий кадр', () => {
    // Ловит: пробел без половины; опечатку в коде клавиши фикстуры, показанную как «нет цели».
    const sp = withShow(base(), { target: 'Space', thumb: 'left' }, keys);
    expect(sp.target).toMatchObject({ code: 'Space', thumb: 'left', finger: 'левый большой' });
    expect(() => withShow(base(), { target: 'KeyЯ' }, keys)).toThrow(/unknown key/);
  });
});

describe('4.18: одноимённый соперник на вступлении и сцене матча', () => {
  const team = TEAMS.find((t) => t.id === 'granit')!;
  let server: ViteDevServer;
  let intro: Component;
  let scene: Component;
  let handsHelp: Component;
  let resultCard: Component;
  let homeScene: Component;
  let learnCard: Component;
  let learnEnd: Component;
  let tourResult: Component;
  let keyboardHands: Component;

  beforeAll(async () => {
    // SSR через настоящий SFC-компилятор, без браузера и сетевого dev-сервера.
    server = await createServer({
      root: fileURLToPath(new URL('../..', import.meta.url)), configFile: false, plugins: [vue()], define: { __NEXT_TOOLS__: true },
      appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null },
    });
    intro = (await server.ssrLoadModule('/src/components/cup/CupIntro.vue')).default as Component;
    scene = (await server.ssrLoadModule('/src/screens/match/MatchScene.vue')).default as Component;
    handsHelp = (await server.ssrLoadModule('/src/components/keyboard/HandsHelpModal.vue')).default as Component;
    resultCard = (await server.ssrLoadModule('/src/components/result/ResultCard.vue')).default as Component;
    homeScene = (await server.ssrLoadModule('/src/components/home/HomeScene.vue')).default as Component;
    learnCard = (await server.ssrLoadModule('/src/components/break/LearnCard.vue')).default as Component;
    learnEnd = (await server.ssrLoadModule('/src/components/learn/LearnEnd.vue')).default as Component;
    tourResult = (await server.ssrLoadModule('/src/screens/school/TourResult.vue')).default as Component;
    keyboardHands = (await server.ssrLoadModule('/src/components/keyboard/KeyboardHands.vue')).default as Component;
  });
  afterAll(async () => void (await server.close()));
  const render = (component: Component, props: Record<string, unknown>): Promise<string> => renderToString(createSSRApp(component, props));

  it('CupIntro: реальный рендер показывает двор один раз вместо второго имени клуба', async () => {
    const info: CupMatchInfo = { round: 'g1', team, title: '', where: 'дома', teamSub: 'двор на Строителей', board: '', boardExtra: '', rules: [] };
    const html = await render(intro, { info, club: 'Гранит' });
    expect(html).toMatch(/двор(?: |\u00a0|&nbsp;)на Строителей<\/b>/);
    expect(html.match(/Строителей/g)).toHaveLength(1);
    expect(html).not.toContain('Гранит (Строителей)');
  });

  it('подготовка props и реальный MatchScene: rivalShort и боковая карточка различимы, смена имени возвращает обычную ветку', async () => {
    const prepared = cupSceneProps(team, 'Гранит', 'Двор на Строителей');
    expect(prepared.rival).toEqual({ name: rivalName('Строителей'), city: '' });
    expect(prepared.cup.rivalShort).toBe(rivalName('Строителей'));
    const view = viewOf(at(3, { outcomes: '' }));
    const kit = clubDef.empty().kit;
    const html = await render(scene, {
      view, kit, rivalKit: kit, us: { name: 'Гранит', backName: '', backNumber: 7 }, ...prepared,
      width: 1024, shout: null, bump: null, intro: true,
    });
    expect(html.match(/двор(?: |\u00a0|&nbsp;)на Строителей/g)).toHaveLength(2);
    const renamed = cupSceneProps(team, 'Прогресс', 'Двор на Строителей');
    expect(renamed.rival).toEqual({ name: 'Гранит', city: 'Двор на Строителей' });
    expect(renamed.cup.rivalShort).toBe('Гранит');
  });

  it('К13 071-Т54 Э5.25/.29/.36: обычный кубковый матч рисует вратаря и маску формы; вступление и матч урока — без него', async () => {
    // Ловит: вратарь только в серии/итоге или только у DEV-кадра — в продуктовом обычном матче Кубка ворота пустые (068-Р47).
    const view = viewOf(at(21, { outcomes: '' }));
    const kit = clubDef.empty().kit;
    const base = {
      view, kit, rivalKit: kit, us: { name: 'Прогресс', backName: 'САША', backNumber: 7 },
      rival: { name: 'Стриж', city: 'Заречной' }, cup: cupSceneProps(team, 'Прогресс', 'Заречной').cup,
      width: 1920, shout: null, bump: null, intro: false,
    };
    const playing = await render(scene, base);
    expect(playing).toContain('keeper-ready.webp');
    expect(playing).toContain('keeper-ready-kit.webp');
    const intro = await render(scene, { ...base, intro: true });
    expect(intro).not.toContain('keeper-ready.webp');
    const regular = await render(scene, { ...base, cup: undefined });
    expect(regular).not.toContain('keeper-ready.webp');
  });

  it('К13 (06.12 п. 4) MatchScene: честный регистр строки набора — строчные «а о» и заглавные «А О» без принудительного верхнего регистра', async () => {
    // Ловит: `.toUpperCase()` в ячейках строки набора текущей и следующих атак.
    const keys = at(3, { outcomes: '' }).keymap;
    const view = withShow(viewOf(at(3, { outcomes: '' })), { text: 'а о А О', pos: 0, next: ['о а О А'] }, keys);
    const kit = clubDef.empty().kit;
    const html = await render(scene, {
      view, kit, rivalKit: kit, us: { name: 'Прогресс', backName: 'САША', backNumber: 7 },
      rival: { name: 'Стриж', city: '' }, width: 1024, layout: 'jcuken-win', shout: null, bump: null, intro: false,
    });
    const curMatch = html.match(/<div class="row cur"[^>]*>(.*?)<\/div>/s);
    const nextMatch = html.match(/<div class="row next"[^>]*>(.*?)<\/div>/s);
    const chars = (chunk: string): string[] => [...chunk.matchAll(/<span[^>]*class="[^"]*\bc\b[^"]*"[^>]*>([^<]*)<\/span>/g)].map((m) => m[1] ?? '');
    expect(chars(curMatch?.[1] ?? '')).toEqual(['а', '', 'о', '', 'А', '', 'О']);
    expect(chars(nextMatch?.[1] ?? '')).toEqual(['о', '', 'а', '', 'О', '', 'А']);
  });

  it('К13 (Ц2.5) HandsHelpModal: все 5 шагов рендерят точные заголовки, иллюстрации, KeyboardHands и пилюли зон', async () => {
    // Ловит: потерю совместимости с тестом 4.7, пропавшую иллюстрацию, клавиатуру с руками РГ1 или легенду зон.
    const h = ru.handsHelp;
    for (const stepIdx of [0, 1, 2, 3, 4] as const) {
      const html = await render(handsHelp, { initialStep: stepIdx, layout: 'jcuken-win' });
      expect(html).toContain(h.title);
      expect(html).toContain(`${h.step} ${stepIdx + 1} ${h.of} ${h.steps.length} · ${h.matchPause}`);
      expect(html).toContain(h.steps[stepIdx].title);
      expect(html).toContain('width:820px');
      if (stepIdx === 0) {
        expect(html).toContain('art/hands/step-5.webp');
        for (const p of h.posturePoints) expect(html).toContain(p.title);
        expect(html).not.toContain('class="kbh typing"');
      } else if (stepIdx === 1) {
        expect(html).toContain('art/hands/step-2.webp');
        expect(html).toContain('class="kbh typing"');
        expect(html).toContain('art/hands-typing/hands-l.webp');
      } else if (stepIdx === 2) {
        expect(html).toContain('art/hands/step-3.webp');
        expect(html).toContain('class="kbh typing"');
      } else if (stepIdx === 3) {
        expect(html).toContain('class="kbh typing"');
        expect(html).toContain(h.legend);
        for (const label of Object.values(h.zones)) expect(html).toContain(label);
      } else {
        expect(html).toContain('art/hands/step-4.webp');
        expect(html).toContain('class="kbh typing"');
        expect(html).toContain(h.done);
      }
    }
  });

  it('К13 (Ц2.5) HandsHelpModal: стрелки ArrowRight / ArrowLeft листают шаги и упираются в края', () => {
    // Ловит: выход за границы 0..4 и реакцию на посторонние клавиши.
    expect(nextHelpStep(0, 'ArrowLeft', 5)).toBe(0);
    expect(nextHelpStep(0, 'ArrowRight', 5)).toBe(1);
    expect(nextHelpStep(3, 'ArrowRight', 5)).toBe(4);
    expect(nextHelpStep(4, 'ArrowRight', 5)).toBe(4);
    expect(nextHelpStep(4, 'ArrowLeft', 5)).toBe(3);
    expect(nextHelpStep(2, 'Enter', 5)).toBeNull();
    expect(nextHelpStep(2, 'Escape', 5)).toBeNull();
  });

  it('К13 (Ц2.5) MatchScene: hideKeyboard скрывает фоновую клавиатуру и чип справки через display:none, сохраняя DOM и строку набора', async () => {
    // Ловит: торчащую дублирующую клавиатуру под окном справки, удаление .chip-help из DOM (ломает focusOnClose) и потерю .plate.
    const view = viewOf(at(3, { outcomes: '' }));
    const kit = clubDef.empty().kit;
    const base = {
      view, kit, rivalKit: kit, us: { name: 'Прогресс', backName: 'САША', backNumber: 7 },
      rival: { name: 'Стриж', city: '' }, width: 1024, layout: 'jcuken-win', shout: null, bump: null, intro: false,
    };
    const visible = await render(scene, { ...base, hideKeyboard: false });
    expect(visible).toContain('class="kbback"');
    expect(visible).toContain('class="kbh typing"');
    expect(visible).toContain('class="chip-help"');
    expect(visible).toContain('class="plate"');
    expect(visible).not.toMatch(/class="kbback"[^>]*display:\s*none/);
    expect(visible).not.toMatch(/class="kb"[^>]*display:\s*none/);
    expect(visible).not.toMatch(/class="chip-help"[^>]*display:\s*none/);

    const hidden = await render(scene, { ...base, hideKeyboard: true });
    expect(hidden).toMatch(/<div[^>]*class="kbback"[^>]*style="[^"]*display:\s*none/);
    expect(hidden).toMatch(/<div[^>]*class="kb"[^>]*style="[^"]*display:\s*none/);
    expect(hidden).toMatch(/<button[^>]*class="chip-help"[^>]*style="[^"]*display:\s*none/);
    expect(hidden).toContain('class="plate"');
  });

  it('К13 (Ц2.7a) ResultCard: при staticMotion сразу рендерит финальные числа и без класса .motion', async () => {
    // Ловит: «0 монет» в статичном кадре/SSR и неснятый класс каскада М2.
    const rv: ResultView = {
      verdict: 'win', total: { me: 3, opp: 1 }, stars: 1, starsAll: 1, newStars: 1,
      record: { kind: 'beaten', delta: 1, best: { cpm: 13, permille: 920 } },
      permille: 920, cpm: 13, correct: 552, coins: 27, fans: 552, grew: [],
      missing: { kind: 'clean' }, replay: null, passed: true, help: 'none', rest: false, back: false, knower: false,
    };
    const card = cardOf(rv);
    const staticHtml = await render(resultCard, { card, staticMotion: true });
    expect(staticHtml).toContain('27 монет');
    expect(staticHtml).toContain('+552 болельщика');
    expect(staticHtml).not.toMatch(/class="[^"]*\bmotion\b/);

    const liveSsr = await render(resultCard, { card, staticMotion: false });
    expect(liveSsr).toContain('27 монет');
    expect(liveSsr).toContain('+552 болельщика');
    expect(liveSsr).toMatch(/class="[^"]*\bmotion\b/);
  });

  it('К13 (Ц2.7a) MatchScene: М5 гол — вспышка сетки и классы полёта при !staticMotion, статичный вид при staticMotion', async () => {
    // Ловит: пропавшую вспышку сетки .goal-flash / .goal-ball при голе или запуск анимации на стенде (staticMotion).
    const view = viewOf(at(3, { outcomes: `${warmOf(3)}g` }));
    const kit = clubDef.empty().kit;
    const base = {
      view, kit, rivalKit: kit, us: { name: 'Прогресс', backName: 'САША', backNumber: 7 },
      rival: { name: 'Стриж', city: '' }, width: 1024, layout: 'jcuken-win', shout: 'goal', bump: 'us', intro: false,
    };
    const live = await render(scene, { ...base, staticMotion: false });
    expect(live).toContain('class="goal-flash"');
    expect(live).toContain('class="ball goal-ball"');
    expect(live).toContain('class="bump"');
    expect(live).not.toContain('static-motion');

    const frozen = await render(scene, { ...base, staticMotion: true });
    expect(frozen).toContain('static-motion');
    expect(frozen).not.toContain('class="goal-flash"');
    expect(frozen).toContain('class="ball goal-ball"');
  });

  it('К13 (Ц2.7a) HomeScene: М4 рост стадиона — обёртка .cam-zoom.grow и 8 золотых искр .spark с stagger 70ms', async () => {
    // Ловит: потерю обёртки масштаба камеры или числа искр М4 во время grow и лишние искры в покое.
    const input = {
      cur: 5, day: 2, matchesToday: 1, played: 4, stars: { 1: 3, 2: 2, 3: 1, 4: 2 }, best: 0,
      coins: 10, fans: 50, bought: [], friendly: false, round: null, end: false, region: false, pause5: false, extras: {},
    };
    const view = homeView(input);
    const sc = sceneOf(input, view, 1);
    const base = { view, input, scene: sc, width: 1024, prevBase: sc.base, peek: false, kit: clubDef.empty().kit };

    const growing = await render(homeScene, { ...base, grow: true });
    expect(growing).toMatch(/class="(?:cam-zoom grow|grow cam-zoom)"/);
    expect(growing.match(/class="spark"/g)).toHaveLength(8);
    expect(growing).toContain('var(--motion-stagger, 70ms) * 7');

    const idle = await render(homeScene, { ...base, grow: false });
    expect(idle).toContain('class="cam-zoom"');
    expect(idle).not.toMatch(/class="(?:cam-zoom grow|grow cam-zoom)"/);
    expect(idle).not.toContain('class="spark"');
  });

  it('К13 (Ц2.8) MatchScene: save, warm, concede при !staticMotion, статика на стенде и запрет transition на курсоре набора', async () => {
    // Ловит: пропажу откликов save/warm/concede, запуск анимаций на стенде, красную вспышку/тряску на concede или transition на курсоре .c.cur.
    const view = viewOf(at(3, { outcomes: `${warmOf(3)}s` }));
    const kit = clubDef.empty().kit;
    const base = {
      view, kit, rivalKit: kit, us: { name: 'Прогресс', backName: 'САША', backNumber: 7 },
      rival: { name: 'Стриж', city: '' }, width: 1024, layout: 'jcuken-win', intro: false,
    };

    const saveLive = await render(scene, { ...base, shout: 'save', bump: null, staticMotion: false });
    expect(saveLive).toContain('class="glove"');
    expect(saveLive).toContain('class="ball save-ball"');
    const saveFrozen = await render(scene, { ...base, shout: 'save', bump: null, staticMotion: true });
    expect(saveFrozen).toContain('static-motion');
    expect(saveFrozen).not.toContain('save-ball');

    const warmLive = await render(scene, { ...base, shout: 'warm', bump: null, staticMotion: false });
    expect(warmLive).toContain('class="warm-glow"');
    expect(warmLive).toContain('class="ball warm-ball"');

    const concedeLive = await render(scene, { ...base, shout: 'concede', bump: 'rival', staticMotion: false });
    const scoreChunk = concedeLive.match(/<span class="score"[^>]*>.*?<\/span><\/span>/)?.[0] ?? '';
    expect(scoreChunk).toContain('class="opp-bump"');
    expect(scoreChunk).not.toContain('class="bump"');

    const css = readFileSync(new URL('../../src/screens/match/matchScene.css', import.meta.url), 'utf8');
    expect(css).toContain('@media (prefers-reduced-motion: no-preference)');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('.pitch.save .glove');
    expect(css).toContain('.pitch.save .save-ball');
    expect(css).toContain('.pitch.warm .warm-ball');
    expect(css).toContain('.pitch.warm .warm-glow');
    expect(css).toContain('.score .opp-bump');
    expect(css).toContain('var(--motion-k, 1)');
    // Строгий запрет: курсор строки набора (.row .c / .c.cur) без transition и animation.
    const cursorLine = css.match(/\.row \.c\.cur\s*\{[^}]*\}/)?.[0] ?? '';
    const cellLine = css.match(/\.row \.c\s*\{[^}]*\}/)?.[0] ?? '';
    expect(cursorLine).not.toMatch(/transition|animation/);
    expect(cellLine).not.toMatch(/transition|animation/);
  });

  it('К13 (Ц2.8) LearnCard / LearnEnd / TourResult: пружина .medal-pop только при реальной медали и !staticMotion', async () => {
    // Ловит: весёлый прыжок на неудаче/пустом слоте (tier=0 или medal=0) или запуск пружины на стенде (staticMotion).
    const won = { tier: 2 as const, coins: 3, ms: 25000, best: 25000, record: false, misses: 1, goldRepeat: false, was: null };
    const none = { ...won, tier: 0 as const, coins: 0 };

    const cardWin = await render(learnCard, { end: won, name: 'Стрелки', goldTime: '0:20', staticMotion: false });
    expect(cardWin).toContain('medal-pop');
    const cardNone = await render(learnCard, { end: none, name: 'Стрелки', goldTime: '0:20', staticMotion: false });
    expect(cardNone).not.toContain('medal-pop');
    const cardStatic = await render(learnCard, { end: won, name: 'Стрелки', goldTime: '0:20', staticMotion: true });
    expect(cardStatic).not.toContain('medal-pop');

    const endWin = await render(learnEnd, { end: won, name: 'Стрелки', goldTime: '0:20', staticMotion: false });
    expect(endWin).toContain('medal-pop');
    const endNone = await render(learnEnd, { end: none, name: 'Стрелки', goldTime: '0:20', staticMotion: false });
    expect(endNone).not.toContain('medal-pop');
    const endStatic = await render(learnEnd, { end: won, name: 'Стрелки', goldTime: '0:20', staticMotion: true });
    expect(endStatic).not.toContain('medal-pop');

    const tourBase = { emblem: 1, n: 1, kind: 'number', marks: [true, true, true, false], canFix: false, canRetake: false, repeat: false, last: null, fail: '' };
    const tourWin = await render(tourResult, { ...tourBase, view: { medal: 2, first: 3, size: 4, missed: [3], knower: 3, newPart: null, emblemN: 1, emblemDone: false }, staticMotion: false });
    expect(tourWin).toContain('medal-pop');
    const tourFail = await render(tourResult, { ...tourBase, view: { medal: 0, first: 1, size: 4, missed: [1, 2, 3], knower: 1, newPart: null, emblemN: 0, emblemDone: false }, staticMotion: false });
    expect(tourFail).not.toContain('medal-pop');
    const tourStatic = await render(tourResult, { ...tourBase, view: { medal: 2, first: 3, size: 4, missed: [3], knower: 3, newPart: null, emblemN: 1, emblemDone: false }, staticMotion: true });
    expect(tourStatic).not.toContain('medal-pop');

    const tokens = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');
    expect(tokens).toContain('.medal-pop');
    expect(tokens).toContain('@keyframes medal-pop');
    expect(tokens).toContain('var(--motion-k, 1)');
  });

  it('К13 Момент 24: MatchScene выводит город клуба игрока (us.city) под названием команды', async () => {
    // Ловит: пропал вывод us.city на карточке нашей команды в MatchScene или рисуется пустой тег city.
    const view = viewOf(at(3, { outcomes: `${warmOf(3)}g` }));
    const kit = clubDef.empty().kit;
    const base = {
      view, kit, rivalKit: kit,
      rival: { name: 'Стриж', city: 'Тверь' }, width: 1024, layout: 'jcuken-win', intro: false, shout: null, bump: null,
    };
    const withCity = await render(scene, { ...base, us: { name: 'Заря', city: 'Барнаул', backName: 'САША', backNumber: 7 } });
    expect(withCity).toMatch(/<b class="name"[^>]*>Заря<\/b>[\s\S]*?<span class="city"[^>]*>Барнаул<\/span>/);
    const noCity = await render(scene, { ...base, us: { name: 'Заря', backName: 'САША', backNumber: 7 } });
    expect(noCity).not.toContain('Барнаул');
  });
  it('К13 К2 Момент 15: MatchScene на длинном имени «Мокрые Метеориты» держит симметричную сетку .board, .tname и отступы .side', async () => {
    const html = await render(scene, { view: viewOf(at(3, { outcomes: '' })), kit: clubDef.empty().kit, rivalKit: clubDef.empty().kit, us: { name: 'Мокрые Метеориты', city: 'Барнаул', backName: 'САША', backNumber: 7 }, rival: { name: 'Стриж', city: 'Тверь' }, width: 1024, layout: 'jcuken-win', intro: false, shout: null, bump: null });
    expect(html).toMatch(/<span class="team"[^>]*>[\s\S]*?<span class="tname"[^>]*>Мокрые Метеориты<\/span><\/span>/);
    expect([/\.board\s*\{[^}]*width:\s*min\(820px,\s*calc\(var\(--stage-work-w,\s*100%\)\s*-\s*24px\)\)[^}]*grid-template-columns:\s*136px minmax\(0,\s*1fr\) auto minmax\(0,\s*1fr\) 136px/, /\.team\s*\{[^}]*min-width:\s*0/, /\.team\.r\s*\{[^}]*justify-self:\s*start/, /\.mini\s*\{[^}]*flex:\s*none/, /\.tname\s*\{[^}]*overflow:\s*hidden[^}]*text-overflow:\s*ellipsis/, /\.side\s*\{[^}]*box-sizing:\s*border-box[^}]*padding:\s*0 10px/, /\.name\s*\{[^}]*overflow-wrap:\s*break-word/].every((re) => re.test(readFileSync(new URL('../../src/screens/match/matchScene.css', import.meta.url), 'utf8')))).toBe(true);
  });

  it('К13 073-Т2: MatchScene в разминке показывает «Бей пальцем:», при 0 ошибок нет .err/.miss, при ошибке — .c.cur.err и .c.done.miss', async () => {
    // Ловит: скрытие «Бей пальцем:» в разминке, шум .err/.miss на чистой строке Э1.03 и пропажу подсветки ошибок.
    const kit = clubDef.empty().kit;
    const warmView = viewOf(at(3, { outcomes: '' }));
    const common = {
      kit, rivalKit: kit, us: { name: 'Заря', backName: 'САША', backNumber: 7 },
      rival: { name: 'Стриж', city: '' }, width: 1024, layout: 'jcuken-win', intro: false, shout: null, bump: null, staticMotion: true,
    };
    const warmHtml = await render(scene, { ...common, view: warmView });
    expect(warmHtml).toContain(ru.match.status.finger);
    expect(warmHtml).toContain(warmView.target!.finger);

    const cleanView = viewOf(at(3, { outcomes: warmOf(3) }));
    const cleanHtml = await render(scene, { ...common, view: cleanView });
    expect(cleanHtml).toContain(ru.match.status.zone.goal);
    expect(cleanHtml).toContain('class="b goal-b"');
    expect(cleanHtml).toContain('class="save-dot"');
    expect(cleanHtml).not.toMatch(/class="[^"]*\berr\b/);
    expect(cleanHtml).not.toMatch(/class="[^"]*\bmiss\b/);

    const errView = {
      ...cleanView,
      typed: { text: 'ао вл', pos: 2, err: true, missed: [0], errSeq: 1 },
      attackStatus: attackStatusOf(2, { goalMax: 0, concedeMin: 3 }),
    };
    const errHtml = await render(scene, { ...common, view: errView });
    expect(errHtml).toMatch(/class="(?=[^"]*\bc\b)(?=[^"]*\bdone\b)(?=[^"]*\bmiss\b)[^"]*"/);
    expect(errHtml).toMatch(/class="(?=[^"]*\bc\b)(?=[^"]*\bcur\b)(?=[^"]*\berr\b)[^"]*"/);
    expect(errHtml).toContain(ru.match.status.zone.danger);

    const css = readFileSync(new URL('../../src/screens/match/matchScene.css', import.meta.url), 'utf8');
    expect(css).toContain('@keyframes err-shake');
    expect(css).toContain('.row .c.cur.err');
    expect(css).toContain('.row .c.done.miss');
  });

  it('К13 073-Т2: KeyboardHands рендерит коралловый блик .key.wrong в нижнем регистре и пульс кольца .pulse-ring при fingerPulse', async () => {
    // Ловит: пропажу блика неверной клавиши, нарушение [letter-case] (заглавные на клавише) и отсутствие пульса на основном ряду.
    const clean = await render(keyboardHands, { layout: 'jcuken-win', target: 'KeyF', typing: true, staticMotion: true });
    expect(clean).not.toContain('key wrong');
    expect(clean).not.toContain('pulse-ring');

    const withErr = await render(keyboardHands, {
      layout: 'jcuken-win', target: 'KeyF', wrong: 'KeyZ', wrongSeq: 1, fingerPulse: true, typing: true, staticMotion: true,
    });
    expect(withErr).toContain('class="key wrong"');
    expect(withErr).toMatch(/<g[^>]*class="key wrong"[\s\S]*?>я<\/text>/);
    expect(withErr).toContain('class="pulse-ring"');
  });
});

describe('К13 Момент 8: физический Space и защита 250 мс для Enter в вердикте пенальти', () => {
  it('К13 Момент 8: e.code === Space продолжает вердикт независимо от e.key; Enter защищён 250 мс и repeat', () => {
    // Ловит: проверка только e.key === " " ломает Пробел при нестандартной раскладке; удержанный/ранний Enter проскакивает вердикт.
    let clock = 1000;
    let doneAt = 1000;
    let afterCalls = 0;
    const handler = createMatchKeyHandler({
      run: shallowRef({ overlay: 'none' } as unknown as Parameters<typeof createMatchKeyHandler>[0]['run']['value']),
      started: ref(true),
      finished: ref(false),
      phase: computed(() => 'penalty'),
      flow: ref({ stage: 'done' } as unknown as NonNullable<Parameters<typeof createMatchKeyHandler>[0]['flow']['value']>),
      shown: ref(quiet()),
      seriesActive: computed(() => false),
      warmOpen: computed(() => false),
      learnActive: computed(() => false),
      soundOn: ref(true),
      now: () => clock,
      act: () => undefined,
      start: () => undefined,
      secondHalf: () => undefined,
      answerPenalty: () => undefined,
      afterPenalty: () => { afterCalls++; },
      penaltyDoneAt: () => doneAt,
      seriesPress: () => undefined,
      applyFeed: () => undefined,
    });
    const ev = (key: string, code: string, repeat = false): KeyboardEvent => {
      let prevented = false;
      return { key, code, repeat, defaultPrevented: false, target: null, preventDefault: () => { prevented = true; }, get _prevented() { return prevented; } } as unknown as KeyboardEvent;
    };

    // Enter раньше 250 мс после вердикта не пролистывает его, но preventDefault ставит.
    clock = 1000 + PENALTY_ENTER_GUARD_MS - 1;
    const earlyEnter = ev('Enter', 'Enter');
    handler(earlyEnter);
    expect(afterCalls).toBe(0);

    // Повторное удержание (repeat: true) даже после 250 мс не пролистывает.
    clock = 1000 + PENALTY_ENTER_GUARD_MS + 100;
    handler(ev('Enter', 'Enter', true));
    expect(afterCalls).toBe(0);

    // Обычный Enter через ≥ 250 мс продолжает игру.
    handler(ev('Enter', 'Enter', false));
    expect(afterCalls).toBe(1);

    // Физический Space работает сразу (даже если e.key не ' ', и без 250-мс задержки Enter).
    doneAt = 2000;
    clock = 2010;
    handler(ev('Unidentified', 'Space', false));
    expect(afterCalls).toBe(2);
  });
});
