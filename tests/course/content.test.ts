/**
 * Курс (спека 016, Т1, Т3; 060-Т9а): разбор уроков лиги по пакету и словаря.
 * Фикстуры — в самом тесте: таблица 32 уроков Двора из design §2.
 * Лестница по настоящим файлам, модель победы и цепочка профилей — в `course.test.ts`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { courseLessons, dictionary, keymap, LAYOUT, yardPack } from './yard';
import type { Pack } from '../../src/content/schema/pack';
import ruLeagues from '../../src/content/courses/ru/leagues.json';
import { checkFrame, type LeagueFrame } from '../../src/content/schema/leagues';
import { mainText, newLettersVars, nextLeagueNewKeys, regionAnnounceText } from '../../src/app/home/texts';
import { paperView } from '../../src/app/story/paperView';
import { CUP_BOOST, cupLesson } from '../../src/engine/cup/lesson';
import { emptyForm } from '../../src/engine/form/rank';
import type { HomeView } from '../../src/engine/home/view';
import { ROUNDS } from '../../src/engine/home/yard';
import { ru } from '../../src/i18n/ru';
import { checkDictionaryFits, parseDictionary } from '../../src/engine/plan/dictionary';
import type { CourseLesson } from '../../src/engine/plan/lesson';
import { parseLessons } from '../../src/engine/plan/parseLessons';

const STAGES = [
  ['А и О', 'ао'],
  ['В и Л', 'вл'],
  ['Ы и Д', 'ыд'],
  ['Ф и Ж', 'фж'],
  ['П и Р', 'пр'],
  ['Э', 'э'],
  ['Слова ряда', ''],
  ['Ответные матчи', ''],
  ['Фразы', ''],
  ['Финал двора', ''],
];

// [ступень, Т/К, потолок, атаки, строк, g, c, разминка, особое]
type Row = [number, string, string, number[], number, number, number, number, Record<string, unknown>?];
const ROWS: Row[] = [
  [1, 'T', 'letters', [29, 27, 28], 1, 0, 3, 44, { trap: true }],
  [1, '', 'pairs', [29, 29, 27], 1, 0, 3, 40, { ladder: ['pairs', 'pairs', 'pairs'] }],
  [2, 'T', 'pairs', [28, 28, 28], 1, 0, 3, 45, { ladder: ['pairs', 'pairs', 'pairs'] }],
  [2, '', 'combos', [51, 54, 55], 3, 1, 5, 41, { ladder: ['combos', 'combos', 'combos'] }],
  [2, '', 'words', [77, 77, 78], 3, 1, 5, 43, { ladder: ['words', 'words', 'words'] }],
  [3, 'T', 'pairs', [27, 27, 29], 1, 0, 3, 46, { ladder: ['pairs', 'pairs', 'pairs'] }],
  [3, '', 'combos', [56, 56, 58], 3, 1, 5, 41, { ladder: ['combos', 'combos', 'combos'] }],
  [3, '', 'words', [64, 75, 70], 3, 1, 5, 48, { ladder: ['words', 'words', 'words'] }],
  [3, '', 'words', [99, 99, 99], 4, 2, 5, 43, { focus: 'авлд', ladder: ['words', 'words', 'words'] }],
  [4, 'T', 'pairs', [28, 28, 28], 1, 0, 3, 47, { ladder: ['pairs', 'pairs', 'pairs'] }],
  [4, '', 'words', [66, 64, 63], 3, 1, 5, 46, { ladder: ['words', 'words', 'words'] }],
  [4, '', 'combos', [64, 64, 79], 3, 1, 5, 48, { focus: 'фж', ladder: ['combos', 'combos', 'combos'] }],
  [4, '', 'words', [80, 80, 81], 3, 1, 5, 52],
  [4, 'K', 'words', [105, 105, 104], 4, 2, 5, 51, { focus: 'фываолдж' }],
  [5, 'T', 'pairs', [51, 53, 54], 2, 1, 4, 51],
  [5, '', 'words', [73, 70, 72], 3, 1, 5, 54, { ladder: ['words', 'words', 'words'] }],
  [5, '', 'words', [89, 89, 84], 3, 1, 5, 46],
  [5, '', 'words', [111, 109, 108], 4, 2, 5, 56],
  [6, 'T', 'combos', [49, 49, 49], 2, 1, 4, 54, { focus: 'эж' }],
  [6, '', 'combos', [84, 77, 85], 3, 1, 5, 49, { focus: 'э' }],
  [6, 'K', 'words', [109, 115, 105], 4, 2, 5, 57, { focus: 'э' }],
  [7, '', 'words', [84, 77, 76], 3, 1, 5, 48, { wordLen: [1, 4] }],
  [7, '', 'words', [82, 84, 85], 3, 1, 5, 49, { wordLen: [5, 10] }],
  [7, '', 'words', [113, 109, 116], 4, 2, 5, 51],
  [8, '', 'words', [86, 86, 89], 3, 1, 5, 54, { focusWeak: 3 }],
  [8, '', 'words', [59, 55, 57], 2, 1, 4, 56, { focusWeak: 3 }],
  [9, 'T', 'phrases', [64, 61, 50], 3, 1, 5, 44],
  [9, '', 'phrases', [81, 86, 86], 3, 1, 5, 48],
  [9, '', 'phrases', [117, 115, 114], 4, 2, 5, 58],
  [9, '', 'combos', [51, 51, 51], 2, 1, 4, 36, { focus: 'фжэпр', focusWeak: 3, noWords: true }],
  [10, '', 'phrases', [84, 86, 81], 3, 1, 5, 53, { chants: true }],
  [10, '', 'phrases', [119, 117, 117], 4, 2, 5, 56, { chants: true }],
];

function yardRaw(): Record<string, unknown> {
  return {
    about: 'фикстура', league: 'yard', layout: LAYOUT, rowWidth: 29,
    ladders: {
      letters: ['letters', 'letters', 'letters'], pairs: ['letters', 'pairs', 'pairs'],
      combos: ['pairs', 'combos', 'combos'], words: ['pairs', 'combos', 'words'],
      phrases: ['combos', 'words', 'phrases'],
    },
    lengthBands: [
      { stages: [1, 4], min: 200, max: 690 }, { stages: [5, 8], min: 340, max: 740 }, { stages: [9, 10], min: 330, max: 795 },
    ],
    stages: STAGES.map(([name, newKeys], i) => ({ n: i + 1, name, newKeys })),
    lessons: ROWS.map(([stage, tr, material, attacks, rows, g, c, warmup, extra], i) => ({
      id: `ru.yard.fx-${String(i + 1).padStart(2, '0')}`, stage, name: `Урок ${i + 1}`, material, attacks, rows, g, c, warmup,
      tip: ['совет один', 'совет два'],
      ...(tr === 'T' ? { friendly: true } : {}), ...(tr === 'K' ? { control: true } : {}), ...extra,
    })),
  };
}

const edit = (change: (raw: Record<string, unknown>, lessons: Record<string, unknown>[]) => void): unknown => {
  const raw = yardRaw();
  change(raw, raw.lessons as Record<string, unknown>[]);
  return raw;
};
/**
 * Фикстура «прежним видом» (один файл лиги с именами и советами) → пакет: числа — в `lessons.json`, имена и советы — в
 * тексты. Лишние поля уходят в пакет как есть, чтобы разбор их отверг.
 */
