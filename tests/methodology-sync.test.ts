/**
 * Автостраж синхронизации Методики keykick v2.5 (075 Т1, Орг-момент п. 5, Момент 5 ч. 3):
 * сверяет 1:1 все 32 урока Двора, 7 матчей Кубка и «Минуту тренера» (`rows, attacks, g, c, saves, maxErr3`)
 * между боевым кодом `src/`, аналитической моделью `docs/analysis/a6-lessons-v21.json` и живым листом `seeloop-live/А/a6.json`.
 * Безопасен для `ci-pub` (где `docs/` и `seeloop-live/` вырезаны `publish-exclude.txt`): перед чтением проверяет `fs.existsSync(...)`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import matchCfg from '../src/content/match.json';
import type { PackLessonRecipe, RecipeSlot } from '../src/content/schema/pack';
import { coachLesson } from '../src/engine/coach/minute';
import { CUP_BOOST, cupLesson, extraTime } from '../src/engine/cup/lesson';
import { anchorOf, ROUND_KEYS } from '../src/engine/cup/rounds';
import { emptyForm } from '../src/engine/form/rank';
import { starCeiling } from '../src/engine/match/stars';
import { makeCourseHalf } from '../src/engine/plan/attack';
import { slotVariants } from '../src/engine/plan/recipes';
import { courseLessons, dictionary, keymap } from './course/yard';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS_DIR = path.join(ROOT, 'docs');
const SEELOOP_LIVE_DIR = path.join(ROOT, 'seeloop-live');
const V21_PATH = path.join(DOCS_DIR, 'analysis', 'a6-lessons-v21.json');
const A6_PATH = path.join(SEELOOP_LIVE_DIR, 'А', 'a6.json');
const A2_PATH = path.join(SEELOOP_LIVE_DIR, 'А', 'a2.json');

/**
 * Читает JSON-артефакт Методики: если родительская папка (`docs/` или `seeloop-live/`) вырезана в `ci-pub`,
 * возвращает `null`; если папка присутствует (`dev`), требует наличия самого файла (не замолкает при случайном удалении).
 */
