/**
 * Спека 078 Т4 (М4, М11, М12, М15): снятие замков Школы, хвост recent, ротация задач пенальти и тура,
 * плоская лесенка yard.g1.002 и показ блока «Решение» при ошибке в Пенальти и Школе.
 */
import { readFileSync } from 'node:fs';
import { ref, shallowRef } from 'vue';
import { describe, expect, it } from 'vitest';
import { useMatchPenalty } from '../../src/app/match/useMatchPenalty';
import { buildStart, startRun, type Run } from '../../src/app/match/run';
import { tourGate } from '../../src/app/school/gate';
import { tasks as realTasks } from '../../src/app/school/tasks';
import { courseLessons, dictionary } from '../course/yard';
import { houseState, type HomeInput } from '../../src/engine/home';
import { emptyCup } from '../../src/engine/cup/section';
import { finishCup } from '../../src/engine/cup/finish';
import { finishMatch } from '../../src/engine/match/finish';
import { createRandom } from '../../src/engine/random';
import { emptyStadium } from '../../src/engine/home/section';
import { ruCourseDef } from '../../src/engine/course/section';
import { emptyDay } from '../../src/engine/day/section';
import { formDef } from '../../src/engine/form/section';
import { coachDef } from '../../src/engine/coach/section';
import { albumDef } from '../../src/engine/album/section';
import { walletDef } from '../../src/engine/rewards/section';
import type { Purse } from '../../src/engine/rewards/cash';
import { correctInput } from '../../src/engine/school/answers';
import { finishKicks, finishTour } from '../../src/engine/school/finish';
import { kindOf, skipTrainer, waitingKind } from '../../src/engine/school/order';
import { emptySchool, RECENT_MAX, schoolDef, type School } from '../../src/engine/school/section';
import { pickPenaltyTask, type Task } from '../../src/engine/school/tasks';
import { pickTasks, poolOf, step, tourPlan, type Tour } from '../../src/engine/school/tour';
import type { Effect, MatchResult } from '../../src/engine/match/types';
import { ru } from '../../src/i18n/ru';

const src = (p: string): string => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

const mkTask = (i: number, over: Partial<Task> = {}): Task => ({
  id: `rot.t.${i}`,
  no: 5000 + i,
  text: `Задача ${i}`,
  answer: { kind: 'integer', value: i },
  solution: `Разбор ${i}`,
  verified: true,
  level: 1,
  grade: 4,
  line: 'arith',
  ...over,
});

const mkChoice = (i: number, over: Partial<Task> = {}): Task =>
  mkTask(i, { answer: { kind: 'choice', options: ['А', 'Б'], correct: 0 }, ...over });

const purse = (school: School = emptySchool()): Purse => ({
  wallet: walletDef.empty(),
  school,
  stadium: emptyStadium(),
});

const entry = (n: number, kind: string, medal = 1) => ({ n, kind, medal, first: 3, day: '2026-12-30' });

const homeIn = (o: Partial<HomeInput> = {}): HomeInput => ({
  cur: 6, day: 2, matchesToday: 0, played: 2, stars: {}, best: 0, coins: 0, fans: 0, bought: [],
  friendly: false, round: null, end: false, region: false, pause5: false, extras: {}, ...o,
});

const matchSave = (school: School = emptySchool()) => ({
  course: { ...ruCourseDef.empty(), current: 'ru.yard.l1' },
  wallet: walletDef.empty(),
  day: emptyDay(),
  school,
  form: formDef.empty(),
  coach: coachDef.empty(),
  stadium: emptyStadium(),
  album: albumDef.empty(),
});

const matchResult = (penaltyScored: boolean, offered = true): MatchResult => ({
  verdict: 'win',
  counted: true,
  score: { me: 3, opp: 0 },
  total: { me: penaltyScored ? 4 : 3, opp: 0 },
  half1: { me: 2, opp: 0 },
  half2: { me: 1, opp: 0 },
  extra: { me: 0, opp: 0 },
  penalty: { offered, scored: penaltyScored },
  replay: null,
  stats: { correct: 50, errors: 0, keyErrors: {}, fingerErrors: {}, startedAt: 0, lastAt: 20_000, intervals: [] },
  play: { correct: 50, errors: 0, keyErrors: {}, fingerErrors: {}, startedAt: 0, lastAt: 20_000, intervals: [] },
  presses: [],
});

const playAll = (tour: Tour): Tour =>
  tour.tasks.reduce((cur, t) => step(cur, correctInput(t.answer)).tour, tour);