function toPack(raw: Record<string, unknown>): Pack {
  const { league, stages, lessons } = raw;
  const root = { ...raw };
  for (const key of ['about', 'league', 'layout', 'stages', 'lessons']) delete root[key];
  const items = lessons as Record<string, unknown>[];
  const textLessons: Record<string, unknown> = {};
  const numbers: Record<string, unknown> = {};
  for (const { id, name, tip, ...rest } of items) {
    numbers[id as string] = rest;
    textLessons[id as string] = { name, tip };
  }
  const st = stages as Record<string, unknown>[];
  return {
    manifest: { id: `ru.${String(league)}`, course: 'ru', league: String(league), access: 'public', rev: 1, shellApi: 1, files: { lessons: 'lessons.json', text: { ru: 'text.ru.json' } } },
    lessons: { ...root, order: items.map((l) => l.id), stages: st.map(({ name: _name, ...rest }) => rest), lessons: numbers },
    text: { ru: { lessons: textLessons, stages: Object.fromEntries(st.map((x) => [String(x.n), x.name])) } },
  } as unknown as Pack;
}
const parseYard = (raw: unknown) =>
  parseLessons(toPack(raw as Record<string, unknown>), { lang: 'ru', layout: (raw as { layout: string }).layout, keymap, league: 'yard', lessons: 32 });

// --- уроки лиги -------------------------------------------------------------------------------------------

