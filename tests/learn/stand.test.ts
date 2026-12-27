/**
 * Стенд учебных игр 1–4 (067 Т17, К-Г, кадры Э8.01–12, 28): фикстуры `learn-*` собираются в окно через `learnStandOf` → `frameFlow`,
 * Другая подготовка, чем в `learn.test.ts`: готовые фикстуры стенда. У теста строка «Ловит:».
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { createServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSSRApp, h, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { clientToLocal } from '../../src/components/paper/paper';
import { ru } from '../../src/i18n/ru';
import { isFormsPlay } from '../../src/app/learn/run';
import { endOf, endPrimary, leadOf, stakeOf, type EndModel } from '../../src/app/learn/view';
import { rivalBodyOf } from '../../src/engine/club/rival';
import { rivalOf } from '../../src/engine/cup/teams';
import { finishLearn, type LearnSave } from '../../src/engine/learn/finish';
import { inputTab, startTab } from '../../src/engine/learn/games/tab';
import { learnDef } from '../../src/engine/learn/section';
import { startLearn, stepLearn } from '../../src/engine/learn/steps';
import { stadiumDef } from '../../src/engine/home/section';
import { walletDef } from '../../src/engine/rewards/section';
import { schoolDef } from '../../src/engine/school/section';
import { learnStandOf } from '../../src/screens/dev/learnStand';
import { loadStandFixture } from '../../src/screens/frame/frameFixture';
import type { FrameFixture } from '../../src/screens/frame/frameSession';

const files = import.meta.glob<FrameFixture>('../fixtures/accepted/learn-*.json', { eager: true, import: 'default' });
const all = Object.entries(files).map(([path, fx]) => [path.replace(/^.*\/|\.json$/g, ''), fx] as const);
const GAMES = ['arrows', 'mouse', 'tab', 'puzzle', 'pick', 'board', 'sheet', 'pairs'];
/** Итог кадров Э8: «Табло» — бронза с тремя промахами, «Пары» — золото на повторе (монет нет, рекорд), остальные — серебро с одним промахом. */
const END: Record<string, { step: number; misses: number; record: boolean }> = { board: { step: 1, misses: 3, record: false }, pairs: { step: 3, misses: 0, record: true } };