describe('078 Т4 · М4: снятие замков Школы и добровольный тренажёр', () => {
  it('К13 М4: tourGate пускает в Школу без матча дня, waitingKind всегда null, needsTrainer проверяет trainerSkip без цикла', () => {
    // Ловит: возврат замка afterMatch в tourGate/Доме или вечный цикл TrainerCard после клика «Сразу в тур N».
    expect(tourGate('ok', false)).toEqual({ kind: 'open' });
    expect(tourGate('ok', true)).toEqual({ kind: 'open' });
    expect(tourGate('readonly', false).kind).toBe('blocked');

    expect(houseState('school', homeIn({ day: 2, matchesToday: 0, played: 2 }))).toEqual({
      lock: null,
      sub: { key: 'emblem', n: 0 },
      mark: 'new',
    });
    expect(houseState('school', homeIn({ day: 3, matchesToday: 0, played: 5 }))).toEqual({
      lock: null,
      sub: { key: 'emblem', n: 0 },
      mark: '',
    });

    const beforeTour5: School = { ...emptySchool(), tours: [1, 2, 3, 4].map((n) => entry(n, kindOf(n).id)) };
    const multiTasks = Array.from({ length: 6 }, (_, i) =>
      mkTask(100 + i, { answer: { kind: 'multi', options: ['Да', 'Нет'], correct: [0] } }),
    );
    const bank = [...Array.from({ length: 6 }, (_, i) => mkTask(i + 1)), ...multiTasks];
    const first = tourPlan(beforeTour5, bank, 4, 1);
    expect(first).toMatchObject({ n: 5, kind: 'multi', trainer: 'multi', waiting: null, repeat: false });

    const skippedSchool = skipTrainer(beforeTour5, 'multi');
    expect(waitingKind(skippedSchool, [])).toBeNull();
    const afterSkip = tourPlan(skippedSchool, bank, 4, 1);
    expect(afterSkip).toMatchObject({ n: 5, kind: 'multi', trainer: null, waiting: null, repeat: false });
    expect(afterSkip?.tasks.every((t) => t.answer.kind === 'multi')).toBe(true);
  });

  it('К13 М4: TourScreen и TrainerCard пробрасывают cur/canGoBase, проверяют formsBuildable и показывают памятку раннего формата', () => {
    // Ловит: выброс на /home при закрытой Базе/несобираемых Парах, отсутствие памятки при cur <= game.lesson и возврат afterMatch.
    const schoolSrc = src('src/screens/school/SchoolScreen.vue');
    const tourSrc = src('src/screens/school/TourScreen.vue');
    const cardSrc = src('src/screens/school/TrainerCard.vue');
    const waitsSrc = src('src/screens/school/TourWaits.vue');
    expect(schoolSrc).not.toContain('afterMatch');
    expect(tourSrc).not.toContain('afterMatch');
    expect(waitsSrc).not.toContain('waitingKind');
    expect(tourSrc).toContain('formsBuildable');
    expect(tourSrc).toContain(':cur=');
    expect(tourSrc).toContain(':can-go-base=');
    expect(tourSrc).toContain('learnedLessonNo(');
    expect(tourSrc).not.toContain('const learnedLesson =');
    expect(tourSrc).toContain('top: 96px; width: 820px; height: 524px;');
    expect(cardSrc).toContain('cur');
    expect(cardSrc).toContain('canGoBase');
    expect(cardSrc).toContain('t.early');
    expect(cardSrc).toContain('t.skipDirect');
    expect(cardSrc).toContain('min-height: 44px; padding: 8px 10px;');
    expect(ru.school.trainer.early).toBe('Ты дошёл до нового вида задач раньше уроков печати. Не волнуйся: новых букв в тренажёре нет — только мышь, стрелки, Tab, цифры и уже знакомые буквы.');
    expect(ru.school.trainer.skipDirect).toContain('{n}');
    expect('afterMatch' in ru.school.tour).toBe(false);
    expect(ru.home.coach.day2).toBe('Открылась Школа — там олимпиадные задачи.');
  });
});

