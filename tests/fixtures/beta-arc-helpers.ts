/**
 * Общие хелперы автосимулятора полной дуги Двора (075 Т7, 076 Т6): работа с сеансом, редьюсером матча,
 * Школой, Лавкой, сюжетными окнами и вскрытием паков на одном устройстве.
 */
import { expect } from 'vitest';
import yardCfg from '../../src/content/yard.json';
import { cupRead, finishCupRun } from '../../src/app/cup/run';
import { homeInputOfData, trainersOfData, type SectionReader } from '../../src/app/home/fromData';
import { factsOf } from '../../src/app/home/input';
import { finishRun as finishMatchRun, matchRead } from '../../src/app/match/finish';
import { feed, type Run } from '../../src/app/match/run';
import { walletOf } from '../../src/app/save/sections';
import type { Session } from '../../src/app/save/session';
import { tasks } from '../../src/app/school/tasks';
import { nextRun, openRun, settleRun, startFix, submitFix, submitRun, typeInto } from '../../src/app/school/tour';
import { buyPatch, shopView } from '../../src/app/shop/input';
import { enterHome } from '../../src/app/story/entry';
import { numbersOf } from '../../src/app/story/paperFacts';
import { paperInOf, paperSectionsOf } from '../../src/app/story/paperIn';
import { markShownTo, pendingPack } from '../../src/engine/album/award';
import { albumDef, type Album } from '../../src/engine/album/section';
import { cupDef, cupMilestones, type CupResultView, type RoundKey, type SeriesResult } from '../../src/engine/cup';
import { stadiumDef, type Stadium } from '../../src/engine/home/section';
import type { FinishCtx, ResultView, RunningMatch } from '../../src/engine/match';
import { correctInput } from '../../src/engine/school/answers';
import { schoolDef, type School } from '../../src/engine/school/section';
import { tourPlan } from '../../src/engine/school/tour';
import { shopDef, type Shop } from '../../src/engine/shop/section';
import { storyDef, type EntryWindow } from '../../src/engine/story';
import { expectedHit } from '../../src/engine/typing/typing';
import { keymap, yardPack } from '../course/yard';

export const PACK_FACTS = factsOf(yardPack);
export const SHOP_TOTAL_PRICE = yardCfg.catalog.reduce((sum, item) => sum + item.price, 0);
export const START_UTC = Date.UTC(2026, 11, 1, 10, 0, 0);
export const dayStr = (d: number): string => new Date(START_UTC + d * 86_400_000).toISOString().slice(0, 10);
export const clockMs = (d: number, seq: number): number => START_UTC + d * 86_400_000 + seq * 60_000;

export function activeEnv(session: Session): { pid: string; sections: Readonly<Record<string, { data: unknown } | undefined>> } {
  const p = session.player.value;
  if (p.kind !== 'ok') throw new Error(`active player not ok: ${p.kind}`);
  return { pid: p.pid, sections: p.env.sections };
}

export const secOf = <T>(s: Session, def: { name: string; empty(): T }): T =>
  (activeEnv(s).sections[def.name]?.data as T | undefined) ?? def.empty();

export const readerOf = (s: Session): SectionReader => <T>(name: string, empty: T): T =>
  (activeEnv(s).sections[name]?.data as T | undefined) ?? empty;

export const homeOf = (s: Session, today: string) => homeInputOfData(readerOf(s), activeEnv(s).pid, PACK_FACTS, today);

/** Дренирует все доступные сюжетные окна входа на Дом (комиксы, видео, выпуски газеты) и сохраняет `story`. */
export function drainHomeStory(session: Session, today: string, seenWindows: EntryWindow[]): void {
  for (let guard = 0; guard < 16; guard++) {
    const { pid } = activeEnv(session);
    const home = homeOf(session, today);
    const story = secOf(session, storyDef);
    const facts = numbersOf(paperInOf(paperSectionsOf(readerOf(session), pid)));
    const entered = enterHome(story, { cur: home.cur, cup: cupMilestones(secOf(session, cupDef)), day: home.day, facts });
    if (entered.story !== story) expect(session.save({ story: entered.story }).ok).toBe(true);
    if (entered.window === null) break;
    seenWindows.push(entered.window);
  }
}

/** Вскрывает все накопленные паки форм в Раздевалке (`pendingPack` → `markShownTo`). */
export function openPendingPacks(session: Session): void {
  let opened = 0;
  let album: Album = secOf(session, albumDef);
  for (let next = pendingPack(album); next !== null; next = pendingPack(album)) {
    album = markShownTo(album, next.k);
    opened++;
  }
  if (opened > 0) expect(session.save({ album }).ok).toBe(true);
}

export type MatchMode = 'perfect' | 'weak1' | 'weak2' | 'closeLoss' | 'fail' | 'draw';

