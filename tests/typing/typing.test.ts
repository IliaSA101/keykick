/**
 * Движок печати: таблица событий клавиатуры и цепочка случайных нажатий с инвариантами.
 * Нажатия строятся по настоящей карте ноутбука ребёнка (src/content/layouts/*.json).
 */
import { describe, expect, it } from 'vitest';
import { keymap } from '../../src/engine/typing/layouts';
import { findChar, parseKeymap } from '../../src/engine/typing/keymap';
import jcuken from '../../src/content/layouts/jcuken-win.json';
import qwerty from '../../src/content/layouts/qwerty-win.json';
import enLessons from '../fixtures/courses/en/packs/en.yard/lessons.json';
import { createRandom, pick, randomInt } from '../../src/engine/random';
import {
  DEBOUNCE_MISS_MS,
  FINGER_HINT_AFTER,
  accuracy,
  charsPerMinute,
  countedInterval,
  emptyStats,
  evenness,
  expectedHit,
  expectedKey,
  expectedThumb,
  formatClock,
  halfTime,
  isDone,
  startLine,
  step,
  typeLine,
  type KeyPress,
  type TypingState,
  type TypingStats,
} from '../../src/engine/typing/typing';

let clock = 0;

/** Нажатие символа в раскладке ребёнка: code берётся из карты, как его дал бы браузер. */
function press(ch: string, extra: Partial<KeyPress> = {}): KeyPress {
  const hit = findChar(keymap, 'jcuken-win', ch) ?? findChar(keymap, 'qwerty-win', ch);
  clock += 200;
  return { code: hit?.key.code ?? 'Unknown', key: ch, repeat: false, mod: false, caps: false, time: clock, ...extra };
}

const type = (s: TypingState, keys: KeyPress[]) => keys.reduce((st, k) => step(keymap, st, k), s);
/** Тайм уже начат (было засчитанное нажатие): первая ошибка здесь не прощается. */
const begun: TypingStats = { ...emptyStats, correct: 1 };
const enter = (): KeyPress => ({ ...press('x'), code: 'Enter', key: 'Enter' });