describe('К4: стенд учебных игр 1–8 (067 Т17, Т18)', () => {
  it('К4: фикстуры — восемь игр × старт, игра, итог и старт на Базе; каждая собирается в окно нужного шага', () => {
    // Ловит: кадр Э8 снимается без окна (игра не открылась по разделам фикстуры, пустая очередь) или не в том шаге: «игра» показывает старт, «итог» — игру.
    const ids = GAMES.flatMap((g) => ['start', 'play', 'end'].map((s) => `learn-${g}.${s}`));
    expect(all.map(([id]) => id).sort()).toEqual([...ids, 'learn-arrows.start-base'].sort());
    for (const [id, fx] of all) {
      const st = learnStandOf(fx);
      expect(st, id).not.toBeNull();
      expect(st!.flow.step, id).toBe(fx.learn!.step);
      expect(st!.flow.place, id).toBe(fx.learn!.place);
      expect(st!.flow.play === null, id).toBe(fx.learn!.step === 'start');
    }
  });

  it('К4: «игра» — один промах и время с листа; «итог» — серебро с готовым видом; «старт» первого раза — без прежней ступени', () => {
    // Ловит: промахи и время кадра не доходят до окна (красная полоса и «0:21» не те), итог без вида награды, метка «новое» не там.
    for (const g of GAMES) {
      const play = learnStandOf(files[`../fixtures/accepted/learn-${g}.play.json`]!)!;
      expect(play.flow.play!.s.misses, g).toBe(1);
      expect(play.miss, g).not.toBeNull();
      const end = learnStandOf(files[`../fixtures/accepted/learn-${g}.end.json`]!)!;
      const want = END[g] ?? { step: 2, misses: 1, record: false };
      expect(end.flow.view, g).toMatchObject({ step: want.step, record: want.record, ...(want.step === 3 ? { coins: 0 } : {}) });
      expect(end.flow.run!.misses, g).toBe(want.misses);
      expect(end.flow.run!.ms, g).toBe(end.flow.view!.ms);
      expect(learnStandOf(files[`../fixtures/accepted/learn-${g}.start.json`]!)!.before, g).toEqual({ step: 0, best: null });
    }
  });

  it('К4: Э8.28 — старт повтором на Базе: «Пас стрелками» на серебре, лучшее 0:41, урок 6', () => {
    // Ловит: кадр Базы строится как первый раз (метка «новое», ставка «первые 2 монеты») — раздел `learn` из фикстуры не дошёл до окна.
    const st = learnStandOf(files['../fixtures/accepted/learn-arrows.start-base.json']!)!;
    expect(st.before).toEqual({ step: 2, best: 41000 });
    expect(st.flow.place).toBe('base');
    expect(st.stake).toBe(1);
    expect(learnStandOf(files['../fixtures/accepted/learn-arrows.start.json']!)!.stake).toBe(2);
  });

  it('К4: итог в перерыве зовёт «Второй тайм», итог на Базе — «Ещё раз», «Второго тайма» там нет', () => {
    // Ловит: итог на Базе ведёт в матч (кнопка «Второй тайм» вне перерыва), итог в перерыве теряет её.
    const fx = files['../fixtures/accepted/learn-arrows.end.json']!;
    expect(endPrimary(learnStandOf(fx)!.flow.place)).toBe('second');
    expect(endPrimary(learnStandOf({ ...fx, learn: { ...fx.learn!, place: 'base' } })!.flow.place)).toBe('again');
  });

  it('К13 Р142: Э8.25/.26 — две верные связи, затем правый указательный ошибочно на Ж вместо О, четвёртая строка свободна', () => {
    // Ловит: оснастка сначала связывает три строки верно, а промах ставит на четвёртой и на уже занятую клавишу А.
    const st = learnStandOf(files['../fixtures/accepted/learn-pairs.play.json']!)!;
    const play = st.flow.play!;
    expect(isFormsPlay(play) && play.s.input.kind === 'match' ? play.s.input.value : []).toEqual([3, 0, 1, null]);
    expect(play.s.misses).toBe(1);
    expect(st.miss).toMatchObject({ kind: 'formsLink', text: 'Неверная линия: правый указательный — на о, не на ж' });
  });

  it('К13 Р93/Р144: Э8.27 — итог повтора на Базе после золота, прежний рекорд 0:48 и ноль монет', async () => {
    // Ловит: DEV-фикстура возвращает перерыв или серебро до игры — вместо рекорда появляются монеты и «Второй тайм».
    const fx = (await loadStandFixture('learn-pairs.end'))!;
    const st = learnStandOf(fx)!;
    expect(fx.route).toBe('/base');
    expect(st.flow.place).toBe('base');
    expect(st.before).toEqual({ step: 3, best: 48000 });
    expect(endOf(st.flow, st.before)).toMatchObject({ tier: 3, coins: 0, ms: 44000, best: 44000, record: true, goldRepeat: true, was: 48000 });
    expect(endPrimary(st.flow.place)).toBe('again');
  });

  it('К13 Р166: кадр «Пар» — четыре пальца кадра (мизинец и указательный левой, указательный и мизинец правой), «Отбора» — игроки В, А, О; ставка игр 5–8 на старте — +3', () => {
    // Ловит: зерно фикстуры потеряно (кадр снова со случайными пальцами и игроками), ставка стенда снова «+5» (скорость не по норме игры).
    const pairs = learnStandOf(files['../fixtures/accepted/learn-pairs.play.json']!)!.flow.play!;
    const a = isFormsPlay(pairs) ? pairs.s.tasks[0]!.answer : null;
    expect(a?.kind === 'match' ? a.left : []).toEqual(['lp', 'li', 'ri', 'rp']);
    const pick = learnStandOf(files['../fixtures/accepted/learn-pick.start.json']!)!.flow.play ?? learnStandOf(files['../fixtures/accepted/learn-pick.play.json']!)!.flow.play!;
    const q = isFormsPlay(pick) ? pick.s.tasks[0]!.answer : null;
    expect(q?.kind === 'choice' ? q.options : []).toEqual(['Игрок «в»', 'Игрок «а»', 'Игрок «о»']);
    for (const g of ['pick', 'board', 'sheet', 'pairs']) expect(learnStandOf(files[`../fixtures/accepted/learn-${g}.start.json`]!)!.stake, g).toBe(3);
  });

  it('К13 Р105/Т21: стенд даёт окну цвет соперника урока кадра по форме клуба — цвет команды двора, при слиянии с клубом второй цвет', () => {
    // Ловит: провод цвета соперника на стенде оборван (окно берёт общий оранжевый, а не цвет команды урока) — фишки игр 1–2 не по макету; цвет не уступает форме клуба.
    for (const [id, fx] of all) {
      const club = fx.sections.club as { kit: { body: string; alt?: string } };
      expect(learnStandOf(fx)!.rivalBody, id).toBe(rivalBodyOf(rivalOf(fx.learnCtx!.lesson), club.kit));
    }
    const fx = files['../fixtures/accepted/learn-arrows.play.json']!;
    const team = rivalOf(fx.learnCtx!.lesson);
    const club = fx.sections.club as { kit: object };
    const same = { ...fx, sections: { ...fx.sections, club: { ...club, kit: { ...club.kit, body: rivalBodyOf(team, { body: '#2f9a27' }) } } } };
    expect(learnStandOf(fx)!.rivalBody).toBe(rivalBodyOf(team, { body: '#2f9a27' })); // клуб образца — зелёный: цвет команды
    expect(learnStandOf(same)!.rivalBody).not.toBe(rivalBodyOf(team, { body: '#2f9a27' })); // клуб того же цвета: соперник во втором цвете команды
  });
});

