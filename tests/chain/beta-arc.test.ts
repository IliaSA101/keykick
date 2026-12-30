/**
 * Финальный автосимулятор полной дуги Двора Беты v2.0 на 2 профилях (075 Т7, 076 Т6, К7):
 * на одном устройстве (`createStore` + `createSession` со всеми боевыми разделами `SECTIONS`) в канале `next`
 * от чистого создания профиля и вводного комикса проходят весь Двор (`32` урока, `10` ступеней стройки, `8` учебных игр,
 * `18` основных туров Школы + тур `19+` «вперемешку» + `4` тактики, `39` паков форм + призовые, `8` газет, `5` видео,
 * `7` матчей Кубка двора и выкуп всех `11` вещей Лавки на `1 160 ●`) два контрастных профиля:
 * 1) «Отличник 3★» — `96/96 ★`, утро 3-го дня Базы (`mark: 'new'` при `left > 0`, без `'afterMatch'`), порог `70 ★`
 *    Золотого стадиона (фокус `60..69 ★ → 70 ★` в `rewardsOf`, металл до `70 ★`, позолота с `70 ★`), единый
 *    `expertProgress(school)` с пенальти (на 9-м туре `done === false`, на 10-м — `done === true`, кап `bonusSteps ≤ 5`);
 * 2) «Средний/Слабый 1–2★» — анти-фарм повторов Бронзы/Серебра (`0 ●`), доплата разницы (`20 → 50 → 100 %`),
 *    совместимость пред-Ц7 `learn.step = 2 → Золото +50 %`, `2` провала → «Минута тренера», ничья в плей-офф Кубка →
 *    серия пенальти, достаточность монет (`≥ 1 160 ●`) на всю Лавку без единого `3★`;
 * 3) В финале — атомарный перенос `adoptNextToRelease(kv, 2, 'release')` реальных ключей обоих профилей из
 *    `keykick2-next.*` в `keykick2.*` (`device` последним, откат при `quota` на `device`, пропуск при непустом
 *    `keykick2.*`, 0 касаний ключей `v1` `keykick.*`).
 */
import { describe, expect, it } from 'vitest';
import yardCfg from '../../src/content/yard.json';
import { wornOf } from '../../src/app/base/play';
import { endMinute, minuteOf } from '../../src/app/coach/run';
import { cupStart } from '../../src/app/cup/run';
import { beginSeries, needsSeries, resultOf, seriesKey } from '../../src/app/cup/seriesFlow';
import { defaultSelectedIndex, rewardsOf } from '../../src/app/head/rewards';
import { prepareLessonRun, startRun } from '../../src/app/match/run';
import { SECTIONS, walletOf } from '../../src/app/save/sections';
import { createSession } from '../../src/app/save/session';
import { adoptNextToRelease, createKeyValue, type KeyValue } from '../../src/app/save/storage';
import { createStore } from '../../src/app/save/store';
import { journalView } from '../../src/app/school/journal';
import { tasks } from '../../src/app/school/tasks';
import { shopView } from '../../src/app/shop/input';
import { numbersOf } from '../../src/app/story/paperFacts';
import { paperInOf, paperSectionsOf } from '../../src/app/story/paperIn';
import { albumView } from '../../src/engine/album/award';
import { lockerView } from '../../src/engine/album/locker';
import { starsTotal } from '../../src/engine/album/prizes';
import { albumDef } from '../../src/engine/album/section';
import { TACTIC_IDS } from '../../src/engine/base/games/mini';
import { baseView, FUN_GAMES } from '../../src/engine/base/open';
import { baseDef } from '../../src/engine/base/section';
import { kantTrim, kantVein } from '../../src/engine/club/milestones';
import { DEFAULT_COACH, DEFAULT_PALETTE, clubFromDraft } from '../../src/engine/club/start';
import { idleMinute, minuteStep } from '../../src/engine/coach/minute';
import { coachDef, type CoachKeys } from '../../src/engine/coach/section';
import { ruCourseDef } from '../../src/engine/course/section';
import { ROUND_KEYS, cupDef, type Cup, type RoundKey } from '../../src/engine/cup';
import { dayDef, type Day } from '../../src/engine/day/section';
import type { FormState } from '../../src/engine/form/rank';
import { formDef } from '../../src/engine/form/section';
import { houseState, stadiumView, systemOpen } from '../../src/engine/home';
import { milestonesView } from '../../src/engine/home/milestones';
import { stadiumDef } from '../../src/engine/home/section';
import { ROUNDS } from '../../src/engine/home/yard';
import { CUM_MEDAL_SHARE, finishLearn, learnPatch } from '../../src/engine/learn/finish';
import { GAMES, type LearnCtx } from '../../src/engine/learn/queue';
import { rateHundredths } from '../../src/engine/learn/rate';
import { learnDef, type Learn } from '../../src/engine/learn/section';
import { startLearn, stepLearn } from '../../src/engine/learn/steps';
import { presetRules } from '../../src/engine/match';
import { prefix } from '../../src/engine/release/keys';
import { EMBLEM_FULL, expertProgress } from '../../src/engine/school/medal';
import { emptySchool, schoolDef, type School } from '../../src/engine/school/section';
import { COMIC_IDS, PAPER_COUNT, VIDEO_IDS, openVideos, releasedPapers, storyDef, type EntryWindow, type Story } from '../../src/engine/story';
import { expectedHit } from '../../src/engine/typing/typing';
import { courseLessons, dictionary, keymap } from '../course/yard';
import {
  SHOP_TOTAL_PRICE,
  activeEnv,
  buyAllShopItems,
  clockMs,
  dayStr,
  drainHomeStory,
  homeOf,
  openPendingPacks,
  playMatchToWhistle,
  readerOf,
  runSchoolTour,
  secOf,
  whistleCup,
  whistleLesson,
} from '../fixtures/beta-arc-helpers';
import { MemStorage } from '../fixtures/storageKit';