describe('уроки лиги: parseLeagueLessons', () => {
  const lessons = parseYard(yardRaw());

  it('читает 32 урока Двора: буквы накапливаются по ступеням, новые — у первого урока ступени', () => {
    // Ловит: «забыл букву» — keys урока не равны накопленным newKeys ступеней; newKeys не у первого урока ступени.
    expect(lessons).toHaveLength(32);
    expect(lessons[0]).toMatchObject({ id: 'ru.yard.fx-01', n: 1, stage: 1, keys: 'ао', newKeys: 'ао', focus: 'ао', trap: true, friendly: true });
    expect(lessons[1]).toMatchObject({ keys: 'ао', newKeys: '', focus: '' });
    expect(lessons[14]).toMatchObject({ keys: 'аовлыдфжпр', newKeys: 'пр' });
    expect(lessons[18]?.keys).toBe('аовлыдфжпрэ');
    expect(lessons[31]?.keys).toBe('аовлыдфжпрэ');
    expect(lessons[13]).toMatchObject({ control: true, focus: 'фываолдж' });
    expect(lessons[29]).toMatchObject({ noWords: true, focusWeak: 3 });
    expect(lessons[21]?.wordLen).toEqual([1, 4]);
    expect(lessons[30]?.chants).toBe(true);
  });

  it('товарищеские — 1, 3, 6, 10, 15, 19, 27; контрольные — 14 и 21', () => {
    // Ловит: флаг friendly/control читается не из того поля или теряется.
    expect(lessons.filter((x) => x.friendly).map((x) => x.n)).toEqual([1, 3, 6, 10, 15, 19, 27]);
    expect(lessons.filter((x) => x.control).map((x) => x.n)).toEqual([14, 21]);
  });

  it('фикстура: разбор принял все 32 урока (полосы проверяет он сам); итог ≥ 15 100 знаков; rowWidth и лесенка в уроке', () => {
    // Ловит: фикстуру, разошедшуюся с таблицей v2.4 (≥ 15 100 знаков); потерянные rowWidth и лесенку материала в уроке.
    expect(lessons.every((x) => x.rowWidth === 29 && x.ladder.length === x.attacks.length)).toBe(true);
    expect(lessons[1]!.ladder).toEqual(['pairs', 'pairs', 'pairs']);
    const total = lessons.reduce((s, x) => s + x.warmup + 2 * x.attacks.reduce((a, b) => a + b, 0), 0);
    expect(total).toBeGreaterThanOrEqual(15100);
  });

  it('отвергает: чужую лигу, число уроков, чужой или повторный id, откат ступени, неизвестную ступень; вставка с новым id проходит', () => {
    // Ловит: файл другой лиги, чужой id или повтор проходят молча; а вставка урока ломает разбор (id после выпуска не меняются, 016-Р4).
    expect(() => parseYard(edit((r) => { r.league = 'district'; }))).toThrow(/league/);
    expect(() => parseYard(edit((_, l) => { l.pop(); }))).toThrow(/expected 32 lessons/);
    expect(() => parseYard(edit((_, l) => { l[4]!.id = 'ru.city.fx-05'; }))).toThrow(/must be <course>\.yard\./);
    expect(() => parseYard(edit((_, l) => { l[4]!.id = 'yard-01'; }))).toThrow(/must be <course>\.yard\./);
    expect(() => parseYard(edit((_, l) => { l[4]!.id = 'ru.yard.fx-01'; }))).toThrow(/duplicate id/);
    expect(parseYard(edit((_, l) => { l[4]!.id = 'ru.yard.fx-77'; }))[4]).toMatchObject({ id: 'ru.yard.fx-77', n: 5 });
    expect(() => parseYard(edit((_, l) => { l[5]!.stage = 1; }))).toThrow(/goes down/);
    expect(() => parseYard(edit((_, l) => { l[5]!.stage = 99; }))).toThrow(/unknown stage/);
  });

  it('отвергает: g ≥ c, атаки вне 3–6, атаку шире строк, матч вне полосы, focus вне букв урока', () => {
    // Ловит: нарушение правил схемы §1.2 — урок с невозможным счётом, обрезанной атакой или фокусом на чужой букве.
    expect(() => parseYard(edit((_, l) => { l[0]!.g = 5; }))).toThrow(/g < c/);
    expect(() => parseYard(edit((_, l) => { l[0]!.attacks = [16, 18]; }))).toThrow(/3\.\.6 attacks/);
    expect(() => parseYard(edit((_, l) => { l[0]!.attacks = [16, 18, 30]; delete l[0]!.ladder; }))).toThrow(/does not fit/);
    expect(() => parseYard(edit((_, l) => { l[0]!.warmup = 10; }))).toThrow(/outside/);
    expect(() => parseYard(edit((_, l) => { l[0]!.focus = 'п'; }))).toThrow(/focus/);
    expect(() => parseYard(edit((_, l) => { l[0]!.material = 'sentences'; }))).toThrow(/bad material/);
    expect(() => parseYard(edit((_, l) => { l[0]!.rows = 5; }))).toThrow(/rows/);
    // trap строится на двух новых буквах: у урока без них (2) ловушка молча стала бы обычной атакой (016-Р10).
    expect(() => parseYard(edit((_, l) => { l[1]!.trap = true; }))).toThrow(/trap needs exactly two new keys/);
    expect(() => parseYard(edit((_, l) => { l[0]!.tip = ['']; }))).toThrow(/tip/);
  });

  it('отвергает: букву не с раскладки, битую лесенку, повтор ступени', () => {
    // Ловит: ступень с буквой, которой нет на раскладке (её не напечатать), и порча общих таблиц файла.
    expect(() => parseYard(edit((r) => { (r.stages as { newKeys: string }[])[0]!.newKeys = 'ao'; }))).toThrow(/not on the jcuken-win layout/);
    expect(() => parseYard(edit((r) => { (r.ladders as Record<string, unknown>).words = ['words']; }))).toThrow(/expected 1 attacks for ladder of words/);
    expect(() => parseYard(edit((r) => { (r.stages as { n: number }[])[1]!.n = 1; }))).toThrow(/duplicate stage/);
  });

  it('отвергает: пустой совет, лишний ключ, нечисловые и нецелые атаки, нет rowWidth, раскладку не из списка, лесенку не по числу атак', () => {
    // Ловит: опечатка в имени поля, пропавшая молча; пустой tip; атаки, не совпадающие с лесенкой материала (design §3).
    expect(() => parseYard(edit((_, l) => { l[0]!.tip = []; }))).toThrow(/tip/);
    expect(() => parseYard(edit((_, l) => { delete l[0]!.tip; }))).toThrow(/tip/);
    expect(() => parseYard(edit((_, l) => { l[0]!.frendly = true; }))).toThrow(/unknown field frendly/);
    expect(() => parseYard(edit((r) => { r.colour = 1; }))).toThrow(/unknown field colour/);
    expect(() => parseYard(edit((r) => { (r.stages as Record<string, unknown>[])[0]!.title = 'x'; }))).toThrow(/unknown field title/);
    expect(() => parseYard(edit((r) => { (r.lengthBands as Record<string, unknown>[])[0]!.top = 1; }))).toThrow(/unknown field top/);
    expect(() => parseYard(edit((_, l) => { l[0]!.attacks = [16, 18, 20.5]; }))).toThrow(/attacks/);
    expect(() => parseYard(edit((_, l) => { l[0]!.attacks = [16, 18, 'x']; }))).toThrow(/attacks/);
    expect(() => parseYard(edit((r) => { delete r.rowWidth; }))).toThrow(/rowWidth/);
    expect(() => parseYard(edit((r) => { r.layout = 'fr'; }))).toThrow(/bad layout/);
    expect(() => parseYard(edit((r, l) => { delete l[0]!.ladder; r.ladders = { ...(r.ladders as object), letters: ['letters', 'letters'] }; }))).toThrow(/expected 2 attacks/);
    expect(() => parseYard(edit((r) => { (r.ladders as Record<string, unknown>).words = []; }))).toThrow(/ladders\.words/);
    expect(() => parseYard(edit((r) => { (r.ladders as Record<string, unknown>).words = ['words', 'tales']; }))).toThrow(/ladders\.words/);
  });

  it('лесенка не зашита четырьмя: пять атак при лесенке из пяти ступеней проходят', () => {
    // Ловит: число атак, жёстко привязанное к 4, — следующим лигам нужны другие лесенки.
    const five = parseYard(edit((r, l) => {
      delete l[0]!.ladder;
      (r.ladders as Record<string, unknown>).letters = ['letters', 'letters', 'letters', 'letters', 'letters'];
      l[0]!.attacks = [16, 18, 20, 22, 22];
      l[0]!.warmup = 114;
    }));
    expect(five[0]).toMatchObject({ attacks: [16, 18, 20, 22, 22], ladder: ['letters', 'letters', 'letters', 'letters', 'letters'] });
  });

  it('отвергает: флаги не boolean, focusWeak вне 0–5, wordLen не по форме, пустое имя урока и ступени, ступень без полосы', () => {
    // Ловит: «'true'» вместо true, который молча читается как false; focusWeak 9; wordLen [5,1]; безымянный урок; ступень без длины матча.
    for (const key of ['friendly', 'control', 'trap', 'noWords', 'chants']) {
      expect(() => parseYard(edit((_, l) => { l[2]![key] = 'yes'; })), key).toThrow(new RegExp(`boolean ${key}`));
    }
    expect(() => parseYard(edit((_, l) => { l[2]!.focusWeak = 6; }))).toThrow(/focusWeak/);
    expect(() => parseYard(edit((_, l) => { l[2]!.focusWeak = -1; }))).toThrow(/focusWeak/);
    expect(parseYard(edit((_, l) => { l[2]!.focusWeak = 5; }))[2]!.focusWeak).toBe(5);
    for (const w of [[5, 1], [1], [0, 3], [1.5, 3], 'ab']) {
      expect(() => parseYard(edit((_, l) => { l[2]!.wordLen = w; })), JSON.stringify(w)).toThrow(/wordLen/);
    }
    expect(() => parseYard(edit((_, l) => { l[2]!.name = ''; }))).toThrow(/expected name/);
    expect(() => parseYard(edit((r) => { (r.stages as Record<string, unknown>[])[2]!.name = ''; }))).toThrow(/expected name/);
    expect(() => parseYard(edit((r) => { (r.lengthBands as unknown[]).pop(); }))).toThrow(/no length band for stage 9/);
  });

  it('отвергает полосы длины: не [от, до], дробные, от > до, min > max, перекрытие', () => {
    // Ловит: кривая таблица полос, при которой урок попадает не в ту полосу или проверка длины матча молча не срабатывает.
    const band = (change: (b: Record<string, unknown>[]) => void) => edit((r) => change(r.lengthBands as Record<string, unknown>[]));
    expect(() => parseYard(band((b) => { b[0]!.stages = [1]; }))).toThrow(/stages \[from, to\]/);
    expect(() => parseYard(band((b) => { b[0]!.stages = 'ab'; }))).toThrow(/stages \[from, to\]/);
    expect(() => parseYard(band((b) => { b[0]!.stages = [1, 4.5]; }))).toThrow(/integers/);
    expect(() => parseYard(band((b) => { b[0]!.stages = [4, 1]; }))).toThrow(/after to/);
    expect(() => parseYard(band((b) => { b[0]!.min = 800; }))).toThrow(/above max/);
    expect(() => parseYard(band((b) => { b[1]!.stages = [4, 8]; }))).toThrow(/overlap/);
    expect(() => parseYard(band((b) => { b[0]!.min = 0.5; }))).toThrow(/min/);
  });
});