describe('078 Т4 · М11: хвост recent, пропорциональный pickPenaltyTask и ротация линий в туре', () => {
  it('К13 М11: School.recent валидируется до 32 id, совместим со старыми сохранениями, пишется на финише тура и любом пенальти', () => {
    // Ловит: несовместимость без recent, переполнение > 32, запись в tourPlan (ломка F5) или пропуск miss/skip пенальти.
    expect(RECENT_MAX).toBe(32);
    expect(schoolDef.check(emptySchool())).toEqual([]);
    const ok32 = Array.from({ length: 32 }, (_, i) => `yard.g1.${i + 1}`);
    expect(schoolDef.check({ ...emptySchool(), recent: ok32 })).toEqual([]);
    expect(schoolDef.check({ ...emptySchool(), recent: [...ok32, 'yard.g1.33'] })).toEqual(['recent']);
    expect(schoolDef.check({ ...emptySchool(), recent: ['bad id!'] })).toEqual(['recent']);

    // tourPlan не мутирует school и детерминирован на F5
    const bank = Array.from({ length: 10 }, (_, i) => mkTask(i + 1));
    const s0 = emptySchool();
    const p1 = tourPlan(s0, bank, 4, 77)!;
    const p2 = tourPlan(s0, bank, 4, 77)!;
    expect(s0.recent).toBeUndefined();
    expect(p1.tasks.map((t) => t.id)).toEqual(p2.tasks.map((t) => t.id));

    // finishTour и finishKicks пишут показанные id в recent, повтор с тем же sid не меняет раздел
    const fin = finishTour(purse(s0), playAll(p1), { day: '2026-12-30' });
    expect(fin.save.school.recent).toEqual(p1.tasks.map((t) => t.id));
    expect(finishTour(fin.save, playAll(p1), { day: '2026-12-30' }).save.school).toEqual(fin.save.school);
    const kicksRes = finishKicks(purse(s0), playAll(p1), { ref: 'kicks-rot-1' });
    expect(kicksRes.save.school.recent).toEqual(p1.tasks.map((t) => t.id));

    // whistle / finishMatch пишет shownTaskId в recent на голе, промахе и «Не бить», но в solved — только на голе
    const goal = finishMatch(matchSave(), matchResult(true), {
      now: 1000, day: '2026-12-30', lessonId: 'ru.yard.l1', matchId: 'm-goal',
      penaltyTaskId: 'yard.g4.001', shownTaskId: 'yard.g4.001',
    });
    expect(goal.save.school.solved).toEqual(['yard.g4.001']);
    expect(goal.save.school.recent).toEqual(['yard.g4.001']);
    expect(goal.save.school.knower).toBe(1);

    const miss = finishMatch(goal.save, matchResult(false, true), {
      now: 2000, day: '2026-12-30', lessonId: 'ru.yard.l1', matchId: 'm-miss',
      shownTaskId: 'yard.g4.002',
    });
    expect(miss.save.school.solved).toEqual(['yard.g4.001']);
    expect(miss.save.school.recent).toEqual(['yard.g4.001', 'yard.g4.002']);
    expect(miss.save.school.knower).toBe(1);

    const skip = finishMatch(miss.save, matchResult(false, false), {
      now: 3000, day: '2026-12-30', lessonId: 'ru.yard.l1', matchId: 'm-skip',
      shownTaskId: 'yard.g4.003',
    });
    expect(skip.save.school.solved).toEqual(['yard.g4.001']);
    expect(skip.save.school.recent).toEqual(['yard.g4.001', 'yard.g4.002', 'yard.g4.003']);
    expect(skip.save.school.knower).toBe(1);

    // finishCup при промахе/пропуске пенальти принимает явный shownTaskId отдельно от penaltyTaskId: пишет recent, не трогая solved и knower
    const cupMiss = finishCup(
      { ...matchSave(), cup: emptyCup() },
      matchResult(false, true),
      null,
      { now: 4000, day: '2026-12-30', matchId: 'cup-miss', round: 'g1', shownTaskId: 'yard.g4.004' },
    );
    expect(cupMiss.save.school.recent).toEqual(['yard.g4.004']);
    expect(cupMiss.save.school.solved).toEqual([]);
    expect(cupMiss.save.school.knower).toBe(0);

    // KicksScreen синхронизирован с learnedLessonNo и держит flex: none на шапке/подвале вокруг TaskAnswer
    const kicksSrc = src('src/screens/school/KicksScreen.vue');
    expect(kicksSrc).toContain('learnedLessonNo(');
    expect(kicksSrc).toContain('.zad { flex: none;');
    expect(kicksSrc).toContain('.ans { flex: none;');
  });

  it('К13 М11: useMatchPenalty отдаёт shownTaskId при пропуске «Не бить» и передаёт сохранённый recent в pickPenaltyTask', () => {
    // Ловит: потерю shownTaskId при skip или игнорирование sec(schoolDef).recent в useMatchPenalty.
    const lesson = courseLessons.find((l) => !l.friendly)!;
    const started = startRun(buildStart(lesson, 7, dictionary)).run;
    if (started.state.phase === 'idle') throw new Error('матч не начат');
    const half2At = started.state.plan.findIndex((a) => a.phase === 'half2');
    const penaltyRun: Run = {
      ...started,
      state: {
        ...started.state,
        phase: 'penalty',
        at: half2At >= 0 ? half2At : 0,
        penalty: { offered: true, scored: false },
      },
    };
    const run = shallowRef<Run | null>(penaltyRun);
    const appliedEffects: Effect[] = [];
    const lessonNo = ref(1);
    const finished = ref(false);
    const pen = useMatchPenalty({
      run,
      lessonNo,
      finished,
      now: () => 1000,
      apply: (out) => {
        run.value = out.run;
        appliedEffects.push(...out.effects);
      },
      finish: () => undefined,
      pid: () => 'p-rot-test',
      grade: () => 4,
      solved: () => [],
      recent: () => ['yard.g4.001'],
    });
    pen.openIfNeeded(42);
    const shownId = pen.shownTaskId();
    expect(typeof shownId).toBe('string');
    expect(shownId).not.toBe('yard.g4.001');
    // Реальный пропуск «Не бить»: событие уходит в движок, flow закрывается, penaltyTaskId пуст, а shownTaskId сохранён
    pen.skip();
    expect(appliedEffects.some((e) => e.kind === 'fact' && e.fact.fact === 'penalty' && e.fact.answer === 'skip')).toBe(true);
    expect(pen.flow.value).toBeNull();
    expect(pen.shownTaskId()).toBe(shownId);
    expect(pen.penaltyTaskId()).toBeUndefined();
    expect(src('src/screens/match/MatchScreen.vue')).toContain('recent: () => sec(schoolDef).recent');
    expect(src('src/screens/match/MatchScreen.vue')).toContain('penalty.shownTaskId()');
    expect(src('src/app/cup/useCupMatch.ts')).toContain('ctx.shownTaskId');
  });

  it('К13 М11: pickPenaltyTask выбирает пропорционально при < 3 задачах других видов и избегает prevKind при >= 3', () => {
    // Ловит: принудительный 50/50 при 1–2 задачах другого вида или потерю ротации при >= 3 свежих задачах.
    const ints = Array.from({ length: 10 }, (_, i) => mkTask(i + 1));
    const twoChoices = [mkChoice(101), mkChoice(102)];
    const smallOther = [...ints, ...twoChoices];
    const pickedKindsSmall = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      pickedKindsSmall.add(pickPenaltyTask(smallOther, seed, 5, { grade: 4, prevKind: 'integer' }).answer.kind);
    }
    expect(pickedKindsSmall.has('integer')).toBe(true);
    expect(pickedKindsSmall.has('choice')).toBe(true);

    const threeChoices = [...twoChoices, mkChoice(103)];
    const bigOther = [...ints, ...threeChoices];
    for (let seed = 1; seed <= 30; seed++) {
      expect(pickPenaltyTask(bigOther, seed, 5, { grade: 4, prevKind: 'integer' }).answer.kind).toBe('choice');
    }
  });

  it('К13 М11: pickTasks смешивает линии и держит приоритет !done&&!recent → !done → !recent → остальные; poolOf держит коридор ±1', () => {
    // Ловит: зацикливание тура на одной линии, игнор recent в туре или выдачу 1-го класса пятикласснику.
    const multiLinePool: Task[] = [
      ...Array.from({ length: 4 }, (_, i) => mkTask(10 + i, { line: 'arith' })),
      ...Array.from({ length: 4 }, (_, i) => mkTask(20 + i, { line: 'logic' })),
      ...Array.from({ length: 4 }, (_, i) => mkTask(30 + i, { line: 'geom' })),
      ...Array.from({ length: 4 }, (_, i) => mkTask(40 + i, { line: 'sport' })),
    ];
    const mixed = pickTasks(multiLinePool, 4, emptySchool(), createRandom(13));
    expect(new Set(mixed.tasks.map((t) => t.line)).size).toBe(4);

    // Строгий порядок 4 приоритетов
    const tFresh = mkTask(1, { id: 'p.fresh' });
    const tDoneNoRec = mkTask(2, { id: 'p.done' });
    const tFreshRec = mkTask(3, { id: 'p.rec' });
    const tBoth = mkTask(4, { id: 'p.both' });
    const school: School = { ...emptySchool(), solved: ['p.done', 'p.both'], recent: ['p.rec', 'p.both'] };
    const all4 = [tBoth, tDoneNoRec, tFreshRec, tFresh];
    expect(pickTasks(all4, 1, school, createRandom(1)).tasks.map((t) => t.id)).toEqual(['p.fresh']);
    expect(pickTasks(all4, 2, school, createRandom(1)).tasks.map((t) => t.id)).toEqual(['p.fresh', 'p.rec']);
    expect(pickTasks(all4, 3, school, createRandom(1)).tasks.map((t) => t.id)).toEqual(['p.fresh', 'p.rec', 'p.done']);
    expect(pickTasks(all4, 4, school, createRandom(1)).tasks.map((t) => t.id)).toEqual(['p.fresh', 'p.rec', 'p.done', 'p.both']);

    // Коридор [max(1, grade-1), grade] с расширением ±1
    const graded: Task[] = [
      mkTask(1, { grade: 1 }),
      mkTask(2, { grade: 3 }),
      mkTask(3, { grade: 4 }),
      mkTask(4, { grade: 5 }),
      mkTask(5, { grade: 6 }),
    ];
    const strict5 = poolOf(graded, ['integer'], 5);
    expect(strict5.map((t) => t.grade).sort()).toEqual([4, 5]);
    const wide5 = poolOf(graded, ['integer'], 5, undefined, { minSize: 4 });
    expect(wide5.map((t) => t.grade).sort()).toEqual([3, 4, 5, 6]);
    expect(wide5.some((t) => t.grade === 1)).toBe(false);

    // Первоклассник при одних задачах 6-го класса получает пустой пул (дальше tourPlan откатывается в repeat)
    expect(poolOf([mkTask(60, { grade: 6 })], ['integer'], 1)).toEqual([]);
  });

  it('К13 М11: в банке задач нет полных дублей по условию, ответу и рисунку', () => {
    // Ловит: копирование существующей задачи (например, дубль yard.g1.157 == yard.g1.109) при досыпке банка.
    const key = (t: Task): string => JSON.stringify([t.text.trim(), t.answer, t.figure ?? '']);
    const seen = new Map<string, string>();
    const dups: string[] = [];
    for (const t of realTasks) {
      const k = key(t);
      const prev = seen.get(k);
      if (prev) dups.push(`${prev} == ${t.id}`);
      else seen.set(k, t.id);
    }
    expect(dups).toEqual([]);
  });
});

