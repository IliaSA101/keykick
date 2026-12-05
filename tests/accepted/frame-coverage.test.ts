import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import accepted from '../../docs/mockups/accepted.json';
import coverage from '../e2e/frame-coverage.json';
import { checkComposition, type CompositionContract } from '../e2e/lib/frameCoverage';

const frames = coverage.frames.map((frame) => ({ ...frame, existing: frame.existing as string[] }));
const source = readFileSync(resolve(import.meta.dirname, '../../docs/analysis/2026-11-20-frames-sweep.md'), 'utf8');
const sourceCodes = [...source.matchAll(/^\| (Э\S+) \|/gmu)].map((match) => match[1]);

describe('К4.2: машинный манифест исторических кадров', () => {
  it('К4.2 ровно 156 кодов съёмки 20.11, без потерь, дублей и скрытых пропусков', () => {
    // Ловит: ручной список потерял код, добавил лишний или молча исключил уже проверенный кадр из runner.
    expect(frames).toHaveLength(156);
    expect(new Set(frames.map((frame) => frame.code)).size).toBe(156);
    expect(frames.map((frame) => frame.code)).toEqual(sourceCodes);
    expect(new Set(frames.map((frame) => frame.runner))).toEqual(new Set(['smoke', 'external-scoped', 'external-qa']));
    for (const frame of frames) {
      const external = frame.existing.length > 0;
      expect(frame.runner === 'smoke', `${frame.code}: пропуск должен быть явным`).toBe(!external);
      if (frame.existing.includes('scoped10')) expect(frame.runner, frame.code).toBe('external-scoped');
      else if (frame.existing.includes('qa6')) expect(frame.runner, frame.code).toBe('external-qa');
    }
    expect(frames.filter((frame) => frame.runner === 'smoke')).toHaveLength(150);
  });

  it('К4.2 sheet/id/width каждого кода совпадают с актуальным реестром, тип и область заданы', () => {
    // Ловит: исторический код привязан к переименованной фикстуре, другой ширине или общий smoke принят за полный состав.
    const types = new Set(['scoped', 'qa', 'contract', 'late-spec', 'whole-image']);
    for (const frame of frames) {
      const row = accepted.rows.find((candidate) => Object.values(candidate.frames).includes(frame.code));
      expect(row, frame.code).toBeDefined();
      expect(frame.id, frame.code).toBe(row!.id);
      expect(frame.sheet, frame.code).toBe(row!.sheet);
      expect(frame.width, frame.code).toBe(Number(Object.entries(row!.frames).find(([, code]) => code === frame.code)![0]));
      expect(types.has(frame.type), frame.code).toBe(true);
      expect(frame.area, frame.code).toContain(`[data-frame="${frame.id}"]`);
    }
    expect(new Set(frames.map((frame) => frame.type))).toEqual(types);
  });

  it('К4.2 пересечения scoped10 и QA6 не вычтены друг из друга, Э5.43 передан 068-Т13/Р110', () => {
    // Ловит: Э5.43 посчитан только один раз, а позднее решение подменено старым заголовком или новой реализацией в этой оснастке.
    const scoped = frames.filter((frame) => frame.existing.includes('scoped10')).map((frame) => frame.code);
    const qa = frames.filter((frame) => frame.existing.includes('qa6')).map((frame) => frame.code);
    expect(new Set(scoped)).toEqual(new Set(['Э1.06', 'Э5.28', 'Э5.43', 'Э4.36', 'Э2К.34']));
    expect(new Set(qa)).toEqual(new Set(['Э5.43', 'Э2К.11']));
    const replay = frames.find((frame) => frame.code === 'Э5.43');
    expect(replay).toMatchObject({
      type: 'late-spec',
      runner: 'external-scoped',
      existing: ['scoped10', 'qa6'],
      assignedTo: '068-Т13',
      decision: '068-Р110',
    });
    expect(new Set(frames.filter((frame) => frame.type === 'whole-image').map((frame) => frame.code))).toEqual(new Set(['Э6.08', 'Э6.09', 'Э6.68']));
  });

  it('К4.2 сводные счётчики манифеста пересчитываются из строк', () => {
    // Ловит: сводка обещает другой объём покрытия, чем фактически содержит машинный список.
    const countBy = <T extends string>(key: (frame: (typeof frames)[number]) => T): Record<T, number> => Object.fromEntries(
      [...new Set(frames.map(key))].sort().map((value) => [value, frames.filter((frame) => key(frame) === value).length]),
    ) as Record<T, number>;
    expect(coverage.counts.frames).toBe(frames.length);
    expect(coverage.counts.byType).toEqual(countBy((frame) => frame.type));
    expect(coverage.counts.byRunner).toEqual(countBy((frame) => frame.runner));
  });

  it('К4.2 Э1.12–Э1.14, Э1.28–Э1.29 остаются scoped с составом окон и перерыва', () => {
    // Ловит: возврат в contract, потерю области или полей и подмену состава фонового матча вместо обязательного окна.
    const expected: Record<string, { area: string; text: string; action: string; actions: number; images: number; assets?: string[] }> = {
      'Э1.12': { area: '[data-frame="match.pause"] .kb-modal', text: 'Матч не засчитается.', action: 'Продолжить Enter', actions: 3, images: 0 },
      'Э1.13': { area: '[data-frame="match.quit"] .kb-modal', text: 'Открыть «Карту»?', action: 'Выйти на карту', actions: 2, images: 0 },
      'Э1.14': { area: '[data-frame="match.help"] .kb-modal', text: 'Шаг 2 из 5 · матч на паузе', action: 'Дальше →', actions: 2, images: 0 },
      'Э1.28': { area: '[data-frame="match.pause-2"] .kb-modal', text: 'Матч стоит. Время не идёт.', action: 'Как держать руки?', actions: 3, images: 0 },
      'Э1.29': { area: '[data-frame="match.break-2"] .brk', text: 'Пока команда отдыхает — сыграй. Каждая доделанная игра платит монеты.', action: 'Второй тайм Enter', actions: 3, images: 2, assets: ['icon-tab-defenders.webp', 'icon-pass-mouse.webp'] },
    };
    for (const [code, wanted] of Object.entries(expected)) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({ type: 'scoped', runner: 'smoke', area: wanted.area });
      expect(frame?.requiredTexts, code).toContain(wanted.text);
      expect(frame?.requiredActions, code).toContain(wanted.action);
      expect(frame?.requiredActions, code).toHaveLength(wanted.actions);
      expect(frame?.requiredImages, code).toHaveLength(wanted.images);
      for (const asset of wanted.assets ?? []) expect(frame?.requiredImages, `${code}: ${asset}`).toContain(asset);
    }
    expect(frames.find((frame) => frame.code === 'Э1.29')?.forbidden).toContain('Передохни. Когда будешь готов — второй тайм.');
  });

  it('К4.2 Э1.07–Э1.10 остаются scoped в smoke со всеми полями состава', () => {
    // Ловит: возврат scoped → contract, потерю области main.match или подмену состава пустыми массивами.
    const actions = ['Как держать руки?', 'Пауза Esc', 'Звук включён — настройки'];
    const hands = ['hands-l.webp', 'hands-r.webp'];
    const expected: Record<string, object> = {
      'Э1.07': {
        type: 'scoped', runner: 'smoke', area: '[data-frame="match.saved"] main.match',
        requiredTexts: ['Вратарь отбил!', '1-й тайм', 'Атака 3 из 4', '1 : 0', 'Строка 1 из 4', 'Пока без ошибок — гол твой', 'Бей пальцем: правый средний', 'Л А О В А Л О Л А В Л О В А О Л Л А О В'],
        requiredImages: [...hands, 'saved-glove.webp', ...Array.from({ length: 5 }, () => 'ball.webp')], requiredActions: actions,
      },
      'Э1.08': {
        type: 'scoped', runner: 'smoke', area: '[data-frame="match.conceded"] main.match',
        requiredTexts: ['Пропустили…', '2-й тайм', 'Атака 3 из 4', '2 : 2', 'Строка 1 из 4', 'Пока без ошибок — гол твой', 'Бей пальцем: правый средний', 'Л А О В А Л О Л А В Л О В А О Л Л А О В'],
        requiredImages: [...hands, ...Array.from({ length: 5 }, () => 'ball.webp')], requiredActions: actions,
      },
      'Э1.09': {
        type: 'scoped', runner: 'smoke', area: '[data-frame="match.decisive"] main.match',
        requiredTexts: ['2-й тайм', 'Атака 4 из 4', '2 : 2', 'Строка 2 из 4', 'Пока без ошибок — гол твой', 'Бей пальцем: правый указательный', 'А В О Л Л О В А О В А Л Л А О В А В О Л'],
        requiredImages: [...hands, ...Array.from({ length: 6 }, () => 'ball.webp')], requiredActions: actions,
      },
      'Э1.10': {
        type: 'scoped', runner: 'smoke', area: '[data-frame="match.extra"] main.match',
        requiredTexts: ['Доп. время', 'Одна атака', '2 : 2', 'Строка 2 из 4', 'Пока без ошибок — гол твой', 'Бей пальцем: правый указательный', 'А В О Л Л О В А О В А Л Л А О В А В О Л'],
        requiredImages: [...hands, ...Array.from({ length: 6 }, () => 'ball.webp')], requiredActions: actions,
      },
    };
    for (const [code, contract] of Object.entries(expected)) expect(frames.find((frame) => frame.code === code), code).toMatchObject(contract);
  });
});

