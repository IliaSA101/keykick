/**
 * Пакет уроков лиги (060 §2, §5): манифест `pack.json`, файл чисел и материала `lessons.json`, файл текстов
 * `text.<язык>.json`. Проверки рукописные, как у остальных схем: пусто — годен. Глубокий разбор урока
 * (полосы длины, лесенки, буквы) делает движок курса; здесь — форма и связи между файлами пакета.
 */
import { ID_RE } from './ids';

export const ACCESS = ['public', 'closed'] as const;
export type PackAccess = (typeof ACCESS)[number];

export interface PackManifest {
  /** `<курс>.<лига>`, например `ru.yard`. */
  id: string;
  course: string;
  league: string;
  /** `closed` едет в сборку только закрытой редакции (059-Р1). */
  access: PackAccess;
  /** Ревизия пакета: целое, растёт при каждой правке; часть адреса `/packs/<id>/<rev>/`. */
  rev: number;
  /** Версия оболочки, которой хватает для пакета (060-Р5: целое, не semver). */
  shellApi: number;
  files: {
    /** Относительный путь файла уроков внутри папки пакета. */
    lessons: string;
    /** Файлы текстов по языку объяснения. */
    text: Record<string, string>;
    /** Необязательный файл режиссёрских рецептов уроков (Методика keykick v2.4, 073 Т1). */
    recipes?: string;
  };
}

/** Урок в файле уроков: только числа, флаги и материал — тексты в `text.<язык>.json`. */
export interface PackLesson {
  stage: number;
  material: string;
  attacks: number[];
  rows: number;
  g: number;
  c: number;
  warmup: number;
  friendly?: boolean;
  control?: boolean;
  trap?: boolean;
  noWords?: boolean;
  chants?: boolean;
  focus?: string;
  focusWeak?: number;
  wordLen?: [number, number];
}

export interface PackLessons {
  /** Порядок прохождения; длина равна `lessons` лиги в каркасе курса. */
  order: string[];
  /** Ширина строки атаки в знаках. */
  rowWidth: number;
  stages: { n: number; newKeys: string }[];
  ladders: Record<string, string[]>;
  lengthBands: { stages: [number, number]; min: number; max: number }[];
  lessons: Record<string, PackLesson>;
}

/** Тексты одного языка: название и советы урока по id, названия ступеней по номеру. */
export interface PackText {
  lessons: Record<string, { name: string; tip: string | string[] }>;
  stages: Record<string, string>;
}

/** Слот строки в рецепте урока: каноническая строка или пул 2–3 вычитанных строк-дублёров ([0] — канон). */
export type RecipeSlot = string | string[];

/** Режиссёрский рецепт одного урока: разминка, два тайма атак и доп. время. */
export interface PackLessonRecipe {
  rows: number;
  archetype?: string;
  repeatMode?: string;
  warmup: RecipeSlot[][];
  half1: RecipeSlot[][];
  half2: RecipeSlot[][];
  extra: RecipeSlot[];
  /** Паттерны разворота логических слотов (сценарии Кубка v2.5: `'AABBC'`, `'ABABC'`, `'ABCDE'`, `'AABC'`, `'ABAB'`, `'ABCD'`). */
  patterns?: {
    half1: string[];
    half2: string[];
    extra: string;
  };
}

/** Файл рецептов пакета: id урока → рецепт. */
export type PackRecipes = Record<string, PackLessonRecipe>;

/** Пакет целиком, как его отдаёт загрузчик. */
export interface Pack {
  manifest: PackManifest;
  lessons: PackLessons;
  text: Record<string, PackText>;
  recipes?: PackRecipes;
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown, min: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= min;
const filled = (s: unknown): s is string => typeof s === 'string' && s.trim() !== '';
const WORD = /^[a-z0-9-]+$/;
/** Путь внутри папки пакета: без выхода наверх, без корня и обратных слэшей. */
const SAFE_PATH = /^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9._/-]+$/;