// --- словарь ----------------------------------------------------------------------------------------------

describe('словарь: parseDictionary', () => {
  const dict = (ru: Record<string, unknown>) => ({ ru: { words: ['а', 'ад'], phrases: ['повар подал плов'], chants: ['двор рад'], ...ru } });
  const parse = (ru: Record<string, unknown> = {}) => parseDictionary(dict(ru), keymap, LAYOUT, 'ru');

  it('читает слова, фразы и кричалки', () => {
    // Ловит: разбор путает списки или портит строки.
    expect(parse()).toEqual({ words: ['а', 'ад'], phrases: ['повар подал плов'], chants: ['двор рад'] });
  });

  it('отвергает: повтор, заглавную, пробел в слове, пробел по краям и двойной, длинную фразу, чужой знак', () => {
    // Ловит: в словарь просочились имена собственные, кривые пробелы или фраза, не влезающая в строку.
    expect(() => parse({ words: ['а', 'а'] })).toThrow(/duplicate/);
    expect(() => parse({ words: ['Ад'] })).toThrow(/lowercase/);
    expect(() => parse({ words: ['а д'] })).toThrow(/lowercase/);
    expect(() => parse({ phrases: [' двор рад'] })).toThrow(/spaces/);
    expect(() => parse({ phrases: ['двор рад '] })).toThrow(/spaces/);
    expect(() => parse({ chants: ['двор  рад'] })).toThrow(/spaces/);
    expect(() => checkDictionaryFits(parse({ phrases: ['повар подал плов повар подал плов'] }), 29)).toThrow(/longer/);
    expect(() => checkDictionaryFits(parse({ phrases: ['а б'], chants: ['двор рад'] }), 7)).toThrow(/chants\[0\]/);
    expect(() => checkDictionaryFits(parse(), 29)).not.toThrow();
    expect(() => parse({ words: ['ад1'] })).toThrow(/lowercase/);
    expect(() => parse({ words: ['ab'] })).toThrow(/lowercase/);
    expect(() => parse({ words: [''] })).toThrow(/expected string/);
    expect(() => parseDictionary({ ru: { words: ['а'] } }, keymap, LAYOUT, 'ru')).toThrow(/phrases/);
  });
});