describe('078 Т4 · М12 и М15: плоская лесенка yard.g1.002 и блок «Решение» при ошибке', () => {
  it('К13 М12: yard.g1.002 описывает плоскую лесенку из квадратных плиток с ответом 3 и файлом blocks-tower.webp', () => {
    // Ловит: старую формулировку про «кубики» или потерю иллюстрации у yard.g1.002.
    const t = realTasks.find((x) => x.id === 'yard.g1.002');
    expect(t).toBeDefined();
    expect(t?.answer).toEqual({ kind: 'integer', value: 3 });
    expect(t?.figure).toBe('art/tasks/blocks-tower.webp');
    expect(t?.text).toContain('квадратных плиток');
    expect(t?.text).toContain('плоскую лесенку');
    expect(t?.solution).toContain('плиток');
  });

  it('К13 М15: ru.paper.solution задан; TaskPaper и TaskAnswer показывают .solution строго при ошибке с автопрокруткой и скроллом', () => {
    // Ловит: отсутствие блока «Решение» при промахе в Пенальти/Школе, показ на кадре гола Э1.19 или потерю прокрутки.
    expect(ru.paper.solution).toBe('Решение');
    const paperSrc = src('src/components/paper/TaskPaper.vue');
    expect(paperSrc).toContain("verdict?.kind === 'miss' && task.solution");
    expect(paperSrc).toContain('class="solution"');
    expect(paperSrc).toContain('t.solution');
    expect(paperSrc).toContain('scrollIntoView');
    expect(paperSrc).toContain('measure()');

    const answerSrc = src('src/components/school/TaskAnswer.vue');
    expect(answerSrc).toContain('missed && missed.etalon.solution');
    expect(answerSrc).toContain('ref="solutionEl"');
    expect(answerSrc).toContain('scrollIntoView');
    expect(answerSrc).toContain('class="solution"');
    expect(answerSrc).toContain('ru.paper.solution');
    expect(answerSrc).toContain('overflow-y: auto');
  });
});
