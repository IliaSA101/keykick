/**
 * Генераторы числовых задач (ТЗ-6.12, Момент 7): 15 параметрических шаблонов для классов 1–8 и разных линий.
 * Семя приходит снаружи, поэтому по одному семени — одна задача (в тесте повторяется). Условие собирает i18n по имени
 * шаблона (`template`) и числам (`nums`), здесь только числа, метаданные (`grade`, `line`) и ответ.
 */
import { createRandom, randomInt } from '../random';
import type { ExprAnswer, IntegerAnswer } from './answers';
import type { Task, TaskLevel } from './tasks';

/** Целое в [lo, hi] включительно. */
const int = (rnd: () => number, lo: number, hi: number): number => lo + randomInt(rnd, hi - lo + 1);

/** 15 параметрических шаблонов олимпиадных задач по классам 1–8. */
export const genTemplates = [
  'round-robin',
  'field-area',
  'points',
  'balls-sum',
  'cones-diff',
  'bench-seats',
  'goals-diff',
  'fence-posts',
  'clock-match',
  'perimeter-rect',
  'cut-rope',
  'relay-time',
  'kit-combos',
  'avg-goals',
  'speed-meet',
] as const;
export type GenTemplate = (typeof genTemplates)[number];

/** Сгенерированная задача: числа условия, класс, линия темы, ответ и шаги решения числами. */
export interface GeneratedTask {
  template: GenTemplate;
  nums: readonly number[];
  grade: number;
  line: string;
  answer: IntegerAnswer | ExprAnswer;
  /** Шаги решения числами, например «6 · 5 = 30; 30 : 2 = 15». */
  steps: string;
}

/** Круговой турнир из n команд: n · (n − 1) : 2 матчей. nums = [n]. */
function roundRobin(rnd: () => number): GeneratedTask {
  const n = int(rnd, 4, 12);
  const value = (n * (n - 1)) / 2;
  return { template: 'round-robin', nums: [n], grade: 5, line: 'comb', answer: { kind: 'integer', value }, steps: `${n} · ${n - 1} = ${n * (n - 1)}; ${n * (n - 1)} : 2 = ${value}` };
}

/** Поле: ширина w, длина на k больше; поля выражения «w × (w + k) = S». nums = [w, k]. */
function fieldArea(rnd: () => number): GeneratedTask {
  const w = int(rnd, 3, 9);
  const k = int(rnd, 2, 4);
  const s = w * (w + k);
  return {
    template: 'field-area',
    nums: [w, k],
    grade: 4,
    line: 'geom',
    answer: { kind: 'expr', parts: [null, '×', '(', null, `+ ${k}`, ')', '=', null], values: [w, w, s] },
    steps: `${w} + ${k} = ${w + k}; ${w} · ${w + k} = ${s}`,
  };
}

/** Очки: w побед по 3 и d ничьих по 1. nums = [w, d]. */
function points(rnd: () => number): GeneratedTask {
  const w = int(rnd, 2, 7);
  const d = int(rnd, 1, 4);
  const value = 3 * w + d;
  return { template: 'points', nums: [w, d], grade: 3, line: 'sport', answer: { kind: 'integer', value }, steps: `3 · ${w} = ${3 * w}; ${3 * w} + ${d} = ${value}` };
}

/** 1 кл.: в корзине a белых и b красных мячей — сколько всего. nums = [a, b]. */
function ballsSum(rnd: () => number): GeneratedTask {
  const a = int(rnd, 2, 9);
  const b = int(rnd, 2, 9);
  const value = a + b;
  return { template: 'balls-sum', nums: [a, b], grade: 1, line: 'arith', answer: { kind: 'integer', value }, steps: `${a} + ${b} = ${value}` };
}

/** 1 кл.: стояло a фишек, b убрали — сколько осталось. nums = [a, b]. */
function conesDiff(rnd: () => number): GeneratedTask {
  const a = int(rnd, 7, 18);
  const b = int(rnd, 2, a - 2);
  const value = a - b;
  return { template: 'cones-diff', nums: [a, b], grade: 1, line: 'arith', answer: { kind: 'integer', value }, steps: `${a} − ${b} = ${value}` };
}