const V1_KEYS: Readonly<Record<string, string>> = {
  'keykick.save': '{"v1":"сохранение первой версии"}',
  'keykick.device': '{"v1":"устройство первой версии"}',
  'keykick.player.p1': '{"v1":"профиль v1"}',
};

function assertV1Intact(mem: MemStorage): void {
  for (const [k, v] of Object.entries(V1_KEYS)) expect(mem.map.get(k), `v1 key ${k}`).toBe(v);
}

describe('К7 (075-Р7, 076 Т6): финальный автосимулятор полной дуги Двора Беты v2.0 на 2 профилях', () => {
  it('К7 проходит полную дугу Двора на 2 профилях с инвариантами Цикла 8 и переносом adoptNextToRelease', async () => {
    expect(SHOP_TOTAL_PRICE).toBe(1160);
    expect(courseLessons).toHaveLength(32);
    expect(yardCfg.gold.fromStars).toBe(70);

    const mem = new MemStorage();
    for (const [k, v] of Object.entries(V1_KEYS)) mem.map.set(k, v);
    const tabMem = new MemStorage();
    const kv = createKeyValue(mem);
    const nextStore = createStore({ prefix: prefix(2, 'next'), local: kv, session: createKeyValue(tabMem), defs: SECTIONS });

    let pidSeq = 0;
    const session = createSession({ store: nextStore, defs: SECTIONS, newPid: () => `p076000${++pidSeq}` });
    await session.init();

    // --- ПРОФИЛЬ 1: «Отличник 3★» ---
    const created1 = await session.create({ name: 'Отличник' });
    expect(created1.ok).toBe(true);
    const p1Pid = (created1 as { ok: true; pid: string }).pid;
    expect(session.save({
      club: clubFromDraft({ name: 'Молния', city: 'Тверь', backName: 'АРТЁМ', backNumber: 10, palette: DEFAULT_PALETTE, coach: DEFAULT_COACH }),
      school: { ...secOf(session, schoolDef), grade: 4 },
    }).ok).toBe(true);

    const p1Windows: EntryWindow[] = [];
    let dayIdx = 0;
    drainHomeStory(session, dayStr(dayIdx), p1Windows);
    expect(p1Windows[0]).toEqual({ kind: 'comic', id: 'intro' });

    for (let gIdx = 0; gIdx < GAMES.length; gIdx++) {
      const g = GAMES[gIdx]!;
      const now = clockMs(dayIdx, 10 + gIdx);
      const lCtx: LearnCtx = { now, day: dayStr(dayIdx), lesson: 32, tour: 18, speeds: [180], learned: [...courseLessons[31]!.keys] };
      const lRun = stepLearn(startLearn(g.id, lCtx, 100 + gIdx), { type: 'finish', at: now + Math.min(4000, g.t * 500) });
      const lSave = { learn: secOf(session, learnDef), wallet: walletOf(activeEnv(session).sections), school: secOf(session, schoolDef), stadium: secOf(session, stadiumDef) };
      const out = finishLearn(lSave, lRun, lCtx, 'base');
      expect(out.view?.step).toBe(3);
      expect(out.view?.coins).toBeGreaterThanOrEqual(1);
      expect(session.save(learnPatch(out.save)).ok).toBe(true);
    }

    let p1Day3BaseChecked = false;
    let p1GoldFocusChecked = false;
    let p1GoldOpenChecked = false;
    let p1DoubleKantChecked = false;
    let p1CupPlayed = 0;

    for (let idx = 0; idx < courseLessons.length; idx++) {
      const lesson = courseLessons[idx]!;
      const nextLesson = courseLessons[idx + 1];
      if (idx % 2 === 0) dayIdx++;
      const today = dayStr(dayIdx);
      const now = clockMs(dayIdx, idx + 1);

      // К1 (076-Р1): утро 3-го дня до первого матча дня (`matchesToday === 0`, `played < 8` → `left > 0`):
      // База открыта без `'afterMatch'`, горит метка `'new'`, доступные по вехам игры на интерес открыты утром.
      if (!p1Day3BaseChecked && idx === 4) {
        const morning = homeOf(session, today);
        expect(morning).toMatchObject({ day: 3, matchesToday: 0 });
        expect(yardCfg.locks.base.matches - morning.played).toBeGreaterThan(0);
        expect(houseState('base', morning)).toEqual({ lock: null, sub: null, mark: 'new' });
        expect(systemOpen('base', morning)).toBe(true);
        const bv = baseView(secOf(session, baseDef), secOf(session, learnDef), {
          day: today, cur: morning.cur, open: true, matchesToday: 0, cupPlayed: morning.cupPlayed === true,
        });
        expect(bv.fun.find((f) => f.id === 'keepy')).toMatchObject({ open: true, wait: null });
        expect(bv.fun.every((f) => f.wait === null || f.wait === 'later')).toBe(true);
        p1Day3BaseChecked = true;
      }

      const stage = yardCfg.stageOfLesson[idx] ?? 1;
      const run = playMatchToWhistle(prepareLessonRun(lesson, 1000 + idx, activeEnv(session).sections), 'perfect', now);
      const view = whistleLesson(session, run, {
        now: now + 30_000, day: today, lessonId: lesson.id, matchId: `p1-lesson-${lesson.n}`,
        ...(nextLesson === undefined ? {} : { next: nextLesson.id }),
        stage, penaltyTaskId: tasks[idx % tasks.length]!.id,
      });
      expect(view).toMatchObject({ passed: true, stars: 3 });
      openPendingPacks(session);
      drainHomeStory(session, today, p1Windows);

      const totalStars = starsTotal(secOf(session, ruCourseDef));
      const curHome = homeOf(session, today);
      const st = stadiumView(curHome);

      // К4 (076-Р4a): до 70 ★ — металл (`gold.open === false`), в диапазоне `60..69 ★` фокус в `rewardsOf` стоит на `70 ★` (индекс 5).
      if (totalStars >= 60 && totalStars < yardCfg.gold.fromStars) {
        expect(st.golds).toEqual([]);
        const ms = milestonesView({ stars: totalStars, fans: curHome.fans, cupWon: false, golds: st.golds });
        expect(ms.gold).toMatchObject({ from: 70, open: false, n: 0 });
        const rw = rewardsOf(ms, 'stars', 'Молния');
        expect(defaultSelectedIndex(ms, 'stars')).toBe(5);
        expect(rw.defaultIndex).toBe(5);
        expect(rw.tiles[5]).toMatchObject({ id: 'gold', badge: '70', mode: 'focus' });
        p1GoldFocusChecked = true;
      }
      if (!p1GoldOpenChecked && totalStars >= yardCfg.gold.fromStars) {
        expect(st.built).toBeGreaterThanOrEqual(6);
        expect(st.golds.length).toBeGreaterThanOrEqual(6);
        expect(st.goldWaiting).toBe(false);
        const ms = milestonesView({ stars: totalStars, fans: curHome.fans, cupWon: false, golds: st.golds });
        expect(ms.gold).toMatchObject({ from: 70, open: true, n: st.golds.length });
        const rw = rewardsOf(ms, 'stars', 'Молния');
        expect(rw.tiles[5]).toMatchObject({ id: 'gold', mode: 'done' });
        p1GoldOpenChecked = true;
      }
      if (!p1DoubleKantChecked && totalStars >= 20) {
        const look = wornOf(activeEnv(session).sections);
        expect(look.deco).toMatchObject({ chest: true, kant: true });
        expect(kantVein(look.kit, kantTrim(look.kit))).toMatch(/^#[0-9a-f]{6}$/i);
        p1DoubleKantChecked = true;
      }

      const roundIdx = ROUNDS.indexOf(lesson.n);
      if (roundIdx >= 0) {
        const round: RoundKey = ROUND_KEYS[roundIdx]!;
        const started = cupStart(round, lesson.n, courseLessons, secOf(session, formDef), 2000 + roundIdx, dictionary, presetRules(lesson));
        expect(started).not.toBeNull();
        const cupRun = playMatchToWhistle(startRun(started!.start).run, 'perfect', now + 50_000);
        expect(whistleCup(session, cupRun, { now: now + 80_000, day: today, matchId: `p1-cup-${round}`, round }).passed).toBe(true);
        p1CupPlayed++;
        openPendingPacks(session);
        drainHomeStory(session, today, p1Windows);
      }
    }

    // К1 (076-Р1, 078 М4): утро после прохождения всех вех (`matchesToday === 0`) — База, 5 игр и Школа доступны без `'afterMatch'`.
    const p1MorningAfter = dayStr(dayIdx + 1);
    const p1MorningHome = homeOf(session, p1MorningAfter);
    expect(p1MorningHome.matchesToday).toBe(0);
    expect(houseState('base', p1MorningHome)).toEqual({ lock: null, sub: null, mark: '' });
    expect(houseState('school', p1MorningHome)).toEqual({ lock: null, sub: { key: 'emblem', n: 0 }, mark: '' });
    const allFunMorning = baseView(secOf(session, baseDef), secOf(session, learnDef), {
      day: p1MorningAfter, cur: p1MorningHome.cur, open: true, matchesToday: 0, cupPlayed: p1MorningHome.cupPlayed === true,
    });
    expect(allFunMorning.fun).toHaveLength(FUN_GAMES.length);
    expect(allFunMorning.fun.every((f) => f.open && f.wait === null)).toBe(true);

    // К1 (076-Р1): единый `expertProgress(school)` в дуге Отличника: с 32 задачами пенальти на 9-м туре `done === false`
    // (кап `bonusSteps === 5`, не хватает 10-й медали), а сразу после 10-го тура `done === true` в Школе и газете.
    for (let tourN = 1; tourN <= 19; tourN++) {
      dayIdx++;
      runSchoolTour(session, dayStr(dayIdx), 3000 + tourN, false);
      if (tourN === 9 || tourN === 10) {
        const sc = secOf(session, schoolDef);
        const ep = expertProgress(sc);
        const jv = journalView(sc);
        const pf = numbersOf(paperInOf(paperSectionsOf(readerOf(session), p1Pid)));
        expect(ep.medals).toBe(tourN);
        expect(ep.bonusSteps).toBe(5);
        expect(ep.done).toBe(tourN === 10);
        expect(ep.left).toBe(tourN === 9 ? 1 : 0);
        expect(jv.expert.done).toBe(tourN === 10);
        expect(pf.title).toBe(tourN === 10);
      }
    }

    const p1Today = dayStr(dayIdx);
    const p1Course = secOf(session, ruCourseDef);
    const p1Cup = secOf(session, cupDef);
    const p1School = secOf(session, schoolDef);
    const p1Story = secOf(session, storyDef);
    const p1Album = secOf(session, albumDef);
    const p1Home = homeOf(session, p1Today);
    const p1Stadium = stadiumView(p1Home);
    const p1Journal = journalView(p1School);

    expect(p1Day3BaseChecked && p1GoldFocusChecked && p1GoldOpenChecked && p1DoubleKantChecked).toBe(true);
    expect(p1CupPlayed).toBe(7);
    expect(p1Cup.title).toBe('gold');
    expect(starsTotal(p1Course)).toBe(96);
    expect(p1Home.cur).toBe(33);
    expect(p1Stadium.built).toBe(10);
    expect(p1Stadium.golds).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    expect(p1School.tours).toHaveLength(19);
    expect(p1School.tours[18]).toMatchObject({ n: 19, kind: 'mixed' });
    expect(p1Journal).toMatchObject({ emblem: EMBLEM_FULL, done: true, below: 0 });
    expect(p1Journal.tactics.open).toEqual([...TACTIC_IDS]);
    expect(p1Journal.expert.done).toBe(true);

    expect(p1Album).toMatchObject({ packs: 39, shown: 39 });
    expect(albumView(p1Album).full).toBe(13);
    expect(lockerView(p1Album).prizes.every((h) => h.state !== 'locked')).toBe(true);

    expect(releasedPapers(p1Story)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(releasedPapers(p1Story)).toHaveLength(PAPER_COUNT);
    expect(Object.values(p1Story.papers).every((p) => p.shown)).toBe(true);
    expect(openVideos(p1Home.cur, p1Cup.title === 'gold')).toEqual([...VIDEO_IDS]);
    expect(VIDEO_IDS.every((id) => p1Story.videos?.[id] !== undefined)).toBe(true);
    expect(p1Story.comics.intro).toBeDefined();
    expect(p1Story.comics.group).toBeDefined();
    expect(p1Story.comics.final).toBeDefined();
    expect(COMIC_IDS).toContain('intro');

    const p1FirstPassCoins = walletOf(activeEnv(session).sections).coins;
    expect(p1FirstPassCoins).toBeGreaterThanOrEqual(1000);
    expect(p1FirstPassCoins).toBeLessThan(SHOP_TOTAL_PRICE);
    for (let replayIdx = 1; walletOf(activeEnv(session).sections).coins < SHOP_TOTAL_PRICE; replayIdx++) {
      const started = cupStart('f', 32, courseLessons, secOf(session, formDef), 2900 + replayIdx, dictionary, presetRules(courseLessons[31]!));
      const cupRun = playMatchToWhistle(startRun(started!.start).run, 'perfect', clockMs(dayIdx, 80 + replayIdx * 2));
      const repView = whistleCup(session, cupRun, { now: clockMs(dayIdx, 81 + replayIdx * 2), day: p1Today, matchId: `p1-cup-replay-${replayIdx}`, round: 'f' });
      expect(repView).toMatchObject({ replay: true, pack: false, kits: [] });
      expect(repView.coins).toBeGreaterThan(0);
    }
    expect(secOf(session, albumDef).packs).toBe(39);
    expect(buyAllShopItems(session, p1Today)).toBe(1160);

    // --- ПРОФИЛЬ 2: «Средний/Слабый 1–2★» на том же устройстве ---
    const created2 = await session.create({ name: 'Середняк' });
    expect(created2.ok).toBe(true);
    const p2Pid = (created2 as { ok: true; pid: string }).pid;
    expect(p2Pid).not.toBe(p1Pid);
    expect(session.save({
      club: clubFromDraft({ name: 'Искра', city: 'Тула', backName: 'ИЛЬЯ', backNumber: 7, palette: 2, coach: DEFAULT_COACH }),
      school: { ...secOf(session, schoolDef), grade: 3 },
    }).ok).toBe(true);

    const p2Windows: EntryWindow[] = [];
    let p2Day = 40;
    drainHomeStory(session, dayStr(p2Day), p2Windows);
    expect(p2Windows[0]).toEqual({ kind: 'comic', id: 'intro' });

    // Обратная совместимость пред-Ц7 сохранения: `learn.step = 2` → повторы 0 ●, Золото доплачивает +50 %.
    const preC7Learn: Learn = { games: { mouse: { step: 2, plays: 2, best: 18_500, last: dayStr(p2Day - 1) } }, recent: ['mouse'], rest: 0 };
    expect(session.save({ learn: preC7Learn }).ok).toBe(true);

    const learnSpeeds = [130];
    const fullRate = rateHundredths(learnSpeeds, GAMES.find((g) => g.id === 'mouse')!.norm);
    const runLearnStep = (gameId: string, targetStep: 1 | 2 | 3, seq: number) => {
      const ctx: LearnCtx = { now: clockMs(p2Day, seq), day: dayStr(p2Day), lesson: 32, tour: 18, speeds: learnSpeeds, learned: [...courseLessons[31]!.keys] };
      const def = GAMES.find((g) => g.id === gameId)!;
      let lr = startLearn(gameId, ctx, 500 + seq);
      if (targetStep === 1) lr = stepLearn(stepLearn(lr, { type: 'miss' }), { type: 'miss' });
      else if (targetStep === 2) lr = stepLearn(lr, { type: 'miss' });
      lr = stepLearn(lr, { type: 'finish', at: ctx.now + (targetStep === 3 ? Math.min(3000, def.t * 500) : def.t * 1000 + 2000) });
      const curSave = { learn: secOf(session, learnDef), wallet: walletOf(activeEnv(session).sections), school: secOf(session, schoolDef), stadium: secOf(session, stadiumDef) };
      const res = finishLearn(curSave, lr, ctx, 'base');
      expect(res.view?.step).toBe(targetStep);
      expect(session.save(learnPatch(res.save)).ok).toBe(true);
      return res.view!;
    };

    expect(runLearnStep('mouse', 2, 1).coins).toBe(0);
    expect(runLearnStep('mouse', 1, 2).coins).toBe(0);
    expect(walletOf(activeEnv(session).sections).coins).toBe(0);
    const expectedHalfHundredths = Math.round(fullRate * (CUM_MEDAL_SHARE[3] - CUM_MEDAL_SHARE[2]));
    expect(runLearnStep('mouse', 3, 3).coins).toBe(Math.max(1, Math.floor(expectedHalfHundredths / 100)));
    expect(secOf(session, learnDef).games.mouse?.step).toBe(3);

    let seq = 10;
    for (const g of GAMES.filter((x) => x.id !== 'mouse')) {
      expect(runLearnStep(g.id, 1, ++seq).coins).toBeGreaterThanOrEqual(1);
      expect(runLearnStep(g.id, 1, ++seq).coins).toBe(0);
      expect(runLearnStep(g.id, 2, ++seq).coins).toBeGreaterThanOrEqual(1);
      expect(runLearnStep(g.id, 2, ++seq).coins).toBe(0);
      expect(runLearnStep(g.id, 1, ++seq).coins).toBe(0);
      expect(runLearnStep(g.id, 3, ++seq).coins).toBeGreaterThanOrEqual(1);
      expect(runLearnStep(g.id, 3, ++seq).coins).toBe(0);
    }

    let coachMinuteVerified = false;
    let penaltySeriesVerified = false;
    let p2CupPlayed = 0;
    let p2Retries = 0;

    for (let idx = 0; idx < courseLessons.length; idx++) {
      const lesson = courseLessons[idx]!;
      const nextLesson = courseLessons[idx + 1];
      if (idx % 2 === 0) p2Day++;
      const today = dayStr(p2Day);
      let now = clockMs(p2Day, 20 + idx * 4);
      const stage = yardCfg.stageOfLesson[idx] ?? 1;

      if (!coachMinuteVerified && !lesson.friendly) {
        const fail1 = playMatchToWhistle(prepareLessonRun(lesson, 4100 + idx, activeEnv(session).sections), 'fail', now);
        expect(whistleLesson(session, fail1, { now: now + 20_000, day: today, lessonId: lesson.id, matchId: `p2-fail1-${lesson.n}`, stage })).toMatchObject({ passed: false, help: 'none' });

        now += 30_000;
        const fail2 = playMatchToWhistle(prepareLessonRun(lesson, 4200 + idx, activeEnv(session).sections), 'fail', now);
        expect(whistleLesson(session, fail2, { now: now + 20_000, day: today, lessonId: lesson.id, matchId: `p2-fail2-${lesson.n}`, stage })).toMatchObject({ passed: false, help: 'minute' });
        expect(secOf(session, ruCourseDef).lessons[lesson.id]?.fails).toBe(2);

        const setupMin = minuteOf(secOf<CoachKeys>(session, coachDef), secOf<FormState>(session, formDef), keymap, lesson);
        expect(setupMin.keys.length).toBeGreaterThan(0);
        let mState = minuteStep(idleMinute, { type: 'start', seed: 4300, lesson, keys: setupMin.keys, dict: dictionary, keymap, ms: 3000 }).state;
        let mt = now + 40_000;
        for (let k = 0; k < 2000 && mState.phase === 'run' && mState.typing; k++) {
          mt += 180;
          const hit = expectedHit(keymap, mState.typing);
          mState = minuteStep(mState, { type: 'key', code: hit?.key.code ?? '', key: mState.typing.text[mState.typing.pos] ?? '', t: mt, repeat: false, mod: false, caps: false }).state;
        }
        expect(mState.phase).toBe('done');
        const minOut = endMinute(activeEnv(session).sections, mState, `p2-minute-${lesson.n}`);
        expect(minOut!.view.correct).toBeGreaterThan(0);
        expect(session.save(minOut!.patch).ok).toBe(true);
        now = mt + 10_000;
        coachMinuteVerified = true;
      }

      if (!lesson.friendly && lesson.n % 5 === 0) {
        const lossRun = playMatchToWhistle(prepareLessonRun(lesson, 4800 + idx, activeEnv(session).sections), 'closeLoss', now);
        const lossView = whistleLesson(session, lossRun, { now: now + 20_000, day: today, lessonId: lesson.id, matchId: `p2-retry-${lesson.n}`, stage });
        expect(lossView.passed).toBe(false);
        expect(lossView.coins).toBeGreaterThan(0);
        p2Retries++;
        now += 30_000;
      }

      const run = playMatchToWhistle(prepareLessonRun(lesson, 5000 + idx, activeEnv(session).sections), idx % 2 === 0 ? 'weak1' : 'weak2', now);
      const view = whistleLesson(session, run, {
        now: now + 30_000, day: today, lessonId: lesson.id, matchId: `p2-lesson-${lesson.n}`,
        ...(nextLesson === undefined ? {} : { next: nextLesson.id }), stage,
      });
      expect(view.passed).toBe(true);
      expect(view.stars).toBeGreaterThanOrEqual(1);
      expect(view.stars).toBeLessThanOrEqual(2);
      expect(secOf(session, ruCourseDef).lessons[lesson.id]?.fails).toBe(0);

      openPendingPacks(session);
      drainHomeStory(session, today, p2Windows);

      const roundIdx = ROUNDS.indexOf(lesson.n);
      if (roundIdx >= 0) {
        const round: RoundKey = ROUND_KEYS[roundIdx]!;
        const started = cupStart(round, lesson.n, courseLessons, secOf(session, formDef), 6000 + roundIdx, dictionary, presetRules(lesson));
        expect(started).not.toBeNull();

        if (round === 'r16') {
          const drawRun = playMatchToWhistle(startRun(started!.start).run, 'draw', now + 50_000);
          expect(needsSeries(drawRun, round)).toBe(true);
          let ui = beginSeries(drawRun, started!.lesson, dictionary);
          let st = now + 75_000;
          let ended = false;
          for (let k = 0; k < 500 && !ended && ui.state.phase === 'run' && ui.state.typing !== null; k++) {
            st += 150;
            const hit = expectedHit(keymap, ui.state.typing);
            const stepOut = seriesKey(ui, { code: hit?.key.code ?? '', key: ui.state.typing.text[ui.state.typing.pos] ?? '', t: st, repeat: false, mod: false, caps: false });
            ui = stepOut.ui;
            ended = stepOut.ended;
          }
          expect(ended).toBe(true);
          const seriesRes = resultOf(ui);
          expect(seriesRes?.won).toBe(true);
          const cupViewRes = whistleCup(session, drawRun, { now: st + 5000, day: today, matchId: `p2-cup-${round}`, round }, seriesRes);
          expect(cupViewRes.passed).toBe(true);
          expect(cupViewRes.series?.won).toBe(true);
          penaltySeriesVerified = true;
        } else {
          const cupRun = playMatchToWhistle(startRun(started!.start).run, 'weak1', now + 50_000);
          expect(whistleCup(session, cupRun, { now: now + 80_000, day: today, matchId: `p2-cup-${round}`, round }).passed).toBe(true);
        }
        p2CupPlayed++;
        openPendingPacks(session);
        drainHomeStory(session, today, p2Windows);
      }
    }

    for (let tourN = 1; tourN <= 19; tourN++) {
      p2Day++;
      runSchoolTour(session, dayStr(p2Day), 7000 + tourN, tourN % 2 === 0);
    }

    const p2Today = dayStr(p2Day);
    const p2Course = secOf(session, ruCourseDef);
    const p2Cup: Cup = secOf(session, cupDef);
    const p2School = secOf(session, schoolDef);
    const p2Story: Story = secOf(session, storyDef);
    const p2Album = secOf(session, albumDef);
    const p2DaySec: Day = secOf(session, dayDef);
    const p2Stadium = stadiumView(homeOf(session, p2Today));
    const p2Journal = journalView(p2School);

    expect(coachMinuteVerified && penaltySeriesVerified).toBe(true);
    expect(p2CupPlayed).toBe(7);
    expect(p2Cup.title).toBe('gold');

    const lessonStars = Object.values(p2Course.lessons).map((m) => m.stars);
    expect(lessonStars).toHaveLength(32);
    expect(lessonStars.every((s) => s === 1 || s === 2)).toBe(true);
    const p2Stars = starsTotal(p2Course);
    expect(p2Stars).toBeGreaterThanOrEqual(32);
    expect(p2Stars).toBeLessThanOrEqual(64);
    expect(p2Stadium.built).toBe(10);
    expect(p2Stadium.golds).toEqual([]);
    expect(milestonesView({ stars: p2Stars, fans: 0, cupWon: true, golds: p2Stadium.golds }).gold.open).toBe(false);

    expect(p2School.tours).toHaveLength(19);
    expect(p2School.tours[18]).toMatchObject({ n: 19, kind: 'mixed' });
    expect(p2Journal.emblem).toBe(EMBLEM_FULL);
    expect(p2Journal.tactics.open).toEqual([...TACTIC_IDS]);

    expect(p2Album).toMatchObject({ packs: 39, shown: 39 });
    expect(albumView(p2Album).full).toBe(13);
    expect(releasedPapers(p2Story)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(Object.values(p2Story.papers).every((p) => p.shown)).toBe(true);
    expect(VIDEO_IDS.every((id) => p2Story.videos?.[id] !== undefined)).toBe(true);
    expect(p2DaySec.played).toBe(32 + 2 + p2Retries + 7);

    const coinsBeforeShop = walletOf(activeEnv(session).sections).coins;
    expect(coinsBeforeShop).toBeGreaterThanOrEqual(SHOP_TOTAL_PRICE);
    expect(buyAllShopItems(session, p2Today)).toBe(1160);
    expect(walletOf(activeEnv(session).sections).coins).toBe(coinsBeforeShop - 1160);

    await session.choose(p1Pid);
    expect(starsTotal(secOf(session, ruCourseDef))).toBe(96);
    expect(shopView(homeOf(session, p1Today)).all).toBe(true);

    // --- К5 (076-Р5): атомарный перенос `adoptNextToRelease` реальных ключей 2 профилей `keykick2-next.* → keykick2.*` ---
    // 1) При отказе `quota` именно на `keykick2.device` откатываются ВСЕ ранее записанные ключи `keykick2.*`, `v1` не тронут.
    const quotaOnDeviceKv: KeyValue = {
      ...kv,
      write: (k, v) => (k === 'keykick2.device' ? { ok: false, err: 'quota' } : kv.write(k, v)),
    };
    expect(adoptNextToRelease(quotaOnDeviceKv, 2, 'release')).toEqual({ kind: 'failed', err: 'quota' });
    expect(kv.keys('keykick2.')).toEqual({ ok: true, value: [] });
    assertV1Intact(mem);

    // 2) Успешный перенос на пустом `release`-канале: `keykick2.device` пишется последним из обязательных, `v1` не тронут.
    const writeLog: string[] = [];
    const trackKv: KeyValue = {
      ...kv,
      write: (k, v) => {
        writeLog.push(k);
        return kv.write(k, v);
      },
    };
    const adopted = adoptNextToRelease(trackKv, 2, 'release');
    expect(adopted.kind).toBe('adopted');
    const mandatoryWrites = writeLog.filter((k) => !/\.c[1-5]$/.test(k));
    expect(mandatoryWrites[mandatoryWrites.length - 1]).toBe('keykick2.device');
    expect(mandatoryWrites).toContain(`keykick2.player.${p1Pid}`);
    expect(mandatoryWrites).toContain(`keykick2.player.${p2Pid}`);
    assertV1Intact(mem);

    // 3) Новая `release`-сессия открывает оба перенесённых профиля без потерь.
    const releaseStore = createStore({ prefix: prefix(2, 'release'), local: kv, session: createKeyValue(new MemStorage()), defs: SECTIONS });
    const releaseSession = createSession({ store: releaseStore, defs: SECTIONS, newPid: () => 'p076rel' });
    await releaseSession.init();
    await releaseSession.choose(p1Pid);
    expect(starsTotal(secOf(releaseSession, ruCourseDef))).toBe(96);
    expect(shopView(homeOf(releaseSession, p1Today)).all).toBe(true);
    await releaseSession.choose(p2Pid);
    expect(starsTotal(secOf(releaseSession, ruCourseDef))).toBe(p2Stars);
    expect(shopView(homeOf(releaseSession, p2Today)).all).toBe(true);

    // 4) При непустом `keykick2.*` повторный перенос пропускается и не трогает `v1`.
    expect(adoptNextToRelease(kv, 2, 'release')).toEqual({ kind: 'skipped', reason: 'exists' });
    assertV1Intact(mem);
  });

  it('К4 К1 (076 Т6): точные края порога 70 ★ и единого expertProgress(school) с пенальти', () => {
    // Порог Золотого стадиона: 69 ★ → металл и фокус на индексе 5, 70 ★ → открыт и золотятся ступени 3★.
    const ms69 = milestonesView({ stars: 69, fans: 5000, cupWon: false, golds: [1, 2, 3, 4, 5, 6] });
    expect(ms69.gold).toMatchObject({ from: 70, open: false, n: 0 });
    const rw69 = rewardsOf(ms69, 'stars', 'Молния');
    expect(rw69.defaultIndex).toBe(5);
    expect(rw69.tiles[5]).toMatchObject({ id: 'gold', mode: 'focus' });

    const ms70 = milestonesView({ stars: 70, fans: 5000, cupWon: false, golds: [1, 2, 3, 4, 5, 6] });
    expect(ms70.gold).toMatchObject({ from: 70, open: true, n: 6 });
    const rw70 = rewardsOf(ms70, 'stars', 'Молния');
    expect(rw70.tiles[5]).toMatchObject({ id: 'gold', mode: 'done' });
    expect(rw70.defaultIndex).toBe(6);

    // Единый expertProgress(school): 9 медалей + 50 задач пенальти → кап bonusSteps === 5, но done === false (минимум 10 медалей).
    const makeSchool = (medals: number, penaltyTasks: number): School => {
      const tours = Array.from({ length: medals }, (_, i) => ({
        n: i + 1, kind: 'count', medal: 3 as const, first: 5, fixed: 0, day: dayStr(i + 1),
      }));
      return { ...emptySchool(), tours, knower: medals * 5 + penaltyTasks };
    };
    expect(expertProgress(makeSchool(9, 50))).toMatchObject({
      medals: 9, extraTasks: 50, bonusSteps: 5, steps: 14, done: false, left: 1,
    });
    expect(expertProgress(makeSchool(10, 25))).toMatchObject({
      medals: 10, extraTasks: 25, bonusSteps: 5, steps: 15, done: true, left: 0,
    });
    expect(expertProgress(makeSchool(10, 24))).toMatchObject({
      medals: 10, extraTasks: 24, bonusSteps: 4, steps: 14, done: false, left: 1,
    });
  });
});