describe('К4.2: независимый страж состава паков коллекции', () => {
  it('К4.2 Э2К.06–Э2К.10 остаются scoped с игровыми packAt и поздними действиями', () => {
    // Ловит: откат пяти кадров в contract, потерю области/полей, числа макета вместо packAt и возврат «В альбом».
    const expected: Record<string, { id: string; width: number; textCount: number; title: string; detail: string; total: string; image: string; actions: string[]; parts?: boolean }> = {
      'Э2К.06': { id: 'pack.new', width: 1920, textCount: 7, title: 'Новая форма в альбоме!', detail: 'Футболка · «Сороки»', total: 'Альбом: 13 из 39 частей · собрано форм: 4 из 13', image: 'pack-open.webp', actions: ['Дальше Enter'], parts: true },
      'Э2К.07': { id: 'pack.part', width: 1920, textCount: 8, title: 'Новая часть', detail: 'Шорты · «Изумруд»', total: 'Альбом: 5 из 39 частей · собрано форм: 1 из 13', image: 'pack-open.webp', actions: ['Дальше Enter'], parts: true },
      'Э2К.08': { id: 'pack.full', width: 1920, textCount: 3, title: 'Форма собрана!', detail: '«Изумруд» — 3 из 3', total: 'Имя и номер переедут на новую форму. Надеть можно и потом — в Раздевалке.', image: 'pack-open.webp', actions: ['Надеть Enter', 'Позже Esc'] },
      'Э2К.09': { id: 'pack.full', width: 1024, textCount: 3, title: 'Форма собрана!', detail: '«Изумруд» — 3 из 3', total: 'Имя и номер переедут на новую форму. Надеть можно и потом — в Раздевалке.', image: 'pack-open.webp', actions: ['Надеть Enter', 'Позже Esc'] },
      'Э2К.10': { id: 'pack.foil', width: 1920, textCount: 7, title: 'Пошли формы плей-офф — с фольгой!', detail: 'Футболка · «Пираты»', total: 'Альбом: 22 из 39 частей · собрано форм: 7 из 13', image: 'pack-foil.webp', actions: ['Дальше Enter'], parts: true },
    };
    for (const [code, wanted] of Object.entries(expected)) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({
        id: wanted.id, width: wanted.width, type: 'scoped', runner: 'smoke', area: `[data-frame="${wanted.id}"] main.pack .pwrap`,
        requiredImages: [wanted.image], requiredActions: wanted.actions, forbidden: ['В альбом'],
      });
      expect(frame?.requiredTexts, code).toHaveLength(wanted.textCount);
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining([wanted.title, wanted.detail, wanted.total]));
      if (wanted.parts) expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining(['футболка', 'шорты', 'гетры']));
    }
  });
});

