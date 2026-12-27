/**
 * Страница родителя (063 Т11): чистые функции `engine/parent/progress.ts` — плитки, «последний файл», «Что изменится». У каждого теста строка «Ловит:».
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { saveOnePlayerFile } from '../../src/app/save/exportFile';
import type { Session } from '../../src/app/save/session';
import { SECTIONS } from '../../src/app/save/sections';
import { newDevice } from '../../src/app/save/store';
import { createTransfer } from '../../src/app/save/transfer';
import { key, setup } from '../fixtures/storageKit';
import { binNoteKey, changeRows, defaultPicks, lastFile, playerSubtitle, progressFacts, setLesson, trimDaySeries } from '../../src/engine/parent/progress';
import type { CourseProgress } from '../../src/engine/course/reconcile';
import { binLeftNames, deviceRow, repairNoteKey, stuckRows } from '../../src/engine/parent/repair';
import { createPlayer, writePlayer } from '../../src/engine/save/envelope';
import type { ImportPlan } from '../../src/engine/save/import';
import { ru } from '../../src/i18n/ru';
import { emptyDay, type DayHistory } from '../../src/engine/day/section';
import { timeSummary } from '../../src/engine/parent/time';
import { barSegments, canStep, courseOf, isSubMinute, isTotalSubMinute, lessonChoices, methodStep, minutesOf, stepRule } from '../../src/engine/parent/view';
import { emptyMatch } from '../../src/engine/match/section';

const kid = (pid: string, name: string, patch: Record<string, unknown> = {}) => writePlayer(createPlayer({ pid, name }, SECTIONS), patch);
const ORDER = ['ru.yard.ao', 'ru.yard.fj', 'ru.yard.dk'];

describe('К11 progressFacts: плитки игрока', () => {
  it('К11 числа берутся из кошелька, дней и курса; нет раздела — плитки нет (null), а не «0»', () => {
    // Ловит: родителю показывают «0 монет» там, где раздела нет, или номер урока без порядка уроков.
    const env = kid('p-a', 'Саша', {
      wallet: { coins: 204, rest: 0, paid: [] },
      day: { played: 5, days: 3, today: '2026-11-18', todayN: 1, last: 1 },
      'course:ru': { current: 'ru.yard.fj', lessons: { 'ru.yard.ao': { stars: 3, best: 1, tries: 1 }, 'ru.yard.fj': { stars: 0, best: 0, tries: 1 } }, archive: {}, leaguesDone: {} },
    });
    expect(progressFacts(env, ORDER)).toEqual({ coins: 204, stars: 3, matches: 5, days: 3, lessonNo: 2, lessonsAll: 3, passed: 1 });
    expect(progressFacts(env, [])).toMatchObject({ lessonNo: null, lessonsAll: null });
    const bare = { ...env, sections: {} };
    expect(progressFacts(bare, ORDER)).toEqual({ coins: null, stars: null, matches: null, days: null, lessonNo: null, lessonsAll: ORDER.length, passed: null });
  });
});

describe('К13 / К40.3 (Момент 11) setLesson: «Поставить урок» вперёд и назад', () => {
  const mark = { stars: 3, best: 480, bestAcc: 995, tries: 2, done: '2026-11-01' } as const;
  const base = (): CourseProgress => ({
    current: 'b',
    lessons: { a: mark, b: { stars: 0, best: 120, tries: 2, fails: 1 } },
    archive: { old: { stars: 2, best: 300, tries: 4, done: '2026-10-01' } },
    leaguesDone: { yard: '2026-11-20' },
  });

  it('К13 текущий урок возвращает прежний объект; движение вперёд не переписывает существующую отметку', () => {
    // Ловит: повтор текущего урока создаёт запись; неудачные tries/best стёрты при движении вперёд.
    const p = base();
    const next = setLesson(p, 'b', ['a', 'b', 'c'], '2026-11-25');
    expect(next).toBe(p);
    const behind = { ...p, current: 'a' };
    const moved = setLesson(behind, 'b', ['a', 'b', 'c'], '2026-11-25');
    expect(moved).toEqual({ ...behind, current: 'b' });
    expect(moved).not.toBe(behind);
    expect(moved?.lessons).toBe(behind.lessons);
    expect(moved?.lessons.b).toEqual({ stars: 0, best: 120, tries: 2, fails: 1 });
  });

  it('К13 пропуск нескольких добавляет done/back только отсутствующим отметкам; рекорды, звёзды, archive и leaguesDone сохранены, вход не мутирован', () => {
    // Ловит: пропуск не закрыт днём операции; существующие рекорды обнулены; архив или защёлки лиг пересозданы; вход изменён.
    const p = base();
    const before = JSON.stringify(p);
    const next = setLesson(p, 'e', ['a', 'b', 'c', 'd', 'e'], '2026-11-25');
    expect(next?.current).toBe('e');
    expect(next?.lessons.b).toBe(p.lessons.b);
    for (const id of ['c', 'd']) expect(next?.lessons[id]).toEqual({ stars: 0, best: 0, tries: 0, done: '2026-11-25', back: true });
    expect(next?.lessons.a).toBe(mark);
    expect(next?.archive).toBe(p.archive);
    expect(next?.leaguesDone).toBe(p.leaguesDone);
    expect(JSON.stringify(p)).toBe(before);
  });

  it('К40.3 откат назад (target < current): ставит current = target, очищает отметки ≥ target, сохраняет более ранние, archive и leaguesDone, не мутирует вход', () => {
    // Ловит: откат назад заблокирован или оставляет старые звёзды на уроках ≥ target; затирает более ранние отметки или архив.
    const p: CourseProgress = {
      current: 'd',
      lessons: {
        a: mark,
        b: { stars: 2, best: 200, tries: 1, done: '2026-11-02' },
        c: { stars: 3, best: 250, tries: 1, done: '2026-11-03' },
        d: { stars: 1, best: 180, tries: 2, done: '2026-11-04' },
      },
      archive: { old: { stars: 2, best: 300, tries: 4, done: '2026-10-01' } },
      leaguesDone: { yard: '2026-11-20' },
    };
    const before = JSON.stringify(p);
    const rolled = setLesson(p, 'b', ['a', 'b', 'c', 'd'], '2026-11-25');
    expect(rolled?.current).toBe('b');
    expect(rolled?.lessons).toEqual({ a: mark });
    expect(rolled?.archive).toBe(p.archive);
    expect(rolled?.leaguesDone).toBe(p.leaguesDone);
    expect(JSON.stringify(p)).toBe(before);
  });

  it('К40.3 trimDaySeries: при откате назад сбрасывает series на уроке ≥ target, сохраняя статистику и время; раннюю series не трогает', () => {
    // Ловит: при откате назад остаётся незавершённая серия на более позднем уроке или теряются сыгранные дни и история времени.
    const history: DayHistory[] = [{ day: '2026-11-25', ms: [120_000, 0, 0, 0], acc: [950], late: false }];
    const d = { ...emptyDay(), played: 12, days: 4, today: '2026-11-25', todayN: 2, typedMs: 600_000, history, series: { lessonId: 'c', day: '2026-11-25', n: 2 } };
    const trimmed = trimDaySeries(d, 'b', ['a', 'b', 'c', 'd']);
    expect(trimmed).toEqual({ ...d, series: null });
    expect(trimDaySeries(d, 'd', ['a', 'b', 'c', 'd'])).toBeUndefined();
    expect(trimDaySeries({ ...d, series: null }, 'a', ['a', 'b', 'c'])).toBeUndefined();
  });

  it('К13 пустой order и чужой id — отказ без изменений', () => {
    // Ловит: неизвестный id попадает в current, а пустой порядок порождает прогресс без доступного урока.
    const p = base();
    const before = JSON.stringify(p);
    expect(setLesson(p, 'b', [], '2026-11-25')).toBeNull();
    expect(setLesson(p, 'чужой', ['a', 'b', 'c'], '2026-11-25')).toBeNull();
    expect(JSON.stringify(p)).toBe(before);
  });
});

describe('К13 (071-Т65-Р6) timeSummary: фактическое время игрока', () => {
  const TODAY = '2026-11-10';
  const MIN = 60_000;
  const zero = [0, 0, 0, 0] as const;
  const row = (day: string, ms: DayHistory['ms'] = [1, 2, 3, 4], acc: number[] = [], late = false): DayHistory => ({ day, ms, acc, late });
  const summary = (history: DayHistory[]) => timeSummary({ ...emptyDay(), history }, TODAY);

  it('К13 пустая история и старый typedMs не задолняются: сегодня и неделя нулевые, столбик today пустой', () => {
    // Ловит: старое время печати выдаётся за новую активность; пустая история падает или показывает вчера вместо сегодня.
    const old = { ...emptyDay(), typedMs: 50 * MIN, todayMs: 50 * MIN, msDay: TODAY };
    expect(timeSummary(old, TODAY)).toEqual({ today: zero, week: zero, days: [{ day: TODAY, ms: zero, totalMs: 0, late: false, accDrop: false }], marks: { over60: [], late: [], accDrop: [] } });
    expect(summary([])).toEqual(timeSummary(emptyDay(), TODAY));
  });

  it('К13 неделя и столбики — последние 7 активных, не календарных дней; today последний, категории суммируются отдельно', () => {
    // Ловит: пропуски календаря вытесняют активные дни; восьмой день попал в сумму; категории сложились в одно число; today не последний.
    const dates = ['2026-10-01', '2026-11-01', '2026-11-03', '2026-11-05', '2026-11-06', '2026-11-08', '2026-11-09', TODAY];
    const s = summary(dates.map((day, n) => row(day, [n + 1, (n + 1) * 2, (n + 1) * 3, (n + 1) * 4])));
    expect(s.today).toEqual([8, 16, 24, 32]); expect(s.week).toEqual([35, 70, 105, 140]);
    expect(s.days.map((d) => d.day)).toEqual(dates.slice(1)); expect(s.days.at(-1)?.day).toBe(TODAY);
    expect(s.days.map((d) => d.totalMs)).toEqual([20, 30, 40, 50, 60, 70, 80]);
  });

  it('К13 >60 минут на трёх активных днях подряд даёт один отрезок даже через пропуски календаря; ровно 60 обрывает серию', () => {
    // Ловит: порог `>=` вместо `>`, серия считается по календарным соседям, короткий отрезок из двух дней показан родителю.
    const over: DayHistory['ms'] = [30 * MIN, 31 * MIN, 0, 0];
    const s = summary([row('2026-11-01', over), row('2026-11-03', over), row('2026-11-09', over), row(TODAY, [60 * MIN, 0, 0, 0])]);
    expect(s.marks.over60).toEqual([{ from: '2026-11-01', to: '2026-11-09', days: 3 }]);
    expect(summary([row('2026-11-01', over), row(TODAY, over)]).marks.over60).toEqual([]);
  });

  it('К13 late берёт любой поздний день; accDrop срабатывает ровно на 30‰ = 3 п. п., но не на 29‰ и не на одном матче', () => {
    // Ловит: проценты сравниваются с 3 вместо 30‰; сравниваются соседние матчи вместо первого и последнего; один матч даёт падение.
    const s = summary([
      row('2026-11-07', [1, 2, 3, 4], [950]),
      row('2026-11-08', [1, 2, 3, 4], [950, 940, 920], true),
      row('2026-11-09', [1, 2, 3, 4], [950, 921]),
      row(TODAY, [1, 2, 3, 4], [900, 930]),
    ]);
    expect(s.marks.late).toEqual(['2026-11-08']); expect(s.marks.accDrop).toEqual(['2026-11-08']);
    expect(s.days.map((d) => d.accDrop)).toEqual([false, true, false, false]);
  });
});

describe('К11 lastFile: «Последний файл»', () => {
  it('К11 не день — «ещё не сохраняли»; сегодня и будущее — «сегодня»; иначе число дней, через границу месяца тоже', () => {
    // Ловит: в строке «Последний файл» мусор из записи устройства или счёт дней по строкам (а не по датам).
    expect(lastFile(null, '2026-11-18')).toEqual({ kind: 'never' });
    expect(lastFile('вчера', '2026-11-18')).toEqual({ kind: 'never' });
    expect(lastFile('2026-11-18', '2026-11-18')).toEqual({ kind: 'today' });
    expect(lastFile('2026-11-20', '2026-11-18')).toEqual({ kind: 'today' });
    expect(lastFile('2026-10-30', '2026-11-02')).toEqual({ kind: 'ago', days: 3 });
  });
});

describe('К12 changeRows / defaultPicks: «Что изменится»', () => {
  const file = kid('p-a', 'Саша', { wallet: { coins: 204, rest: 0, paid: [] } });
  const mine = kid('p-a', 'Саша', { wallet: { coins: 89, rest: 0, paid: [] } });
  const other = kid('p-b', 'Миша');
  const sum = { name: 'Саша', lesson: null, stars: null, coins: null };
  const plan: ImportPlan = { kind: 'ok', add: [other], clash: [{ pid: 'p-a', mine: sum, theirs: sum, file }], overLimit: false, file: { app: '2.0.0', made: '2026-11-18T10:00:00.000Z' } };

  it('К12 совпавший — две стороны (на компьютере и в файле), новый — только файл; на компьютере не открывается — mine: null', () => {
    // Ловит: родитель выбирает «взять из файла», не видя, чем версии различаются; битого игрока показывают как пустого.
    const rows = changeRows(plan, [mine], ORDER);
    expect(rows.map((r) => [r.pid, r.kind])).toEqual([['p-a', 'clash'], ['p-b', 'new']]);
    expect(rows[0]!.mine).toContainEqual({ kind: 'coins', n: 89 });
    expect(rows[0]!.theirs).toContainEqual({ kind: 'coins', n: 204 });
    expect(changeRows(plan, [], ORDER)[0]!.mine).toBeNull();
    expect(changeRows({ kind: 'bad', why: [] }, [mine], ORDER)).toEqual([]);
  });

  it('К12 игрок есть на компьютере, но не в файле — строка «here» с его сводкой и без «в файле» (кадр Э6.54)', () => {
    // Ловит: игрок, которого в файле нет, пропадает из сводки — родитель не видит, что он «останется как есть»; чужого (из файла) принимают за такого.
    const rows = changeRows(plan, [mine, other, kid('p-c', 'Дима', { wallet: { coins: 7, rest: 0, paid: [] } })], ORDER);
    expect(rows.map((r) => [r.pid, r.kind])).toEqual([['p-a', 'clash'], ['p-b', 'new'], ['p-c', 'here']]);
    expect(rows[2]!.name).toBe('Дима');
    expect(rows[2]!.mine).toContainEqual({ kind: 'coins', n: 7 });
    expect(rows[2]!.theirs).toEqual([]);
  });

  it('К12 новый игрок из файла, что лежит в корзине, помечен binned — «в корзине» вместо «нет» в колонке «Сейчас» (063-Р66)', () => {
    // Ловит: родитель видит «нет» там, где игрок на самом деле в корзине и вернётся при загрузке; метка на чужом игроке или на совпавшем.
    const rows = changeRows(plan, [mine], ORDER, new Set(['p-b', 'p-a']));
    expect(rows.find((r) => r.pid === 'p-b')!.binned).toBe(true);
    expect(rows.find((r) => r.pid === 'p-a')!.binned).toBeUndefined();
    expect(changeRows(plan, [mine], ORDER).find((r) => r.pid === 'p-b')!.binned).toBeUndefined();
  });

  it('К12 выбор по умолчанию — «оставить на компьютере»: без решения родителя ничего не перезаписывается', () => {
    // Ловит: «взять из файла» по умолчанию — клик «Загрузить» вслепую затирает игрока.
    expect(defaultPicks(plan)).toEqual({ 'p-a': 'mine' });
    expect(defaultPicks({ kind: 'newer' })).toEqual({});
  });
});

describe('К13 binNoteKey: строка отказа корзины (063-Р66)', () => {
  it('К13 у каждой причины своя строка; listed — не «нет места»; незнакомая — общее «не записалось»', () => {
    // Ловит: игрок и в списке, и в корзине (`listed`) показан как «Игроков уже четверо» (ложное «нет места»); новая причина без строки пропадает молча.
    expect(binNoteKey('listed')).toBe('listed');
    expect(binNoteKey('limit')).toBe('limit');
    for (const why of ['phrase', 'conflict', 'readonly'] as const) expect(binNoteKey(why)).toBe(why);
    for (const why of ['quota', 'denied', 'absent', 'last', 'empty', 'busy', '']) expect(binNoteKey(why)).toBe('fail');
  });
});

describe('К12 (063-Р65) repair: что показать про игроков и клуб, которые не открываются (063-Р65)', () => {
  it('К12 (063-Р65) stuckRows: битому — «Загрузить файл» и «Начать заново», «новее» и «нет доступа» — без действий; порядок списка и имя сохраняются', () => {
    // Ловит: «Начать заново» у игрока «новее» (стёрли бы данные новой версии) или битый без выхода (тупик); имя из конверта теряется по дороге.
    const rows = stuckRows([
      { pid: 'p-b', kind: 'broken', name: 'Миша' },
      { pid: 'p-c', kind: 'newer', name: 'Аня' },
      { pid: 'p-d', kind: 'denied', name: null },
    ]);
    expect(rows.map((r) => [r.pid, r.name, r.actions])).toEqual([['p-b', 'Миша', ['load', 'restart']], ['p-c', 'Аня', []], ['p-d', null, []]]);
    // «в корзине» (оборванное удаление): строка без действий — «Начать заново» затёрло бы прогресс из корзины
    expect(stuckRows([{ pid: 'p-e', kind: 'binned', name: 'Вера' }])).toEqual([{ pid: 'p-e', kind: 'binned', name: 'Вера', actions: [] }]);
    expect(stuckRows([])).toEqual([]);
  });

  it('К12 (063-Р65) deviceRow: broken — «Загрузить файл» и «Новый клуб»; newer — только текст; ok и absent (первый запуск) — строки нет', () => {
    // Ловит: «Новый клуб» на первом запуске или на устройстве «новее» (затёрли бы клуб новой версии); битое устройство без выхода.
    expect(deviceRow('broken')).toEqual({ pid: null, kind: 'broken', name: null, actions: ['load', 'newClub'] });
    expect(deviceRow('newer')).toEqual({ pid: null, kind: 'newer', name: null, actions: [] });
    for (const state of ['ok', 'absent'] as const) expect(deviceRow(state)).toBeNull();
  });

  it('К13 (063-Р72) deviceRow: denied (хранилище недоступно) — строка с текстом и без действий: ни «Загрузить файл», ни «Новый клуб» — писать некуда; текст устройства не совпадает с игроком', () => {
    // Ловит: на странице при недоступном хранилище пусто («Нет игроков») или предлагается запись, которая отказала бы.
    expect(deviceRow('denied')).toEqual({ pid: null, kind: 'denied', name: null, actions: [] });
    expect(ru.parent.players.stuck.deviceDenied.length).toBeGreaterThan(20);
    expect(ru.parent.players.stuck.deviceDenied).not.toBe(ru.parent.players.stuck.noAccess);
  });

  it('К12 (063-Р65) repairNoteKey: у busy, readonly, healthy, binned, quota, denied — своя строка; absent, conflict и незнакомое — «обновите страницу»', () => {
    // Ловит: отказ «Начать заново» показан как «не получилось» без причины или «нет места» там, где игрока держит другая вкладка; у `binned` («в корзине») нет своей строки.
    for (const why of ['busy', 'readonly', 'healthy', 'binned', 'quota', 'denied'] as const) expect(repairNoteKey(why)).toBe(why);
    // ParentStuck берёт `s[key]` для healthy/binned/quota/denied: строка должна быть непустой (иначе заметка пустая)
    for (const key of ['healthy', 'binned', 'quota', 'denied'] as const) expect(ru.parent.players.stuck[key].length).toBeGreaterThan(10);
    expect(ru.parent.players.stuck.inBin).toContain('Корзина');
    for (const why of ['absent', 'conflict', 'invalid', '']) expect(repairNoteKey(why)).toBe('conflict');
  });

  it('К12 (063-Р65) binLeftNames (063-Р64): имя берётся из плана по pid; нет такого — запасное слово; план не ok — запасное', () => {
    // Ловит: заметка «остался в корзине» без имени или с чужим именем, когда игроков из файла несколько.
    const plan: ImportPlan = { kind: 'ok', add: [kid('p-a', 'Саша'), kid('p-b', 'Миша')], clash: [], overLimit: false, file: { app: '2.0.0', made: '2026-11-18T10:00:00.000Z' } };
    expect(binLeftNames(['p-b'], plan, 'Игрок')).toEqual(['Миша']);
    expect(binLeftNames(['p-b', 'p-z'], plan, 'Игрок')).toEqual(['Миша', 'Игрок']);
    expect(binLeftNames(['p-b'], { kind: 'bad', why: [] }, 'Игрок')).toEqual(['Игрок']);
    expect(binLeftNames([], plan, 'Игрок')).toEqual([]);
  });
});

describe('К13 (071-Т65-Р1/Р2/Р6): подсказки блоков страницы родителя', () => {
  const course = (lessons: CourseProgress['lessons']): CourseProgress => ({ current: 'ru.yard.fj', lessons, archive: {}, leaguesDone: {} });

  it('К40.3 lessonChoices: возвращает все уроки курса (вперёд и назад) с пометкой current, даже если все пройдены; нет курса — пусто', () => {
    // Ловит: «Поставить урок» прячет пройденные уроки или пустеет после прохождения всех 32 уроков.
    const c = course({ 'ru.yard.ao': { stars: 3, best: 1, tries: 1 } });
    expect(lessonChoices(c, ORDER, { 'ru.yard.ao': 'А и О', 'ru.yard.fj': 'Ы и Д' })).toEqual([
      { id: 'ru.yard.ao', no: 1, name: 'А и О', current: false },
      { id: 'ru.yard.fj', no: 2, name: 'Ы и Д', current: true },
      { id: 'ru.yard.dk', no: 3, name: 'ru.yard.dk', current: false },
    ]);
    expect(lessonChoices(null, ORDER, {})).toEqual([]);
    const allDone = course({ 'ru.yard.ao': { stars: 1, best: 1, tries: 1 }, 'ru.yard.fj': { stars: 1, best: 1, tries: 1 }, 'ru.yard.dk': { stars: 1, best: 1, tries: 1 } });
    expect(lessonChoices(allDone, ORDER, {})).toHaveLength(3);
    expect(courseOf({ current: 5 })).toBeNull();
    expect(courseOf(c)).toBe(c);
  });

  it('К13 stepRule/canStep: ручной шаг — custom, границы 0…3 и 1…6, ловушка порядка goalMax < concedeMin', () => {
    // Ловит: шаг выводит порог за границы 050 §5, ломает порядок «гол — до N, соперника — с M > N» или кнопка нажимается вхолостую.
    const base = { goalMax: 2, concedeMin: 3, custom: false };
    expect(stepRule(base, 'goalMax', 1)).toEqual({ goalMax: 3, concedeMin: 4, custom: true, preset: 'custom' });
    expect(canStep(base, 'goalMax', 1)).toBe(true);
    expect(canStep({ goalMax: 3, concedeMin: 4, custom: true }, 'goalMax', 1)).toBe(false);
    expect(canStep(emptyMatch(), 'goalMax', -1)).toBe(false);
    expect(canStep({ goalMax: 1, concedeMin: 2, custom: true }, 'concedeMin', -1)).toBe(false);
    expect(canStep({ goalMax: 0, concedeMin: 6, custom: true }, 'concedeMin', 1)).toBe(true);
    expect(canStep({ goalMax: 0, concedeMin: 7, custom: true }, 'concedeMin', 1)).toBe(false);
    expect(canStep(emptyMatch(), 'concedeMin', 1)).toBe(true);
  });

  it('К13 methodStep: пороги урока снимают custom; уже стоят и не ручные — холостое (null)', () => {
    // Ловит: «По методике» пишет раздел при каждом нажатии или оставляет custom:true после возврата к методике.
    expect(methodStep(emptyMatch(), { g: 1, c: 6 })).toEqual({ goalMax: 1, concedeMin: 6, custom: false });
    expect(methodStep({ goalMax: 1, concedeMin: 6, custom: false }, { g: 1, c: 6 })).toBeNull();
    expect(methodStep({ goalMax: 1, concedeMin: 6, custom: true }, { g: 1, c: 6 })).toEqual({ goalMax: 1, concedeMin: 6, custom: false });
    expect(methodStep(emptyMatch(), undefined)).toBeNull();
  });

  it('К13 barSegments/minutesOf: столбики по самому полному дню, нулевая неделя без NaN', () => {
    // Ловит: пустая история даёт NaN-высоты, а минуты считаются усечением вместо округления.
    expect(minutesOf(29_999)).toBe(0);
    expect(minutesOf(30_000)).toBe(1);
    expect(isSubMinute(0)).toBe(false);
    expect(isSubMinute(1)).toBe(true);
    expect(isSubMinute(59_999)).toBe(true);
    expect(isSubMinute(60_000)).toBe(false);
    expect(isTotalSubMinute([10_000, 20_000, 0, 0])).toBe(true);
    expect(isTotalSubMinute([0, 0, 0, 0])).toBe(false);
    expect(isTotalSubMinute([30_000, 30_000, 0, 0])).toBe(false);
    const day = { day: '2026-11-10', ms: [600_000, 0, 0, 0] as [number, number, number, number], totalMs: 600_000, late: false, accDrop: false };
    expect(barSegments([day, { ...day, ms: [300_000, 0, 0, 0], totalMs: 300_000 }], 64).map((b) => b.px[0])).toEqual([64, 32]);
    expect(barSegments([{ ...day, ms: [0, 0, 0, 0], totalMs: 0 }]).map((b) => b.px)).toEqual([[0, 0, 0, 0]]);
  });
});
describe('К13 (071-Т65-Р1/Р7): запись со страницы родителя через session.transfer', () => {
  const COURSE: CourseProgress = { current: 'ru.yard.ao', lessons: { 'ru.yard.ao': { stars: 2, best: 40, tries: 1, done: '2026-11-10' } }, archive: {}, leaguesDone: {} };
  /** Устройство с одним игроком Сашей: курс на первом уроке, 55 монет. */
  function world() {
    const s = setup({});
    const store = s.open(SECTIONS);
    const env = kid('p-a', 'Саша', { 'course:ru': COURSE, wallet: { coins: 55, rest: 0, paid: [] } });
    expect(store.savePlayer('p-a', env, null)).toEqual({ ok: true });
    expect(store.saveDevice({ ...newDevice(), rev: 1, players: [{ pid: 'p-a', order: 0 }] }, null)).toEqual({ ok: true });
    return { ...s, store, transfer: createTransfer({ store, defs: SECTIONS, app: '2.0.0' }) };
  }

  it('К13 / К40.3 setLesson → updateSections: курс идёт вперёд и откатывается назад; кошелёк, клуб и время на месте', async () => {
    // Ловит: «Поставить урок» затирает монеты/клуб или не умеет откатывать назад с очисткой отметок ≥ target.
    const w = world();
    const env = w.transfer.here().players[0]!;
    const next = setLesson(COURSE, 'ru.yard.dk', ORDER, '2026-11-18');
    expect(next).not.toBeNull();
    expect(await w.transfer.updateSections('p-a', { 'course:ru': next })).toEqual({ ok: true });
    const after = w.transfer.here().players[0]!;
    const got = after.sections['course:ru']!.data as CourseProgress;
    expect(got.current).toBe('ru.yard.dk');
    expect(got.lessons['ru.yard.ao']).toEqual(COURSE.lessons['ru.yard.ao']);
    expect(got.lessons['ru.yard.fj']).toEqual({ stars: 0, best: 0, tries: 0, done: '2026-11-18', back: true });
    expect(progressFacts(after, ORDER).coins).toBe(55);
    expect(after.rev).toBe(env.rev + 1);
    const back = setLesson(got, 'ru.yard.ao', ORDER, '2026-11-18');
    expect(back).not.toBeNull();
    expect(back!.current).toBe('ru.yard.ao');
    expect(back!.lessons).toEqual({});
    expect(await w.transfer.updateSections('p-a', { 'course:ru': back })).toEqual({ ok: true });
    expect(progressFacts(w.transfer.here().players[0]!, ORDER).coins).toBe(55);
  });

  it('К13 copies(pid): существующие c1…c3 по порядку, битая — broken, без записи на диск; чужого игрока нет', () => {
    // Ловит: список копий мигрирует или пишет слоты, прячет битую копию или показывает копии без владельца.
    const w = world();
    expect(w.store.putCopy('p-a', kid('p-a', 'Саша', { wallet: { coins: 7, rest: 0, paid: [] } }))).toEqual({ ok: true });
    w.mem.map.set(`${key('p-a')}.c2`, 'мусор');
    const before = [...w.mem.map.entries()].join('|');
    const got = w.transfer.copies('p-a');
    if (!got.ok) throw new Error('copies');
    expect(got.value.map((c) => [c.slot, c.state])).toEqual([[1, 'ok'], [2, 'broken']]);
    expect(got.value[0]).toMatchObject({ pid: 'p-a', name: 'Саша' });
    expect([...w.mem.map.entries()].join('|')).toBe(before);
    expect(w.transfer.copies('p-zzz')).toEqual({ ok: true, value: [] });
  });

  it('К13 rename: имя меняется, остальное и копия прежнего на месте; пустое — invalid; то же имя — холостое без rev', async () => {
    // Ловит: переименование теряет разделы, не оставляет копию прежнего или пишет rev на то же имя.
    const w = world();
    const rev0 = w.transfer.here().players[0]!.rev;
    expect(await w.transfer.rename('p-a', '  Миша   Н ')).toEqual({ ok: true });
    const after = w.transfer.here().players[0]!;
    expect(after.name).toBe('Миша Н');
    expect(progressFacts(after, ORDER).coins).toBe(55);
    expect((JSON.parse(w.mem.map.get(`${key('p-a')}.c1`)!) as { name: string }).name).toBe('Саша');
    expect(await w.transfer.rename('p-a', '   ')).toEqual({ ok: false, why: 'invalid' });
    expect(await w.transfer.rename('p-a', 'Миша Н')).toEqual({ ok: true });
    expect(w.transfer.here().players[0]!.rev).toBe(after.rev);
    expect(after.rev).toBe(rev0 + 1);
  });

  it('К60.4 (Момент 5) playerSubtitle: подпись клуба и урока различает одноимённых игроков, без клуба — пустая строка', () => {
    // Ловит: одноимённые «Саша» выглядят одинаково во вкладках и копиях, или пустой клуб падает.
    const s1 = kid('p-1', 'Саша', {
      club: { name: 'Фрегат', city: 'Тверь', kit: { body: 0, sleeve: 0, trim: 0, pattern: 0 } },
      'course:ru': { current: 'ru.yard.fj', lessons: {}, archive: {}, leaguesDone: {} },
    });
    const s2 = kid('p-2', 'Саша', {
      club: { name: 'Вымпел', city: 'Тверь', kit: { body: 0, sleeve: 0, trim: 0, pattern: 0 } },
      'course:ru': { current: 'ru.yard.dk', lessons: {}, archive: {}, leaguesDone: {} },
    });
    const fresh = kid('p-3', 'Саша');
    expect(playerSubtitle(s1, ORDER)).toEqual({ club: 'Фрегат', lessonNo: 2 });
    expect(playerSubtitle(s2, ORDER)).toEqual({ club: 'Вымпел', lessonNo: 3 });
    expect(playerSubtitle(fresh, ORDER)).toEqual({ club: '', lessonNo: 1 });
    expect(playerSubtitle(s1, [])).toEqual({ club: 'Фрегат', lessonNo: null });
  });

  it('К60.5 (Момент 5) clearCopies, purgePlayers, clearCopiesAndBin, wipeAll: уборка копий и пульта', async () => {
    // Ловит: «Очистить копии» трогает живых игроков или корзину; «Удалить игрока/остальных» уносит в корзину вместо прямого удаления; wipeAll стирает чужой префикс.
    const w = world();
    const p2 = kid('p-b', 'Миша', { wallet: { coins: 12, rest: 0, paid: [] } });
    const p3 = kid('p-c', 'Дима', { wallet: { coins: 20, rest: 0, paid: [] } });
    expect(w.store.savePlayer('p-b', p2, null)).toEqual({ ok: true });
    expect(w.store.savePlayer('p-c', p3, null)).toEqual({ ok: true });
    expect(w.store.saveDevice({ ...newDevice(), rev: 2, players: [{ pid: 'p-a', order: 0 }, { pid: 'p-b', order: 1 }, { pid: 'p-c', order: 2 }] }, 1)).toEqual({ ok: true });
    expect(w.store.putCopy('p-a', kid('p-a', 'Саша', { wallet: { coins: 1, rest: 0, paid: [] } }))).toEqual({ ok: true });
    expect(w.store.putCopy('p-b', kid('p-b', 'Миша', { wallet: { coins: 2, rest: 0, paid: [] } }))).toEqual({ ok: true });
    // Релизная кнопка «Очистить копии»: стирает копии, живые игроки на месте
    expect(w.transfer.clearCopies()).toEqual({ ok: true, count: 2 });
    expect(w.transfer.copies('p-a')).toEqual({ ok: true, value: [] });
    expect(w.transfer.copies('p-b')).toEqual({ ok: true, value: [] });
    expect(w.transfer.here().players.map((e) => e.pid)).toEqual(['p-a', 'p-b', 'p-c']);
    // Быстрая уборка «Удалить остальных» (остаётся только p-a, мимо корзины)
    expect(await w.transfer.purgePlayers(['p-b', 'p-c'])).toEqual({ ok: true });
    expect(w.transfer.here().players.map((e) => e.pid)).toEqual(['p-a']);
    expect(w.store.trashed()).toEqual({ ok: true, value: [] });
    // Быстрая уборка «Начать клуб с нуля»: сбрасывает клуб, форму и сюжет до пустого старта
    expect(await w.transfer.setSections('p-a', {}, [])).toEqual({ ok: true });
    const resetEnv = w.transfer.here().players[0]!;
    expect(playerSubtitle(resetEnv, ORDER)).toEqual({ club: '', lessonNo: 1 });
    expect(resetEnv.sections.story?.data).toEqual({ comics: {}, papers: {}, adviceDay: 0, tiredDay: 0 });
    // Быстрая уборка «Очистить копии и корзину» (без ввода имён)
    expect(w.store.putCopy('p-a', kid('p-a', 'Саша', { wallet: { coins: 3, rest: 0, paid: [] } }))).toEqual({ ok: true });
    w.mem.map.set(key('p-x').replace('player.', 'trash.'), JSON.stringify(kid('p-x', 'Олег')));
    expect(w.transfer.clearCopiesAndBin()).toEqual({ ok: true });
    expect(w.transfer.copies('p-a')).toEqual({ ok: true, value: [] });
    expect(w.store.trashed()).toEqual({ ok: true, value: [] });
    // Быстрая уборка «Сбросить всё хранилище»: чистит ключи сборки, чужие не трогает
    w.mem.map.set('other-app:keep', '1');
    expect(await w.transfer.wipeAll()).toEqual({ ok: true });
    expect(w.transfer.here().state).toBe('absent');
    expect(w.mem.map.get('other-app:keep')).toBe('1');
  });

  it('К13 (073 Т7) transfer.dropSlot и clearCopies(pid): точечное удаление со сдвигом и очистка одного игрока не трогают другого', () => {
    // Ловит: удаление копии или адресная очистка одного игрока задевает копии соседа или оставляет дыру в нумерации слотов.
    const w = world();
    const p2 = kid('p-b', 'Миша', { wallet: { coins: 12, rest: 0, paid: [] } });
    expect(w.store.savePlayer('p-b', p2, null)).toEqual({ ok: true });
    expect(w.store.saveDevice({ ...newDevice(), rev: 2, players: [{ pid: 'p-a', order: 0 }, { pid: 'p-b', order: 1 }] }, 1)).toEqual({ ok: true });
    expect(w.store.putCopy('p-a', kid('p-a', 'Саша', { wallet: { coins: 1, rest: 0, paid: [] } }))).toEqual({ ok: true });
    expect(w.store.putCopy('p-a', kid('p-a', 'Саша', { wallet: { coins: 2, rest: 0, paid: [] } }))).toEqual({ ok: true });
    expect(w.store.putCopy('p-a', kid('p-a', 'Саша', { wallet: { coins: 3, rest: 0, paid: [] } }))).toEqual({ ok: true });
    expect(w.store.putCopy('p-b', kid('p-b', 'Миша', { wallet: { coins: 9, rest: 0, paid: [] } }))).toEqual({ ok: true });

    expect(w.transfer.dropSlot('p-a', 1)).toEqual({ ok: true });
    const afterDrop = w.transfer.copies('p-a');
    expect(afterDrop.ok && afterDrop.value.map((c) => c.slot)).toEqual([1, 2]);
    const otherCopies = w.transfer.copies('p-b');
    expect(otherCopies.ok && otherCopies.value.map((c) => c.slot)).toEqual([1]);

    expect(w.transfer.clearCopies('p-a')).toEqual({ ok: true, count: 2 });
    expect(w.transfer.copies('p-a')).toEqual({ ok: true, value: [] });
    expect(w.transfer.copies('p-b')).toMatchObject({ ok: true, value: [{ slot: 1, pid: 'p-b' }] });
  });

  it('К13 (073 Т7) saveOnePlayerFile и обратная загрузка: файл одного игрока заменяет только его, не трогая остальных', async () => {
    // Ловит: выгрузка одного игрока кладёт других игроков или при обратной загрузке затирает соседа.
    const w = world();
    const p2 = kid('p-b', 'Миша', { wallet: { coins: 12, rest: 0, paid: [] } });
    expect(w.store.savePlayer('p-b', p2, null)).toEqual({ ok: true });
    expect(w.store.saveDevice({ ...newDevice(), rev: 2, players: [{ pid: 'p-a', order: 0 }, { pid: 'p-b', order: 1 }] }, 1)).toEqual({ ok: true });

    // Перехват выгрузки в saveOnePlayerFile через Blob/URL/document
    let savedText: string;
    const origDoc = globalThis.document;
    const blobTexts: Promise<string>[] = [];
    const spyCreate = vi.spyOn(URL, 'createObjectURL').mockImplementation((b: Blob | MediaSource) => {
      if (b instanceof Blob) blobTexts.push(b.text());
      return 'blob:test';
    });
    const spyRevoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    (globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ href: '', download: '', click() {}, remove() {} }),
      body: { append() {} },
    };
    try {
      const fakeSession = { transfer: w.transfer } as unknown as Session;
      expect(saveOnePlayerFile(fakeSession, 'p-a', new Date('2026-12-17T12:00:00Z'), 'https://example.test/')).toBe(true);
      savedText = (await blobTexts[0]) ?? '';
    } finally {
      spyCreate.mockRestore();
      spyRevoke.mockRestore();
      (globalThis as unknown as { document: unknown }).document = origDoc;
    }

    expect(savedText).not.toBe('');
    // Отметка выгрузки всего клуба не ставится при выгрузке одного игрока
    expect(w.transfer.here().device?.parent.exported).toBeUndefined();

    // Изменим обоих игроков на диске, затем загрузим файл только p-a
    expect(await w.transfer.updateSections('p-a', { wallet: { coins: 999, rest: 0, paid: [] } })).toEqual({ ok: true });
    expect(await w.transfer.updateSections('p-b', { wallet: { coins: 777, rest: 0, paid: [] } })).toEqual({ ok: true });

    const plan = w.transfer.plan(savedText);
    expect(plan.kind).toBe('ok');
    if (plan.kind !== 'ok') return;
    expect(plan.clash.map((c) => c.pid)).toEqual(['p-a']);
    expect(plan.add).toEqual([]);

    const applied = await w.transfer.apply(plan, { 'p-a': 'file' });
    expect(applied).toMatchObject({ ok: true, replaced: 1, kept: 0, added: 0, written: ['p-a'] });

    const now = w.transfer.here().players;
    const aAfter = now.find((e) => e.pid === 'p-a')!;
    const bAfter = now.find((e) => e.pid === 'p-b')!;
    expect(progressFacts(aAfter, ORDER).coins).toBe(55);
    expect(progressFacts(bAfter, ORDER).coins).toBe(777);
  });

  it('К13 / К5 (075-Р5) экран родителя: разделение по масштабу «Игрок и его клуб» ↔ «Общие: все клубы и браузер»', () => {
    // Ловит: смешение личных и общих блоков, дубль «Очистить копии» в личной Опасной зоне или отсутствие ParentStuck в шапке.
    const screen = readFileSync(new URL('../../src/screens/parent/ParentScreen.vue', import.meta.url), 'utf8');
    const shared = readFileSync(new URL('../../src/screens/parent/ParentShared.vue', import.meta.url), 'utf8');
    const danger = readFileSync(new URL('../../src/components/parent/ParentDanger.vue', import.meta.url), 'utf8');
    const copies = readFileSync(new URL('../../src/components/parent/ParentCopies.vue', import.meta.url), 'utf8');
    const file = readFileSync(new URL('../../src/screens/parent/ParentFile.vue', import.meta.url), 'utf8');

    // Верхний переключатель масштаба, ParentStuck в верхней шапке и одноколоночная вкладка saves с кнопкой файла одного игрока
    expect(screen).toContain(':data-scope="item.id"');
    expect(screen).toContain(':rows="headerStuckRows"');
    expect(screen).toContain('<ParentCopies');
    expect(screen).toContain(':group="currentCopyGroup"');

    // Личная «Опасная зона» не дублирует очистку копий; общая очистка копий и корзина живут в ParentShared
    expect(danger).not.toContain('data-copies=');
    expect(shared).toContain('data-copies="clear-all"');
    expect(shared).toContain('<ParentBin');
    expect(shared).toContain('<ParentBreak');
    expect(shared).toContain('<ParentProtect');

    // В ParentCopies есть выгрузка одного игрока, подпись клуба, подтверждение удаления (без window.confirm) и единственная адресная очистка
    expect(copies).toContain('data-file="save-one"');
    expect(copies).toContain('group.name');
    expect(copies).toContain('group.sub');
    expect(copies).toContain('data-copy-drop');
    expect(copies).toContain('role="alertdialog"');
    expect(copies).not.toContain('window.confirm');
    expect(copies).toContain('data-copies="clear"');
    expect(copies).toContain("emit('clear', props.group.pid)");

    // В ParentFile только общий файл всех клубов и загрузка с показом клуба у тёзок
    expect(file).toContain('p.file.saveAll');
    expect(file).not.toContain('saveOnePlayerFile');
    expect(file).toContain('r.club');
  });
});