// --- модель A80 -------------------------------------------------------------------------------------------

describe('словарь', () => {
  const raw = JSON.parse(readFileSync(join(__dirname, '../../src/content/dictionary.json'), 'utf8')) as unknown;
  const dict = parseDictionary(raw, keymap, LAYOUT, 'ru');
  const ROW = 'фывапролджэ';
  const fits = (text: string, keys: string) => [...text].every((ch) => ch === ' ' || keys.includes(ch));

  it('разбирается как есть; повтор слова parseDictionary отвергает', () => {
    // Ловит: повтор, заглавную, чужую раскладку, лишний пробел или фразу длиннее 29 знаков в dictionary.json.
    expect(dict.words.length).toBeGreaterThan(0);
    expect(() => parseDictionary({ ru: { ...dict, words: [...dict.words, dict.words[0]] } }, keymap, LAYOUT, 'ru')).toThrow();
  });

  it('фразы и кричалки влезают в самую узкую строку курса (сверка уже прошла при сборке уроков в tests/course/yard.ts)', () => {
    // Ловит: фразу длиннее строки атаки — она переносилась бы посреди слова; и что подготовка отдаёт тот же словарь.
    const width = Math.min(...courseLessons.map((x) => x.rowWidth));
    expect(width).toBe(29);
    expect(() => checkDictionaryFits(dict, width)).not.toThrow();
    expect(dictionary).toEqual(dict);
  });

  it('объём: слов ≥ 200, фраз ≥ 60, кричалок ≥ 10 (016-Р2, Р3)', () => {
    // Ловит: вычеркнули слишком много при вычитке — словарь не хватит на 32 урока.
    expect(dict.words.length).toBeGreaterThanOrEqual(200);
    expect(dict.phrases.length).toBeGreaterThanOrEqual(60);
    expect(dict.chants.length).toBeGreaterThanOrEqual(10);
  });

  it('всё — только из букв основного ряда ФЫВАОЛДЖПРЭ', () => {
    // Ловит: слово с буквой, которой нет во Дворе (е, у, и, я, ё), — урок его не сможет взять.
    for (const w of [...dict.words, ...dict.phrases, ...dict.chants]) expect(fits(w, ROW), w).toBe(true);
  });

  it('пулы по ступеням не пустеют: слов и фраз хватает на уроки со словами и фразами', () => {
    // Ловит: ступень без слов (генератор уйдёт в сочетания, MIN_POOL = 8) и мало фраз для уроков 27–32.
    const pool = (keys: string) => dict.words.filter((w) => fits(w, keys)).length;
    expect(pool('ыдвалоф')).toBeGreaterThanOrEqual(8);
    expect(pool('фываолдж')).toBeGreaterThanOrEqual(30);
    expect(pool('фываолджпр')).toBeGreaterThanOrEqual(150);
    expect(dict.phrases.filter((p) => fits(p, 'фываолджпр')).length).toBeGreaterThanOrEqual(40);
    expect(dict.chants.filter((c) => fits(c, 'фываолджпр')).length).toBeGreaterThanOrEqual(8);
  });

  it('фразы — 2–5 слов, кричалки — 2–3 слова', () => {
    // Ловит: одиночное слово среди фраз или слишком длинная строка, которую ребёнок не удержит в голове.
    for (const p of dict.phrases) expect(p.split(' ').length, p).toBeGreaterThanOrEqual(2);
    for (const p of dict.phrases) expect(p.split(' ').length, p).toBeLessThanOrEqual(5);
    for (const c of dict.chants) expect(c.split(' ').length, c).toBeLessThanOrEqual(3);
  });
});