describe('К4.2: независимый страж состава школьного пути', () => {
  it('К4.2 Э3.16, Э3.19–Э3.22 остаются scoped с поздними решениями 025-Р39 и 067-Р181', () => {
    // Ловит: откат пяти кадров в contract, смешивание модалки с фоном, старый промах, потерю наград и неверные действия итога.
    const expected: Record<string, {
      id: string;
      width: number;
      area: string;
      texts: string[];
      actions: string[];
      images: string[];
      forbidden?: string[];
    }> = {
      'Э3.16': {
        id: 'school-path.tour-wait', width: 1920, area: '[data-frame="school-path.tour-wait"] .kb-modal',
        texts: ['Тур «Школы» ждёт', 'тур 10 · поля в выражении', '3–5 задач, без таймера'],
        actions: ['Начать Enter', 'Позже'], images: [],
      },
      'Э3.19': {
        id: 'school-path.etalon', width: 1920, area: '[data-frame="school-path.etalon"] .sheet.mid',
        texts: ['ЗАДАНИЕ 3', 'ТВОЙ ОТВЕТ', 'ЭТАЛОННЫЙ ОТВЕТ', '✗ Не с первой попытки: верно одно поле из трёх'],
        actions: ['Дальше Enter'], images: ['medal-b.webp', 'medal-s.webp', 'medal-g.webp'],
        forbidden: ['✗ Не с первой попытки — вот как верно'],
      },
      'Э3.20': {
        id: 'school-path.result', width: 1920, area: '[data-frame="school-path.result"] .kb-modal',
        texts: ['Серебро — 4 из 5 с первой попытки', '+4 к «Знатоку»', 'эмблема 5/10', 'Реванш: решить ещё раз · медаль та же'],
        actions: ['Реванш', 'Дальше Enter', 'Пересдать тур весь тур заново · медаль может вырасти'],
        images: ['medal-s.webp', 'crest.webp', 'crest.webp'], forbidden: ['монет'],
      },
      'Э3.21': {
        id: 'school-path.result', width: 1024, area: '[data-frame="school-path.result"] .kb-modal',
        texts: ['Серебро — 4 из 5 с первой попытки', '+4 к «Знатоку»', 'эмблема 5/10', 'Реванш: решить ещё раз · медаль та же'],
        actions: ['Реванш', 'Дальше Enter', 'Пересдать тур весь тур заново · медаль может вырасти'],
        images: ['medal-s.webp', 'crest.webp', 'crest.webp'], forbidden: ['монет'],
      },
      'Э3.22': {
        id: 'school-path.result-gold', width: 1920, area: '[data-frame="school-path.result-gold"] .kb-modal',
        texts: ['Золото — 5 из 5 с первой попытки', '+5 к «Знатоку»', 'эмблема 2/10'],
        actions: ['Дальше Enter', 'Пересдать тур весь тур заново · золото уже есть'],
        images: ['medal-g.webp', 'crest.webp', 'crest.webp'], forbidden: ['Реванш', 'монет'],
      },
    };
    expect(Object.keys(expected)).toHaveLength(5);
    for (const [code, wanted] of Object.entries(expected)) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({
        id: wanted.id, width: wanted.width, type: 'scoped', runner: 'smoke', area: wanted.area,
        requiredActions: wanted.actions, requiredImages: wanted.images,
      });
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining(wanted.texts));
      for (const forbidden of wanted.forbidden ?? []) expect(frame?.forbidden, `${code}: ${forbidden}`).toContain(forbidden);
    }
  });
});

describe('К4.2: состав scoped-контракта data-driven runner', () => {
  const base: CompositionContract = {
    code: 'Э1.06',
    type: 'scoped',
    area: '[data-frame="match.goal"] main.match',
    requiredTexts: ['ГОЛ!'],
    requiredImages: ['hands.webp'],
    requiredActions: ['ПаузаEsc'],
    forbidden: ['Ой, что-то сломалось'],
  };
  const actual = {
    text: 'ГОЛ! 3 : 1 ПаузаEsc',
    images: ['hands.webp', 'keeper.webp'],
    actions: ['ПаузаEsc'],
  };

  it('К4.2 Ловит: синтетический пропуск обязательного текста', () => {
    expect(checkComposition(base, { ...actual, text: '3 : 1 ПаузаEsc' })).toEqual([
      'Э1.06 · scoped · нет текст «ГОЛ!»',
    ]);
  });

  it('К4.2 Ловит: дубль кнопки — действия сравниваются мультимножеством', () => {
    expect(checkComposition(base, { ...actual, actions: ['ПаузаEsc', 'ПаузаEsc'] })).toEqual([
      'Э1.06 · scoped · лишнее действие «ПаузаEsc» ×1',
    ]);
  });

  it('К4.2 обязательные basename, действия и forbidden проходят без запрета прочих изображений', () => {
    // Ловит: точный состав ошибочно требует отсутствия необязательной картинки или не замечает запрещённый текст.
    expect(checkComposition(base, actual)).toEqual([]);
    expect(checkComposition(base, { ...actual, text: `${actual.text} Ой, что-то сломалось` })).toEqual([
      'Э1.06 · scoped · лишнее запрещённый текст «Ой, что-то сломалось»',
    ]);
    expect(checkComposition(base, { ...actual, images: ['keeper.webp'] })).toEqual([
      'Э1.06 · scoped · нет изображение «hands.webp» ×1',
    ]);
  });
});


