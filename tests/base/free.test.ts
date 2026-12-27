/** Штрафной на экране (067 Т21): связь серии с панелью, рекорд с временем, зерно и отсчёт слова. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createSSRApp, h, provide, type Component } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { renderToString } from 'vue/server-renderer';
import vue from '@vitejs/plugin-vue';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import cfg from '../../src/content/base.json';
import dict from '../../src/content/dictionary.json';
import { finishFree, freeBoards, freeChar, freeEndNote, freeFlight, freeKeyList, freeMissReasons, freeResults, freeScoreText, freeWordBar, freeWordSeconds } from '../../src/app/base/free';
import freeEndFixture from '../fixtures/accepted/game-free.end.json';
import { firstSeed, rollSeed, seriesPips, takeSeed } from '../../src/app/base/play';
import { startFree, stepFree, wordLeft, wordsFor, type FreeMiss } from '../../src/engine/base/games/free';
import { baseDef, type Base } from '../../src/engine/base/section';
import { ru } from '../../src/i18n/ru';

const key = (k: string) => ({ kind: 'key' as const, key: k });
const tick = { kind: 'tick' as const };

describe('К21 · Штрафной на экране (067 Т21)', () => {
  const keys = ['а', 'о', 'в', 'л'];
  const words = dict.ru.words;
  const day = '2026-11-19';
  /** Раздел `base` сеанса и запись: сохранённые патчи копятся в `saved`. */
  const saver = (base: Base) => {
    const saved: Base[] = [];
    return { sections: { base: { data: base } }, saved, save: (patch: Record<string, unknown>) => { saved.push(patch.base as Base); return { ok: true }; } };
  };
  const withRecord = (n: number, t: number): Base => ({ ...baseDef.empty(), records: { free: { n, t, day: '2026-11-10' } } });

  it('Р286 фикстура итога Э4.36/Э4.46: у всех трёх промахов есть причины на своих местах, счёт совпадает с голами', () => {
    const { results, end } = freeEndFixture.base.free;
    const misses = freeEndFixture.base.free.misses as FreeMiss[];
    expect(results.filter((goal) => !goal)).toHaveLength(3);
    expect(misses).toHaveLength(3);
    expect(freeMissReasons(results, misses)).toEqual([undefined, 'letter', undefined, 'time', 'letter']);
    expect(end.score).toBe(results.filter(Boolean).length);
  });

  it('Р286 пять отметок итога: свои классы без перехвата стилями Карты, колонки ≥ 40 px и подписи 12 px без переноса', () => {
    const source = readFileSync(new URL('../../src/screens/free/FreePips.vue', import.meta.url), 'utf8');
    expect(source).toContain('class="free-pips"');
    expect(source).toContain('class="free-pip"');
    expect(source).not.toMatch(/class="pips"|class="pip"/);
    expect(source).toMatch(/\.free-pips\.big\s*\{[^}]*width:\s*100%;[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(5,\s*minmax\(40px,\s*1fr\)\)/s);
    expect(source).toMatch(/\.why\s*\{[^}]*font-size:\s*12px;[^}]*white-space:\s*nowrap;/s);
  });

  it('К21 ряд ударов: гол и мяч в стенку — по смене удара; последний удар закрывает серию', () => {
    const a = startFree({ keys, words }, 2);
    const word = a.words[0] as string;
    let s = a;
    for (const c of word) s = stepFree(s, key(c), 100);
    expect(freeResults([], a, s)).toEqual([true]);
    expect(freeResults([true], a, stepFree(a, tick, 5))).toEqual([true]); // шаг без смены удара ряд не меняет
    expect(freeResults([true], a, stepFree(a, key('я'), 100))).toEqual([true, false]);
    let last = a;
    let res: boolean[] = [];
    for (let i = 0; i < cfg.free.shots; i++) {
      const n = stepFree(last, key('я'), 100 + i);
      res = freeResults(res, last, n);
      last = n;
    }
    expect(last.over).toBe(true);
    expect(res).toEqual([false, false, false, false, false]);
  });

  it('К21 мишени: слово удара и два следующих, в конце серии меньше; мяч по набранным буквам — от ноги до 0,72 дуги', () => {
    const w = ['а', 'б', 'в', 'г', 'д'];
    expect(freeBoards(w, 0)).toEqual(['а', 'б', 'в']);
    expect(freeBoards(w, 3)).toEqual(['г', 'д']);
    expect(freeBoards(w, 4)).toEqual(['д']);
    expect(freeFlight(0, 3)).toBe(0);
    expect(freeFlight(2, 3)).toBeCloseTo(0.48, 5);
    expect(freeFlight(1, 3)).toBeLessThan(freeFlight(2, 3));
    expect(freeFlight(5, 3)).toBeCloseTo(0.72, 5);
    expect(freeFlight(0, 0)).toBe(0);
  });

  it('К21 клавиша удара: любая буква по месту клавиши, не знак и не повтор', () => {
    expect(freeChar({ code: 'KeyF' })).toBe('а');
    expect(freeChar({ code: 'KeyG' })).toBe('п'); // не выученная тоже буква: промах решает движок
    expect(freeChar({ code: 'Digit1' })).toBeNull();
    expect(freeChar({ code: 'KeyF', repeat: true })).toBeNull();
    expect(freeChar({ code: 'ShiftLeft' })).toBeNull();
  });

  it('К21 клавиши в панели: в порядке клавиатуры (фыва олдж), не в порядке урока, строчные (072 Т37)', () => {
    expect(freeKeyList(['а', 'о', 'в', 'л', 'ы', 'д', 'ф', 'ж'])).toEqual(['ф', 'ы', 'в', 'а', 'о', 'л', 'д', 'ж']);
    expect(freeKeyList(['к', 'а', 'ф'])).toEqual(['ф', 'а', 'к']);
  });

  it('К21 рекорд со временем: первая серия пишет голы и секунды (рекорд и последняя игра), 0 монет', () => {
    const r = saver(baseDef.empty());
    const end = finishFree(r.sections, r.save, 4, 21, 'f1', day);
    expect(end).toMatchObject({ score: 4, record: 'first', best: 4, t: 21, bestT: 21, prevT: 0, unsaved: false });
    const b = r.saved[0] as Base;
    expect(b.records.free).toEqual({ n: 4, t: 21, day });
    expect(b.lastN.free).toEqual({ n: 4, t: 21 });
    expect(b.today).toBe(1);
    expect(baseDef.check(b)).toEqual([]);
  });

  it('К21 равные голы: быстрее — рекорд побит, медленнее — прежний; рекорд хранит и время', () => {
    const fast = saver(withRecord(3, 40));
    expect(finishFree(fast.sections, fast.save, 3, 31, 'f2', day)).toMatchObject({ record: 'beaten', best: 3, t: 31, bestT: 31, prev: 3, prevT: 40 });
    expect(fast.saved[0]?.records.free).toMatchObject({ n: 3, t: 31 });
    const slow = saver(withRecord(3, 40));
    expect(finishFree(slow.sections, slow.save, 3, 55, 'f3', day)).toMatchObject({ record: 'same', best: 3, bestT: 40, t: 55 });
    expect(slow.saved[0]?.records.free).toMatchObject({ n: 3, t: 40 });
    const more = saver(withRecord(3, 40));
    expect(finishFree(more.sections, more.save, 4, 99, 'f4', day).record).toBe('beaten');
  });

  it('К21 строка итога: первый рекорд с числом и временем, побит — «было …», не побит — рекорд, не записан — причина', () => {
    const first = saver(baseDef.empty());
    const e1 = finishFree(first.sections, first.save, 4, 21, 'n1', day);
    expect(freeEndNote(e1, '')).toBe('Раньше рекорда не было — теперь он твой: 4 из 5 · 0:21. Монет за игры на интерес нет — награда рекорд.');
    const beaten = saver(withRecord(3, 40));
    expect(freeEndNote(finishFree(beaten.sections, beaten.save, 4, 30, 'n2', day), '')).toContain('было 3 из 5 · 0:40.');
    const same = saver(withRecord(4, 25));
    expect(freeEndNote(finishFree(same.sections, same.save, 3, 30, 'n3', day), '')).toContain('До рекорда 4 из 5 · 0:25.');
    const lost = { sections: { base: { data: baseDef.empty() } }, save: () => ({ ok: false }) };
    const e4 = finishFree(lost.sections, lost.save, 4, 21, 'n4', day);
    expect(e4.unsaved).toBe(true);
    expect(freeEndNote(e4, 'Нет места.')).toContain('Нет места.');
    expect(freeEndNote(e4, 'Нет места.')).not.toContain('рекорд');
    expect(freeScoreText(4, 21)).toBe('4 из 5 · 0:21');
  });
  it('К21 первая серия без голов: рекорда не было — в итоге только «монет нет», без «До рекорда 0 из 5 · 0:00»', () => {
    const r = saver(baseDef.empty());
    const end = finishFree(r.sections, r.save, 0, 0, 'z1', day);
    expect(end).toMatchObject({ score: 0, record: 'same', prev: 0, unsaved: false });
    expect(freeEndNote(end, '')).toBe(ru.base.keepy.noCoins);
    expect(freeEndNote(end, '')).not.toContain('До рекорда');
    // с прежним рекордом «До рекорда» остаётся: ноль к нему ближе не делает
    const old = saver(withRecord(3, 40));
    expect(freeEndNote(finishFree(old.sections, old.save, 0, 10, 'z2', day), '')).toContain('До рекорда 3 из 5 · 0:40.');
  });

  it('К21 не записан, но счёт лучше рекорда: «Итог не записан» и причина, ни «было …», ни «побил»', () => {
    const lost = { sections: { base: { data: withRecord(3, 40) } }, save: () => ({ ok: false }) };
    const end = finishFree(lost.sections, lost.save, 4, 30, 'u1', day);
    expect(end).toMatchObject({ unsaved: true, record: 'beaten' });
    const note = freeEndNote(end, 'Нет места.');
    expect(note).toBe(`${ru.learn.end.saveFail} Нет места.`);
    expect(note).not.toContain('было');
  });

  it('К21 ряд точек серии: сыгранные — гол/мимо, текущий — «now» только в игре, остальные пусты (общий у Штрафного и Вратаря)', () => {
    expect(seriesPips([true, false], 5, true, 'goal')).toEqual(['goal', 'miss', 'now', '', '']);
    expect(seriesPips([true, false], 5, false, 'goal')).toEqual(['goal', 'miss', '', '', '']);
    expect(seriesPips([], 3, true, 'save')).toEqual(['now', '', '']);
    expect(seriesPips([true, true, true], 3, true, 'save')).toEqual(['save', 'save', 'save']);
  });

  it('К21 мишени на старте: слова зерна, которое раздаст игра, — те же, что в серии', () => {
    const ks = ['а', 'о', 'в', 'л', 'ы', 'д'];
    expect(freeBoards(wordsFor(ks, 12345, words), 0)).toEqual(startFree({ keys: ks, words }, 12345).words.slice(0, 3));
  });

  it('К22 Р261 зерно партии: первое — зерно кадра стенда, иначе по часам; партия берёт разыгранное заранее, следующее — из него; слова старта = слова серии', () => {
    expect(firstSeed(54, 1_700_000_000_000)).toBe(54);
    expect(firstSeed(undefined, 1000)).toBe(rollSeed(1000, 0));
    const first = firstSeed(undefined, 5000);
    const a = takeSeed(first, 7000);
    expect(a.seed).toBe(first);
    expect(a.next).toBe(rollSeed(7000, first));
    const ks = ['а', 'о', 'в', 'л', 'ы', 'д'];
    expect(freeBoards(wordsFor(ks, first, words), 0)).toEqual(startFree({ keys: ks, words }, a.seed).words.slice(0, 3));
  });

  it('К22 Р268 отсчёт слова: полоска убывает за wordMs, в последние warnMs — тревога; серия кончена — полоски нет; число секунд — из контента', () => {
    const s = startFree({ keys, words }, 2, 1000);
    expect(freeWordSeconds).toBe(cfg.free.wordMs / 1000);
    expect(wordLeft(s, 1000)).toBe(cfg.free.wordMs);
    expect(freeWordBar(s, 1000)).toEqual({ left: 1, hot: false });
    expect(freeWordBar(s, 1000 + cfg.free.wordMs / 2)).toEqual({ left: 0.5, hot: false });
    expect(freeWordBar(s, 1000 + cfg.free.wordMs - cfg.free.warnMs)?.hot).toBe(true);
    expect(freeWordBar(s, 1000 + cfg.free.wordMs + 500)).toEqual({ left: 0, hot: true });
    expect(freeWordBar(null, 0)).toBeNull();
    expect(freeWordBar({ ...s, over: true }, 0)).toBeNull();
  });
});