export function loadDevJsonOrNull<T>(parentDirPath: string, filePath: string): T | null {
  if (!fs.existsSync(parentDirPath)) return null;
  if (!fs.existsSync(filePath)) {
    throw new Error(`Папка ${path.basename(parentDirPath)}/ присутствует, но отсутствует обязательный файл Методики: ${filePath}`);
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

/** Демонстрационные пары слабых клавиш раундов А6.К1–К7 на листах Методики v2.5. */
const CUP_SHOWCASE_WEAK = ['ыд', 'фж', 'пр', 'жэ', 'ыф', 'рэ', 'ыэ'] as const;

interface V21Lesson {
  id: string;
  n: number;
  rows: number;
  rowWidth: number;
  weak: string[];
  attacks: number[];
  g: number;
  c: number;
  saves: number;
  maxErr3: number;
  half1: { rows: string[] }[];
  half2: { rows: string[] }[];
}

interface V21CupMatch {
  code: string;
  num: string;
  anchor: number;
  ko: boolean;
  rows: number;
  rowWidth: number;
  weak: string[];
  attacks: number[];
  g: number;
  c: number;
  saves: number;
  maxErr3: number;
  half1: { rows: string[] }[];
  half2: { rows: string[] }[];
}

interface V21CoachMinute {
  code: string;
  afterLesson: number;
  hardKeys: string[];
  durationSec: number;
  coinsPerCorrect: number;
  rowWidth: number;
  steps: { step: number; kind: string; line: string }[];
}

export interface V21Doc {
  seed: number;
  lessons: V21Lesson[];
  cupMatches: V21CupMatch[];
  coachMinute: V21CoachMinute;
}

export interface A6Board {
  code: string;
  title: string;
  body: unknown[];
}

export interface A6Sheet {
  code: string;
  boards: A6Board[];
}

/** Собирает все текстовые строки живой доски Seeloop в один массив для точной проверки чипов и карточек. */
function collectBoardTexts(node: unknown, out: string[] = []): string[] {
  if (typeof node === 'string') {
    out.push(node);
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectBoardTexts(item, out);
    return out;
  }
  if (node !== null && typeof node === 'object') {
    const rec = node as Record<string, unknown>;
    if ('t' in rec) {
      if (typeof rec.t === 'string') out.push(rec.t);
      else if (Array.isArray(rec.t)) {
        const joined = rec.t
          .map((part) => (typeof part === 'string' ? part : typeof (part as { t?: unknown })?.t === 'string' ? (part as { t: string }).t : ''))
          .join('');
        out.push(joined);
      }
    }
    if ('items' in rec) collectBoardTexts(rec.items, out);
    if ('body' in rec) collectBoardTexts(rec.body, out);
    if ('head' in rec) collectBoardTexts(rec.head, out);
    if ('rows' in rec) collectBoardTexts(rec.rows, out);
  }
  return out;
}

/** Формирует эталонные строки шариков запаса и человеческих интервалов ошибок по порогам `(g, c)`. */
export function expectedReserveStrings(g: number, c: number): { balls: string; intervals: string } {
  const saves = Math.max(0, c - g - 1);
  const balls = saves > 0 ? `${'⚽'.repeat(g + 1)} | ${'●'.repeat(saves)}` : '⚽'.repeat(g + 1);
  const goalPart = `${g === 0 ? '0' : `0–${g}`} гол`;
  const savePart = saves > 0 ? ` · ${saves === 1 ? String(g + 1) : `${g + 1}–${c - 1}`} сейв` : '';
  return { balls, intervals: `${goalPart}${savePart} · ${c}+ нам` };
}

/** Ожидаемые пороги классической шкалы Методики v2.5 по числу строк атаки. */
function classicScaleOf(rows: number): { g: number; c: number; saves: number; maxErr3: number } {
  if (rows === 1) return { g: 0, c: 3, saves: 2, maxErr3: 2 };
  if (rows === 2) return { g: 1, c: 4, saves: 2, maxErr3: 3 };
  if (rows === 3) return { g: 1, c: 5, saves: 3, maxErr3: 4 };
  if (rows === 4) return { g: 2, c: 5, saves: 2, maxErr3: 5 };
  return { g: 2, c: 6, saves: 3, maxErr3: 6 };
}

/** Выбирает лучший дублёр слота рецепта по числу попаданий слабых клавиш `weak` (первый при равенстве). */
function pickBestSlotByWeak(slot: RecipeSlot, weakSet: ReadonlySet<string>): string {
  const variants = slotVariants(slot);
  let best = variants[0] ?? '';
  let bestHits = -1;
  for (const line of variants) {
    let hits = 0;
    for (const ch of line) if (weakSet.has(ch)) hits++;
    if (hits > bestHits) {
      bestHits = hits;
      best = line;
    }
  }
  return best;
}

/** Вычисляет фактические длины 3 атак Кубка из боевого `cl.recipe` (`recipes.json`) по паре слабых клавиш `weak`. */
function cupRecipeAttacksOf(recipe: PackLessonRecipe, weak: string): { attacks: number[]; h1Rows: string[][]; h2Rows: string[][] } {
  const weakSet = new Set([...weak]);
  const expand = (blocks: RecipeSlot[][], patterns: readonly string[] | undefined): string[][] =>
    blocks.map((block, bi) => {
      const picked = block.map((slot) => pickBestSlotByWeak(slot, weakSet));
      const pat = patterns?.[bi];
      return pat ? [...pat].map((ch) => picked[ch.charCodeAt(0) - 65] ?? picked[0] ?? '') : picked;
    });
  const h1Rows = expand(recipe.half1, recipe.patterns?.half1);
  const h2Rows = expand(recipe.half2, recipe.patterns?.half2);
  const attacks = h1Rows.map((rows, i) => Math.max(rows.join(' ').length, (h2Rows[i] ?? []).join(' ').length));
  return { attacks, h1Rows, h2Rows };
}

/**
 * Сверяет инварианты Методики v2.5 в `src/` и (при наличии `v21` / `a6` / `a2`) их 1:1 совпадение с аналитическими файлами.
 * Возвращает список найденных расхождений (`[]` — полная синхронизация).
 */
export function checkMethodologySync(opts: { v21?: V21Doc | null; a6?: A6Sheet | null; a2?: A6Sheet | null } = {}): string[] {
  const issues: string[] = [];
  const { v21 = null, a6 = null, a2 = null } = opts;
  const boardsByCode = new Map<string, string[]>();
  if (a6) {
    for (const b of a6.boards) boardsByCode.set(b.code, collectBoardTexts(b));
  }
  const a2BoardsByCode = new Map<string, string[]>();
  if (a2) {
    for (const b of a2.boards) a2BoardsByCode.set(b.code, collectBoardTexts(b));
  }

  // 1. Все 32 урока Двора в боевом src/
  if (courseLessons.length !== 32) issues.push(`src: ожидалось 32 урока Двора, найдено ${courseLessons.length}`);
  if (v21 && v21.lessons.length !== 32) issues.push(`v21: ожидалось 32 урока, найдено ${v21.lessons.length}`);

  for (const [idx, l] of courseLessons.entries()) {
    const n = idx + 1;
    if (l.n !== n) issues.push(`src ур.${n}: неверный номер ${l.n}`);
    if (l.attacks.length !== 3) issues.push(`src ур.${l.n}: ожидалось 3 атаки в тайм, получено ${l.attacks.length}`);
    const scale = classicScaleOf(l.rows);
    const saves = l.c - l.g - 1;
    const maxErr3 = starCeiling(l.rows, 'classic');
    if (l.g !== scale.g || l.c !== scale.c || saves !== scale.saves || maxErr3 !== scale.maxErr3) {
      issues.push(
        `src ур.${l.n} (${l.rows} стр.): ожидалось g/c=${scale.g}/${scale.c}, saves=${scale.saves}, maxErr3=${scale.maxErr3}; получено ${l.g}/${l.c}, saves=${saves}, maxErr3=${maxErr3}`,
      );
    }

    if (v21) {
      const vl = v21.lessons[idx];
      if (!vl) {
        issues.push(`v21: отсутствует урок ${l.n}`);
      } else {
        if (vl.id !== l.id || vl.n !== l.n) issues.push(`v21 ур.${l.n}: id/n ${vl.id}#${vl.n} !== ${l.id}#${l.n}`);
        if (vl.rows !== l.rows || vl.rowWidth !== l.rowWidth) {
          issues.push(`v21 ур.${l.n}: rows/rowWidth ${vl.rows}×${vl.rowWidth} !== src ${l.rows}×${l.rowWidth}`);
        }
        if (JSON.stringify(vl.attacks) !== JSON.stringify(l.attacks)) {
          issues.push(`v21 ур.${l.n}: attacks ${JSON.stringify(vl.attacks)} !== src ${JSON.stringify(l.attacks)}`);
        }
        if (vl.g !== l.g || vl.c !== l.c || vl.saves !== saves || vl.maxErr3 !== maxErr3) {
          issues.push(
            `v21 ур.${l.n}: g/c/saves/maxErr3 ${vl.g}/${vl.c}/${vl.saves}/${vl.maxErr3} !== src ${l.g}/${l.c}/${saves}/${maxErr3}`,
          );
        }
        if (vl.half1.length !== 3 || vl.half2.length !== 3) {
          issues.push(`v21 ур.${l.n}: таймы ${vl.half1.length}/${vl.half2.length} атак !== 3/3`);
        }
      }
    }

    if (a6) {
      const code = `А6.${String(l.n).padStart(2, '0')}`;
      const texts = boardsByCode.get(code);
      if (!texts) {
        issues.push(`a6: отсутствует доска ${code}`);
      } else {
        const { balls, intervals } = expectedReserveStrings(l.g, l.c);
        const wantChipMain = `${balls} · ★★★ ≤ ${maxErr3} ош.`;
        const wantAttacks = l.attacks.join(' · ');
        if (!texts.includes(wantChipMain)) issues.push(`a6 ${code}: нет чипа шариков «${wantChipMain}»`);
        if (!texts.includes(intervals)) issues.push(`a6 ${code}: нет строки интервалов «${intervals}»`);
        if (!texts.includes(wantAttacks)) issues.push(`a6 ${code}: нет строки атак «${wantAttacks}»`);
        if (!texts.some((t) => t.startsWith(`в ${l.rows} строк`) && t.endsWith(`по ${l.rowWidth} зн.`))) {
          issues.push(`a6 ${code}: нет подписи строк «в ${l.rows} строк… по ${l.rowWidth} зн.»`);
        }
      }
    }
  }

  // 2. Все 7 матчей Кубка Двора
  const expectedAnchors = [9, 14, 18, 21, 24, 28, 32];
  const actualAnchors = ROUND_KEYS.map((r) => anchorOf(r));
  if (JSON.stringify(actualAnchors) !== JSON.stringify(expectedAnchors)) {
    issues.push(`src Кубок: якоря ${JSON.stringify(actualAnchors)} !== ${JSON.stringify(expectedAnchors)}`);
  }
  if (v21 && v21.cupMatches.length !== 7) issues.push(`v21: ожидалось 7 матчей Кубка, найдено ${v21.cupMatches.length}`);

  const form = emptyForm();
  for (const [idx, round] of ROUND_KEYS.entries()) {
    const anchor = anchorOf(round);
    const base = courseLessons.find((l) => l.n === anchor);
    const cl = cupLesson(anchor, courseLessons, form);
    if (!cl || !base || !cl.recipe) {
      issues.push(`src Кубок К${idx + 1}: cupLesson(${anchor}) или cupRecipe отсутствуют`);
      continue;
    }
    const ko = extraTime(round);
    const wantRows = anchor === 28 ? 4 : 5;
    const scale = classicScaleOf(wantRows);
    const saves = cl.c - cl.g - 1;
    const maxErr3 = starCeiling(cl.rows, 'classic');
    const wantBoostAttacks = base.attacks.map((a) => Math.round(a * CUP_BOOST));
    if (
      JSON.stringify(cl.attacks) !== JSON.stringify(wantBoostAttacks) ||
      cl.rows !== wantRows ||
      cl.g !== scale.g ||
      cl.c !== scale.c ||
      saves !== scale.saves ||
      maxErr3 !== scale.maxErr3
    ) {
      issues.push(
        `src Кубок К${idx + 1} (ур.${anchor}): rows=${cl.rows}, attacks=${JSON.stringify(cl.attacks)}, g/c=${cl.g}/${cl.c}, saves=${saves}, maxErr3=${maxErr3}`,
      );
    }
    const showcaseWeak = v21?.cupMatches[idx]?.weak.join('') ?? CUP_SHOWCASE_WEAK[idx] ?? '';
    const { attacks: recipeAttacks, h1Rows, h2Rows } = cupRecipeAttacksOf(cl.recipe, showcaseWeak);

    if (v21) {
      const vm = v21.cupMatches[idx];
      const code = `А6.К${idx + 1}`;
      if (!vm) {
        issues.push(`v21: отсутствует матч Кубка ${code}`);
      } else {
        if (vm.code !== code || vm.anchor !== anchor || vm.ko !== ko) {
          issues.push(`v21 ${code}: code/anchor/ko ${vm.code}/${vm.anchor}/${vm.ko} !== ${code}/${anchor}/${ko}`);
        }
        if (vm.rows !== cl.rows || JSON.stringify(vm.attacks) !== JSON.stringify(recipeAttacks)) {
          issues.push(`v21 ${code}: rows/attacks ${vm.rows}/${JSON.stringify(vm.attacks)} !== src ${cl.rows}/${JSON.stringify(recipeAttacks)}`);
        }
        if (
          JSON.stringify(vm.half1.map((a) => a.rows)) !== JSON.stringify(h1Rows) ||
          JSON.stringify(vm.half2.map((a) => a.rows)) !== JSON.stringify(h2Rows)
        ) {
          issues.push(`v21 ${code}: строки таймов half1/half2 расходятся с боевым cupRecipe в src`);
        }
        if (vm.g !== cl.g || vm.c !== cl.c || vm.saves !== saves || vm.maxErr3 !== maxErr3) {
          issues.push(
            `v21 ${code}: g/c/saves/maxErr3 ${vm.g}/${vm.c}/${vm.saves}/${vm.maxErr3} !== src ${cl.g}/${cl.c}/${saves}/${maxErr3}`,
          );
        }
        if (vm.half1.length !== 3 || vm.half2.length !== 3) {
          issues.push(`v21 ${code}: таймы ${vm.half1.length}/${vm.half2.length} атак !== 3/3`);
        }
      }
    }

    if (a6) {
      const code = `А6.К${idx + 1}`;
      const texts = boardsByCode.get(code);
      if (!texts) {
        issues.push(`a6: отсутствует доска ${code}`);
      } else {
        const { balls, intervals } = expectedReserveStrings(cl.g, cl.c);
        const wantChipMain = `${balls} · ★★★ ≤ ${maxErr3} ош.`;
        if (!texts.includes(wantChipMain)) issues.push(`a6 ${code}: нет чипа шариков «${wantChipMain}»`);
        if (!texts.includes(intervals)) issues.push(`a6 ${code}: нет строки интервалов «${intervals}»`);
        if (!texts.includes(recipeAttacks.join(' · '))) issues.push(`a6 ${code}: нет строки атак «${recipeAttacks.join(' · ')}»`);
        if (!texts.includes(`3 атаки × ${cl.rows} стр. по ${cl.rowWidth} зн.`)) {
          issues.push(`a6 ${code}: нет строки «3 атаки × ${cl.rows} стр. по ${cl.rowWidth} зн.»`);
        }
      }
    }
  }

  // 3. «Минута тренера» (А6.МТ)
  const durationSec = matchCfg.coach.ms / 1000;
  if (durationSec !== 60 || matchCfg.coach.keys !== 2 || matchCfg.coinPer !== 20) {
    issues.push(`src Минута тренера: ms=${matchCfg.coach.ms}, keys=${matchCfg.coach.keys}, coinPer=${matchCfg.coinPer}`);
  }
  const lesson10 = courseLessons.find((l) => l.n === 10);
  if (!lesson10) {
    issues.push('src Минута тренера: не найден урок 10');
  } else {
    const hardKeys = 'до';
    const wantMaterials = ['pairs', 'combos', 'words'] as const;
    const seed = v21?.seed ?? 1;
    const generatedLines: string[] = [];
    for (let step = 0; step < 6; step++) {
      const cl = coachLesson(lesson10, hardKeys, step, dictionary);
      if (cl.recipe !== undefined || cl.rows !== 1 || JSON.stringify(cl.attacks) !== JSON.stringify([lesson10.rowWidth])) {
        issues.push(`src Минута тренера шаг ${step + 1}: recipe/rows/attacks нарушены`);
      }
      if (cl.material !== wantMaterials[step % 3]) {
        issues.push(`src Минута тренера шаг ${step + 1}: material ${cl.material} !== ${wantMaterials[step % 3]}`);
      }
      const line = makeCourseHalf(cl, dictionary, keymap, seed + step, undefined, false)[0] ?? '';
      if (line.length === 0 || line.length > lesson10.rowWidth) {
        issues.push(`src Минута тренера шаг ${step + 1}: длина строки ${line.length} вне 1..${lesson10.rowWidth}`);
      }
      generatedLines.push(line);
    }

    if (v21) {
      const cm = v21.coachMinute;
      if (
        cm.code !== 'А6.МТ' ||
        cm.afterLesson !== 10 ||
        cm.durationSec !== durationSec ||
        cm.coinsPerCorrect !== matchCfg.coinPer ||
        cm.hardKeys.join('') !== hardKeys ||
        cm.rowWidth !== lesson10.rowWidth
      ) {
        issues.push('v21 А6.МТ: расхождение метаданных Минуты тренера с src');
      }
      const v21Lines = cm.steps.map((s) => s.line);
      if (JSON.stringify(v21Lines) !== JSON.stringify(generatedLines)) {
        issues.push(`v21 А6.МТ: строки шагов ${JSON.stringify(v21Lines)} !== src ${JSON.stringify(generatedLines)}`);
      }
    }

    if (a6) {
      const texts = boardsByCode.get('А6.МТ');
      if (!texts) {
        issues.push('a6: отсутствует доска А6.МТ');
      } else {
        if (!texts.includes(`${durationSec} с до конца строки`)) issues.push('a6 А6.МТ: нет таймера 60 с');
        if (!texts.includes(`1 строка ≤ ${lesson10.rowWidth} зн.`)) issues.push('a6 А6.МТ: нет формата 1 строка ≤ 29 зн.');
        if (!texts.includes(`1 монета / ${matchCfg.coinPer} верных`)) issues.push('a6 А6.МТ: нет награды 1 монета / 20 верных');
        for (const line of generatedLines) {
          if (!texts.includes(line)) issues.push(`a6 А6.МТ: на доске нет эталонной строки «${line}»`);
        }
      }
    }
  }

  // 4. Вводная А6.00, отсутствие старых сухих дробей v2.4 на А6.01..32 и лист А2
  if (a6) {
    const introTexts = boardsByCode.get('А6.00');
    if (!introTexts) {
      issues.push('a6: отсутствует вводная доска А6.00');
    } else if (!introTexts.some((t) => t.includes('⚽⚽ | ●●●') && t.includes('0–1 гол · 2–4 сейв · 5+ нам'))) {
      issues.push('a6 А6.00: во вводной нет шариков ⚽⚽ | ●●● с человеческими интервалами');
    }
    const staleRe = /(?:3\/6|0\s*\/\s*3|1\s+\/\s+4|3×2,\s*1\/4|3×3,\s*2\/5)/;
    for (let n = 1; n <= 32; n++) {
      const code = `А6.${String(n).padStart(2, '0')}`;
      const texts = boardsByCode.get(code) ?? [];
      const stale = texts.find((t) => staleRe.test(t));
      if (stale) issues.push(`a6 ${code}: устаревшая дробь порога v2.4 в тексте «${stale}»`);
    }
  }
  if (a2) {
    const a201 = a2BoardsByCode.get('А2.01');
    const a208 = a2BoardsByCode.get('А2.08');
    if (!a201 || !a201.some((t) => t.includes('0–1 гол · 2–4 сейв · 5+ нам'))) {
      issues.push('a2 А2.01: нет человеческих интервалов шариков в паспорте Методики');
    }
    if (!a208 || !a208.some((t) => t.includes('⚽⚽⚽ | ●●● (0–2 гол · 3–5 сейв · 6+ нам)'))) {
      issues.push('a2 А2.08: нет шариков и интервалов Кубка в сводной таблице');
    }
  }

  return issues;
}

describe('К1 075-Т1: синхронизация Методики v2.5 (src ↔ a6-lessons-v21.json ↔ seeloop-live/А/{a6,a2}.json)', () => {
  const v21 = loadDevJsonOrNull<V21Doc>(DOCS_DIR, V21_PATH);
  const a6 = loadDevJsonOrNull<A6Sheet>(SEELOOP_LIVE_DIR, A6_PATH);
  const a2 = loadDevJsonOrNull<A6Sheet>(SEELOOP_LIVE_DIR, A2_PATH);

  it('К1 075-Т1: все 32 урока, 7 матчей Кубка и Минута тренера совпадают 1:1 между боевым src и листами А6/А2', () => {
    // Ловит: тихий рассинхрон порогов g/c, сейвов, потолка ★★★, числа строк/атак или строк Минуты тренера между src/ и А6/А2.
    expect(checkMethodologySync({ v21, a6, a2 })).toEqual([]);
  });

  it('К13 К1 075-Т1: в срезе ci-pub без папок docs/ и seeloop-live/ возвращает null, но при наличии папки требует существования файла', () => {
    // Ловит: падение CI открытого репозитория (ci-pub) без папок docs/ и seeloop-live/, а также молчаливое отключение проверки при удалении файла в dev.
    expect(loadDevJsonOrNull(path.join(ROOT, '__ci_pub_no_docs__'), V21_PATH)).toBeNull();
    if (fs.existsSync(DOCS_DIR)) {
      expect(() => loadDevJsonOrNull(DOCS_DIR, path.join(DOCS_DIR, '__missing_v21__.json'))).toThrow(/отсутствует обязательный файл Методики/);
    }
    expect(checkMethodologySync({ v21: null, a6: null, a2: null })).toEqual([]);
  });

  it('К1 075-Т1: страж ловит подмену порога урока, матча Кубка, Минуты тренера и возврат сухой дроби на А6', () => {
    // Ловит: «вечнозелёный» страж, пропускающий искажение g/c/maxErr3 в v21 или сухую дробь 1 / 5 вместо шариков на доске А6.
    if (v21) {
      const brokenLesson: V21Doc = {
        ...v21,
        lessons: v21.lessons.map((l, i) => (i === 0 ? { ...l, maxErr3: 99 } : l)),
      };
      expect(checkMethodologySync({ v21: brokenLesson, a6: null })).toEqual([
        'v21 ур.1: g/c/saves/maxErr3 0/3/2/99 !== src 0/3/2/2',
      ]);

      const brokenCup: V21Doc = {
        ...v21,
        cupMatches: v21.cupMatches.map((m, i) => (i === 5 ? { ...m, c: 6 } : m)),
      };
      expect(checkMethodologySync({ v21: brokenCup, a6: null })).toEqual([
        'v21 А6.К6: g/c/saves/maxErr3 2/6/2/5 !== src 2/5/2/5',
      ]);
    }

    const fakeA6: A6Sheet = {
      code: 'А6',
      boards: [{ code: 'А6.00', title: 'Вводная', body: ['1 стр. → 0/3, 3 стр. → 1 / 5'] }],
    };
    const errs = checkMethodologySync({ v21: null, a6: fakeA6 });
    expect(errs).toContain('a6 А6.00: во вводной нет шариков ⚽⚽ | ●●● с человеческими интервалами');
    expect(errs).toContain('a6: отсутствует доска А6.01');
    expect(errs).toContain('a6: отсутствует доска А6.К1');
    expect(errs).toContain('a6: отсутствует доска А6.МТ');
  });
});