describe('К4.2: независимый страж состава исправленных кадров Т50/Т52', () => {
  it('К4.2 Э8.25–Э8.27 сохраняют связи, промах и итог повтора на Базе', () => {
    // Ловит: откат в contract, неверную третью связь, четвёртую соединённую строку, награду монетами или выход в перерыв.
    const expected: Record<string, {
      id: string;
      width: number;
      texts: string[];
      images: string[];
      actions: string[];
      actionCount: number;
      forbidden: string[];
    }> = {
      'Э8.25': {
        id: 'learn-pairs.play', width: 1920,
        texts: ['Неверная линия: правый указательный — на О, не на Ж', '1 из 2', '0:18'],
        images: ['icon-pairs.webp', 'arena-pairs-board.webp', 'young-face.webp', 'hands-l.webp', 'hands-r.webp'],
        actions: [
          'Строка слева: левый мизинец, соединена',
          'Строка слева: левый указательный, соединена',
          'Строка слева: правый указательный, соединена',
          'Строка слева: правый мизинец',
          'Строка справа 2: Ж', 'Строка справа 3: О', 'Enter — дальше',
        ],
        actionCount: 9, forbidden: ['Ответить'],
      },
      'Э8.26': {
        id: 'learn-pairs.play', width: 1024,
        texts: ['Неверная линия: правый указательный — на О, не на Ж', '1 из 2', '0:18'],
        images: ['icon-pairs.webp', 'arena-pairs-board.webp', 'young-face.webp', 'hands-l.webp', 'hands-r.webp'],
        actions: ['Строка слева: правый указательный, соединена', 'Строка слева: правый мизинец', 'Enter — дальше'],
        actionCount: 9, forbidden: ['Ответить'],
      },
      'Э8.27': {
        id: 'learn-pairs.end', width: 1920,
        texts: [
          'Золото уже взято: на Базе можно играть сколько хочешь — только на рекорд.',
          'Без промахов за 0:44 — быстрее прошлого рекорда (0:48).',
          '0 монет · только рекорд времени',
        ],
        images: ['icon-pairs.webp', 'referee-thumbs-up.webp'],
        actions: ['Ещё раз Enter', 'На Базу Esc'], actionCount: 2,
        forbidden: ['Второй тайм', 'Ещё игра', '+0 монет'],
      },
    };
    for (const [code, wanted] of Object.entries(expected)) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({
        id: wanted.id, width: wanted.width, type: 'scoped', runner: 'smoke',
        area: `[data-frame="${wanted.id}"] [role="dialog"]`,
      });
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining(wanted.texts));
      expect(frame?.requiredImages, code).toEqual(wanted.images);
      expect(frame?.requiredActions, code).toHaveLength(wanted.actionCount);
      expect(frame?.requiredActions, code).toEqual(expect.arrayContaining(wanted.actions));
      expect(frame?.forbidden, code).toEqual(expect.arrayContaining(wanted.forbidden));
    }
  });

  it('К4.2 пять пенальти сохраняют одиночный выбор Б и настоящие связи длинной задачи', () => {
    // Ловит: возврат множественного выбора, потерю «Б ✓», текстовый ответ вместо соединялки и подмену трёх принятых связей.
    const common = ['Пауза Esc', 'Звук включён — настройки'];
    for (const [code, id, width] of [['Э1.18', 'match.penalty', 1920], ['Э1.31', 'match.penalty-2', 1024]] as const) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({ id, width, type: 'scoped', runner: 'smoke', area: `[data-frame="${id}"] main.match` });
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining([
        '3 : 1', 'Выбери один вариант.', 'На каком рисунке закрашена ровно половина клеток?',
        'Вариант — клик или Tab и Пробел · Enter — ответить · Esc — пауза',
      ]));
      expect(frame?.requiredImages, code).toEqual([]);
      expect(frame?.requiredActions, code).toHaveLength(8);
      expect(frame?.requiredActions, code).toEqual(expect.arrayContaining([...common, 'А', 'Б', 'В', 'Г', 'Ответить', 'Не бить — без штрафа']));
    }
    const goal = frames.find((frame) => frame.code === 'Э1.19');
    expect(goal).toMatchObject({ type: 'scoped', runner: 'smoke', area: '[data-frame="match.penalty-goal"] main.match' });
    expect(goal?.requiredTexts).toEqual(expect.arrayContaining(['4 : 1', 'Гол!', 'Верно — гол! Счёт матча 4 : 1', '+1 к «Знатоку лиги»']));
    expect(goal?.requiredActions).toHaveLength(7);
    expect(goal?.requiredActions).toEqual(expect.arrayContaining([...common, 'Б ✓', 'Пробел — играем дальше']));
    expect(goal?.forbidden).toEqual(expect.arrayContaining(['+1 к Знатоку', 'Атака 2 из 4']));

    for (const [code, id] of [['Э1.20', 'match.penalty-long'], ['Э1.21', 'match.penalty-long-end']] as const) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({ type: 'scoped', runner: 'smoke', area: `[data-frame="${id}"] main.match` });
      expect(frame?.requiredTexts, code).toContain('Какое место заняла каждая команда?');
      expect(frame?.requiredImages, code).toEqual([]);
      expect(frame?.requiredActions, code).toHaveLength(16);
      expect(frame?.requiredActions, code).toEqual(expect.arrayContaining([
        ...common, 'Ответить', 'Не бить — без штрафа', 'Строка справа 2: Сокол',
        'Строка справа 3: Прогресс', 'Строка справа 5: Двор на Лесной',
      ]));
      expect(frame?.forbidden, code).toContain('Впиши ответ одним словом.');
    }
    const empty = frames.find((frame) => frame.code === 'Э1.20');
    expect(empty?.requiredTexts).toContain('↓ Листай вниз — колесо мыши или ↓');
    expect(empty?.requiredActions).toContain('Строка слева: 1 место');
    expect(empty?.requiredActions).not.toContain('Строка слева: 1 место, соединена');
    const linked = frames.find((frame) => frame.code === 'Э1.21');
    for (const action of ['Строка слева: 1 место, соединена', 'Строка слева: 2 место, соединена', 'Строка слева: 6 место, соединена']) {
      expect(linked?.requiredActions).toContain(action);
    }
    expect(linked?.forbidden).toContain('↓ Листай вниз — колесо мыши или ↓');
  });

  it('К4.2 счётчики после пакетов Т58/Т62/Т63/Т64/Т67: contract 64, scoped 87, frames 156, smoke 150', () => {
    // Ловит: частичный перенос назначенных кадров и сводку, забытую после изменения типов.
    expect(coverage.counts.frames).toBe(156);
    expect(coverage.counts.byType.contract).toBe(64);
    expect(coverage.counts.byType.scoped).toBe(87);
    expect(coverage.counts.byRunner.smoke).toBe(150);
  });
});