/** Проверка манифеста пакета: пусто — годен. */
export function check(x: unknown): string[] {
  if (!isObj(x)) return ['манифест: ожидался объект'];
  const errs: string[] = [];
  if (typeof x.id !== 'string' || !/^[a-z0-9-]+\.[a-z0-9-]+$/.test(x.id)) errs.push('id: ожидалось <курс>.<лига>');
  if (typeof x.course !== 'string' || !WORD.test(x.course)) errs.push('course: ожидалась латиница');
  if (typeof x.league !== 'string' || !WORD.test(x.league)) errs.push('league: ожидалась латиница');
  if (typeof x.id === 'string' && typeof x.course === 'string' && typeof x.league === 'string' && x.id !== `${x.course}.${x.league}`) {
    errs.push('id: должен быть <course>.<league>');
  }
  if (typeof x.access !== 'string' || !(ACCESS as readonly string[]).includes(x.access)) errs.push('access: public или closed');
  if (!isInt(x.rev, 1)) errs.push('rev: ожидалось целое от 1');
  if (!isInt(x.shellApi, 1)) errs.push('shellApi: ожидалось целое от 1');
  const files = x.files;
  if (!isObj(files)) errs.push('files: ожидался объект');
  else {
    if (typeof files.lessons !== 'string' || !SAFE_PATH.test(files.lessons)) errs.push('files.lessons: ожидался путь внутри пакета');
    const text = files.text;
    if (!isObj(text) || Object.keys(text).length === 0) errs.push('files.text: ожидался объект «язык: файл», хотя бы один');
    else {
      for (const [lang, path] of Object.entries(text)) {
        if (!WORD.test(lang)) errs.push(`files.text.${lang}: язык — латиница`);
        if (typeof path !== 'string' || !SAFE_PATH.test(path)) errs.push(`files.text.${lang}: ожидался путь внутри пакета`);
      }
    }
    if (files.recipes !== undefined && (typeof files.recipes !== 'string' || !SAFE_PATH.test(files.recipes))) {
      errs.push('files.recipes: ожидался путь внутри пакета');
    }
  }
  return errs;
}

/** Проверка файла уроков: форма и связи. Числовые границы урока проверяет разбор курса (`parseLeagueLessons`). */
export function checkLessons(x: unknown, packId: string): string[] {
  if (!isObj(x)) return ['уроки: ожидался объект'];
  const errs: string[] = [];
  const order = x.order;
  const lessons = x.lessons;
  if (!Array.isArray(order) || order.length === 0) errs.push('order: ожидался непустой список id');
  else {
    const seen = new Set<string>();
    for (const id of order) {
      if (typeof id !== 'string' || !ID_RE.test(id)) errs.push(`order: id ${String(id)} — не по формату`);
      else if (!id.startsWith(`${packId}.`)) errs.push(`order: id ${id} — вне пакета ${packId}`);
      if (seen.has(String(id))) errs.push(`order: id ${String(id)} повторяется`);
      seen.add(String(id));
    }
  }
  if (!isInt(x.rowWidth, 1)) errs.push('rowWidth: ожидалось целое от 1');
  if (!Array.isArray(x.stages) || x.stages.length === 0) errs.push('stages: ожидался непустой список');
  if (!isObj(x.ladders)) errs.push('ladders: ожидался объект');
  if (!Array.isArray(x.lengthBands) || x.lengthBands.length === 0) errs.push('lengthBands: ожидался непустой список');
  if (!isObj(lessons)) errs.push('lessons: ожидался объект');
  else if (Array.isArray(order)) {
    for (const id of order) if (typeof id === 'string' && !Object.hasOwn(lessons, id)) errs.push(`lessons: нет урока ${id}`);
    for (const id of Object.keys(lessons)) {
      if (!order.includes(id)) errs.push(`lessons: урок ${id} не в order`);
      const l = lessons[id];
      if (!isObj(l)) errs.push(`lessons.${id}: ожидался объект`);
      else if ('name' in l || 'tip' in l) errs.push(`lessons.${id}: тексты — в text.<язык>.json`);
    }
  }
  return errs;
}

/** Проверка файла текстов против порядка уроков: у каждого id имя и совет, у каждой ступени имя. */
export function checkText(x: unknown, order: readonly string[], stageNumbers: readonly number[]): string[] {
  if (!isObj(x)) return ['тексты: ожидался объект'];
  const errs: string[] = [];
  const lessons = x.lessons;
  const stages = x.stages;
  if (!isObj(lessons)) errs.push('lessons: ожидался объект');
  else {
    for (const id of order) {
      const t = lessons[id];
      if (!isObj(t)) errs.push(`lessons.${id}: нет текстов`);
      else {
        if (!filled(t.name)) errs.push(`lessons.${id}.name: пусто`);
        const tips: unknown[] = Array.isArray(t.tip) ? t.tip : [t.tip];
        if (tips.length === 0 || !tips.every(filled)) errs.push(`lessons.${id}.tip: ожидался совет или список советов`);
      }
    }
    for (const id of Object.keys(lessons)) if (!order.includes(id)) errs.push(`lessons.${id}: лишний текст — урока нет в order`);
  }
  if (!isObj(stages)) errs.push('stages: ожидался объект');
  else for (const n of stageNumbers) if (!filled(stages[String(n)])) errs.push(`stages.${n}: нет названия ступени`);
  return errs;
}

/** Проверка одного слота строки рецепта: непустая строка или непустой массив непустых строк ≤ rowWidth. */
function checkSlot(slot: unknown, rowWidth: number, label: string, errs: string[]): void {
  const lines: unknown[] = Array.isArray(slot) ? slot : [slot];
  if (lines.length === 0) {
    errs.push(`${label}: пустой список вариантов`);
    return;
  }
  for (const s of lines) {
    if (!filled(s)) errs.push(`${label}: пустая строка`);
    else if (s.length > rowWidth) errs.push(`${label}: строка длиннее ${rowWidth} зн.`);
  }
}

