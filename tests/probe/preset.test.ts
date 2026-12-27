/**
 * Постановка прогресса для проверки (069 Т2, К4): сетка входов даёт годный конверт, урок N — N-й id, Кубок — только функциями раздела.
 */
import { describe, expect, it } from 'vitest';
import { SECTIONS } from '../../src/app/save/sections';
import pack from '../../src/content/packs/ru.yard/lessons.json';
import { markShownTo } from '../../src/engine/album/award';
import { albumDef, type Album } from '../../src/engine/album/section';
import { awardRound, claimPack, emptyCup, recordKo, recordTour, roundStates, type Cup, type RoundKey } from '../../src/engine/cup';
import { emptyStadium } from '../../src/engine/home/section';
import type { AlbumPurse } from '../../src/engine/rewards/cash';
import { emptySchool, schoolDef, type School } from '../../src/engine/school/section';
import { addPart, emblemN, expertProgress, medalOf } from '../../src/engine/school/medal';
import { kindOf } from '../../src/engine/school/order';
import { isDay } from '../../src/engine/save/section';
import type { Task } from '../../src/engine/school/tasks';
import {
  CUP_STATES,
  SCHOOL_TOURS_MAX,
  STORY_MODES,
  cupAt,
  cupSectionsAt,
  defaultCounters,
  defaultDay,
  filterProbeTasks,
  presetPatch,
  schoolAt,
  storyAt,
  taskArtKind,
  totalStars,
  type CupState,
  type ProbeInput,
} from '../../src/engine/probe/preset';
import { cupMilestones } from '../../src/engine/cup';
import { enterHome } from '../../src/app/story/entry';
import type { Story } from '../../src/engine/story';
import { gameDay } from '../../src/app/home/input';
import { createPlayer, envelopeProblems, writePlayer } from '../../src/engine/save/envelope';

const ORDER: readonly string[] = pack.order;
const TODAY = '2026-11-18';
const CTX = { order: ORDER, dayAgo: (ago: number) => new Date(Date.parse(TODAY) - ago * 86400e3).toISOString().slice(0, 10), now: Date.parse('2026-11-18T10:00:00Z') };
const input = (over: Partial<ProbeInput> = {}): ProbeInput => ({ lesson: 1, stars: 3, coins: 500, fans: 0, day: 1, todayN: 0, cup: 'none', bought: false, ...over });
const envOf = (patch: Record<string, unknown>) => writePlayer(createPlayer({ pid: 'p1', name: 'Саша' }, SECTIONS), patch);