describe('движок печати: события', () => {
  it('верная буква двигает курсор, неверная — нет, ошибка записана на ожидаемую клавишу и палец', () => {
    let s = startLine('фы', 'jcuken-win');
    s = step(keymap, s, press('ф'));
    expect([s.pos, s.last]).toEqual([1, 'ok']);
    s = step(keymap, s, press('в'));
    expect([s.pos, s.last, s.lineErrors]).toEqual([1, 'error', 1]);
    expect(s.stats.keyErrors).toEqual({ KeyS: 1 });
    expect(s.stats.fingerErrors).toEqual({ lr: 1 });
    s = step(keymap, s, press('ы'));
    expect(isDone(s)).toBe(true);
    expect(s.stats).toMatchObject({ correct: 2, errors: 1 });
  });

  it('та же клавиша в латинской раскладке — подсказка «переключи», не ошибка', () => {
    const s = step(keymap, startLine('ф', 'jcuken-win'), press('a'));
    expect([s.pos, s.last, s.hint, s.stats.errors]).toEqual([0, 'hint', 'layout', 0]);
  });

  it('другая клавиша в латинской раскладке — ошибка', () => {
    const s = step(keymap, startLine('ф', 'jcuken-win', begun), press('s'));
    expect([s.last, s.stats.errors]).toEqual(['error', 1]);
  });

  it('точка в русской раскладке — клавиша Slash; «/» с неё — подсказка раскладки', () => {
    const s = step(keymap, startLine('.', 'jcuken-win'), { ...press('/'), code: 'Slash' });
    expect(s.hint).toBe('layout');
  });

  it('«.» в латинице (клавиша Ю) — не засчитана: ошибка на точку и правый мизинец, подсказка раскладки (009-Р20)', () => {
    const en: KeyPress = { ...press('.'), code: 'Period' };
    const s = step(keymap, startLine('ю.', 'jcuken-win', begun, false, false), press('ю'));
    const wrong = step(keymap, s, en);
    expect([wrong.pos, wrong.last, wrong.hint, wrong.stats.errors]).toEqual([1, 'error', 'layout', 1]);
    expect(wrong.stats.keyErrors).toEqual({ Slash: 1 });
    expect(wrong.stats.fingerErrors).toEqual({ rp: 1 });
    // Первое нажатие тайма — прощается, как буква другой раскладки: только подсказка.
    const first = step(keymap, startLine('.', 'jcuken-win'), en);
    expect([first.pos, first.last, first.hint, first.stats.errors]).toEqual([0, 'hint', 'layout', 0]);
    // С Caps Lock — та же ошибка, а не подсказка про Caps Lock.
    expect(step(keymap, s, { ...en, caps: true }).last).toBe('error');
    // Точка с её клавиши в русской раскладке — как была.
    expect(step(keymap, s, press('.')).last).toBe('ok');
  });

  it('не подмена: латинская буква в русской строке со своей клавиши и «.» с Period в латинской строке — засчитаны (009-Р20)', () => {
    const q = step(keymap, startLine('q', 'jcuken-win'), press('q'));
    expect([q.pos, q.last, q.hint, q.stats.errors]).toEqual([1, 'ok', null, 0]);
    const dot = step(keymap, startLine('.', 'qwerty-win'), { ...press('.'), code: 'Period' });
    expect([dot.pos, dot.last, dot.stats.errors]).toEqual([1, 'ok', 0]);
  });

  it('Caps Lock и не тот регистр — подсказка; без Caps Lock — ошибка (забыт Shift)', () => {
    const caps = step(keymap, startLine('ф', 'jcuken-win'), press('Ф', { caps: true }));
    expect([caps.last, caps.hint, caps.stats.errors]).toEqual(['hint', 'caps', 0]);
    const noShift = step(keymap, startLine('Ф', 'jcuken-win', begun), press('ф'));
    expect([noShift.last, noShift.stats.errors]).toEqual(['error', 1]);
  });

  it('numpad не засчитывается — подсказка про верхний ряд', () => {
    const s = step(keymap, startLine('5', 'jcuken-win'), { ...press('5'), code: 'Numpad5' });
    expect([s.pos, s.hint, s.stats.errors]).toEqual([0, 'numpad', 0]);
  });

  it('автоповтор, сочетания, Shift, Alt+Shift, Backspace — без последствий', () => {
    const start = startLine('ф', 'jcuken-win');
    const noise: KeyPress[] = [
      press('в', { repeat: true }),
      // Автоповтор верной буквы: без защиты он двигал бы курсор (первую неверную и так прощаем).
      press('ф', { repeat: true }),
      press('c', { mod: true }),
      { ...press('x'), code: 'ShiftLeft', key: 'Shift' },
      { ...press('x'), code: 'AltLeft', key: 'Alt', mod: true },
      { ...press('x'), code: 'Backspace', key: 'Backspace' },
      { ...press('x'), code: 'CapsLock', key: 'CapsLock' },
    ];
    for (const k of noise) {
      const s = step(keymap, start, k);
      expect([s.pos, s.last, s.stats.errors, s.stats.startedAt], k.key).toEqual([0, 'ignored', 0, null]);
    }
  });

  it(`после ${FINGER_HINT_AFTER} ошибок подряд на знакомой клавише — подсказка пальца и fingerPulse; на новой клавише урока — с 1-й ошибки`, () => {
    // Знакомая клавиша: 1-я ошибка без пульса, 2-я подряд — finger + fingerPulse; верная снимает.
    let s = step(keymap, startLine('ж', 'jcuken-win', begun), press('д'));
    expect([s.hint, s.fingerPulse]).toEqual([null, false]);
    s = step(keymap, s, press('д'));
    expect([s.hint, s.fingerPulse]).toEqual(['finger', true]);
    s = step(keymap, s, press('ж'));
    expect([s.hint, s.streak, s.fingerPulse]).toEqual([null, 0, false]);

    // Новая клавиша урока (`newKeys`): подсказка пальца и пульс включаются сразу с 1-й ошибки.
    const freshKey = step(keymap, startLine('эж', 'jcuken-win', begun, false, false, 'э'), press('д'));
    expect([freshKey.hint, freshKey.fingerPulse]).toEqual(['finger', true]);
    const afterOk = step(keymap, freshKey, press('э'));
    expect([afterOk.hint, afterOk.fingerPulse]).toEqual([null, false]);
  });

  it(`анти-дребезг ${DEBOUNCE_MISS_MS} мс: повторный промах той же клавишей на той же позиции за < 90 мс не портит точность %`, () => {
    const base = startLine('фы', 'jcuken-win', begun, false, false);
    const p1 = press('в', { time: 1000 });
    const s1 = step(keymap, base, p1);
    expect([s1.last, s1.stats.errors, s1.lineErrors]).toEqual(['error', 1, 1]);
    // Через 50 мс та же клавиша «в» на той же позиции — дребезг, игнорируется.
    const s2 = step(keymap, s1, { ...p1, time: 1000 + DEBOUNCE_MISS_MS - 40 });
    expect([s2.last, s2.stats.errors, s2.lineErrors]).toEqual(['ignored', 1, 1]);
    // Другая клавиша на той же позиции за 50 мс — не дребезг, идёт в статистику %, но шарик атаки тот же (1 позиция = 1 шарик).
    const s3 = step(keymap, s1, { ...press('а'), time: 1050 });
    expect([s3.last, s3.stats.errors, s3.lineErrors]).toEqual(['error', 2, 1]);
    // Через ≥ 90 мс та же клавиша — уже осознанный промах (идёт в stats.errors, но lineErrors остаётся 1).
    const s4 = step(keymap, s1, { ...p1, time: 1000 + DEBOUNCE_MISS_MS });
    expect([s4.last, s4.stats.errors, s4.lineErrors]).toEqual(['error', 2, 1]);
  });

  it('пробел — большой палец; ожидаемая клавиша для подсветки', () => {
    const s = startLine(' ф', 'jcuken-win');
    expect(expectedKey(keymap, s)?.finger).toBe('th');
    expect(expectedKey(keymap, step(keymap, s, press(' ')))?.code).toBe('KeyA');
    expect(expectedKey(keymap, type(s, [press(' '), press('ф')]))).toBeNull();
  });

  it('ожидаемая клавиша знает про Shift: заглавная — с Shift, строчная — без', () => {
    const s = startLine('Фф', 'jcuken-win');
    expect(expectedHit(keymap, s)).toMatchObject({ key: { code: 'KeyA' }, shift: true });
    expect(expectedHit(keymap, step(keymap, s, press('Ф')))).toMatchObject({ key: { code: 'KeyA' }, shift: false });
  });

  it('после конца строки нажатия игнорируются', () => {
    const s = type(startLine('ф', 'jcuken-win'), [press('ф'), press('ы')]);
    expect([s.pos, s.last, s.stats.errors]).toEqual([1, 'ignored', 0]);
  });

  it('счётчики переходят в следующую строку, ошибки строки — нет', () => {
    const first = type(startLine('ф', 'jcuken-win', begun), [press('ы'), press('ф')]);
    const second = startLine('ы', 'jcuken-win', first.stats);
    expect([second.lineErrors, second.stats.errors, second.stats.correct]).toEqual([0, 1, 2]);
  });

  it('первое неверное нажатие тайма прощается: ни в строку, ни в ошибки клавиш; второе — ошибка', () => {
    // Начало разминки — пустые счётчики; начало тайма — пустые, но с ошибками клавиш разминки.
    for (const stats of [emptyStats, { ...emptyStats, keyErrors: { KeyA: 2 } }]) {
      let s = step(keymap, startLine('фы', 'jcuken-win', stats), press('ы'));
      expect([s.pos, s.last, s.lineErrors, s.stats.errors, s.stats.startedAt]).toEqual([0, 'ignored', 0, 0, null]);
      expect(s.stats.keyErrors).toEqual(stats.keyErrors);
      s = step(keymap, s, press('ы'));
      expect([s.last, s.lineErrors, s.stats.errors]).toEqual(['error', 1, 1]);
    }
    // Первое нажатие верное — прощение сгорело: следующая ошибка засчитана.
    const ok = type(startLine('фы', 'jcuken-win'), [press('ф'), press('в')]);
    expect([ok.last, ok.stats.errors]).toEqual(['error', 1]);
    // Следующая строка того же тайма начинается без прощения.
    expect(startLine('в', 'jcuken-win', ok.stats).forgive).toBe(false);
  });

  it('прощённое нажатие буквой другой раскладки — подсказка раскладки; подсказки и Enter прощение не тратят', () => {
    const foreign = step(keymap, startLine('ф', 'jcuken-win'), press('s'));
    expect([foreign.last, foreign.hint, foreign.stats.errors, foreign.forgive]).toEqual(['hint', 'layout', 0, false]);
    // Та же клавиша в латинице и Caps Lock — подсказки, как раньше; потом первая ошибка всё ещё прощается.
    let s = type(startLine('ф', 'jcuken-win'), [press('a'), press('Ф', { caps: true }), enter()]);
    expect([s.hint, s.stats.errors, s.forgive]).toEqual(['caps', 0, true]);
    s = step(keymap, s, press('ы'));
    expect([s.last, s.stats.errors]).toEqual(['ignored', 0]);
    expect(step(keymap, s, press('ы')).stats.errors).toBe(1);
  });

  it('Enter на стыке строк — молча мимо: не ошибка, курсор и счётчики на месте', () => {
    const first = type(startLine('ф', 'jcuken-win', begun), [press('ф')]);
    const next = startLine('ы', 'jcuken-win', first.stats, true);
    const s = step(keymap, next, enter());
    expect([s.pos, s.last, s.lineErrors, s.hint]).toEqual([0, 'ignored', 0, null]);
    expect(s.stats).toBe(first.stats);
    expect(isDone(step(keymap, s, press('ы')))).toBe(true);
  });

  it('пробел — большим другой руки: после А (левая) — правым, после О (правая) — левым, в начале — правым', () => {
    const s = startLine(' а о', 'jcuken-win');
    expect(expectedThumb(keymap, s)).toBe('right');
    const afterA = type(s, [press(' '), press('а')]);
    expect(expectedThumb(keymap, afterA)).toBe('right');
    const afterO = type(afterA, [press(' '), press('о')]);
    expect(expectedThumb(keymap, afterO)).toBeNull();
    expect(expectedThumb(keymap, step(keymap, afterA, press(' ')))).toBeNull();
    expect(expectedThumb(keymap, type(startLine('о а', 'jcuken-win'), [press('о')]))).toBe('left');
    // Буква латиницы в русской строке — по её клавише: J — правая рука.
    expect(expectedThumb(keymap, type(startLine('j ', 'jcuken-win'), [press('j')]))).toBe('left');
  });

  it('точность и скорость', () => {
    expect(accuracy(startLine('ф', 'jcuken-win').stats)).toBe(1);
    // 40 промежутков по 1,5 с — минута печати, 30 верных знаков.
    const stats: TypingStats = { ...emptyStats, correct: 30, errors: 10, intervals: Array(40).fill(1500) };
    expect(accuracy(stats)).toBe(0.75);
    expect(charsPerMinute(stats)).toBe(30);
    expect(charsPerMinute({ ...stats, intervals: [500] })).toBe(0);
    expect(charsPerMinute({ ...stats, intervals: [] })).toBe(0);
  });

  it('скорость без наказания за паузы: промежуток длиннее 2,5 с — за 1 с', () => {
    expect([2500, 2501, 60000, 300].map(countedInterval)).toEqual([2500, 1000, 1000, 300]);
    const even: TypingStats = { ...emptyStats, correct: 10, intervals: Array(10).fill(500) };
    // Одна пауза на минуту стоит секунду, а не минуту.
    const paused: TypingStats = { ...even, intervals: [...even.intervals.slice(1), 60000] };
    expect(charsPerMinute(even)).toBe(120);
    expect(charsPerMinute(paused)).toBe(Math.round((10 * 60000) / (9 * 500 + 1000)));
    expect(halfTime(paused)).toBe(9 * 500 + 60000);
  });

  it('ровность: одинаковые промежутки — 100 %, рывки — меньше, не ниже нуля', () => {
    const at = (intervals: number[]) => evenness({ ...emptyStats, intervals });
    expect(at([400, 400, 400])).toBe(1);
    expect(at([])).toBe(1);
    // Среднее 400, отклонение 200 — ровность 0,5.
    expect(at([200, 600])).toBeCloseTo(0.5);
    // Длинная пауза усечена до 1 с: [200, 1000] — среднее 600, отклонение 400.
    expect(at([200, 9000])).toBeCloseTo(1 - 400 / 600);
    // Отклонение больше среднего — ноль, а не минус.
    expect(at([1, 1, 1, 1, 2400])).toBe(0);
  });

  it('строка сразу за прошлой (без надписи) — промежуток стыка идёт в темп', () => {
    clock = 0;
    const first = type(startLine('фы', 'jcuken-win', begun), [press('ф'), press('ы')]);
    clock += 300;
    const second = type(startLine('ва', 'jcuken-win', first.stats, true), [press('в'), press('а')]);
    expect(second.stats.intervals).toEqual([200, 500, 200]);
    expect(halfTime(second.stats)).toBe(900);
  });

  it('промежутки — только внутри строки: удар между строками в время тайма не идёт', () => {
    clock = 0;
    const first = type(startLine('фы', 'jcuken-win'), [press('ф'), press('в'), press('ы')]);
    expect(first.stats.intervals).toEqual([200, 200]);
    // Пауза на удар — 5 секунд, потом следующая строка.
    clock += 5000;
    const second = type(startLine('ва', 'jcuken-win', first.stats), [press('в'), press('а')]);
    expect(second.stats.intervals).toEqual([200, 200, 200]);
    expect(halfTime(second.stats)).toBe(600);
  });

  it('строка после пенальти (005): без склейки и с прощением — пауза на задачу и первое неверное не видны', () => {
    clock = 0;
    const first = type(startLine('фы', 'jcuken-win', begun), [press('ф'), press('ы')]);
    // Задача на пенальти — минута; потом строка без склейки и с прощением посреди тайма.
    clock += 60_000;
    let s = startLine('ва', 'jcuken-win', first.stats, false, true);
    expect([s.forgive, s.joined]).toEqual([true, false]);
    s = type(s, [press('ы'), press('в'), press('а')]);
    expect([s.lineErrors, s.stats.errors, s.missed, s.stats.correct]).toEqual([0, 0, [], 5]);
    // Секундомер, скорость и ровность: в промежутках только печать, минуты на задачу нет.
    expect(s.stats.intervals).toEqual([200, 200]);
    expect([halfTime(s.stats), evenness(s.stats)]).toEqual([400, 1]);
    // Без флага посреди тайма прощения нет: та же ошибка засчитана.
    expect(step(keymap, startLine('ва', 'jcuken-win', first.stats), press('ы')).last).toBe('error');
    expect(startLine('ва', 'jcuken-win', emptyStats, false, false).forgive).toBe(false);
  });

  it('двойной Пробел после пенальти (005-Р26): пробел до начала строки — мимо, прощение цело', () => {
    const first = type(startLine('фы', 'jcuken-win', begun), [press('ф'), press('ы')]);
    let s = startLine('ва', 'jcuken-win', first.stats, false, true);
    s = type(s, [press(' '), press(' ')]);
    expect([s.pos, s.last, s.lineErrors, s.stats.errors, s.forgive]).toEqual([0, 'ignored', 0, 0, true]);
    expect(s.stats.intervals).toBe(first.stats.intervals);
    // Первое неверное после пробелов всё ещё прощается; дальше — как обычно.
    s = type(s, [press('ы'), press('в')]);
    expect([s.pos, s.lineErrors, s.stats.errors, s.forgive]).toEqual([1, 0, 0, false]);
    // Без прощения пробел вместо буквы — ошибка, как раньше.
    expect(step(keymap, startLine('ва', 'jcuken-win', first.stats), press(' ')).last).toBe('error');
  });

  it('секундомер «мм:сс»', () => {
    expect([0, 999, 61_000, 754_500, -5].map(formatClock)).toEqual(['00:00', '00:00', '01:01', '12:34', '00:00']);
  });

  it('след ошибок: позиция с засчитанной ошибкой отмечена один раз; прощённое и подсказки — без отметки', () => {
    // Начало тайма: первое неверное прощается — следа нет.
    let s = step(keymap, startLine('фы ва', 'jcuken-win'), press('в'));
    expect(s.missed).toEqual([]);
    s = type(s, [press('ф'), press('в'), press('в'), press('ы')]);
    // Две ошибки на «ы» — одна отметка и 1 ошибка атаки (1 позиция = макс. 1 шарик атаки, 073 Т1); курсор ушёл дальше, отметка осталась.
    expect([s.missed, s.lineErrors, s.pos]).toEqual([[1], 1, 2]);
    // Ошибка на пробеле — отмечен пробел.
    s = type(s, [press('в'), press(' ')]);
    expect(s.missed).toEqual([1, 2]);
    // Латиница на той же клавише, Caps Lock, numpad, Enter — подсказки, не след.
    s = type(s, [press('d'), press('В', { caps: true }), { ...press('1'), code: 'Numpad1' }, enter()]);
    expect([s.missed, s.stats.errors]).toEqual([[1, 2], 3]);
    s = type(s, [press('в'), press('ы'), press('а')]);
    expect([s.missed, isDone(s)]).toEqual([[1, 2, 4], true]);
    // Новая строка — след с чистого листа, счётчики тайма идут дальше.
    expect(startLine('ф', 'jcuken-win', s.stats, true).missed).toEqual([]);
    expect(typeLine(keymap, startLine('фыва', 'jcuken-win'), 2, 0, 100).missed).toEqual([1, 2]);
  });

  it('набор строки без клавиатуры (проверки при разработке): до конца, с заданным числом ошибок по разным позициям', () => {
    // Начало тайма: первое нажатие верное, иначе промах простился бы и ошибок вышло бы меньше.
    const s = typeLine(keymap, startLine('фыва Фыва', 'jcuken-win'), 2, 1000, 250);
    expect(isDone(s)).toBe(true);
    expect([s.lineErrors, s.stats.errors, s.stats.correct]).toEqual([2, 2, 9]);
    expect(s.stats.keyErrors).toEqual({ KeyS: 1, KeyD: 1 });
    expect([s.stats.startedAt, s.stats.lastAt, halfTime(s.stats)]).toEqual([1000, 3500, 2500]);
    expect(typeLine(keymap, startLine('олдж', 'jcuken-win', begun), 0, 0, 100).lineErrors).toBe(0);
  });
});

