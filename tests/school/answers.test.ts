/**
 * К3 (067 Т3): четыре новых вида ответа (выпадающие списки, соединялка, выбор картинок, поля в выражении),
 * банк задач и генераторы чисел. Старые виды — в tests/tasks/tasks.test.ts.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { tasks } from '../../src/app/school/tasks';
import { answerText, checkAnswer, correctInput, emptyInput } from '../../src/engine/school/answers';
import { createRandom } from '../../src/engine/random';
import { generateTask, genTemplates } from '../../src/engine/school/gen';
import { PENALTY_KINDS, parseTasks, penaltyPool, pickPenaltyTask } from '../../src/engine/school/tasks';
import { answerKinds } from '../../src/engine/school/answers';
import { stageOf } from '../../src/engine/home/yard';
import { isDotId } from '../../src/engine/save/section';
import { lettersLearned, lettersOk } from '../../src/engine/school/level';
import { emptySchool } from '../../src/engine/school/section';
import { tourPlan } from '../../src/engine/school/tour';
import yardLessonsJson from '../../src/content/packs/ru.yard/lessons.json';
import { FIELD_OF, FINGER_COLORS, clientToLocal, columnWidth, digitIndex, dragExceeded, dragPath, dropMatch, figSrc, hitMatchRow, isComponentField, isOverSourceCol, keysOf, linkMatch, matchDragColor, matchPick, menuStep, pairColor, pendingFor, selectRoomPx, svgSrc, toggleIndex, unlinkMatch } from '../../src/components/paper/paper';

describe('К3: четыре новых вида ответа', () => {
  const sel = { kind: 'select', row: ['6', ['+', '×'], '4', '=', ['10', '24']], correct: [1, 1] } as const;
  const match = { kind: 'match', left: ['a', 'b', 'c'], right: ['x', 'y', 'z'], pairs: [2, 0, 1] } as const;
  const pics = { kind: 'pictures', pictures: ['<svg></svg>', '<svg></svg>', '<svg></svg>'], correct: [0, 2] } as const;
  const expr = { kind: 'expr', parts: [null, '×', '(', null, '+ 2', ')', '=', null], values: [4, 4, 24] } as const;

  it('К3: банк — не меньше 60 проверенных задач, у каждого нового вида не меньше 5, уровни 1–3', () => {
    // Ловит: банк недобран до порога ТЗ-6.12 (067-Р21) или новый вид остался без задач.
    expect(tasks.filter((t) => t.verified).length).toBeGreaterThanOrEqual(60);
    for (const kind of ['select', 'match', 'pictures', 'expr'] as const) {
      const own = tasks.filter((t) => t.verified && t.answer.kind === kind);
      expect(own.length, kind).toBeGreaterThanOrEqual(5);
      expect(own.every((t) => [1, 2, 3].includes(t.level))).toBe(true);
    }
  });

  it('К3: список — верный проходит, неверный — wrong, пусто и неполно не списывают', () => {
    // Ловит: проверка списков сравнивает не позиционно или принимает неполный выбор. Краснел на откате: да.
    expect(checkAnswer(sel, { kind: 'select', value: [1, 1] })).toBe('correct');
    expect(checkAnswer(sel, { kind: 'select', value: [0, 1] })).toBe('wrong');
    expect(checkAnswer(sel, { kind: 'select', value: [null, null] })).toBe('empty');
    expect(checkAnswer(sel, { kind: 'select', value: [1, null] })).toBe('incomplete');
    expect(answerText(sel, [])).toBe('6 × 4 = 24');
  });

  it('К3: соединялка — пары; две левые на одной правой — format, попытка цела', () => {
    // Ловит: двойная связь засчитывается как ответ (списывает попытку). Краснел на откате: да.
    expect(checkAnswer(match, { kind: 'match', value: [2, 0, 1] })).toBe('correct');
    expect(checkAnswer(match, { kind: 'match', value: [0, 2, 1] })).toBe('wrong');
    expect(checkAnswer(match, { kind: 'match', value: [2, 2, 1] })).toBe('format');
    expect(checkAnswer(match, { kind: 'match', value: [2, null, null] })).toBe('incomplete');
    expect(checkAnswer(match, { kind: 'match', value: [null, null, null] })).toBe('empty');
    expect(answerText(match, [])).toBe('a — z; b — x; c — y');
  });

  it('К3: картинки — точное множество, лишняя галочка — wrong, ни одной — empty', () => {
    // Ловит: достаточно отметить одну верную картинку. Краснел на откате: да.
    expect(checkAnswer(pics, { kind: 'pictures', value: [2, 0] })).toBe('correct');
    expect(checkAnswer(pics, { kind: 'pictures', value: [0] })).toBe('wrong');
    expect(checkAnswer(pics, { kind: 'pictures', value: [0, 1, 2] })).toBe('wrong');
    expect(checkAnswer(pics, { kind: 'pictures', value: [] })).toBe('empty');
  });

  it('К3: выражение — неверный формат не списывает попытку (ТЗ-6.13)', () => {
    // Ловит: «4,5» или «две» в окошке выражения считается неверным ответом. Краснел на откате: да.
    expect(checkAnswer(expr, { kind: 'expr', value: ['4', '4', '24'] })).toBe('correct');
    expect(checkAnswer(expr, { kind: 'expr', value: ['4', '3', '20'] })).toBe('wrong');
    expect(checkAnswer(expr, { kind: 'expr', value: ['4', '4,5', '24'] })).toBe('format');
    expect(checkAnswer(expr, { kind: 'expr', value: ['4', '', ''] })).toBe('incomplete');
    expect(checkAnswer(expr, { kind: 'expr', value: ['', '', ''] })).toBe('empty');
    expect(answerText(expr, [])).toBe('4 × ( 4 + 2 ) = 24');
  });

  it('К3: пустой ввод под вид и ввод не того вида', () => {
    // Ловит: пустой ввод нового вида не того размера или не проходит свою проверку на «empty».
    for (const a of [sel, match, pics, expr]) {
      expect(checkAnswer(a, emptyInput(a, createRandom(1)))).toBe('empty');
    }
    expect(() => checkAnswer(sel, { kind: 'match', value: [] })).toThrow();
  });

  it('К3: разбор ловит ошибки в новых видах и небезопасный рисунок', () => {
    // Ловит: в контент проходит рисунок со скриптом, сломанный ответ списка или несовпавшие поля выражения.
    const base = { id: 'x', no: 1, text: 't', solution: 's', verified: true, level: 1 };
    const bad = (answer: unknown): unknown => () => parseTasks([{ ...base, answer }]);
    expect(bad({ kind: 'select', row: ['a', ['x', 'y']], correct: [2] })).toThrow();
    expect(bad({ kind: 'match', left: ['a', 'b'], right: ['c', 'd'], pairs: [0, 0] })).toThrow();
    expect(bad({ kind: 'pictures', pictures: ['<svg><script></script></svg>', '<svg></svg>'], correct: [0] })).toThrow();
    expect(bad({ kind: 'expr', parts: [null, '+', null], values: [1] })).toThrow();
  });

  it('К3: генераторы — по семени одна задача, ответ перерешан независимо', () => {
    // Ловит: генератор тянет случайность изнутри или ответ расходится с формулой.
    for (const template of genTemplates) {
      for (let seed = 1; seed <= 40; seed++) {
        const g = generateTask(template, seed);
        expect(generateTask(template, seed)).toEqual(g);
        expect(checkAnswer(g.answer, correctInput(g.answer))).toBe('correct');
        const [a = 0, b = 0] = g.nums;
        if (template === 'round-robin') expect(g.answer).toEqual({ kind: 'integer', value: (a * (a - 1)) / 2 });
        if (template === 'points') expect(g.answer).toEqual({ kind: 'integer', value: 3 * a + b });
        if (template === 'field-area') expect(g.answer).toMatchObject({ kind: 'expr', values: [a, a, a * (a + b)] });
      }
    }
  });

  it('К3: пенальти берёт только виды, которые умеет поле ответа', () => {
    // Ловит: в пенальти попадает список, соединялка, картинки или выражение — у AnswerField для них нет ветки (ревью 067 Т3, п.4).
    for (let seed = 1; seed <= 300; seed++) {
      for (const lessonNo of [1, 13, 30]) {
        expect(PENALTY_KINDS).toContain(pickPenaltyTask(tasks, seed, lessonNo).answer.kind);
      }
    }
    // 067 Т15: поле ответа теперь умеет и новые виды — они в списке (Э1.21: «соединялка, как в МЭШ»)
    for (const k of ['select', 'match', 'pictures', 'expr'] as const) expect(PENALTY_KINDS).toContain(k);
  });

  it('К3: у каждого вида из пенальти есть ветка в поле ответа — лист пенальти рисует его', () => {
    // Ловит: вид попал в PENALTY_KINDS, а в AnswerField.vue для него нет ветки (пустой лист) или вид выпал из таблицы FIELD_OF.
    const src = readFileSync('src/components/paper/AnswerField.vue', 'utf8');
    for (const k of answerKinds) expect(FIELD_OF[k], k).toBeDefined();
    // раздача — по таблице FIELD_OF: у каждого собственного поля ветка «начало тега: v-if/v-else-if="field === '…'"», у компонентных — запись в FIELD_COMPONENT
    for (const k of PENALTY_KINDS) {
      const f = FIELD_OF[k];
      if (isComponentField(f)) expect(src, `компонент ${f}`).toMatch(new RegExp(`FIELD_COMPONENT[^\\n]*\\b${f}: \\w+Field`));
      else expect(src, `ветка ${f}`).toMatch(new RegExp(`\\n\\s+v-(else-)?if="field === '${f}'`));
    }
    for (const c of ['PictureField', 'SelectField', 'MatchField', 'ExprField']) expect(src.includes(c), c).toBe(true);
  });

  it('К3: цвет пары — верная зелёная, неверная красная после ответа; до ответа — цвет пальца; выбор не живёт на закрытом листе', () => {
    // Ловит: верная пара красная (кадр Э3.36, 025-Р20) или выбор `pending` остался после ответа/смены задачи.
    expect(pairColor(1, true, false)).toBe('var(--paper-correct)');
    expect(pairColor(1, true, true)).toBe('var(--paper-wrong)');
    expect(pairColor(1, false, true)).toBe(FINGER_COLORS[1]);
    expect(pendingFor({ l: 1, r: null }, true)).toEqual({ l: null, r: null });
    expect(pendingFor({ l: 1, r: null }, false)).toEqual({ l: 1, r: null });
    expect(columnWidth(['шестиугольник', 'a'], 120, 300)).toBeGreaterThan(columnWidth(['a'], 120, 300));
    expect(columnWidth(['x'.repeat(80)], 120, 300)).toBe(300);
  });

  it('К3: меню списка — стрелки ходят и упираются в края, Enter выбирает, Esc закрывает и не уходит наверх, Enter на закрытом — наверх', () => {
    // Ловит: Esc в открытом меню уходит в паузу матча (Э3.34, 067-Р55); Enter на закрытом списке съеден (ответить не работает).
    const closed = { open: false, hl: 0 };
    expect(menuStep(closed, 'Enter', 3)).toMatchObject({ handled: false, pick: null });
    expect(menuStep(closed, 'ArrowDown', 3).state).toEqual({ open: true, hl: 0 });
    const open = { open: true, hl: 1 };
    expect(menuStep(open, 'ArrowDown', 3).state.hl).toBe(2);
    expect(menuStep({ open: true, hl: 2 }, 'ArrowDown', 3).state.hl).toBe(2);
    expect(menuStep({ open: true, hl: 0 }, 'ArrowUp', 3).state.hl).toBe(0);
    expect(menuStep(open, 'Enter', 3)).toMatchObject({ pick: 1, handled: true, state: { open: false } });
    expect(menuStep(open, 'Escape', 3)).toMatchObject({ pick: null, handled: true, state: { open: false } });
    expect(menuStep(open, 'Tab', 3)).toMatchObject({ handled: false, state: { open: false } });
  });

  it('К3: ответ «рисунки» в пенальти — буквы, в Школе (digits) — цифры', () => {
    // Ловит: пенальти с картинками показывает цифры вместо А, Б, В (кадр Э1.18, 067-Р7).
    expect(answerText(pics, ['А', 'Б', 'В'])).toBe('А, В');
    expect(answerText(pics, [])).toBe('1, 3');
  });

  it('К3: рисунок идёт в <img src> как данные, а не в разметку страницы; в полях нет v-html', () => {
    // Ловит: SVG из контента вставлен через v-html (ревью 067 Т3, безопасность) или адрес данных не закодирован.
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>';
    expect(svgSrc(svg).startsWith('data:image/svg+xml,')).toBe(true);
    expect(svgSrc(svg)).not.toContain('<');
    expect(decodeURIComponent(svgSrc(svg).slice('data:image/svg+xml,'.length))).toBe(svg);
    for (const f of ['PictureField', 'MatchField', 'SelectField', 'ExprField', 'AnswerField', 'NumberStrip']) {
      expect(readFileSync(`src/components/paper/${f}.vue`, 'utf8')).not.toContain('v-html');
    }
  });

  it('К3: соединялка — связь переносится, две левые на одной правой не бывает; клик первым по правой тоже соединяет', () => {
    // Ловит: две левые строки на одной правой (проверка вернёт format), потерянная связь при переносе, клик по правой без пары.
    expect(linkMatch([null, null, null], 0, 2)).toEqual([2, null, null]);
    expect(linkMatch([2, null, null], 1, 2)).toEqual([null, 2, null]);
    expect(linkMatch([2, 1, null], 0, 1)).toEqual([1, null, null]);
    expect(unlinkMatch([2, 0, 1], 1)).toEqual([2, null, 1]);
    const a = matchPick([null, null], { l: null, r: null }, 'r', 1);
    expect(a.pending).toEqual({ l: null, r: 1 });
    expect(matchPick(a.links, a.pending, 'l', 0)).toEqual({ links: [1, null], pending: { l: null, r: null } });
    // повторный клик снимает выбор, клик по той же стороне переносит
    expect(matchPick([null], { l: 0, r: null }, 'l', 0).pending).toEqual({ l: null, r: null });
    expect(matchPick([null, null], { l: 0, r: null }, 'l', 1).pending).toEqual({ l: 1, r: null });
    // собранное кликами проходит проверку движка
    let links: (number | null)[] = [null, null, null];
    let pending = { l: null as number | null, r: null as number | null };
    for (const [l, r] of [[0, 2], [1, 0], [2, 1]] as const) {
      ({ links, pending } = matchPick(links, pending, 'l', l));
      ({ links, pending } = matchPick(links, pending, 'r', r));
    }
    const want = { kind: 'match', left: ['a', 'b', 'c'], right: ['x', 'y', 'z'], pairs: [2, 0, 1] } as const;
    expect(checkAnswer(want, { kind: 'match', value: links })).toBe('correct');
  });

  it('К3: цифры 1–6 — номер варианта; чужие клавиши, модификаторы и лишние номера — ничего; галочка включается и снимается', () => {
    // Ловит: цифра сверх числа вариантов, Ctrl+1 как выбор, «0» и «7» как варианты, дубль номера в галочках.
    expect(digitIndex({ key: '1' }, 4)).toBe(0);
    expect(digitIndex({ key: '4' }, 4)).toBe(3);
    expect(digitIndex({ key: '5' }, 4)).toBeNull();
    expect(digitIndex({ key: '0' }, 6)).toBeNull();
    expect(digitIndex({ key: '7' }, 9)).toBeNull();
    expect(digitIndex({ key: 'a' }, 4)).toBeNull();
    expect(digitIndex({ key: '1', ctrlKey: true }, 4)).toBeNull();
    expect(toggleIndex([0, 2], 1)).toEqual([0, 1, 2]);
    expect(toggleIndex([0, 1, 2], 1)).toEqual([0, 2]);
  });

  it('К2 Р106: figure и hint в задаче необязательны; figure проходит тот же белый список; без них задача как прежде', () => {
    // Ловит: схема отвергает задачу без figure/hint, пропускает figure со скриптом или теряет поля при разборе.
    const base = { id: 'x', no: 1, text: 't', solution: 's', verified: true, level: 1, answer: 5 };
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect x="1" y="1" width="3" height="3" fill="#fff"/></svg>';
    expect(parseTasks([base])[0]).not.toHaveProperty('figure');
    expect(parseTasks([base])[0]).not.toHaveProperty('hint');
    expect(parseTasks([{ ...base, figure: svg, hint: 'считай клетки' }])[0]).toMatchObject({ figure: svg, hint: 'считай клетки' });
    expect(() => parseTasks([{ ...base, figure: '<svg onload="a()"></svg>' }])).toThrow();
    expect(() => parseTasks([{ ...base, hint: 5 }])).toThrow();
  });

  it('К4.2 Э1.18/.19/.31: одиночный выбор рисунком — четыре SVG, один верный Б, подписи вариантов сохранены', () => {
    // Ловит: принятый одиночный выбор подменён множественным `pictures` или рисунок оторван от варианта.
    const base = { id: 'x', no: 1, text: 't', solution: 's', verified: true, level: 1 };
    const pictures = ['<svg></svg>', '<svg></svg>', '<svg></svg>', '<svg></svg>'];
    const answer = { kind: 'choice', options: ['6 из 16', '8 из 16', '4 из 16', '12 из 16'], pictures, correct: 1 };
    expect(parseTasks([{ ...base, answer }])[0]?.answer).toEqual(answer);
    expect(correctInput(parseTasks([{ ...base, answer }])[0]!.answer)).toEqual({ kind: 'choice', value: 1 });
    expect(() => parseTasks([{ ...base, answer: { ...answer, pictures: pictures.slice(0, 3) } }])).toThrow(/pictures/);
  });

  it('К3: рисунок — белый список тегов и атрибутов; обработчики, ссылки, стили, <use>, <!DOCTYPE — отказ', () => {
    // Ловит: в контент проходит SVG с onload=, ONCLICK=, xlink:href, <use>, style=, fill="url(...)" или <!DOCTYPE (ревью 067 Т3, п.6).
    const ns = 'xmlns="http://www.w3.org/2000/svg"';
    const base = { id: 'x', no: 1, text: 't', solution: 's', verified: true, level: 1 };
    const parse = (svg: string): unknown =>
      parseTasks([{ ...base, answer: { kind: 'pictures', pictures: [svg, '<svg></svg>'], correct: [0] } }]);
    expect(() => parse(`<svg ${ns} viewBox="0 0 10 10"><rect x="1" y="1" width="3" height="3" fill="#fff" stroke="#000"/></svg>`)).not.toThrow();
    const bads = [
      `<svg ${ns} onload="a()"></svg>`,
      `<svg ${ns}><rect ONCLICK="a()"/></svg>`,
      `<svg ${ns}><rect xlink:href="x"/></svg>`,
      `<svg ${ns}><use x="1"/></svg>`,
      `<svg ${ns}><rect style="fill:red"/></svg>`,
      `<svg ${ns}><rect fill="url(#a)"/></svg>`,
      `<svg ${ns}><!DOCTYPE x></svg>`,
      `<svg xmlns="http://evil.example/"></svg>`,
      `<svg ${ns}>текст</svg>`,
    ];
    for (const b of bads) expect(() => parse(b), b).toThrow();
  });

  it('К3: рисунки контента — с xmlns (их вставит <img src="data:image/svg+xml,…">)', () => {
    // Ловит: рисунок без пространства имён не отрисуется как отдельное изображение.
    const svgs = tasks.flatMap((t) => (t.answer.kind === 'pictures' ? t.answer.pictures : []));
    expect(svgs.length).toBeGreaterThan(0);
    for (const v of svgs) expect(v.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  });

  it('К3: списки-равенства в банке — ровно одна верная расстановка', () => {
    // Ловит: второй верный ответ у задачи «расставь знаки / выбери числа» (задачи 57 и 60 до доправки).
    const calc = (src: string): number => {
      const toks = src.replace(/−/g, '-').replace(/[×·]/g, '*').replace(/[÷:]/g, '/').match(/\d+|[-+*/]/g) ?? [];
      const nums: number[] = [Number(toks[0])];
      const ops: string[] = [];
      for (let i = 1; i < toks.length; i += 2) {
        const op = toks[i] as string;
        const n = Number(toks[i + 1]);
        const last = nums.length - 1;
        if (op === '*') nums[last] = (nums[last] as number) * n;
        else if (op === '/') nums[last] = (nums[last] as number) / n;
        else {
          ops.push(op);
          nums.push(n);
        }
      }
      return ops.reduce((acc, op, i) => (op === '+' ? acc + (nums[i + 1] as number) : acc - (nums[i + 1] as number)), nums[0] as number);
    };
    let checked = 0;
    for (const t of tasks) {
      if (t.answer.kind !== 'select' || !t.answer.row.includes('=')) continue;
      const row = t.answer.row;
      const lists = row.filter((p): p is readonly string[] => typeof p !== 'string');
      const sizes = lists.map((l) => l.length);
      let good = 0;
      const total = sizes.reduce((a, b) => a * b, 1);
      for (let n = 0; n < total; n++) {
        let rest = n;
        const pick = sizes.map((sz) => {
          const v = rest % sz;
          rest = Math.floor(rest / sz);
          return v;
        });
        let k = 0;
        const parts = row.map((p) => (typeof p === 'string' ? p : (p[pick[k++] as number] as string)));
        const eq = parts.indexOf('=');
        if (calc(parts.slice(0, eq).join(' ')) === calc(parts.slice(eq + 1).join(' '))) good++;
      }
      expect(good, `задача ${t.no}`).toBe(1);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(3);
  });

  it('К3: генератор field-area — числа в parts сходятся с выражением', () => {
    // Ловит: шаблон «+ k» в parts расходится с k из nums, и текст выражения врёт про ответ.
    for (let seed = 1; seed <= 40; seed++) {
      const g = generateTask('field-area', seed);
      if (g.answer.kind !== 'expr') throw new Error('expr expected');
      const k = Number(/\+ (\d+)/.exec(g.answer.parts.join(' '))?.[1]);
      const [w = 0, kk = 0] = g.nums;
      expect(k).toBe(kk);
      const [a = 0, b = 0, s = 0] = g.answer.values;
      expect(a * (b + k)).toBe(s);
      expect(answerText(g.answer, [])).toBe(`${a} × ( ${b} + ${k} ) = ${s}`);
      expect(w).toBe(a);
    }
  });

  it('К3: answerText для картинок — буквы верных', () => {
    // Ловит: «Правильный ответ» для pictures показывает номера или пусто вместо букв «А, В».
    expect(answerText(pics, ['А', 'Б', 'В'])).toBe('А, В');
  });

  it('Ц2.6: соединялка Drag-and-Drop — порог 5 px, перевод координат под zoom, попадание в строку, связь и разрыв при сбросе', () => {
    // Ловит: сломанный масштаб при CSS zoom, ложный drag на коротком клике (≤ 5 px), промах по кружку, потеря разрыва при сбросе в пустоту.
    expect(dragExceeded(3, 4)).toBe(false); // ровно 5 px — обычный клик
    expect(dragExceeded(3, 4.1)).toBe(true); // > 5 px — перетаскивание
    // CSS zoom 0.5: визуальный rect вдвое меньше логических 340×102
    expect(clientToLocal(185, 51, { left: 100, top: 0, width: 170, height: 51 }, 340, 102)).toEqual({ x: 170, y: 102 });
    expect(clientToLocal(10, 10, { left: 0, top: 0, width: 0, height: 0 }, 340, 102)).toEqual({ x: 0, y: 0 });
    // 3 строки, RH=36, PH=30, правый столбец X=200..340
    expect(hitMatchRow(192, 15, 200, 140, 3, 36, 30)).toBe(0); // попадание в кружок слева от плашки
    expect(hitMatchRow(250, 51, 200, 140, 3, 36, 30)).toBe(1);
    expect(hitMatchRow(250, 87, 200, 140, 3, 36, 30)).toBe(2);
    expect(hitMatchRow(100, 15, 200, 140, 3, 36, 30)).toBeNull(); // мимо столбца
    expect(hitMatchRow(250, 140, 200, 140, 3, 36, 30)).toBeNull(); // ниже всех строк
    // сброс l→r соединяет, r→l соединяет, сброс в пустоту разрывает связь
    expect(dropMatch([null, null, null], 'l', 0, 2)).toEqual([2, null, null]);
    expect(dropMatch([null, null, null], 'r', 1, 2)).toEqual([null, null, 1]);
    expect(dropMatch([2, 0, null], 'l', 0, null)).toEqual([null, 0, null]);
    expect(dropMatch([2, 0, null], 'r', 0, null)).toEqual([2, null, null]);
    expect(dropMatch([null, 0, null], 'l', 0, null)).toBeNull(); // нечего разрывать
    expect(dragPath(120, 15, 200, 51)).toMatch(/^M120 15 C/);
  });

  it('Ц2.6: MatchField.vue — Pointer Events DnD, живая линия, подсветка, подавление click, прежние клик и клавиатура сохранены', () => {
    // Ловит: удаление Pointer Events, захвата указателя без проверки jsdom, подавления click после drag или клавиатуры 1–6.
    const src = readFileSync('src/components/paper/MatchField.vue', 'utf8');
    expect(src).toContain('@pointerdown');
    expect(src).toContain('@pointermove');
    expect(src).toContain('@pointerup');
    expect(src).toContain('@pointercancel');
    expect(src).toContain('@lostpointercapture');
    expect(src).toContain("typeof el.setPointerCapture === 'function'");
    expect(src).toContain('suppressClick');
    expect(src).toContain('live-line');
    expect(src).toContain('drop-target');
    expect(src).toContain('touch-action: none');
    expect(src).toContain('@click="click(\'l\', l)"');
    expect(src).toContain('@keydown="onKey($event, l)"');
  });

  it('Ц2.6: соединялка — сброс над своим столбцом отменяет drag и не разрывает связь', () => {
    // Ловит: дрожащий клик (> 5 px) над своим столбцом ошибочно разрывает уже существующую связь.
    expect(isOverSourceCol('l', 120, 120, 198)).toBe(true);
    expect(isOverSourceCol('l', 128, 120, 198)).toBe(true);
    expect(isOverSourceCol('l', 129, 120, 198)).toBe(false);
    expect(isOverSourceCol('r', 190, 120, 198)).toBe(true);
    expect(isOverSourceCol('r', 220, 120, 198)).toBe(true);
    expect(isOverSourceCol('r', 189, 120, 198)).toBe(false);
    expect(dropMatch([2, 0, null], 'l', 0, null, true)).toBeNull();
    expect(dropMatch([2, 0, null], 'r', 0, null, true)).toBeNull();
  });

  it('К2 (075 Т2): SelectField в пенальти — floating даёт 0 px скачка высоты и overflow: visible в TaskPaper, сохраняя room() для Э3.34', () => {
    const row = ['14', ['+', '−', '×'], '6', '=', ['8', '20']];
    expect(selectRoomPx(row, null, false)).toBe(0);
    expect(selectRoomPx(row, 0, false)).toBe(3 * 34 + 8);
    expect(selectRoomPx(row, 1, false)).toBe(2 * 34 + 8);
    expect(selectRoomPx(row, null, true)).toBe(0);
    expect(selectRoomPx(row, 0, true)).toBe(0);
    expect(selectRoomPx(row, 1, true)).toBe(0);
    const taskPaper = readFileSync('src/components/paper/TaskPaper.vue', 'utf8');
    const answerField = readFileSync('src/components/paper/AnswerField.vue', 'utf8');
    const selectField = readFileSync('src/components/paper/SelectField.vue', 'utf8');
    const taskAnswer = readFileSync('src/components/school/TaskAnswer.vue', 'utf8');
    expect(taskPaper).toContain('floating');
    expect(taskPaper).toContain('overflow: visible');
    expect(answerField).toContain('floating');
    expect(selectField).toContain('z-index: 20');
    expect(taskAnswer).not.toContain('floating');
  });

  it('К2 (075 Т2): соединялка MatchField — hit-зона +16 px, спокойная 4-цветная палитра, var(--paper-focus) справа налево и единая S-кривая Безье', () => {
    // Hit-зона +16 px наружу поверх соединительных кружков левого (0..120) и правого (200..340) столбцов
    expect(hitMatchRow(136, 15, 0, 120, 3, 36, 30)).toBe(0);
    expect(hitMatchRow(137, 15, 0, 120, 3, 36, 30)).toBeNull();
    expect(hitMatchRow(184, 15, 200, 140, 3, 36, 30)).toBe(0);
    expect(hitMatchRow(183, 15, 200, 140, 3, 36, 30)).toBeNull();
    // При ведении справа налево — единый спокойный var(--paper-focus) без «светофора»
    expect(matchDragColor('l', 0)).toBe(FINGER_COLORS[0]);
    expect(matchDragColor('l', 2)).toBe(FINGER_COLORS[2]);
    expect(matchDragColor('r', 0)).toBe('var(--paper-focus)');
    expect(matchDragColor('r', 3)).toBe('var(--paper-focus)');
    // Спокойная различимая 4-цветная палитра без сигнальных красного/зелёного и без открытого жёлтого/золота
    expect(FINGER_COLORS).toHaveLength(4);
    expect(new Set(FINGER_COLORS).size).toBe(4);
    expect(FINGER_COLORS).not.toContain('#ef4b4b');
    expect(FINGER_COLORS).not.toContain('#3cb85c');
    for (const hex of FINGER_COLORS) expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
    const answerCss = readFileSync('src/styles/kit/answer.css', 'utf8');
    const matchSrc = readFileSync('src/components/paper/MatchField.vue', 'utf8');
    expect(answerCss).toContain('.pill.left::after');
    expect(answerCss).toContain('.pill.right::after');
    expect(answerCss).toContain('right: -16px');
    expect(answerCss).toContain('left: -16px');
    expect(matchSrc).toContain('pf-match');
    expect(matchSrc).not.toContain('function route(');
    expect(matchSrc.match(/stroke-width="3"/g)?.length).toBe(3); // 2 кривые (paths + liveLine) и 1 ореол halo
  });
  it('К13 К2 (077-Р2): keysOf подставляет число строк соединялки 1–{n} (по умолчанию 1–4, при n=5 → 1–5)', () => {
    // Ловит: зашитую строку «1–4» в подсказке клавиш для 5-парных заданий соединялки.
    expect(keysOf('match', false)).toContain('1–4');
    expect(keysOf('match', false, 5)).toContain('1–5');
    expect(keysOf('match', true, 5)).toContain('1–5');
    expect(keysOf('match', false, 3)).toContain('1–3');
  });

  it('К13 К2 (077 Т6, 078 М15): TaskPaper.vue передаёт right.length в keysOf, снимает floating на вердикте и показывает .solution при ошибке', () => {
    // Ловит: зашитую строку «1–4» на match 3×3/5×5, вылет длинного .solution при select-промахе или потерю блока «Решение».
    const paperSrc = readFileSync('src/components/paper/TaskPaper.vue', 'utf8');
    expect(paperSrc).toMatch(/keysOf\(\s*props\.task\.answer\.kind\s*,\s*props\.digits === true\s*,/);
    expect(paperSrc).toContain('right.length');
    expect(paperSrc).toContain("props.task.answer.kind === 'select' && !locked.value");
    expect(paperSrc).toContain("verdict?.kind === 'miss' && task.solution");
  });
});