describe('069-Т2-К4: presetPatch', () => {
  it('К4 сетка входов (урок × звёзды × Кубок × монеты × вещи) — конверт без замечаний', () => {
    // Ловит: постановка пишет раздел, который `check` отвергает, — «Поставить» упало бы в `invalid` на живом сохранении.
    const lessons = [1, 2, 17, 30, ORDER.length, ORDER.length + 1];
    let n = 0;
    for (const lesson of lessons)
      for (const stars of [0, 1, 2, 3] as const)
        for (const cup of CUP_STATES)
          for (const coins of [0, 500])
            for (const bought of [false, true]) {
              const why = envelopeProblems(envOf(presetPatch(input({ lesson, stars, cup, coins, bought, day: defaultDay(lesson), todayN: lesson % 3 }), CTX)), SECTIONS);
              expect(why, `урок ${lesson}, звёзды ${stars}, Кубок ${cup}`).toEqual([]);
              n++;
            }
    expect(n).toBe(lessons.length * 4 * CUP_STATES.length * 2 * 2);
  });

  it('К4 урок N → current — N-й id порядка, пройдены все прежние; «Двор пройден» — последний текущий и все пройдены', () => {
    // Ловит: сдвиг на единицу (поставили урок 30 — Дом показывает 29 или 31), снятие звёзд у части прежних уроков.
    const at = (lesson: number) => presetPatch(input({ lesson, stars: 2, day: 10 }), CTX)['course:ru'] as { current: string; lessons: Record<string, { stars: number; done: string }> };
    const c30 = at(30);
    expect(c30.current).toBe(ORDER[29]);
    expect(Object.keys(c30.lessons)).toEqual(ORDER.slice(0, 29));
    expect(Object.values(c30.lessons).every((m) => m.stars === 2)).toBe(true);
    expect(at(1).current).toBe(ORDER[0]);
    expect(Object.keys(at(1).lessons)).toEqual([]);
    const all = at(ORDER.length + 1);
    expect(all.current).toBe(ORDER[ORDER.length - 1]);
    expect(Object.keys(all.lessons)).toEqual([...ORDER]);
    // вход вне границ зажимается, а не пишет мусор
    expect(at(999).current).toBe(ORDER[ORDER.length - 1]);
    expect(at(-5).current).toBe(ORDER[0]);
  });

  it('К4 Кубок — ровно то, что получилось бы вызовами раздела (recordTour, recordKo, claimPack) в нужном порядке', () => {
    // Ловит: Кубок собран руками (поле на поле) — состояние, до которого игра дойти не может; расхождение паков и титула.
    const D = '2026-11-18';
    const group = (n: number): Cup => {
      let c = emptyCup();
      const scores: [number, number][] = [[2, 1], [1, 1], [1, 1]];
      for (let t = 1; t <= n; t++) c = recordTour(c, t, scores[t - 1]![0], scores[t - 1]![1]);
      return c;
    };
    const ko = (c: Cup, rounds: ('r16' | 'qf' | 'sf' | 'f')[], f = [2, 1]): Cup => {
      for (const r of rounds) c = recordKo(c, r, r === 'f' ? f[0]! : 2, r === 'f' ? f[1]! : 1, null, D);
      return c;
    };
    const packs = (c: Cup, keys: Cup['packs']): Cup => keys.reduce((acc, k) => claimPack(acc, k).cup, c);
    const want: Record<CupState, Cup> = {
      none: emptyCup(),
      tour1: packs(group(1), ['g1']),
      group: packs(group(3), ['g1', 'g2', 'g3']),
      r16: packs(ko(group(3), ['r16']), ['g1', 'g2', 'g3', 'r16']),
      qf: packs(ko(group(3), ['r16', 'qf']), ['g1', 'g2', 'g3', 'r16', 'qf']),
      sf: packs(ko(group(3), ['r16', 'qf', 'sf']), ['g1', 'g2', 'g3', 'r16', 'qf', 'sf']),
      'final-lost': packs(ko(group(3), ['r16', 'qf', 'sf', 'f'], [1, 2]), ['g1', 'g2', 'g3', 'r16', 'qf', 'sf']),
      title: packs(ko(group(3), ['r16', 'qf', 'sf', 'f']), ['g1', 'g2', 'g3', 'r16', 'qf', 'sf', 'f']),
    };
    for (const state of CUP_STATES) expect(cupAt(state, D), state).toEqual(want[state]);
    expect(cupAt('title', D)).toMatchObject({ title: 'gold', titleDay: D });
    expect(cupAt('final-lost', D)).toMatchObject({ title: 'silver', titleDay: null });
    // в раздел игрока Кубок попадает как есть
    expect(presetPatch(input({ cup: 'sf' }), CTX).cup).toEqual(want.sf);
  });

  it('К4 «финал»: полуфинал выигран, финал открыт — состояние Кубка видит правило раундов', () => {
    // Ловит: ярлык «финал» ставит не то (финал уже сыгран или полуфинал ещё впереди) — владелец откроет Дом без «финал впереди».
    const cup = presetPatch(input({ lesson: 33, cup: 'sf' }), CTX).cup as Cup;
    expect(roundStates(cup, { cur: 33, dayN: 20 })).toEqual(['won', 'won', 'won', 'won', 'won', 'won', 'open']);
  });

  it('К4 день и вещи: день не меньше 1, «сегодня» только при матчах сегодня, вещи — по урокам каталога', () => {
    // Ловит: день 0 или «сегодня» без матчей (ритм дня «пальцы устали» на пустом дне), вещи, закрытые на этом уроке.
    const d0 = presetPatch(input({ lesson: 1, day: 0 }), CTX).day as { days: number; today: string | null; played: number };
    // игры ещё не было (урок 1, матчей нет): дня нет совсем — Дом начнёт с дня 1, а не со 2-го (К4: игровой день как у образца)
    expect(d0).toMatchObject({ days: 0, today: null, played: 0 });
    const d2 = presetPatch(input({ lesson: 17, day: 9, todayN: 2 }), CTX).day as { today: string; todayN: number; played: number };
    expect(d2).toMatchObject({ today: TODAY, todayN: 2 });
    expect(d2.played).toBeGreaterThanOrEqual(2);
    const d3 = presetPatch(input({ lesson: 17, day: 9, todayN: 0 }), CTX).day as { today: string; todayN: number };
    // игровой день — `days` при «сегодня» = сегодня (образец кадров, `states.mjs:423`): со вчерашним днём Дом показал бы день на 1 больше
    expect(d3.today).toBe(TODAY);
    const none = presetPatch(input({ lesson: 1, bought: true }), CTX).shop as { bought: string[] };
    const all = presetPatch(input({ lesson: 30, bought: true }), CTX).shop as { bought: string[] };
    expect(none.bought.length).toBeLessThan(all.bought.length);
    expect(presetPatch(input({ lesson: 30 }), CTX).shop).toEqual({ bought: [] });
  });

  it('К4 игровой день Дома — ровно введённый, матчей не меньше дней, «пальцы» не мешают', () => {
    // Ловит: сдвиг дня на 1 (урок 1 без матчей → Дом на дне 2 с «новым» Школы; урок 2 с днём 50 при 2 сыгранных матчах — меньше матчей, чем дней).
    for (const [lesson, day, todayN] of [[1, 1, 0], [2, 50, 0], [17, 9, 0], [17, 9, 2], [30, 40, 1]] as const) {
      const d = presetPatch(input({ lesson, day, todayN }), CTX).day as { days: number; today: string | null; played: number };
      if (lesson === 1 && todayN === 0) {
        expect(gameDay(d as never, TODAY), 'урок 1 без матчей').toBe(1);
        continue;
      }
      expect(gameDay(d as never, TODAY), `урок ${lesson}, день ${day}`).toBe(day);
      expect(d.played, `урок ${lesson}, день ${day}`).toBeGreaterThanOrEqual(d.days);
    }
  });

  it('К4 матчей не меньше туров и раундов Кубка: «чемпион» на уроке 1 — все 7 матчей сыграны', () => {
    // Ловит: Кубок собран, а `played` меньше его матчей (счёт матчей Базы и ритм дня не сходятся с Кубком).
    const d = presetPatch(input({ lesson: 1, day: 1, cup: 'title' }), CTX).day as { played: number; days: number; today: string };
    expect(d.played).toBeGreaterThanOrEqual(7);
    expect(d.today).toBe(TODAY);
    for (const state of CUP_STATES) {
      const need = cupSectionsAt(state, TODAY).matches;
      expect((presetPatch(input({ lesson: 1, cup: state }), CTX).day as { played: number }).played, state).toBeGreaterThanOrEqual(need);
    }
  });

  it('К4 альбом Кубка — то, что дала бы цепочка вызовов игры: пак за каждый выигранный раунд и призовые формы', () => {
    // Ловит: Кубок «чемпион» с забранными паками и пустым альбомом — игра их уже не выдаст (паки и формы потеряны насовсем).
    let purse: AlbumPurse = { wallet: { coins: 0, rest: 0, paid: [] }, school: emptySchool(), stadium: emptyStadium(), album: albumDef.empty() };
    let cup = emptyCup();
    const step = (round: RoundKey, next: Cup): void => {
      cup = next;
      const a = awardRound(purse, cup, round);
      purse = a.purse;
      cup = a.cup;
    };
    step('g1', recordTour(cup, 1, 2, 1));
    step('g2', recordTour(cup, 2, 1, 1));
    step('g3', recordTour(cup, 3, 1, 1));
    for (const r of ['r16', 'qf', 'sf', 'f'] as const) step(r, recordKo(cup, r, 2, 1, null, TODAY));
    const album = (st: CupState) => presetPatch(input({ cup: st }), CTX).album as Album;
    expect(album('title')).toEqual(markShownTo(purse.album, purse.album.packs));
    expect(album('title')).toMatchObject({ packs: 7, shown: 7, prize: ['p-turq', 'p-red', 'p-ystars', 'p-champ'] });
    expect(album('final-lost')).toMatchObject({ packs: 6, prize: ['p-turq', 'p-red'] });
    expect(album('qf')).toMatchObject({ packs: 5, prize: ['p-turq'] });
    expect(album('none')).toEqual({ packs: 0, shown: 0, worn: null, prize: [], boots: null });
    // и конверт с таким альбомом принят проверкой
    for (const st of CUP_STATES) expect(envelopeProblems(envOf(presetPatch(input({ cup: st }), CTX)), SECTIONS), st).toEqual([]);
  });

  it('К61: класс игрока в presetPatch сохраняется в school.grade и проходит проверку конверта', () => {
    // Ловит: потерю выбранного класса 1–8 при постановке прогресса в пульте «Проверка».
    for (const g of [1, 4, 8] as const) {
      const patch = presetPatch(input({ lesson: 5, grade: g }), CTX);
      expect((patch.school as { grade: number | null }).grade).toBe(g);
      expect(envelopeProblems(envOf(patch), SECTIONS), `класс ${g}`).toEqual([]);
    }
    const unset = presetPatch(input({ lesson: 1, grade: null }), CTX);
    expect((unset.school as { grade: number | null }).grade).toBeNull();
  });

  it('К60.1 (Момент 4) defaultCounters: Урок 1 = 0/0, Урок N = естественный темп с учётом туров Кубка', () => {
    // Ловит: зашитые 500 монет на старте новичка, отсутствие роста по урокам или игнор туров Кубка.
    expect(defaultCounters(1, 'none', ORDER.length)).toEqual({ coins: 0, fans: 0 });
    expect(defaultCounters(0, 'none', ORDER.length)).toEqual({ coins: 0, fans: 0 });
    expect(defaultCounters(2, 'none', ORDER.length)).toEqual({ coins: 18, fans: 700 });
    expect(defaultCounters(10, 'none', ORDER.length)).toEqual({ coins: 162, fans: 6300 });
    const withCup = defaultCounters(10, 'group', ORDER.length);
    expect(withCup.coins).toBeGreaterThan(162);
    expect(withCup.fans).toBeGreaterThan(6300);
    const done = defaultCounters(ORDER.length + 1, 'none', ORDER.length);
    expect(done).toEqual({ coins: ORDER.length * 18, fans: ORDER.length * 700 });
  });

  it('К60.2 (Момент 4) totalStars: живая сумма звёзд и максимум по курсу (0 на 1-м уроке, 96 на «Двор пройден»)', () => {
    // Ловит: сдвиг на 1 урок или жёсткую константу 96 при другой длине курса.
    expect(totalStars(1, 3, ORDER.length)).toEqual({ earned: 0, max: ORDER.length * 3, passed: 0 });
    expect(totalStars(10, 2, ORDER.length)).toEqual({ earned: 18, max: ORDER.length * 3, passed: 9 });
    expect(totalStars(ORDER.length + 1, 3, ORDER.length)).toEqual({ earned: ORDER.length * 3, max: ORDER.length * 3, passed: ORDER.length });
  });

  it('К60.3 (Момент 4) 3 режима «Сюжет при входе в Дом»: by-lesson, replay, silent — и валидный конверт', () => {
    // Ловит: на 1-м уроке в by-lesson не открывается «Завязка»; на старших «Завязка» не закрыта; silent показывает окно; replay не показывает заново.
    for (const mode of STORY_MODES) {
      for (const [lesson, cup] of [[1, 'none'], [10, 'none'], [33, 'title']] as const) {
        const patch = presetPatch(input({ lesson, cup, story: mode, day: defaultDay(lesson) }), CTX);
        expect(envelopeProblems(envOf(patch), SECTIONS), `${mode} l=${lesson} c=${cup}`).toEqual([]);
      }
    }
    const checkEntry = (lesson: number, cup: CupState, mode: (typeof STORY_MODES)[number]) => {
      const patch = presetPatch(input({ lesson, cup, story: mode, day: defaultDay(lesson) }), CTX);
      const story = patch.story as Story;
      const cupData = patch.cup as Cup;
      return { story, entered: enterHome(story, { cur: lesson, cup: cupMilestones(cupData), day: defaultDay(lesson) }) };
    };
    // by-lesson: на 1-м уроке открывает «Завязку», на старшем «Завязка» закрыта и окон нет
    expect(checkEntry(1, 'none', 'by-lesson').entered.window).toEqual({ kind: 'comic', id: 'intro' });
    const l10 = checkEntry(10, 'none', 'by-lesson');
    expect(l10.story.comics.intro).toBeDefined();
    expect(l10.entered.window).toBeNull();
    // replay: даже на старшем уроке открывает комикс/газету заново
    expect(checkEntry(17, 'group', 'replay').entered.window).toEqual({ kind: 'comic', id: 'intro' });
    // silent: даже на 1-м уроке и на финале Кубка всплывающих окон нет
    expect(checkEntry(1, 'none', 'silent').entered.window).toBeNull();
    const titleSilent = checkEntry(33, 'title', 'silent');
    expect(titleSilent.entered.window).toBeNull();
    expect(Object.keys(titleSilent.story.papers).length).toBeGreaterThan(0);
    // storyAt напрямую
    expect(storyAt('replay', 15, emptyCup(), 8).comics).toEqual({});
  });

  it('К4 (076 Т4a, Момент 3 п. 2): presetPatch начисляет lesson - 1 паков за пройденные уроки через markShownTo вместе с паками Кубка', () => {
    // Ловит: при постановке урока N в пульте «Проверка» альбом пуст (начислены только паки Кубка, без lesson - 1 паков уроков).
    const a1 = presetPatch(input({ lesson: 1, cup: 'none' }), CTX).album as Album;
    expect(a1).toEqual({ packs: 0, shown: 0, worn: null, prize: [], boots: null });

    const a10 = presetPatch(input({ lesson: 10, cup: 'none' }), CTX).album as Album;
    expect(a10).toMatchObject({ packs: 9, shown: 9 });
    expect(a10.sources).toEqual(ORDER.slice(0, 9).map((id) => `lesson:${id}`));

    const a10Cup = presetPatch(input({ lesson: 10, cup: 'tour1' }), CTX).album as Album;
    expect(a10Cup).toMatchObject({ packs: 10, shown: 10 });
    expect(a10Cup.sources).toEqual([...ORDER.slice(0, 9).map((id) => `lesson:${id}`), 'cup:g1']);

    const full = presetPatch(input({ lesson: ORDER.length + 1, cup: 'title' }), CTX);
    const aFull = full.album as Album;
    expect(aFull).toMatchObject({ packs: 39, shown: 39 });
    expect(aFull.sources).toHaveLength(39);
    expect(envelopeProblems(envOf(full), SECTIONS)).toEqual([]);
  });

  it('К4 (077 Т4) schoolTours: 0 по умолчанию без раздела school, 1..18 строят валидный раздел через kindOf/addPart/medalOf и knower = medalTasks', () => {
    // Ловит: выдачу туров Школы по умолчанию (сломало бы rev + 2 в probe.spec.ts), невалидные даты/медали или расхождение knower и medalTasks.
    const untouched = presetPatch(input({ lesson: 10 }), CTX);
    expect('school' in untouched).toBe(false);
    const zeroOnly = presetPatch(input({ lesson: 10, schoolTours: 0 }), CTX);
    expect('school' in zeroOnly).toBe(false);
    const zeroWithGrade = presetPatch(input({ lesson: 10, grade: 4, schoolTours: 0 }), CTX).school as School;
    expect(zeroWithGrade).toMatchObject({ grade: 4, tours: [], emblem: 0, knower: 0 });

    for (const count of [1, 4, 11, 12, 16, 18] as const) {
      const patch = presetPatch(input({ lesson: 20, day: 12, grade: 5, schoolTours: count }), CTX);
      const school = patch.school as School;
      expect(schoolDef.check(school), `check ${count}`).toEqual([]);
      expect(envelopeProblems(envOf(patch), SECTIONS), `envelope ${count}`).toEqual([]);
      expect(school.tours).toHaveLength(count);
      let wantMask = 0;
      for (let i = 0; i < count; i++) {
        const n = i + 1;
        const t = school.tours[i]!;
        const def = kindOf(n);
        expect(t.n).toBe(n);
        expect(t.kind).toBe(def.id);
        expect(t.first).toBe(def.size);
        expect(t.medal).toBe(medalOf(def.size, def.size));
        expect(isDay(t.day), `day ${n}`).toBe(true);
        wantMask = addPart(wantMask, def.id, t.medal as 0 | 1 | 2 | 3).mask;
      }
      expect(school.emblem).toBe(wantMask);
      const exp = expertProgress(school);
      expect(exp.medals).toBe(count);
      expect(school.knower).toBe(exp.medalTasks);
      expect(exp.extraTasks).toBe(0);
    }
    expect(SCHOOL_TOURS_MAX).toBe(18);
    expect(emblemN(schoolAt(18, null, 10, CTX.dayAgo).emblem)).toBe(9);
    expect(expertProgress(schoolAt(18, null, 10, CTX.dayAgo)).done).toBe(true);
    // зажим границ: больше 18 → 18, отрицательное → 0
    expect(schoolAt(99, 3, 10, CTX.dayAgo).tours).toHaveLength(18);
    expect(schoolAt(-5, 3, 10, CTX.dayAgo).tours).toEqual([]);
  });

  it('К4 (077 Т4) taskArtKind и filterProbeTasks: класс, 9 механик, иллюстрация (.webp/SVG/none) и поиск по id или условию', () => {
    // Ловит: потерю pictures в механике multi, text в механике fields, растра в answer.pictures или регистрозависимый поиск.
    const svg = '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>';
    const mk = (over: Partial<Task> & Pick<Task, 'id' | 'no' | 'text' | 'answer'>): Task => ({
      solution: 's', verified: true, level: 1, ...over,
    });
    const sample: Task[] = [
      mk({ id: 't.num', no: 1, text: 'Сколько мячей на поле?', answer: { kind: 'integer', value: 5 }, grade: 2 }),
      mk({ id: 't.pic', no: 2, text: 'Найди фигуру', answer: { kind: 'pictures', pictures: ['art/tasks/a.webp', 'art/tasks/b.webp'], correct: [0] }, grade: 3 }),
      mk({ id: 't.svg', no: 3, text: 'Соедини пары треугольников', answer: { kind: 'match', left: ['А', 'Б'], right: ['1', '2'], pairs: [0, 1] }, figure: svg, grade: 5 }),
      mk({ id: 't.word', no: 4, text: 'Впиши слово', answer: { kind: 'text', accepted: ['гол'] }, grade: 3 }),
    ];
    expect(sample.map(taskArtKind)).toEqual(['none', 'webp', 'svg', 'none']);
    expect(filterProbeTasks(sample, { grade: 3, mechanic: 'all', art: 'all', query: '' }).map((t) => t.id)).toEqual(['t.pic', 't.word']);
    expect(filterProbeTasks(sample, { grade: null, mechanic: 'multi', art: 'all', query: '' }).map((t) => t.id)).toEqual(['t.pic']);
    expect(filterProbeTasks(sample, { grade: null, mechanic: 'fields', art: 'all', query: '' }).map((t) => t.id)).toEqual(['t.word']);
    expect(filterProbeTasks(sample, { grade: null, mechanic: 'all', art: 'webp', query: '' }).map((t) => t.id)).toEqual(['t.pic']);
    expect(filterProbeTasks(sample, { grade: null, mechanic: 'all', art: 'svg', query: '' }).map((t) => t.id)).toEqual(['t.svg']);
    expect(filterProbeTasks(sample, { grade: null, mechanic: 'all', art: 'none', query: '' }).map((t) => t.id)).toEqual(['t.num', 't.word']);
    expect(filterProbeTasks(sample, { grade: null, mechanic: 'all', art: 'all', query: 'ТРЕУГОЛЬНИК' }).map((t) => t.id)).toEqual(['t.svg']);
    expect(filterProbeTasks(sample, { grade: null, mechanic: 'all', art: 'all', query: 'T.NUM' }).map((t) => t.id)).toEqual(['t.num']);
  });
});