describe('К13 (06.12 п. 4) Free: честный регистр слов-мишеней', () => {
  let server: ViteDevServer;
  let freeComp: Component;

  beforeAll(async () => {
    server = await createServer({
      root: fileURLToPath(new URL('../..', import.meta.url)), configFile: false, plugins: [vue()], define: { __NEXT_TOOLS__: true },
      appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null },
    });
    freeComp = (await server.ssrLoadModule('/src/screens/free/Free.vue')).default as Component;
  });
  afterAll(async () => void (await server.close()));

  it('К13 (06.12 п. 4) Free: мишени сохраняют строчные «ао» и заглавные «АО» без принудительного верхнего регистра', async () => {
    // Ловит: `.map((w) => w.toUpperCase())` на словах-мишенях Штрафного.
    const app = createSSRApp({
      setup() {
        provide('kk-base-stand', () => ({ free: { phase: 'play', words: ['ао', 'АО', 'аО'], typed: 1, results: [], misses: [], time: 0 } }));
        return () => h(freeComp, { keys: 'а о', lesson: 1 });
      },
    });
    app.use(createRouter({ history: createMemoryHistory(), routes: [] }));
    const html = await renderToString(app);
    const words = [...html.matchAll(/<tspan[^>]*>([^<]*)<\/tspan><tspan[^>]*>([^<]*)<\/tspan>/g)].map((m) => `${m[1] ?? ''}${m[2] ?? ''}`);
    expect(words).toEqual(['ао', 'АО', 'аО']);
  });

  it('К1 (077-Р1) KeeperScene: все 3 позы постоянно смонтированы с opacity:0 (без display:none), левый прыжок (<4) зеркалит спрайт, spot и тень', async () => {
    const keeperScene = (await server.ssrLoadModule('/src/screens/keeper/KeeperScene.vue')).default as Component;
    const { KEEPER_H, sectorX } = (await server.ssrLoadModule('/src/screens/keeper/keeperGeo.ts')) as { KEEPER_H: number; sectorX: (i: number) => number };
    const sectors = ['ф', 'ы', 'в', 'а', 'о', 'л', 'д', 'ж'].map((key) => ({ key, open: true }));
    const baseProps = { sectors, target: null, flight: 0, ours: '#2d7a3e', rival: '#c43a2b', who: 'САША 7', striker: false, strikerText: '', sign: null };
    const renderScene = (p: { pose: 'ready' | 'dive' | 'joy'; diveTo: number | null }) => renderToString(createSSRApp({
      render: () => h(keeperScene, { ...baseProps, ...p }),
    }));

    const readyHtml = await renderScene({ pose: 'ready', diveTo: null });
    const sprites = [...readyHtml.matchAll(/<svg[^>]*class="[^"]*\bsp\b[^"]*"[^>]*>/g)].map((m) => m[0]);
    expect(sprites).toHaveLength(3);
    expect(sprites.filter((s) => s.includes('kp-off'))).toHaveLength(2);
    expect(readyHtml).not.toContain('display:none');
    expect(readyHtml).not.toContain('display: none');

    const checkDive = async (diveTo: number, left: boolean) => {
      const html = await renderScene({ pose: 'dive', diveTo });
      const sign = left ? 1 : -1;
      if (left) expect(html, `diveTo=${diveTo}`).toMatch(/transform:\s*scaleX\(-1\)/);
      else expect(html, `diveTo=${diveTo}`).not.toMatch(/transform:\s*scaleX\(-1\)/);
      const tagX = Number(html.match(/class="tag"[^>]*style="[^"]*left:\s*([0-9.-]+)px/)?.[1]);
      expect(tagX, `diveTo=${diveTo} tag`).toBeCloseTo(sectorX(diveTo) + 28 * sign, 1);
      const shadowX = Number(html.match(/class="sh"[^>]*style="[^"]*left:\s*([0-9.-]+)px/)?.[1]);
      expect(shadowX, `diveTo=${diveTo} shadow`).toBeCloseTo(sectorX(diveTo) + 10 * sign - KEEPER_H * 0.45, 1);
    };
    await checkDive(1, true);
    await checkDive(3, true);
    await checkDive(4, false);
    await checkDive(6, false);

    const sceneSrc = readFileSync(new URL('../../src/screens/keeper/KeeperScene.vue', import.meta.url), 'utf8');
    expect(sceneSrc).toMatch(/\.kp-off\s*\{[^}]*opacity:\s*0;[^}]*pointer-events:\s*none;/);
    expect(sceneSrc).not.toContain('v-show');
  });

  it('К1 (077-Р1) Кнопки итога 5 игр Базы: равная ширина «На Базу · Esc» и «Ещё раз · Enter» без бага :first-child', () => {
    const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
    for (const f of ['src/screens/fun/FunEndTail.vue', 'src/screens/memo/Memo.vue', 'src/screens/mini/Mini.vue']) {
      expect(read(f), f).not.toContain(':first-child');
    }
    const btns = read('src/screens/fun/FunEndButtons.vue');
    expect(btns).toContain('class="fun-end-btns"');
    expect(btns).toMatch(/width:\s*100%/);
    const wideW = Number(btns.match(/\.fun-end-btns\.wide\s*\{[^}]*width:\s*(\d+)px/)?.[1]);
    expect(wideW).toBeGreaterThanOrEqual(260);
    expect(wideW).toBeLessThanOrEqual(300);
    expect(read('src/screens/memo/Memo.vue')).toMatch(/<FunEndButtons[^>]*\bwide\b/);
    expect(read('src/screens/mini/Mini.vue')).toMatch(/<FunEndButtons[^>]*\bwide\b/);
  });
});
