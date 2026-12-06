/**
 * Стенд кадров матча (065 Т9г): `frameRun` доигрывает матч верной печатью по строке исходов — чистая функция, без браузера.
 */
import { fileURLToPath } from 'node:url';
import { createSSRApp, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import vue from '@vitejs/plugin-vue';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { courseLessons, dictionary } from '../course/yard';
import { frameRun } from '../../src/app/match/frame';
import { buildStart } from '../../src/app/match/run';
import type { RunningMatch } from '../../src/engine/match';
import { viewOf, withPenaltySheet, withShow } from '../../src/screens/match/view';
import { cupSceneProps } from '../../src/app/cup/groupView';
import { TEAMS } from '../../src/engine/cup';
import { clubDef } from '../../src/engine/club/section';
import type { CupMatchInfo } from '../../src/app/cup/run';
import { rivalName } from '../../src/app/home/texts';
import { nextHelpStep } from '../../src/components/keyboard/handsHelpSteps';
import { ru } from '../../src/i18n/ru';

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

  it('К-Т9г: разминка + «ggc» — атака 4 из 4 первого тайма, счёт 2 : 1 (Э1.03)', () => {
    const warm = warmOf(3);
    const s = at(3, { outcomes: `${warm}ggc` });
    expect(s.phase).toBe('half1');
    expect(s.score).toEqual({ me: 2, opp: 1 });
    expect(viewOf(s).detail).toBe('Атака 4 из 4');
    expect(s.log.map((a) => a.outcome)).toEqual([...Array.from({ length: warm.length }, () => null), 'goal', 'goal', 'concede']);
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

  it('К13 Э1.16, 29, 30: исходы на весь первый тайм («gggc») с toBreak — перерыв со счётом 3 : 1, а не второй тайм', () => {
    // Ловит: `frameRun` проходит перерыв внутри строки исходов и бросает «no break before phase half2» — кадр стенда «Ой, что-то сломалось».
    const s = at(3, { outcomes: `${warmOf(3)}gggc`, toBreak: true });
    expect(s.phase).toBe('break');
    expect(s.score).toEqual({ me: 3, opp: 1 });
  });

  it('К13: исход после перерыва с toBreak — ошибка, а не молчаливая потеря', () => {
    // Ловит: `toBreak` обрезает лишние исходы (`gggcgg`) без ошибки — кадр собирается не с тем, что записано в фикстуре.
    expect(() => at(3, { outcomes: `${warmOf(3)}gggcgg`, toBreak: true })).toThrow(/after break/);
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

  beforeAll(async () => {
    // SSR через настоящий SFC-компилятор, без браузера и сетевого dev-сервера.
    server = await createServer({
      root: fileURLToPath(new URL('../..', import.meta.url)), configFile: false, plugins: [vue()], define: { __NEXT_TOOLS__: true },
      appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null },
    });
    intro = (await server.ssrLoadModule('/src/components/cup/CupIntro.vue')).default as Component;
    scene = (await server.ssrLoadModule('/src/screens/match/MatchScene.vue')).default as Component;
    handsHelp = (await server.ssrLoadModule('/src/components/keyboard/HandsHelpModal.vue')).default as Component;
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
});