describe('К4 074 Т4 · Момент 8 (Tab) и Момент 15 (Puzzle)', () => {
  const src = (rel: string): string => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');

  it('К4 Момент 8: «Tab по защитникам» — по часовой ↻ / против часовой ↺, Tab выше Shift+Tab и касательные стрелки у фокуса', () => {
    expect(ru.learn.games.tab.does).toEqual(['по часовой ↻', 'против часовой ↺', 'пас']);
    expect(ru.learn.games.tab.how).toContain('по часовой ↻');
    expect(ru.learn.games.tab.how).toContain('против часовой ↺');
    const side = src('src/components/learn/LearnSide.vue');
    expect(side).toContain("tab: [['Tab'], ['Shift+Tab']");
    const tab = src('src/components/learn/games/Tab.vue');
    expect(tab).toContain('Tab ↻');
    expect(tab).toContain('↺ Shift+Tab');
  });

  it('К4 Момент 15: clientToLocal переводит координаты указателя в viewBox 562×320 под любым масштабом и смещением окна', () => {
    // Ловит: смещение перетаскиваемой плитки при transform/zoom модального окна на 1024×640, 1920×1080 и 2560×1080.
    expect(clientToLocal(100, 100, { left: 100, top: 100, width: 562, height: 320 }, 562, 320)).toEqual({ x: 0, y: 0 });
    expect(clientToLocal(381, 260, { left: 100, top: 100, width: 562, height: 320 }, 562, 320)).toEqual({ x: 281, y: 160 });
    expect(clientToLocal(662, 420, { left: 100, top: 100, width: 562, height: 320 }, 562, 320)).toEqual({ x: 562, y: 320 });
    expect(clientToLocal(621.5, 440, { left: 200, top: 200, width: 843, height: 480 }, 562, 320)).toEqual({ x: 281, y: 160 });
    expect(clientToLocal(0, 0, { left: 0, top: 0, width: 0, height: 0 }, 562, 320)).toEqual({ x: 0, y: 0 });
  });
});