/** Прогоняет `Run` через настоящий редьюсер печати `feed` в заданном режиме точности/исхода. */
export function playMatchToWhistle(r0: Run, mode: MatchMode, startClock: number): Run {
  let r = r0;
  let t = startClock;
  for (let stepIdx = 0; stepIdx < 12_000 && r.state.phase !== 'result'; stepIdx++) {
    if (r.state.phase === 'idle') throw new Error('match is idle');
    const s: RunningMatch = r.state;
    t += 140;
    if (s.phase === 'break') {
      r = feed(r, { type: 'half2', t: t + 6000 }).run;
      continue;
    }
    if (s.phase === 'penalty') {
      r = feed(r, { type: 'penalty', t, answer: mode === 'perfect' ? 'hit' : 'skip' }).run;
      continue;
    }
    if (!s.typing) continue;

    let targetErrors = 0;
    if (s.phase !== 'warmup') {
      const idx = s.plan[s.at]?.index ?? 0;
      if (mode === 'fail') targetErrors = s.rules.concedeMin;
      else if (mode === 'closeLoss') targetErrors = s.score.me < 2 ? 0 : s.rules.concedeMin;
      else if (mode === 'draw') targetErrors = s.rules.goalMax + 1;
      else if (mode === 'weak1') targetErrors = s.phase === 'half1' && idx === 0 ? s.rules.concedeMin : 0;
      else if (mode === 'weak2') targetErrors = s.phase === 'half1' && idx < 3 ? Math.min(s.rules.concedeMin - 1, Math.max(2, s.rules.goalMax + 1)) : 0;
    }

    const curAttackErrors = s.attackErrors + s.typing.lineErrors;
    if (curAttackErrors < targetErrors && !s.typing.missed.includes(s.typing.pos)) {
      const wrongCh = s.typing.text[s.typing.pos]?.toLowerCase() === 'а' ? 'о' : 'а';
      const wrongHit = expectedHit(keymap, { ...s.typing, text: wrongCh, pos: 0 });
      r = feed(r, { type: 'key', code: wrongHit?.key.code ?? 'KeyF', key: wrongCh, t }).run;
    } else {
      const hit = expectedHit(keymap, s.typing);
      r = feed(r, { type: 'key', code: hit?.key.code ?? '', key: s.typing.text[s.typing.pos] ?? '', t }).run;
    }
  }
  expect(r.state.phase).toBe('result');
  return r;
}

export function whistleLesson(session: Session, run: Run, ctx: FinishCtx): ResultView {
  const fin = finishMatchRun(run, ctx, {
    read: () => matchRead(activeEnv(session).sections),
    save: (patch) => session.save(patch),
    readStory: () => secOf(session, storyDef),
    journal: { put: () => Promise.resolve() },
  });
  if (fin.kind !== 'done') throw new Error(`unexpected finish kind: ${fin.kind}`);
  return fin.view;
}

export function whistleCup(
  session: Session,
  run: Run,
  ctx: { now: number; day: string; matchId: string; round: RoundKey },
  series: SeriesResult | null = null,
): CupResultView {
  const fin = finishCupRun(run, ctx, {
    read: () => cupRead(activeEnv(session).sections),
    save: (patch) => session.save(patch),
    readStory: () => secOf(session, storyDef),
    journal: { put: () => Promise.resolve() },
  }, series);
  if (fin.kind !== 'cup') throw new Error(`unexpected cup finish kind: ${fin.kind}`);
  return fin.view;
}

export function runSchoolTour(session: Session, today: string, seed: number, makeOneMistake = false): void {
  const school: School = secOf(session, schoolDef);
  const wallet = walletOf(activeEnv(session).sections);
  const stadium: Stadium = secOf(session, stadiumDef);
  const plan = tourPlan(school, tasks, school.grade, seed, { trainerDone: trainersOfData(readerOf(session)) });
  expect(plan).not.toBeNull();
  let run = openRun(plan!);
  if (run.stage === 'trainer') run = { ...run, stage: 'ask' };
  let mistook = false;
  while (run.stage === 'ask') {
    const task = run.tour.tasks[run.tour.i]!;
    if (makeOneMistake && !mistook && task.answer.kind === 'integer') {
      mistook = true;
      run = submitRun(typeInto(run, { kind: 'integer', value: '999999' }));
      expect(run.stage).toBe('etalon');
      run = nextRun(run);
      continue;
    }
    run = submitRun(typeInto(run, correctInput(task.answer)));
  }
  expect(run.stage).toBe('result');
  const settled = settleRun(run, { wallet, school, stadium }, today);
  expect(settled.school).not.toBeNull();
  let nextSchool = settled.school!;
  if (mistook) {
    let fixRun = startFix(settled.run);
    expect(fixRun.stage).toBe('fix');
    fixRun = typeInto(fixRun, correctInput(fixRun.tour.tasks[fixRun.fixIdx!]!.answer));
    const fixed = submitFix(fixRun, nextSchool);
    expect(fixed.run.last).toBe('ok');
    nextSchool = fixed.school;
  }
  expect(session.save({ school: nextSchool }).ok).toBe(true);
}

export function buyAllShopItems(session: Session, today: string): number {
  let spent = 0;
  for (const item of yardCfg.catalog) {
    const out = buyPatch({ wallet: walletOf(activeEnv(session).sections), shop: secOf<Shop>(session, shopDef) }, item.id, homeOf(session, today).cur);
    expect(out.ok, `buy ${item.id}`).toBe('ok');
    expect(session.save(out.patch!).ok).toBe(true);
    spent += item.price;
  }
  const view = shopView(homeOf(session, today));
  expect(view.all).toBe(true);
  expect(view.dream).toBeNull();
  return spent;
}