describe('К4.2: независимые стражи scoped-пакета Т58', () => {
  it('К4.2 Э3.12 и Э3.14 сохраняют состав журнала Школы и игровое расписание повтора', () => {
    // Ловит: откат журнала в contract, потерю медалей и возврат макетного повтора вместо 067-Р84.
    const expected = {
      'Э3.12': {
        id: 'school-hub.hub-end', width: 1920, images: 33, actions: ['358', 'Дом · Esc', 'Ещё тур · вперемешку Enter'],
        texts: ['84/96', 'Эмблема собрана', 'Знаток Двора — звание получено', '30 вперемешку серебро ✓ разобрано'],
      },
      'Э3.14': {
        id: 'school-hub.hub-s22', width: 1024, images: 14, actions: ['232', 'Дом · Esc', 'разобрать', 'разобрать', 'Тур 14 выпадающий список · Enter', 'Повтор П'],
        texts: ['32/96', 'эмблема 6/10', 'Знаток: 92 верных', 'Повтор: вспомни пройденное'],
      },
    };
    for (const [code, wanted] of Object.entries(expected)) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({
        id: wanted.id, width: wanted.width, type: 'scoped', runner: 'smoke',
        area: `[data-frame="${wanted.id}"] main.school`, requiredActions: wanted.actions,
      });
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining(wanted.texts));
      expect(frame?.requiredImages, code).toHaveLength(wanted.images);
    }
    expect(frames.find((frame) => frame.code === 'Э3.12')?.forbidden).toContain('Повтор: вспомни пройденное');
    expect(frames.find((frame) => frame.code === 'Э3.14')?.forbidden).toContain('щелчок — пересдать');
  });

  it('К4.2 пять кадров Кубка сохраняют фазы, награды и строгую строку 1 из 1 в доп. времени', () => {
    // Ловит: подмену фазы матча, потерю пака за ничью 068-Р22 и размывание единственной строки Э5.29.
    const matches = {
      'Э5.25': ['Кубок двора · 1/8 финала · ответный матч', 'Атака 2 из 4', 'Строка 2 из 4'],
      'Э5.29': ['Доп. время: одна атака', 'Доп. время', 'Строка 1 из 1'],
      'Э5.36': ['Кубок двора · Финал', 'Атака 3 из 4', 'Строка 2 из 4'],
    };
    for (const [code, texts] of Object.entries(matches)) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({ type: 'scoped', runner: 'smoke', width: 1920 });
      expect(frame?.requiredImages, code).toEqual(expect.arrayContaining(['hands-l.webp', 'hands-r.webp', 'keeper-ready.webp', 'keeper-ready-kit.webp']));
      expect(frame?.area, code).toBe(`[data-frame="${frame?.id}"] main.match`);
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining(texts));
      expect(frame?.requiredImages, code).toHaveLength(14);
      expect(frame?.requiredActions, code).toEqual(['Как держать руки?', 'Пауза Esc', 'Звук включён — настройки']);
    }
    const extra = frames.find((frame) => frame.code === 'Э5.29');
    expect(extra?.requiredTexts?.filter((text) => text.startsWith('Строка '))).toEqual(['Строка 1 из 1']);

    const results = {
      'Э5.26': { id: 'cup-match.group-win', images: 14, texts: ['Победа 2:1 · +3 очка', '660 верных → 33 монеты', 'дальше: 2-й матч группы — после урока 14'] },
      'Э5.27': { id: 'cup-match.group-draw', images: 13, texts: ['Ничья 1:1 · +1 очко', '840 верных → 42 монеты', '+ пак — первая победа в раунде', 'Группа пройдена: 2-е место!'] },
    };
    for (const [code, wanted] of Object.entries(results)) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({
        id: wanted.id, width: 1920, type: 'scoped', runner: 'smoke', area: `[data-frame="${wanted.id}"] main.result`,
        requiredActions: ['Дальше Enter', 'В Дом', 'Звук включён — настройки'],
      });
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining(wanted.texts));
      expect(frame?.requiredImages, code).toHaveLength(wanted.images);
    }
  });

  it('К4.2 старты и обе ширины тактики сохраняют полные правила и поздние пояснения', () => {
    // Ловит: сокращение первого старта вопреки 067-Р284, потерю спрайтов и старого текста тактики вместо Р285/Р289.
    const starts = {
      'Э4.34': { id: 'game-free.start', main: 'free', images: 10, texts: ['Пять ударов — пять слов.', 'Рекорда ещё нет', 'Набери слово — мяч перелетит стенку'] },
      'Э4.37': { id: 'game-keeper.start', main: 'keeper', images: 4, texts: ['Мяч летит в сектор — нажми его клавишу. 20 ударов, штрафа нет.', 'Клавиша ещё не выучена — сектор закрыт', 'Монет за игру нет: награда — рекорд.'] },
    };
    for (const [code, wanted] of Object.entries(starts)) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({
        id: wanted.id, width: 1920, type: 'scoped', runner: 'smoke', area: `[data-frame="${wanted.id}"] main.${wanted.main}`,
        requiredActions: ['На Базу · Esc', 'Играть Enter'],
      });
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining(wanted.texts));
      expect(frame?.requiredImages, code).toHaveLength(wanted.images);
    }
    expect(frames.find((frame) => frame.code === 'Э4.34')?.forbidden).toEqual(expect.arrayContaining(['Набери 5 слов и забей как можно больше голов.', '10 секунд']));

    for (const [code, width] of [['Э4.50', 1920], ['Э4.51', 1024]] as const) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({
        id: 'game-mini-tactic.e4-g-mini-tactic', width, type: 'scoped', runner: 'smoke',
        area: '[data-frame="game-mini-tactic.e4-g-mini-tactic"] main.mini',
      });
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining([
        'В игре: пас крайнему готовит удар нападающего точнее.',
        'В игре: после отбора можно сразу бить.',
        'Фланг: пас крайнему — затем удар нападающего точнее.',
      ]));
      expect(frame?.requiredImages, code).toHaveLength(17);
      expect(frame?.requiredActions, code).toHaveLength(6);
      expect(frame?.requiredActions, code).toContain('На матч Enter');
    }
  });

  it('К4.2 пять игровых кадров Базы сохраняют состояние серии и продуктовые basename', () => {
    // Ловит: смешивание play со start/end, старые имена спрайтов макета и четыре клавиши Чеканки вместо 067-Р207.
    const expected = {
      'Э4.35': { id: 'game-free.play', main: 'free', width: 1920, images: 11, texts: ['Удар 3 из 5', 'Голов 1', 'ВАЛ', 'ВОДЫ', 'ДВА'], asset: 'rival-wall-cover.webp' },
      'Э4.28': { id: 'game-keepy.play', main: 'keepy', width: 1920, images: 1, texts: ['Ударов подряд 9', 'можно ещё 2', 'А О В Л Ы Д'], asset: 'sasha-knee.webp' },
      'Э4.45': { id: 'game-keepy.play', main: 'keepy', width: 1024, images: 1, texts: ['Ударов подряд 9', 'можно ещё 2', 'А О В Л Ы Д'], asset: 'sasha-knee.webp' },
      'Э4.38': { id: 'game-keeper.play', main: 'keeper', width: 1920, images: 5, texts: ['Удар 8 из 20', 'Сейвов: 3', 'Мяч летит в сектор Д — жми!'], asset: 'keeper-dive.webp' },
      'Э4.39': { id: 'game-keeper.play', main: 'keeper', width: 1024, images: 5, texts: ['Удар 8 из 20', 'Сейвов: 3', 'Мяч летит в сектор Д — жми!'], asset: 'keeper-dive.webp' },
    };
    for (const [code, wanted] of Object.entries(expected)) {
      const frame = frames.find((candidate) => candidate.code === code);
      expect(frame, code).toMatchObject({
        id: wanted.id, width: wanted.width, type: 'scoped', runner: 'smoke',
        area: `[data-frame="${wanted.id}"] main.${wanted.main}`, requiredActions: ['На Базу · Esc'],
      });
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining(wanted.texts));
      expect(frame?.requiredImages, code).toHaveLength(wanted.images);
      expect(frame?.requiredImages, code).toContain(wanted.asset);
    }
  });

  it('К4.2 пакет содержит ровно 16 назначенных кадров; Э4.27 переведён после исправления Т59', () => {
    // Ловит: потерю кадра пакета, лишний перевод и возврат исправленного старта Чеканки в contract.
    const packageCodes = ['Э3.12', 'Э3.14', 'Э5.25', 'Э5.26', 'Э5.27', 'Э5.29', 'Э5.36', 'Э4.34', 'Э4.37', 'Э4.50', 'Э4.51', 'Э4.35', 'Э4.28', 'Э4.45', 'Э4.38', 'Э4.39'];
    expect(frames.filter((frame) => packageCodes.includes(frame.code) && frame.type === 'scoped')).toHaveLength(16);
    expect(frames.find((frame) => frame.code === 'Э4.27')?.type).toBe('scoped');
  });
});