describe('К3 (075 Т3): оплата строго за новые ступени медали 20/50/100 % и 3-е состояние итога', () => {
  const hiCtx = { now: 1000, day: '2026-12-25', lesson: 30, tour: 20, speeds: [125, 125, 125], learned: ['ф', 'ы', 'в', 'а', 'о', 'л', 'д', 'ж'] };
  const loCtx = { ...hiCtx, speeds: [5, 5, 5] };
  const save0 = (): LearnSave => ({ learn: learnDef.empty(), wallet: walletDef.empty(), school: schoolDef.empty(), stadium: stadiumDef.empty() });
  const makeRun = (misses: number, ms: number, seed: number) => {
    let r = startLearn('squad', { now: 1000 }, seed);
    for (let i = 0; i < misses; i++) r = stepLearn(r, { type: 'miss' });
    return stepLearn(r, { type: 'finish', at: 1000 + ms });
  };

  it('К13 К3: finishLearn платит разницу новых ступеней (20 → 50 → 100 %), 0 ● за повтор, 100 % за Золото с 1-й попытки и мин. 1 ● за шаг вверх', () => {
    // Ловит: фарм Бронзы/Серебра повторами (stepAll <= prev.step > 0 ●) или недоплату при ступенчатом пути против Золота сразу.
    // Ставка squad (norm=1.25) при 125 зн/мин = 600 сотых (6,00 ●)
    const b1 = finishLearn(save0(), makeRun(3, 90_000, 1), hiCtx); // 0 → Бронза (20 % = 120 → 1 ●, rest 20)
    expect(b1.view).toMatchObject({ step: 1, stepAll: 1, coins: 1 });
    expect(b1.save.learn.rest).toBe(20);

    const bRepeat = finishLearn(b1.save, makeRun(2, 85_000, 2), hiCtx); // повтор Бронзы → 0 ●, rest не тронут
    expect(bRepeat.view).toMatchObject({ step: 1, stepAll: 1, coins: 0 });
    expect(bRepeat.save.learn.rest).toBe(20);

    const s1 = finishLearn(bRepeat.save, makeRun(1, 80_000, 3), hiCtx); // Бронза → Серебро (+30 % = 180 + 20 = 200 → +2 ●, rest 0)
    expect(s1.view).toMatchObject({ step: 2, stepAll: 2, coins: 2 });
    expect(s1.save.learn.rest).toBe(0);

    const sRepeat = finishLearn(s1.save, makeRun(1, 75_000, 4), hiCtx); // повтор Серебра → 0 ●
    const sWorse = finishLearn(sRepeat.save, makeRun(3, 95_000, 5), hiCtx); // Бронза после Серебра → 0 ●
    expect(sRepeat.view!.coins).toBe(0);
    expect(sWorse.view).toMatchObject({ step: 1, stepAll: 2, coins: 0 });

    const g1 = finishLearn(sWorse.save, makeRun(0, 20_000, 6), hiCtx); // Серебро → Золото (+50 % = 300 → +3 ●)
    expect(g1.view).toMatchObject({ step: 3, stepAll: 3, coins: 3 });
    expect(g1.save.wallet.coins).toBe(6);

    const gDirect = finishLearn(save0(), makeRun(0, 20_000, 7), hiCtx); // Золото с 1-й попытки = 100 % (6 ●)
    expect(gDirect.view).toMatchObject({ step: 3, stepAll: 3, coins: 6 });

    // Малая ставка (100 сотых): каждый реальный шаг вверх даёт мин. 1 ●, повтор — 0 ●
    const lb = finishLearn(save0(), makeRun(3, 90_000, 8), loCtx);
    expect(lb.view!.coins).toBe(1);
    expect(lb.save.learn.rest).toBe(0);
    expect(finishLearn(lb.save, makeRun(3, 88_000, 9), loCtx).view!.coins).toBe(0);
    const ls = finishLearn(lb.save, makeRun(1, 80_000, 10), loCtx);
    expect(ls.view!.coins).toBe(1);
    const lg = finishLearn(ls.save, makeRun(0, 20_000, 11), loCtx);
    expect(lg.view!.coins).toBe(1);
  });

  it('К13 К3: stakeOf показывает остаток банка до Золота с минимумом 1 ● при step < 3 и 0 ● на Золоте', () => {
    // Ловит: полный банк вместо остатка на Серебре/Бронзе или «до +0 ●» при малой ставке и незакрытом Золоте.
    const learnAt = (step: number) => ({ ...learnDef.empty(), games: { squad: { step, plays: 1, best: 70_000, last: '2026-12-24' } } });
    expect(stakeOf(hiCtx, learnDef.empty(), 'squad')).toBe(6);
    expect(stakeOf(hiCtx, learnAt(1), 'squad')).toBe(4); // 80 % от 600 = 480 → 4 ●
    expect(stakeOf(hiCtx, learnAt(2), 'squad')).toBe(3); // 50 % от 600 = 300 → 3 ●
    expect(stakeOf(hiCtx, learnAt(3), 'squad')).toBe(0);
    expect(stakeOf(loCtx, learnAt(1), 'squad')).toBe(1); // 80 % от 100 = 80 → мин. 1 ●
    expect(stakeOf(loCtx, learnAt(2), 'squad')).toBe(1); // 50 % от 100 = 50 → мин. 1 ●
  });

  describe('К13 К3: LearnEnd и LearnCard — 3-е состояние повтора ступени без «+0 монет»', () => {
    let server: Awaited<ReturnType<typeof createServer>>;
    let learnEnd: Component;
    let learnCard: Component;

    beforeAll(async () => {
      server = await createServer({
        root: fileURLToPath(new URL('../..', import.meta.url)), configFile: false, plugins: [vue()], define: { __NEXT_TOOLS__: true },
        appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null },
      });
      learnEnd = (await server.ssrLoadModule('/src/components/learn/LearnEnd.vue')).default as Component;
      learnCard = (await server.ssrLoadModule('/src/components/break/LearnCard.vue')).default as Component;
    });
    afterAll(async () => void (await server.close()));

    const renderComp = (comp: Component, end: EndModel): Promise<string> =>
      renderToString(createSSRApp({ render: () => h(comp, { end, name: 'Пас стрелками', goldTime: '0:35', staticMotion: true }) }));

    it('К13 К3: при coins === 0 && !goldRepeat ни LearnEnd, ни LearnCard не выводят «+0 монет», а тексты i18n не обещают бесконечный фарм', async () => {
      const sameStep: EndModel = { tier: 2, coins: 0, ms: 42_000, best: 41_000, record: false, misses: 1, goldRepeat: false, was: 41_000 };
      const htmlEnd = await renderComp(learnEnd, sameStep);
      const htmlCard = await renderComp(learnCard, sameStep);
      expect(htmlEnd).not.toContain('+0');
      expect(htmlCard).not.toContain('+0');
      expect(htmlEnd).toContain('Медаль уже взята');
      expect(htmlCard).toContain('Медаль уже взята');

      const paidStep: EndModel = { ...sameStep, coins: 2 };
      expect(await renderComp(learnEnd, paidStep)).toContain('+2 монеты');
      expect(await renderComp(learnCard, paidStep)).toContain('+2 монеты');

      const goldStep: EndModel = { tier: 3, coins: 0, ms: 30_000, best: 30_000, record: true, misses: 0, goldRepeat: true, was: 33_000 };
      const htmlGoldEnd = await renderComp(learnEnd, goldStep);
      expect(htmlGoldEnd).toContain(ru.learn.end.zero);
      expect(htmlGoldEnd).not.toContain('+0');

      const cardPlay = await renderToString(createSSRApp({
        render: () => h(learnCard, {
          card: { kind: 'game', id: 'mouse', step: 1, best: null, stake: 3, done: null },
        }),
      }));
      expect(cardPlay).toContain('до +3');
      expect(cardPlay).toContain('за медали');

      for (const text of [ru.learn.side.stake, ru.learn.end.leadBreak, ru.learn.brk.lead.play, ru.base.learnHead]) {
        expect(text).not.toMatch(/пока нет золота|каждая .*платит/i);
      }
    });
  });
});