/** Проверка списка атак (массив массивов слотов). */
function checkBlocks(blocks: unknown, rowWidth: number, label: string, errs: string[], allowEmpty = false): void {
  if (!Array.isArray(blocks) || (!allowEmpty && blocks.length === 0)) {
    errs.push(`${label}: ожидался массив блоков`);
    return;
  }
  for (let i = 0; i < blocks.length; i++) {
    const b: unknown = blocks[i];
    if (!Array.isArray(b) || b.length === 0) errs.push(`${label}[${i}]: ожидался непустой блок строк`);
    else for (let j = 0; j < b.length; j++) checkSlot(b[j], rowWidth, `${label}[${i}][${j}]`, errs);
  }
}

/** Проверка паттерна разворота логических слотов (например `'AABBC'` для 3 слотов и 5 строк). */
function checkPattern(pat: unknown, slotsLen: number, rows: number, label: string, errs: string[]): void {
  if (typeof pat !== 'string' || !/^[A-Z]+$/.test(pat)) {
    errs.push(`${label}: ожидался паттерн из заглавных латинских букв`);
    return;
  }
  if (pat.length !== rows) errs.push(`${label}: длина паттерна (${pat.length}) должна совпадать с rows (${rows})`);
  for (const ch of pat) {
    const idx = ch.charCodeAt(0) - 65;
    if (idx < 0 || idx >= slotsLen) errs.push(`${label}: слот ${ch} вне диапазона 0..${slotsLen - 1}`);
  }
}

/** Проверка списка паттернов тайма против блоков слотов. */
function checkPatternsList(pats: unknown, blocks: unknown, rows: number, label: string, errs: string[]): void {
  if (!Array.isArray(pats) || !Array.isArray(blocks) || pats.length !== blocks.length) {
    errs.push(`${label}: длина должна совпадать с числом атак`);
    return;
  }
  for (let i = 0; i < pats.length; i++) {
    const b: unknown = blocks[i];
    if (Array.isArray(b)) checkPattern(pats[i], b.length, rows, `${label}[${i}]`, errs);
  }
}

/** Проверка одного рецепта (урока или сценария Кубка). */
function checkRecipeEntry(r: unknown, id: string, rowWidth: number, errs: string[]): void {
  if (!isObj(r)) {
    errs.push(`${id}: нет рецепта`);
    return;
  }
  const hasRows = isInt(r.rows, 1);
  if (!hasRows) errs.push(`${id}.rows: ожидалось целое от 1`);
  const rows = hasRows ? (r.rows as number) : 0;
  checkBlocks(r.warmup, rowWidth, `${id}.warmup`, errs, true);
  checkBlocks(r.half1, rowWidth, `${id}.half1`, errs);
  checkBlocks(r.half2, rowWidth, `${id}.half2`, errs);
  if (Array.isArray(r.half1) && r.half1.length !== 3) errs.push(`${id}.half1: ожидалось 3 атаки`);
  if (Array.isArray(r.half2) && r.half2.length !== 3) errs.push(`${id}.half2: ожидалось 3 атаки`);
  if (!Array.isArray(r.extra) || r.extra.length === 0) errs.push(`${id}.extra: ожидался непустой блок строк`);
  else for (let j = 0; j < r.extra.length; j++) checkSlot(r.extra[j], rowWidth, `${id}.extra[${j}]`, errs);
  if (r.patterns === undefined) return;
  if (!isObj(r.patterns)) {
    errs.push(`${id}.patterns: ожидался объект`);
    return;
  }
  checkPatternsList(r.patterns.half1, r.half1, rows, `${id}.patterns.half1`, errs);
  checkPatternsList(r.patterns.half2, r.half2, rows, `${id}.patterns.half2`, errs);
  if (Array.isArray(r.extra)) checkPattern(r.patterns.extra, r.extra.length, rows, `${id}.patterns.extra`, errs);
}

/** Проверка файла рецептов против порядка уроков и ширины строки (допускает ключи Кубка `<курс>.<лига>.cup-<N>`). */
export function checkRecipes(x: unknown, order: readonly string[], rowWidth: number): string[] {
  if (!isObj(x)) return ['рецепты: ожидался объект'];
  const errs: string[] = [];
  const prefix = order[0]?.split('.').slice(0, 2).join('.') ?? '';
  const cupRe = prefix !== '' ? new RegExp(`^${prefix.replace('.', '\\.')}\\.cup-\\d+$`) : null;
  const isCupKey = (id: string): boolean => cupRe !== null && cupRe.test(id);
  for (const id of order) checkRecipeEntry(x[id], id, rowWidth, errs);
  for (const id of Object.keys(x)) {
    if (order.includes(id)) continue;
    if (isCupKey(id)) checkRecipeEntry(x[id], id, rowWidth, errs);
    else errs.push(`${id}: лишний рецепт — урока нет в order`);
  }
  return errs;
}