describe('К13 071-Т62: независимый страж scoped-пакета принятых кадров', () => {
  const scoped = (code: string) => frames.find((frame) => frame.code === code);

  it('К13 071-Т62 Э3.39–42 сохраняют задачу поля, реплику, длинное условие и пример на 30', () => {
    // Ловит: возврат четырёх школьных кадров в contract, подмену t-expr-field и потерю особого состава long/many.
    for (const code of ['Э3.39', 'Э3.40', 'Э3.41', 'Э3.42']) {
      const frame = scoped(code);
      expect(frame, code).toMatchObject({ type: 'scoped', runner: 'smoke', area: `[data-frame="${frame?.id}"] main.tour` });
      expect(frame?.requiredActions, code).toEqual(['Выйти из тура Esc', 'Ответить Enter']);
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining(['Впиши числа в окошки выражения.', 'Поле для мини-футбола разметили на клетки. Ширина поля — 4 клетки, а длина — на 2 клетки больше. Сколько клеток во всём поле?']));
    }
    expect(scoped('Э3.39')?.requiredTexts).toContain('Длина — это ширина и ещё 2 клетки.');
    expect(scoped('Э3.40')?.requiredTexts).toContain('Длина — это ширина и ещё 2 клетки.');
    expect(scoped('Э3.39')?.requiredImages).toEqual(['young-face.webp', 'medal-b.webp', 'medal-s.webp', 'medal-g.webp']);
    expect(scoped('Э3.41')?.requiredTexts).toEqual(expect.arrayContaining(['ЗАДАНИЕ 2', 'Тренер разметил поле мелом: сначала провёл границу, потом поставил в углах четыре флажка. Каждый флажок стоит ровно на пересечении линий.']));
    expect(scoped('Э3.42')?.requiredTexts).toEqual(expect.arrayContaining(['ЗАДАНИЕ 17', 'Пример: тест на 30 вопросов', 'Верных: 12 из 30', '20 25 30', '14 ✗ 15 ✗ 16 ✗ 17 18 19']));
  });

  it('К13 071-Т62 Э4.27 сохраняет первый старт Чеканки с четырьмя клавишами и тремя промахами словом', () => {
    // Ловит: игровые шесть клавиш вместо принятых В А О Л, возврат «3 промаха» и потерю спрайта стоящего Саши.
    expect(scoped('Э4.27')).toMatchObject({
      id: 'game-keepy.start', width: 1920, type: 'scoped', runner: 'smoke',
      area: '[data-frame="game-keepy.start"] main.keepy',
      requiredImages: ['sasha-stand.webp'], requiredActions: ['На Базу · Esc', 'Играть Enter'],
      forbidden: ['3 промаха — игра закончилась.'],
    });
    expect(scoped('Э4.27')?.requiredTexts).toEqual(expect.arrayContaining([
      'Тренировочная база · Чеканка', 'Три промаха — игра закончилась.', 'В А О Л', 'Рекорда ещё нет', 'Сегодня: игра 1 из 2',
    ]));
  });

  it('К13 071-Т62 пять кадров Раздевалки сохраняют DEV-фокус, игровой альбом и бутсы без кубковой пары', () => {
    // Ловит: потерю picked у wear-кадров, «Изумруда» вместо «Клубники», лишнее «Надеть» у надетой и четвёртую пару без титула.
    const expected = {
      'Э2К.12': { id: 'locker.17', width: 1024, album: '17 из 39 частей · собрано форм: 5 из 13', actions: 6, boots: 'boots-yard.webp' },
      'Э2К.13': { id: 'locker.wear-0', width: 1920, album: '18 из 39 частей · собрано форм: 6 из 13', actions: 8, boots: 'boots-yard.webp' },
      'Э2К.14': { id: 'locker.wear-05', width: 1920, album: '18 из 39 частей · собрано форм: 6 из 13', actions: 7, boots: 'boots-yard.webp' },
      'Э2К.16': { id: 'locker.prize-ystars', width: 1920, album: '37 из 39 частей · собрано форм: 12 из 13', actions: 7, boots: 'boots-box.webp' },
      'Э2К.17': { id: 'locker.prize-ystars', width: 1024, album: '37 из 39 частей · собрано форм: 12 из 13', actions: 7, boots: 'boots-box.webp' },
    };
    for (const [code, wanted] of Object.entries(expected)) {
      const frame = scoped(code);
      expect(frame, code).toMatchObject({ id: wanted.id, width: wanted.width, type: 'scoped', runner: 'smoke', area: `[data-frame="${wanted.id}"] main.locker` });
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining([wanted.album, 'Части форм — в паках за первый проход урока и первую победу в раунде Кубка. Паки не продаются.']));
      expect(frame?.requiredActions, code).toHaveLength(wanted.actions);
      expect(frame?.requiredImages?.filter((image) => image === wanted.boots), code).toHaveLength(2);
    }
    expect(scoped('Э2К.13')?.requiredTexts).toContain('Изумруд');
    expect(scoped('Э2К.13')?.requiredActions).toEqual(expect.arrayContaining(['Надеть Enter', 'Рассмотреть']));
    expect(scoped('Э2К.14')?.requiredTexts).toContain('Клубника');
    expect(scoped('Э2К.14')?.requiredActions).toContain('Рассмотреть');
    expect(scoped('Э2К.14')?.requiredActions).not.toContain('Надеть Enter');
    expect(scoped('Э2К.16')?.requiredTexts).toContain('Жёлтые звёзды');
    expect(scoped('Э2К.16')?.requiredActions).not.toContain('Надеть бутсы: «кубковые»');
  });

  it('К13 071-Т62 пять кадров Пути сохраняют фазы входа, первый день и точные действия шести лиг', () => {
    // Ловит: статичный Двор вместо фаз отъезда, пропавший Дом на 0,25/0,5, прогресс урока 17 вместо первого дня и потерю кнопок шапки.
    const entering = {
      'Э7.193': 'path-enter.t01-025', 'Э7.194': 'path-enter.t01-05', 'Э7.195': 'path-enter.t01-075', 'Э7.196': 'path-enter.t01-1',
    };
    const actions = ['Меню игрока: Саша', 'Звук включён — настройки', '89', 'Лист лиги', 'На матч Enter', 'Двор', 'Район', 'Город', 'Страна', 'Европа', 'Мир'];
    for (const [code, id] of Object.entries(entering)) {
      const frame = scoped(code);
      expect(frame, code).toMatchObject({ id, width: 1920, type: 'scoped', runner: 'smoke', area: `[data-frame="${id}"]`, requiredActions: actions });
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining(['Урок 17 · Слова длиннее', '23/96', '11 780 болельщиков']));
      expect(frame?.requiredImages, code).toEqual(expect.arrayContaining(['logo.webp', 'base.webp', 'crest.webp', 'crest.webp', 'worldcup.webp']));
    }
    expect(scoped('Э7.193')?.requiredImages).toContain('base-4.webp');
    expect(scoped('Э7.194')?.requiredImages).toContain('base-4.webp');
    expect(scoped('Э7.195')?.requiredImages).not.toContain('base-4.webp');
    expect(scoped('Э7.196')?.requiredTexts).toEqual(expect.arrayContaining(['Ты здесь', 'урок 17 из 32 · ★ 23/96', 'строится', 'Кубок двора']));
    expect(scoped('Э7.183')).toMatchObject({ id: 'path-states.first-l1', type: 'scoped', runner: 'smoke' });
    expect(scoped('Э7.183')?.requiredTexts).toEqual(expect.arrayContaining(['Урок 1 · А и О — указательные', '0/96', '0 болельщиков', 'урок 1 из 32 · ★ 0/96']));
    expect(scoped('Э7.183')?.requiredImages).toContain('yard-empty.webp');
  });

  it('К13 071-Т62 пакет содержит ровно 15 кадров; после Т67 scoped 87, contract 64, smoke 150', () => {
    // Ловит: частичный перевод пакета, захват соседнего кадра и сводку, забытую после изменения типов.
    const codes = ['Э3.39', 'Э3.40', 'Э3.41', 'Э3.42', 'Э4.27', 'Э2К.12', 'Э2К.13', 'Э2К.14', 'Э2К.16', 'Э2К.17', 'Э7.193', 'Э7.194', 'Э7.195', 'Э7.196', 'Э7.183'];
    expect(frames.filter((frame) => codes.includes(frame.code) && frame.type === 'scoped')).toHaveLength(15);
    expect(coverage.counts).toMatchObject({ frames: 156, byType: { contract: 64, scoped: 87 }, byRunner: { smoke: 150 } });
  });

  it('К13 071-Т63 три разных состояния Музея scoped, а дубли ширин и защищённые map-кадры остаются contract', () => {
    // Ловит: возврат музея в contract, потерю газет/кубка/видео и повторный scoped уже покрытых состояний вопреки рисковому правилу 25.11.
    const expected = {
      'Э2К.26': { id: 'museum.17', width: 1920, type: 'scoped', runner: 'smoke', area: '[data-frame="museum.17"] main.museum', requiredTexts: ['Газеты · 4 из 8', 'Новый клуб', 'В группе C', 'Первый матч', 'Все на местах', 'Стадион «Коробка»', 'куплено 6 из 11', 'Кубок ждёт', 'Кубки лиг', 'Видео · 1 из 4', 'Все газеты ›'], requiredImages: ['museum-in.webp', ...Array.from({ length: 7 }, () => 'cup-yard-gold.webp'), 'tv-white.webp'], requiredActions: ['89', 'Дом · Esc', 'Все газеты ›', 'Новый клуб', 'В группе C', 'Первый матч', 'Все на местах', 'Видео · 1 из 4'], forbidden: ['свежий выпуск — на Стенгазете Дома', 'сезон 1 · Двор пройден'] },
      'Э2К.28': { id: 'museum.31', width: 1920, type: 'scoped', runner: 'smoke', area: '[data-frame="museum.31"] main.museum', requiredTexts: ['Газеты · 7 из 8', 'Новый клуб', 'В группе C', 'Первый матч', 'Все на местах', 'Выход из группы', 'Весь ряд — наш', 'В финале Кубка', 'свежий выпуск — на Стенгазете Дома', 'Стадион «Коробка»', 'куплено 11 из 11', 'Кубок ждёт', 'полуфинал пройден', 'Кубки лиг', 'Видео · 2 из 4', 'Все газеты ›'], requiredImages: ['museum-in.webp', ...Array.from({ length: 7 }, () => 'cup-yard-gold.webp'), 'tv-white.webp'], requiredActions: ['28', 'Дом · Esc', 'Все газеты ›', 'Новый клуб', 'В группе C', 'Первый матч', 'Все на местах', 'Выход из группы', 'Весь ряд — наш', 'В финале Кубка', 'Видео · 2 из 4'], forbidden: ['сезон 1 · Двор пройден', 'Видео · 4 из 4'] },
      'Э2К.29': { id: 'museum.gold', width: 1920, type: 'scoped', runner: 'smoke', area: '[data-frame="museum.gold"] main.museum', requiredTexts: ['Газеты · 8 из 8', 'Новый клуб', 'В группе C', 'Первый матч', 'Все на местах', 'Выход из группы', 'Весь ряд — наш', 'В финале Кубка', 'Чемпион двора', 'свежий выпуск — на Стенгазете Дома', 'Стадион «Коробка»', 'куплено 11 из 11', 'Кубок двора', 'сезон 1 · Двор пройден', 'Кубки лиг', 'Видео · 4 из 4', 'Все газеты ›'], requiredImages: ['museum-gold.webp', ...Array.from({ length: 7 }, () => 'cup-yard-gold.webp'), 'tv-white.webp'], requiredActions: ['140', 'Дом · Esc', 'Все газеты ›', 'Новый клуб', 'В группе C', 'Первый матч', 'Все на местах', 'Выход из группы', 'Весь ряд — наш', 'В финале Кубка', 'Чемпион двора', 'Видео · 4 из 4'], forbidden: ['Кубок ждёт'] },
    };
    for (const [code, wanted] of Object.entries(expected)) expect(scoped(code), code).toMatchObject(wanted);
    for (const code of ['Э2К.27', 'Э2К.30', 'Э2.22', 'Э2.49', 'Э2.102']) expect(scoped(code)?.type, code).toBe('contract');
  });

  it('К13 071-Т64 загрузка и газета scoped; Э6.48 (дубль 1024) остаётся contract, а Э6.47/Э6.50 переведены в Т67', () => {
    // Ловит: подгонку чисел и потерю имён в Э6.54, пропуск двух текстов Э6.02 и расхождение сводки после Т67.
    const load = scoped('Э6.54');
    expect(load).toMatchObject({ type: 'scoped', runner: 'smoke', area: '[data-frame="parent.load"] main.pa .pa-prev' });
    expect(load?.requiredTexts).toEqual(expect.arrayContaining([
      'Саша', 'Миша', 'Урок 17 · Монеты 89', 'Урок 14 · Монеты 204', 'Урок 6 · Монеты 72',
      'В файле его нет — останется как есть.', 'Оставить на компьютере', 'Взять из файла',
    ]));
    expect(load?.requiredActions).toEqual(['Загрузить', 'Отмена']);
    const paper = scoped('Э6.02');
    expect(paper).toMatchObject({ type: 'scoped', runner: 'smoke', area: '[data-frame="paper.1"] .nw' });
    expect(paper?.requiredTexts).toEqual(expect.arrayContaining([
      'Пока в составе не все, но тренер обещает: к концу Двора на поле выйдут все восемь.',
      'Дальше: урок 6 «Ы и Д — безымянные»',
    ]));
    expect(paper?.requiredImages).toHaveLength(7);
    expect(scoped('Э6.48'), 'Э6.48').toMatchObject({ type: 'contract', runner: 'smoke' });
    expect(coverage.counts).toMatchObject({ frames: 156, byType: { contract: 64, scoped: 87 }, byRunner: { smoke: 150 } });
  });
});