describe('К3 (075 Т3): «Tab по защитникам» без пинг-понга (seed = 0..999), бело-мятная цель и CoachBubble на #/base', () => {
  const src = (rel: string): string => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');

  it('К13 К3: startTab (buildDeltas) на seed = 0..999 — 0 пинг-понга, ≥ 2 Tab и ≥ 2 Shift+Tab, обход ≥ 5 разных защитников за 5 пасов', () => {
    // Ловит: пары +1/-1 и +2/-2 («туда-обратно» между 2–3 игроками), перекос в одну клавишу или зависание перебора.
    for (let seed = 0; seed < 1000; seed++) {
      let s = startTab(seed);
      expect(s.deltas, `seed=${seed}`).toHaveLength(5);
      for (let k = 1; k < s.deltas.length; k++) {
        expect(s.deltas[k], `seed=${seed} step=${k}`).not.toBe(-s.deltas[k - 1]!);
      }
      const visited = new Set<number>([s.focus]);
      const targets = new Set<number>();
      let fwd = 0;
      let back = 0;
      for (let pass = 0; pass < 5; pass++) {
        const n = s.numbers.length;
        targets.add(s.target);
        visited.add(s.target);
        const ahead = (s.target - s.focus + n) % n;
        const rev = (s.focus - s.target + n) % n;
        expect(ahead === 1 || ahead === 2 || rev === 1 || rev === 2, `seed=${seed} pass=${pass}`).toBe(true);
        if (ahead <= 2) fwd++;
        else back++;
        const step = ahead <= rev ? 'tab' : 'shiftTab';
        for (let i = 0; i < Math.min(ahead, rev); i++) s = inputTab(s, step);
        s = inputTab(s, 'enter');
      }
      expect(s.done, `seed=${seed}`).toBe(true);
      expect(s.misses, `seed=${seed}`).toBe(0);
      expect(fwd, `seed=${seed} fwd`).toBeGreaterThanOrEqual(2);
      expect(back, `seed=${seed} back`).toBeGreaterThanOrEqual(2);
      expect(targets.size, `seed=${seed} targets`).toBeGreaterThanOrEqual(5);
      expect(visited.size, `seed=${seed} visited`).toBeGreaterThanOrEqual(5);
    }
  });

  it('К13 К3: Tab.vue и Piece.vue выделяют цель бело-мятным кольцом (#fff + #6ce39a) без ТАБУ, а BaseScreen выносит CoachBubble под .bot', () => {
    // Ловит: невыделенную цель s.target в Tab.vue, жёлтое/золотое кольцо у синей фишки или наезд CoachBubble bottom:62px на 4-й ряд Базы.
    const piece = src('src/components/learn/games/Piece.vue');
    const tab = src('src/components/learn/games/Tab.vue');
    expect(piece).toContain('#6ce39a');
    expect(piece).toContain('#239b56');
    expect(piece).not.toMatch(/#ff[a-e0-9]|#f[24]c|gold|yellow/i);
    expect(tab).toContain('s.target');
    expect(tab).toContain("'target'");
    expect(tab).toContain("'ready'");

    const baseScreen = src('src/screens/base/BaseScreen.vue');
    const learnList = src('src/screens/base/LearnList.vue');
    const coachCss = src('src/styles/kit/coach.css');
    expect(baseScreen).toContain('top: 86px');
    expect(baseScreen).toContain('kb-coach-bar');
    expect(baseScreen).not.toContain('bottom: 62px');
    expect(baseScreen.indexOf('<CoachBubble')).toBeGreaterThan(baseScreen.indexOf('<div class="bot">'));
    const hdMargin = Number(baseScreen.match(/\.hd\s*\{[^}]*margin-bottom:\s*(\d+)px/)?.[1] ?? 0);
    const bodyGap = Number(baseScreen.match(/\.body\s*\{[^}]*gap:\s*(\d+)px/)?.[1] ?? 0);
    expect(hdMargin + bodyGap).toBeGreaterThanOrEqual(15); // бейдж .fun .mark (top: -14px) не налезает на .hd и «Доску рекордов ›»
    expect(baseScreen).toMatch(/\.fail\s*\{[^}]*z-index:\s*1[2-9]/);
    expect(learnList).toContain('min-height: 50px');
    expect(learnList).toContain('text-overflow: ellipsis');
    expect(coachCss).toContain('.kb-coach.kb-coach-bar');
    const e4Url = new URL('../../docs/mockups/games/e4.css', import.meta.url);
    if (existsSync(e4Url)) {
      const e4Css = readFileSync(e4Url, 'utf8');
      const e4HdMargin = Number(e4Css.match(/\.gm-e4\s+\.gm-base-hd\.fun\s*\{[^}]*margin-bottom:\s*(\d+)px/)?.[1] ?? 14);
      expect(e4HdMargin).toBeGreaterThanOrEqual(14);
    }
  });

  it('К13 К8 (075 Т8): leadOf на Базе при stepAll < 3 не пишет «Золото уже взято»', () => {
    // Ловит: противоречие на итоге игры с Базы (бронза/серебро vs «Золото уже взято»).
    const makeFlow = (stepAll: number) => ({
      game: 'arrows', place: 'base', step: 'end', seed: 1, play: null,
      view: { stepAll },
    }) as Parameters<typeof leadOf>[0];
    expect(leadOf(makeFlow(1)).rest).toBe(ru.learn.end.leadBaseMore);
    expect(leadOf(makeFlow(2)).rest).not.toContain('Золото уже взято');
    expect(leadOf(makeFlow(3)).rest).toBe(ru.learn.end.leadBase);
  });
});

describe('К2 (076 Т2): дробная черта в AnswerField и широкие поля дроби в «Табло» (Forms.vue)', () => {
  let server: Awaited<ReturnType<typeof createServer>>;
  let AnswerField: Component;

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
    AnswerField = (await server.ssrLoadModule('/src/components/paper/AnswerField.vue')).default as Component;
  });
  afterAll(async () => void (await server.close()));

  it('К13 К2 (076 Т2): AnswerField рисует видимую горизонтальную дробную черту .bar-line между числителем и знаменателем внутри .bar', async () => {
    // Ловит: два поля дроби без горизонтальной черты между числителем и знаменателем в «Табло», Школе и пенальти.
    const html = await renderToString(
      createSSRApp({
        render: () =>
          h(AnswerField, {
            answer: { kind: 'fraction', mixed: false, correct: [3, 5] },
            modelValue: { kind: 'fraction', value: { whole: '', num: '', den: '' } },
          }),
      }),
    );
    const numPos = html.indexOf(`placeholder="${ru.paper.field.num}"`);
    const linePos = html.indexOf('class="bar-line"');
    const denPos = html.indexOf(`placeholder="${ru.paper.field.den}"`);
    expect(numPos).toBeGreaterThan(-1);
    expect(linePos).toBeGreaterThan(numPos);
    expect(denPos).toBeGreaterThan(linePos);
    expect(html).toContain('aria-hidden="true"');

    const afSrc = readFileSync(new URL('../../src/components/paper/AnswerField.vue', import.meta.url), 'utf8');
    expect(afSrc).toMatch(/\.bar-line\s*\{[^}]*height:\s*\d+px/);
    expect(afSrc).toMatch(/\.bar-line\s*\{[^}]*background:\s*var\(--paper-text\)/);
  });

  it('К13 К2 (076 Т2): «Табло» (Forms.vue) расширяет поля дроби до min-width: 152px с placeholder 15px, вводом 27px и чертой #8fe3a8', () => {
    // Ловит: обрезание «числитель»/«знаменатель» до «числ»/«знам» в узком 70px поле «Табло» или тёмную невидимую черту на тёмном экране.
    const formsSrc = readFileSync(new URL('../../src/components/learn/games/Forms.vue', import.meta.url), 'utf8');
    expect(formsSrc).toMatch(/\.board\s+\.work\s+:deep\(\.fld\)\s*\{[^}]*font-size:\s*27px/);
    expect(formsSrc).toMatch(/\.board\s+\.work\s+:deep\(\.frac\s+\.fld\)\s*\{[^}]*min-width:\s*152px/);
    expect(formsSrc).toMatch(/\.board\s+\.work\s+:deep\(\.frac\s+\.fld::placeholder\)\s*\{[^}]*font-size:\s*15px/);
    expect(formsSrc).toMatch(/\.board\s+\.work\s+:deep\(\.frac\s+\.bar-line\)\s*\{[^}]*background:\s*#8fe3a8/);
  });

  it('К13 К2 (077-Р2 Момент 4): «Табло» выравнивает строку выражения по верху полей .pf-fld и осветляет .sub, не меняя ExprField.vue', () => {
    // Ловит: уезд «Минута · счёт :» вниз из-за подписи (2 цифры), тёмную подпись на тёмном табло или правку белого листа Школы в ExprField.vue.
    const formsSrc = readFileSync(new URL('../../src/components/learn/games/Forms.vue', import.meta.url), 'utf8');
    const exprSrc = readFileSync(new URL('../../src/components/paper/ExprField.vue', import.meta.url), 'utf8');
    expect(formsSrc).toMatch(/\.board\s+\.work\s+:deep\(\.expr\)\s*\{[^}]*align-items:\s*flex-start/);
    expect(formsSrc).toMatch(/\.board\s+\.work\s+:deep\(\.txt\)\s*\{[^}]*line-height:\s*42px/);
    expect(formsSrc).toContain('.board .work :deep(.pf-fld)');
    expect(formsSrc).toMatch(/\.board\s+\.work\s+:deep\(\.sub\)\s*\{[^}]*color:\s*(?:#c6d0ef|rgb\(255 255 255 \/ 0\.72\))/);
    expect(exprSrc).toMatch(/\.sub\s*\{[^}]*color:\s*var\(--paper-muted\)/);
  });

  it('К13 К2 (077-Р2 Момент 5): «Заявка на матч» зажимает .ask без вылета, опускает .rows на 114px, согласует .row/.sel/.menu и выносит .stamp вниз', () => {
    // Ловит: вылет 2-строчного вопроса за правый край, наезд на шапку ИГРОК/ПОЗИЦИЯ/№, сброс column-gap через shorthand gap, обрезание меню на 2-й и нижних строках и штамп поверх таблицы.
    const formsSrc = readFileSync(new URL('../../src/components/learn/games/Forms.vue', import.meta.url), 'utf8');
    expect(formsSrc).toMatch(/\.roster\s+\.ask\s*\{[^}]*left:\s*34px[^}]*right:\s*34px[^}]*max-width:\s*none/);
    expect(formsSrc).toMatch(/\.rows\s*\{[^}]*top:\s*114px/);
    expect(formsSrc).toMatch(/\.row\s*\{[^}]*height:\s*28px/);
    expect(formsSrc).toMatch(/\.row\s+:deep\(\.expr\)\s*\{[^}]*row-gap:\s*0\b/);
    expect(formsSrc).not.toMatch(/\.row\s+:deep\(\.expr\)\s*\{[^}]*(?<![a-z-])gap:/);
    expect(formsSrc).toContain(':class="{ up: r >= 1 }"');
    expect(formsSrc).toMatch(/\.row\s+:deep\(\.menu li\)\s*\{[^}]*max-height:\s*22px/);
    expect(formsSrc).toMatch(/\.stamp\s*\{[^}]*right:\s*\d+px[^}]*bottom:\s*(?:5[6-9]|6\d)px/);
  });

  it('К13 К2 (077-Р2 Момент 6): «Пары» поднимают .work при 3D-руках с pointer-events: none, а LearnWindow вычисляет rowsCount (1–{n}) для «Пар» и «Отбора»', async () => {
    // Ловит: наезд 3D-рук на 5-ю строку «Пар» и сломанное вычисление rowsCount в LearnWindow (в том числе возврат undefined для match/choice/multi/pictures).
    const formsSrc = readFileSync(new URL('../../src/components/learn/games/Forms.vue', import.meta.url), 'utf8');
    expect(formsSrc).toMatch(/\.pairs\.has-hands\s+\.work\s*\{/);
    expect(formsSrc).toMatch(/\.hand\s*\{[^}]*pointer-events:\s*none/);
    expect(ru.learn.side.mouseOrNum).toContain('{n}');

    const LearnWindow = (await server.ssrLoadModule('/src/components/learn/LearnWindow.vue')).default as Component;
    const renderWin = (flow: unknown) =>
      renderToString(createSSRApp({
        render: () => h(LearnWindow, { flow, before: { step: 0, best: null }, kitBody: '#2f9a27', layout: 'jcuken-win', frozenNow: 1000 }),
      }));

    const pairsBase = learnStandOf(files['../fixtures/accepted/learn-pairs.play.json']!)!;
    const pairsFlow = (n: 4 | 5) => {
      const p = pairsBase.flow.play!;
      if (!isFormsPlay(p) || p.s.tasks[0]?.answer.kind !== 'match') throw new Error('ожидался match в learn-pairs');
      const a0 = p.s.tasks[0].answer;
      const left = n === 4 ? a0.left.slice(0, 4) : [...a0.left.slice(0, 4), 'rm'];
      const right = n === 4 ? a0.right.slice(0, 4) : [...a0.right.slice(0, 4), 'л'];
      const pairs = n === 4 ? [0, 1, 2, 3] : [0, 1, 2, 3, 4];
      const task = { ...p.s.tasks[0], answer: { kind: 'match' as const, left, right, pairs } };
      return { ...pairsBase.flow, play: { ...p, s: { ...p.s, round: 0, tasks: [task, ...p.s.tasks.slice(1)], input: { kind: 'match' as const, value: Array<number | null>(n).fill(null) } } } };
    };
    const pickBase = learnStandOf(files['../fixtures/accepted/learn-pick.play.json']!)!;
    const squadFlow = (round: 0 | 1 | 2) => {
      const p = pickBase.flow.play!;
      if (!isFormsPlay(p)) throw new Error('ожидался forms в learn-pick');
      const a = p.s.tasks[round]!.answer;
      const input = a.kind === 'choice' ? { kind: 'choice' as const, value: null } : { kind: a.kind, value: [] };
      return { ...pickBase.flow, play: { ...p, s: { ...p.s, round, input } } };
    };

    expect(await renderWin(pairsFlow(5))).toContain('>1–5</kbd>');
    expect(await renderWin(pairsFlow(4))).toContain('>1–4</kbd>');
    expect(await renderWin(squadFlow(0))).toContain('>мышь или 1–3</kbd>');
    expect(await renderWin(squadFlow(1))).toContain('>мышь или 1–5</kbd>');
    expect(await renderWin(squadFlow(2))).toContain('>мышь или 1–4</kbd>');
  });

  it('К13 К2 (077-Р2 Момент 8): в Кубке #/cup на 1920 поджаты вертикальные отступы .ch-next и .ch-emi для зазора над .ch-trk', () => {
    // Ловит: прилипание мини-групп F, G, H к пунктирной полосе .ch-trk в широком режиме 1920.
    const cupCss = readFileSync(new URL('../../src/components/cup/cup.css', import.meta.url), 'utf8');
    expect(cupCss).toMatch(/\.ch-next\s*\{[^}]*padding:\s*12px\s+12px\s+8px/);
    expect(cupCss).toMatch(/\.ch-nrow\s+\.ch-emi\s*\{[^}]*height:\s*8\dpx/);
    expect(cupCss).toMatch(/\.ch-ot\s+\.ch-emi\s*\{[^}]*height:\s*12px/);
  });
});