describe('движок печати: 200 случайных нажатий', () => {
  // Лента из букв строки, соседних букв, латиницы и шума — как у ребёнка, который путается.
  const TEXT = 'фыва олдж фыва';
  const POOL = [...'фываолджпрэ ', ...'asdf', '5'];

  for (const seed of [1, 7, 42]) {
    it(`зерно ${seed}: инварианты держатся на каждом шаге`, () => {
      const rnd = createRandom(seed);
      let s = startLine(TEXT, 'jcuken-win');
      let time = 0;
      /** Где были засчитанные ошибки — след должен совпасть с ними. */
      const errorsAt = new Set<number>();
      for (let i = 0; i < 200; i++) {
        time += 50 + randomInt(rnd, 400);
        const want = s.text[s.pos];
        const ch = want !== undefined && rnd() < 0.6 ? want : pick(rnd, POOL);
        const k = press(ch, { repeat: rnd() < 0.05, caps: rnd() < 0.05 });
        const prev = s;
        s = step(keymap, s, { ...k, time });

        expect(s.pos).toBeGreaterThanOrEqual(prev.pos);
        expect(s.pos - prev.pos).toBeLessThanOrEqual(1);
        expect(s.pos).toBeLessThanOrEqual(TEXT.length);
        expect(s.stats.correct).toBe(s.pos);
        expect(accuracy(s.stats)).toBeGreaterThanOrEqual(0);
        expect(accuracy(s.stats)).toBeLessThanOrEqual(1);
        const sum = (r: object) => Object.values(r as Record<string, number>).reduce((a, b) => a + b, 0);
        expect(sum(s.stats.keyErrors)).toBe(s.stats.errors);
        expect(sum(s.stats.fingerErrors)).toBe(s.stats.errors);
        expect(s.lineErrors).toBe(s.missed.length);
        expect(s.stats.errors).toBeGreaterThanOrEqual(s.lineErrors);
        if (s.last === 'error') errorsAt.add(prev.pos);
        expect(s.missed).toEqual([...errorsAt].sort((a, b) => a - b));
        for (const [j, at] of s.missed.entries()) {
          expect(at).toBeLessThanOrEqual(s.pos);
          if (j > 0) expect(at).toBeGreaterThan(s.missed[j - 1] ?? -1);
        }
        if (s.stats.startedAt !== null && s.stats.lastAt !== null) {
          expect(s.stats.lastAt).toBeGreaterThanOrEqual(s.stats.startedAt);
          expect(halfTime(s.stats)).toBe(s.stats.lastAt - s.stats.startedAt);
        }
        expect(s.stats.intervals.length).toBe(Math.max(0, s.stats.correct + s.stats.errors - 1));
        expect(evenness(s.stats)).toBeGreaterThanOrEqual(0);
        expect(evenness(s.stats)).toBeLessThanOrEqual(1);
      }
    });
  }
});