/** 2 кл.: r скамеек по s мест на каждой — сколько всего мест. nums = [r, s]. */
function benchSeats(rnd: () => number): GeneratedTask {
  const r = int(rnd, 2, 6);
  const s = int(rnd, 3, 7);
  const value = r * s;
  return { template: 'bench-seats', nums: [r, s], grade: 2, line: 'arith', answer: { kind: 'integer', value }, steps: `${r} · ${s} = ${value}` };
}

/** 2 кл.: в 1-м тайме забили a голов, во 2-м на b больше — сколько всего. nums = [a, b]. */
function goalsDiff(rnd: () => number): GeneratedTask {
  const a = int(rnd, 2, 7);
  const b = int(rnd, 1, 5);
  const second = a + b;
  const value = a + second;
  return { template: 'goals-diff', nums: [a, b], grade: 2, line: 'sport', answer: { kind: 'integer', value }, steps: `${a} + ${b} = ${second}; ${a} + ${second} = ${value}` };
}

/** 3 кл.: n столбиков вдоль дорожки через каждые d метров — расстояние от 1-го до последнего. nums = [n, d]. */
function fencePosts(rnd: () => number): GeneratedTask {
  const n = int(rnd, 4, 11);
  const d = int(rnd, 2, 6);
  const value = (n - 1) * d;
  return { template: 'fence-posts', nums: [n, d], grade: 3, line: 'logic', answer: { kind: 'integer', value }, steps: `${n} − 1 = ${n - 1}; ${n - 1} · ${d} = ${value}` };
}

/** 3 кл.: 2 тайма по t минут и перерыв b минут — сколько минут длится матч. nums = [t, b]. */
function clockMatch(rnd: () => number): GeneratedTask {
  const t = int(rnd, 15, 45);
  const b = int(rnd, 5, 15);
  const value = 2 * t + b;
  return { template: 'clock-match', nums: [t, b], grade: 3, line: 'time', answer: { kind: 'integer', value }, steps: `2 · ${t} = ${2 * t}; ${2 * t} + ${b} = ${value}` };
}

/** 4 кл.: периметр прямоугольного поля со сторонами a и b метров. nums = [a, b]. */
function perimeterRect(rnd: () => number): GeneratedTask {
  const a = int(rnd, 6, 18);
  const b = int(rnd, 4, 14);
  const value = 2 * (a + b);
  return { template: 'perimeter-rect', nums: [a, b], grade: 4, line: 'geom', answer: { kind: 'integer', value }, steps: `${a} + ${b} = ${a + b}; 2 · ${a + b} = ${value}` };
}

/** 5 кл.: k лент разрезали на m частей каждую — сколько разрезов сделали. nums = [k, m]. */
function cutRope(rnd: () => number): GeneratedTask {
  const k = int(rnd, 2, 6);
  const m = int(rnd, 3, 8);
  const value = k * (m - 1);
  return { template: 'cut-rope', nums: [k, m], grade: 5, line: 'logic', answer: { kind: 'integer', value }, steps: `${m} − 1 = ${m - 1}; ${k} · ${m - 1} = ${value}` };
}

/** 6 кл.: бегун бежит d метров со скоростью v м/с — сколько секунд в пути. nums = [d, v]. */
function relayTime(rnd: () => number): GeneratedTask {
  const v = int(rnd, 4, 9);
  const t = int(rnd, 6, 20);
  const d = v * t;
  return { template: 'relay-time', nums: [d, v], grade: 6, line: 'time', answer: { kind: 'integer', value: t }, steps: `${d} : ${v} = ${t}` };
}

/** 6 кл.: s футболок и p шорт — сколько разных комплектов формы. nums = [s, p]. */
function kitCombos(rnd: () => number): GeneratedTask {
  const s = int(rnd, 3, 8);
  const p = int(rnd, 2, 6);
  const value = s * p;
  return { template: 'kit-combos', nums: [s, p], grade: 6, line: 'comb', answer: { kind: 'integer', value }, steps: `${s} · ${p} = ${value}` };
}