describe('лестница Двора: файл против фикстуры', () => {
  const yard = courseLessons.filter((x) => x.league === 'yard');

  it('файл Двора совпадает с фикстурой по строгости: ступень, потолок, атаки, строки, g/c, разминка, флаги', () => {
    // Ловит: правку лестницы в файле без правки проверенной фикстуры (или наоборот).
    const fixture = parseYard(yardRaw());
    const key = (x: CourseLesson) => [x.stage, x.material, x.attacks, x.rows, x.g, x.c, x.warmup, x.friendly, x.control];
    expect(yard.map(key)).toEqual(fixture.map(key));
  });

  it('К26.1 / К1 (074-Р1) Методика keykick v2.5: 3 атаки везде, пороги 0/3..2/5 (без 3/6), 8 восходящих вершин, синусоида 24→29, налёт с Кубком ≥ 20 500', () => {
    const len = (n: number) => {
      const l = yard[n - 1]!;
      return l.warmup + 2 * l.attacks.reduce((a, b) => a + b, 0);
    };
    const wantGC = (rows: number) => (rows === 1 ? { g: 0, c: 3 } : rows === 2 ? { g: 1, c: 4 } : rows === 3 ? { g: 1, c: 5 } : { g: 2, c: 5 });
    for (const l of yard) {
      expect({ g: l.g, c: l.c }, l.id).toEqual(wantGC(l.rows));
      expect(l.attacks.length, l.id).toBe(3);
    }
    const peaks = [5, 9, 14, 18, 21, 24, 29, 32];
    let prevPeak = 0;
    for (const p of peaks) {
      const v = len(p);
      expect(v, `пик ${p}`).toBeGreaterThan(prevPeak);
      if (p > 1) expect(v - len(p - 1), `пик ${p} vs ${p - 1}`).toBeGreaterThanOrEqual(110);
      if (p < 32) expect(v - len(p + 1), `пик ${p} vs ${p + 1}`).toBeGreaterThanOrEqual(110);
      prevPeak = v;
    }
    expect(len(24) - len(25)).toBeGreaterThanOrEqual(140);
    expect(len(25) - len(26)).toBeGreaterThanOrEqual(110);
    expect(len(26) - len(27)).toBeGreaterThanOrEqual(4);
    expect(len(28) - len(27)).toBeGreaterThanOrEqual(150);
    expect(len(29) - len(28)).toBeGreaterThanOrEqual(170);
    expect(yard[8]!.focus).toBe('авлд');
    expect(CUP_BOOST).toBe(1.225);
    const lessonsChars = yard.reduce((s, l) => s + l.warmup + 2 * l.attacks.reduce((a, b) => a + b, 0), 0);
    const cupChars = ROUNDS.reduce((s, anchor) => {
      const cl = cupLesson(anchor, yard, emptyForm())!;
      return s + cl.warmup + 2 * cl.attacks.reduce((a, b) => a + b, 0);
    }, 0);
    expect(lessonsChars).toBeGreaterThanOrEqual(15100);
    expect(lessonsChars + cupChars).toBeGreaterThanOrEqual(20500);
    const warmupTotal = yard.reduce((s, l) => s + l.warmup, 0);
    const warmupShare = (100 * warmupTotal) / lessonsChars;
    expect(warmupShare).toBeGreaterThanOrEqual(9);
    expect(warmupShare).toBeLessThanOrEqual(11);
  });

  it('073 Т1: строгий автотест recipes.json — стоп-подстроки, хвосты-затычки, клавиши, длина ≤ 29, 2–3 дублёра и доля «ы» ≥ 5,8 %', () => {
    // Ловит: недетские слова/перевёртыши, висящие затычки, чужие клавиши, длинные строки и просадку пальца «ы».
    const STOP_TOKENS = new Set(['пэр', 'эол', 'джо', 'додж', 'дылда', 'фал', 'фава', 'пава', 'павы', 'подвода', 'жор', 'лорд', 'ражоп']);
    const STOP_TAILS = [' вы', ' по', ' до', ' да', ' ор', ' про', ' ф', ' ж', ' во'];
    const LETTER_LESSONS = new Set([1, 2, 3, 6, 10]);
    const PHRASE_LESSONS = new Set([27, 28, 29, 31, 32]);
    const TWO_WARMUP = new Set([1, 3, 6, 10, 15, 19, 27]);
    const recipes = yardPack.recipes!;
    expect(recipes).toBeDefined();
    let lettersAll = 0;
    let yCount = 0;
    const bad: string[] = [];

    for (const l of yard) {
      const r = recipes[l.id];
      if (!r) { bad.push(`${l.id}: нет рецепта`); continue; }
      expect(r.warmup.length, `${l.id} ударов разминки`).toBe(TWO_WARMUP.has(l.n) ? 2 : 1);
      const allowed = new Set([...l.keys]);
      const allSlots = [
        ...r.warmup.flatMap((b, bi) => b.map((sl, si) => ({ where: `warmup[${bi}][${si}]`, sl, canon: true }))),
        ...r.half1.flatMap((b, bi) => b.map((sl, si) => ({ where: `half1[${bi}][${si}]`, sl, canon: true }))),
        ...r.half2.flatMap((b, bi) => b.map((sl, si) => ({ where: `half2[${bi}][${si}]`, sl, canon: true }))),
        ...r.extra.map((sl, si) => ({ where: `extra[${si}]`, sl, canon: false })),
      ];
      for (const { where, sl, canon } of allSlots) {
        const variants = Array.isArray(sl) ? sl : [sl];
        if (variants.length < 2 || variants.length > 3) bad.push(`${l.id} ${where}: вариантов ${variants.length}`);
        if (canon) {
          for (const ch of variants[0] ?? '') {
            if (ch !== ' ') {
              lettersAll++;
              if (ch === 'ы') yCount++;
            }
          }
        }
        for (const s of variants) {
          if (s.length === 0 || s.length > l.rowWidth) bad.push(`${l.id} ${where}: длина ${s.length}`);
          if ([...s].some((ch) => ch !== ' ' && !allowed.has(ch))) bad.push(`${l.id} ${where}: чужая клавиша в «${s}»`);
          if (s.toLowerCase().includes('жоп')) bad.push(`${l.id} ${where}: стоп-подстрока в «${s}»`);
          const toks = s.split(/\s+/).filter(Boolean);
          for (const tok of toks) if (STOP_TOKENS.has(tok)) bad.push(`${l.id} ${where}: стоп-слово «${tok}»`);
          if (!LETTER_LESSONS.has(l.n)) {
            const tails = PHRASE_LESSONS.has(l.n) ? [...STOP_TAILS, ' два'] : STOP_TAILS;
            for (const tail of tails) if (s.endsWith(tail)) bad.push(`${l.id} ${where}: хвост «${tail.trim()}» в «${s}»`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
    expect((100 * yCount) / lettersAll).toBeGreaterThanOrEqual(5.8);
  });
});

describe('К3 (076-Р3): параметр {n} новых букв следующей лиги из leagues.json', () => {
  it('К3: leagues.json задаёт newKeys: 12 для Района, схема leagues.ts отвергает отрицательное и дробное newKeys', () => {
    // Ловит: захардкоженное «12» вместо поля каркаса курса и пропуск битого newKeys в схеме.
    const frames = ruLeagues as LeagueFrame[];
    expect(nextLeagueNewKeys(frames, 'yard')).toBe(12);
    expect(nextLeagueNewKeys([{ id: 'yard', lessons: 32, layer: 'home', cup: 'cup-yard', status: 'ready', pack: 'ru.yard', newKeys: 10 }, { id: 'district', lessons: 36, layer: 'top', cup: 'cup-district', status: 'building', pack: null, newKeys: 10 }])).toBe(10);
    expect(checkFrame({ ...frames[1]!, newKeys: -1 })).not.toEqual([]);
    expect(checkFrame({ ...frames[1]!, newKeys: 2.5 })).not.toEqual([]);
    expect(checkFrame({ ...frames[1]!, newKeys: 0 })).toEqual([]);
  });

  it('К3: склонение {n} новых букв (1/2/10/12) и подстановка во всех 7 потребителях (Дом, Карта, Путь, газета)', () => {
    // Ловит: захардкоженное «12» в i18n/{home,map,story}.ts, texts.ts, HomeHouses, MapBoard, PathLevels и paperView.
    expect(regionAnnounceText(1)).toBe('1 новая буква и новые игры');
    expect(regionAnnounceText(2)).toBe('2 новые буквы и новые игры');
    expect(regionAnnounceText(10)).toBe('10 новых букв и новые игры');
    expect(regionAnnounceText(12)).toBe('12 новых букв и новые игры');
    expect(newLettersVars(21)).toEqual({ n: 21, letters: 'новая буква' });
    expect(ru.home.regionWhere).toContain('{n}');
    expect(ru.home.regionAnnounce).toContain('{n}');
    expect(ru.story.paper.notes.region.h).toContain('{n}');
    expect(ru.story.paper.notes.region.b).toContain('{n}');

    const regionMain = mainText({ main: { kind: 'region', cup: 'ours' } } as HomeView, () => '');
    expect(regionMain.where).toBe('Район: 12 новых букв и новые игры');

    const paper = paperView(
      { n: 8, day: 10, played: 32, goals: 50, fans: 1000, score: null, firstRival: null, firstHome: true, flag: null, flagRival: null, place: null, bestSpeed: 100, lamp: 25, tasks: 10, medalTours: 10, expertAt: 15, title: false, next: { kind: 'region' }, nextLesson: null, silver: false, finalRival: null, finalScore: null },
      { club: 'Прогресс', city: 'Тверь', player: 'Саша', coach: 'Максим', lessonName: () => '' },
    );
    expect(paper.notes[1]).toEqual(['Район: 12 новых букв', 'Впереди новая лига — Район: там 12 новых букв.']);

    for (const rel of ['../../src/components/home/HomeHouses.vue', '../../src/screens/map/MapBoard.vue', '../../src/screens/path/PathLevels.vue']) {
      expect(readFileSync(new URL(rel, import.meta.url), 'utf8'), rel).toContain('regionAnnounceText()');
    }
  });
});