describe('раскладки данными (060-Т8)', () => {
  // Ловит: «не та раскладка» только для пары ru/en — знак третьей известной раскладки с той же клавиши подсказки не даёт.
  it('подсказка «не та раскладка» — по любой известной раскладке, не по одной паре', () => {
    const third = structuredClone(qwerty) as unknown as { keys: Record<string, { ch?: string[] }> };
    third.keys.KeyA = { ...third.keys.KeyA!, ch: ['ä', 'Ä'] };
    const map = parseKeymap({ 'jcuken-win': jcuken, 'qwerty-win': qwerty, de: third });
    const at = (ch: string, code: string): KeyPress => ({ ...press(ch), code });
    // Ждём «ф» (клавиша A), нажали «ä» с этой же клавиши: пальцы правы, раскладка нет.
    expect(step(map, startLine('ф', 'jcuken-win'), at('ä', 'KeyA'))).toMatchObject({ last: 'hint', hint: 'layout' });
    // Знак третьей раскладки на чужой клавише в первом нажатии тайма — тоже подсказка раскладки, не молчание.
    expect(step(map, startLine('ы', 'jcuken-win'), at('ä', 'KeyA'))).toMatchObject({ last: 'hint', hint: 'layout' });
    // Ждём знак из третьей раскладки в строке «ru»: клавиша находится (подсветка), набирается верно.
    const s = step(map, startLine('ä', 'jcuken-win'), at('ä', 'KeyA'));
    expect(expectedKey(map, startLine('ä', 'jcuken-win'))?.code).toBe('KeyA');
    expect([s.pos, s.last]).toEqual([1, 'ok']);
    // Без третьей раскладки та же клавиша «ä» подсказки не даёт — это обычная ошибка/прощение.
    expect(step(keymap, startLine('ф', 'jcuken-win', begun), at('ä', 'KeyA')).hint).toBeNull();
  });

  // К24, А-32: пробный курс en (клавиши fj/dk на qwerty-win) идёт тем же движком печати, что и курс ru.
  describe('пробный курс en: уроки проходят движком', () => {
    const en = parseKeymap({ 'qwerty-win': qwerty });
    const lessons = enLessons.lessons as Record<string, { keys: string }>;
    const FINGER = { f: 'li', j: 'ri', d: 'lm', k: 'rm' } as const;

    for (const id of enLessons.order) {
      it(`${id}: строка из клавиш урока набирается без ошибок, пальцы и большой палец — по qwerty-win`, () => {
        const keys = lessons[id]?.keys ?? '';
        const text = [...keys].flatMap((a) => [...keys].map((b) => a + b)).join(' ');
        let s = startLine(text, 'qwerty-win');
        const seen: string[] = [];
        while (!isDone(s)) {
          const hit = expectedHit(en, s);
          expect(hit, `позиция ${s.pos}`).not.toBeNull();
          if (hit?.key.finger !== 'th') seen.push(hit?.key.finger ?? '');
          const ch = s.text[s.pos] ?? '';
          s = step(en, s, { code: hit?.key.code ?? '', key: ch, repeat: false, mod: false, caps: false, time: (clock += 150) });
        }
        expect(s.stats).toMatchObject({ errors: 0, correct: text.length });
        expect(new Set(seen)).toEqual(new Set([...keys].map((k) => FINGER[k as keyof typeof FINGER])));
        expect(expectedThumb(en, startLine('f j', 'qwerty-win'))).toBeNull();
        expect(expectedThumb(en, { ...startLine('f j', 'qwerty-win'), pos: 1 })).toBe('right');
      });
    }

    it('верная буква не с той клавиши — ошибка; русская «а» с клавиши F в уроке en — подсказка раскладки', () => {
      const both = parseKeymap({ 'qwerty-win': qwerty, 'jcuken-win': jcuken });
      const wrong = step(en, startLine('fj', 'qwerty-win', begun), { ...press('j'), code: 'KeyJ' });
      expect([wrong.last, wrong.pos, wrong.stats.fingerErrors]).toEqual(['error', 0, { li: 1 }]);
      const hint = step(both, startLine('f', 'qwerty-win'), { ...press('а'), code: 'KeyF' });
      expect([hint.last, hint.hint]).toEqual(['hint', 'layout']);
    });
  });
});