/** 7 кл.: среднее число голов за 4 матча (сумма кратна 4). nums = [g1, g2, g3, g4]. */
function avgGoals(rnd: () => number): GeneratedTask {
  const avg = int(rnd, 2, 6);
  const d1 = int(rnd, -1, 2);
  const d2 = int(rnd, -1, 2);
  const g1 = Math.max(0, avg + d1);
  const g2 = Math.max(0, avg + d2);
  const g3 = Math.max(0, avg - d1);
  const g4 = 4 * avg - g1 - g2 - g3;
  const sum = g1 + g2 + g3 + g4;
  return { template: 'avg-goals', nums: [g1, g2, g3, g4], grade: 7, line: 'arith', answer: { kind: 'integer', value: avg }, steps: `${g1} + ${g2} + ${g3} + ${g4} = ${sum}; ${sum} : 4 = ${avg}` };
}

/** 8 кл.: два бегуна навстречу друг другу со скоростями v1 и v2 м/с на расстоянии d м — время встречи. nums = [d, v1, v2]. */
function speedMeet(rnd: () => number): GeneratedTask {
  const v1 = int(rnd, 3, 7);
  const v2 = int(rnd, 4, 8);
  const t = int(rnd, 5, 18);
  const d = (v1 + v2) * t;
  return { template: 'speed-meet', nums: [d, v1, v2], grade: 8, line: 'time', answer: { kind: 'integer', value: t }, steps: `${v1} + ${v2} = ${v1 + v2}; ${d} : ${v1 + v2} = ${t}` };
}

const makers: Record<GenTemplate, (rnd: () => number) => GeneratedTask> = {
  'round-robin': roundRobin,
  'field-area': fieldArea,
  points,
  'balls-sum': ballsSum,
  'cones-diff': conesDiff,
  'bench-seats': benchSeats,
  'goals-diff': goalsDiff,
  'fence-posts': fencePosts,
  'clock-match': clockMatch,
  'perimeter-rect': perimeterRect,
  'cut-rope': cutRope,
  'relay-time': relayTime,
  'kit-combos': kitCombos,
  'avg-goals': avgGoals,
  'speed-meet': speedMeet,
};

/** Задача по шаблону и семени: числа, метаданные и ответ; повторимо. */
export function generateTask(template: GenTemplate, seed: number): GeneratedTask {
  return makers[template](createRandom(seed));
}

/** Классы для каждого из 15 шаблонов (для возрастного подбора страховочного резерва). */
const TEMPLATE_GRADE: Record<GenTemplate, number> = {
  'balls-sum': 1,
  'cones-diff': 1,
  'bench-seats': 2,
  'goals-diff': 2,
  points: 3,
  'fence-posts': 3,
  'clock-match': 3,
  'field-area': 4,
  'perimeter-rect': 4,
  'round-robin': 5,
  'cut-rope': 5,
  'relay-time': 6,
  'kit-combos': 6,
  'avg-goals': 7,
  'speed-meet': 8,
};

/** Шаблоны, подходящие под возрастной коридор класса `grade` (`null` — стартовый коридор 3–4 кл.). */
export function genTemplatesForGrade(grade: number | null): readonly GenTemplate[] {
  const hi = grade ?? 4;
  const lo = Math.max(1, hi - 1);
  const strict = genTemplates.filter((t) => TEMPLATE_GRADE[t] >= lo && TEMPLATE_GRADE[t] <= hi);
  if (strict.length > 0) return strict;
  const upTo = genTemplates.filter((t) => TEMPLATE_GRADE[t] <= hi);
  return upTo.length > 0 ? upTo : genTemplates;
}

/** Сборка полноценной `Task` из сгенерированной задачи; текст условия передаётся снаружи (из i18n). */
export function buildGeneratedTask(g: GeneratedTask, seed: number, text: string): Task {
  const level: TaskLevel = g.grade <= 2 ? 1 : g.grade <= 5 ? 2 : 3;
  return {
    id: `gen.${g.template}.${seed >>> 0}`,
    no: 0,
    text,
    answer: g.answer,
    solution: g.steps,
    level,
    verified: true,
    grade: g.grade,
    line: g.line,
  };
}

/** Детерминированный выбор и сборка резервной задачи по классу и семени (без `Math.random` и без текстов в движке). */
export function pickGeneratedTask(grade: number | null, seed: number, format: (g: GeneratedTask) => string): Task {
  const list = genTemplatesForGrade(grade);
  const rnd = createRandom(seed >>> 0);
  const tpl = list[randomInt(rnd, list.length)] ?? genTemplates[0];
  const g = generateTask(tpl, (seed ^ 0x5bd1e995) >>> 0);
  return buildGeneratedTask(g, seed, format(g));
}