describe('К61 Момент 7: банк ~350 задач 1–8 кл., 15 генераторов, графика figSrc и 3 фильтра пенальти', () => {
  it('К61: авторский банк — ≥ 350 проверенных задач, все классы 1–8 (включая 1-й ≥ 40), валидные id/no/grade/line и графика', () => {
    // Ловит: недобор банка, провал 1-го класса, дубли id/no, невалидные ответы или небезопасные пути графики.
    expect(tasks.length).toBeGreaterThanOrEqual(350);
    expect(tasks.every((t) => t.verified)).toBe(true);
    expect(tasks.every((t) => isDotId(t.id))).toBe(true);
    expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
    expect(new Set(tasks.map((t) => t.no)).size).toBe(tasks.length);
    for (let g = 1; g <= 8; g++) {
      const own = tasks.filter((t) => t.grade === g);
      expect(own.length, `класс ${g}`).toBeGreaterThanOrEqual(40);
    }
    for (const t of tasks) {
      expect(t.grade, t.id).toBeGreaterThanOrEqual(1);
      expect(t.grade, t.id).toBeLessThanOrEqual(8);
      expect(typeof t.line, t.id).toBe('string');
      expect(checkAnswer(t.answer, correctInput(t.answer)), t.id).toBe('correct');
    }
    const artFigs = tasks.filter((t) => t.figure?.startsWith('art/tasks/'));
    expect(artFigs.length).toBeGreaterThanOrEqual(6);
    const svgFigs = tasks.filter((t) => t.figure?.startsWith('<svg'));
    expect(svgFigs.length).toBeGreaterThanOrEqual(30);
  });

  it('К61: figSrc — отдаёт data-URI для SVG, BASE_URL + путь для art/tasks/*.webp и пусто для чужих путей', () => {
    // Ловит: подстановку произвольного URL или сломанную сборку BASE_URL для растровых иллюстраций задач.
    expect(figSrc('<svg></svg>', '/keykick/')).toBe(svgSrc('<svg></svg>'));
    expect(figSrc('art/tasks/apples-scale.webp', '/keykick/')).toBe('/keykick/art/tasks/apples-scale.webp');
    expect(figSrc('../evil.webp', '/keykick/')).toBe('');
    expect(figSrc('javascript:alert(1)', '/keykick/')).toBe('');
    expect(() => parseTasks([{ id: 'yard.art.1', no: 999, text: 't', answer: 1, solution: 's', verified: true, level: 1, figure: 'art/tasks/apples-scale.webp' }])).not.toThrow();
    expect(() => parseTasks([{ id: 'yard.art.2', no: 998, text: 't', answer: 1, solution: 's', verified: true, level: 1, figure: 'art/other/bad.webp' }])).toThrow();
  });

  it('К61: 15 параметрических генераторов — детерминизм, grade 1–8, line и независимая проверка формул', () => {
    // Ловит: неверную формулу генератора, отсутствие grade/line или меньше 12 шаблонов.
    expect(genTemplates.length).toBeGreaterThanOrEqual(12);
    expect(genTemplates.length).toBeLessThanOrEqual(15);
    for (const tpl of genTemplates) {
      for (let seed = 1; seed <= 25; seed++) {
        const g = generateTask(tpl, seed);
        expect(generateTask(tpl, seed)).toEqual(g);
        expect(g.grade).toBeGreaterThanOrEqual(1);
        expect(g.grade).toBeLessThanOrEqual(8);
        expect(isDotId(g.line)).toBe(true);
        expect(checkAnswer(g.answer, correctInput(g.answer))).toBe('correct');
        const [a = 0, b = 0, c = 0, d = 0] = g.nums;
        if (tpl === 'round-robin') expect(g.answer).toEqual({ kind: 'integer', value: (a * (a - 1)) / 2 });
        if (tpl === 'field-area') expect(g.answer).toMatchObject({ kind: 'expr', values: [a, a, a * (a + b)] });
        if (tpl === 'points') expect(g.answer).toEqual({ kind: 'integer', value: 3 * a + b });
        if (tpl === 'balls-sum') expect(g.answer).toEqual({ kind: 'integer', value: a + b });
        if (tpl === 'cones-diff') expect(g.answer).toEqual({ kind: 'integer', value: a - b });
        if (tpl === 'bench-seats') expect(g.answer).toEqual({ kind: 'integer', value: a * b });
        if (tpl === 'goals-diff') expect(g.answer).toEqual({ kind: 'integer', value: 2 * a + b });
        if (tpl === 'fence-posts') expect(g.answer).toEqual({ kind: 'integer', value: (a - 1) * b });
        if (tpl === 'clock-match') expect(g.answer).toEqual({ kind: 'integer', value: 2 * a + b });
        if (tpl === 'perimeter-rect') expect(g.answer).toEqual({ kind: 'integer', value: 2 * (a + b) });
        if (tpl === 'cut-rope') expect(g.answer).toEqual({ kind: 'integer', value: a * (b - 1) });
        if (tpl === 'relay-time') expect(g.answer).toEqual({ kind: 'integer', value: a / b });
        if (tpl === 'kit-combos') expect(g.answer).toEqual({ kind: 'integer', value: a * b });
        if (tpl === 'avg-goals') expect(g.answer).toEqual({ kind: 'integer', value: (a + b + c + d) / 4 });
        if (tpl === 'speed-meet') expect(g.answer).toEqual({ kind: 'integer', value: a / (b + c) });
      }
    }
  });

  it('К61: покрытие ≥ 10 доступных задач на каждый урок 1..32 × класс 1..8 (и null) с lettersOk и коридором класса', () => {
    // Ловит: дыру в банке для любого класса или раннего урока, пропуск текста с невыученными буквами (вроде «март»), выдачу 1-го класса пятикласснику.
    const stages = yardLessonsJson.stages;
    for (let lessonNo = 1; lessonNo <= 32; lessonNo++) {
      const letters = lettersLearned(stages, stageOf(lessonNo));
      for (const grade of [null, 1, 2, 3, 4, 5, 6, 7, 8] as const) {
        const pool = penaltyPool(tasks, grade, letters);
        expect(pool.length, `урок ${lessonNo}, класс ${String(grade)}`).toBeGreaterThanOrEqual(10);
        for (const t of pool) expect(lettersOk(t, letters), `${t.id} на уроке ${lessonNo}`).toBe(true);
      }
    }
    // Пятикласснику не выпадает 1-й класс, на 1-м уроке не выпадает «март»
    const l1 = lettersLearned(stages, stageOf(1));
    for (let seed = 1; seed <= 60; seed++) {
      const t5 = pickPenaltyTask(tasks, seed, 1, { grade: 5, letters: l1 });
      expect(t5.grade).toBeGreaterThanOrEqual(4);
      expect(t5.grade).toBeLessThanOrEqual(5);
      expect(lettersOk(t5, l1)).toBe(true);
    }
    // Анти-повтор: recent и solved исключаются
    const first = pickPenaltyTask(tasks, 77, 1, { grade: 1, letters: l1 });
    const second = pickPenaltyTask(tasks, 77, 1, { grade: 1, letters: l1, recent: [first.id] });
    expect(second.id).not.toBe(first.id);
    const third = pickPenaltyTask(tasks, 77, 1, { grade: 1, letters: l1, solved: [first.id] });
    expect(third.id).not.toBe(first.id);
  });

  it('К10 (074 Т10): все 635 задач проходят checkAnswer(correctInput) и собирают 30 туров Школы для каждого класса 1..8', () => {
    // Ловит: битый эталонный ответ или нехватку задач при сборке любого из 30 туров Школы на реальном банке 635 задач.
    expect(tasks.length).toBeGreaterThanOrEqual(630);
    for (const t of tasks) {
      expect(checkAnswer(t.answer, correctInput(t.answer)), `${t.id} (no=${t.no})`).toBe('correct');
    }
    const allLetters = lettersLearned(yardLessonsJson.stages, 99);
    for (let grade = 1; grade <= 8; grade++) {
      let school = emptySchool();
      for (let n = 1; n <= 30; n++) {
        const plan = tourPlan(school, tasks, grade, n * 17 + grade, { letters: allLetters, trainerDone: ['choice', 'multi', 'fields', 'expr', 'fraction', 'select', 'order', 'match', 'pictures'] });
        expect(plan, `класс ${grade}, тур ${n}`).not.toBeNull();
        const ids = plan!.tasks.map((x) => x.id);
        expect(new Set(ids).size, `дубли в классе ${grade}, туре ${n}`).toBe(ids.length);
        school = {
          ...school,
          solved: [...new Set([...school.solved, ...ids])],
          tours: [...school.tours, { n, kind: plan!.kind, medal: 3, first: ids.length, day: '2026-12-24' }],
        };
      }
    }
  });
});
