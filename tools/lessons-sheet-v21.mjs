/**
 * Расчётная модель и генератор строк «Методики keykick v2.5» для листов Seeloop А1, А2, А6
 * (Моменты 16, 23, 24: единые 3 атаки в тайме во всех 32 уроках, новые пороги g/c без 3/6,
 * 7 матчей Кубка двора и образец «Минуты тренера»).
 *
 *   node tools/lessons-sheet-v21.mjs
 *
 * Пишет docs/analysis/a6-lessons-v21.json. Боевой код src/ не изменяется: биномиальный расчёт
 * (`odds.ts`), алгоритм `cupRecipe`, `coachLesson`, `makeCourseHalf` и метаданные пакета ru.yard
 * подгружаются через Vite SSR.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { readYardLessons, readYardPack } from './lib/yard-lessons.mjs';
import { V22_RECIPES } from './lib/lessons-v22-recipes.mjs';
import { V25_CUP_RECIPES } from './lib/cup-v25-recipes.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'docs/analysis/a6-lessons-v21.json');
const LEAGUE = 'yard';
const SEED = 1;
const CUP_ANCHORS = new Set([9, 14, 18, 21, 24, 28, 32]);
const CUP_ROUNDS = [
  { code: 'А6.К1', num: 'К1', round: 'Группа · 1-й тур', anchor: 9, ko: false, weak: ['ы', 'д'] },
  { code: 'А6.К2', num: 'К2', round: 'Группа · 2-й тур', anchor: 14, ko: false, weak: ['ф', 'ж'] },
  { code: 'А6.К3', num: 'К3', round: 'Группа · 3-й тур', anchor: 18, ko: false, weak: ['п', 'р'] },
  { code: 'А6.К4', num: 'К4', round: '1/8 финала', anchor: 21, ko: true, weak: ['ж', 'э'] },
  { code: 'А6.К5', num: 'К5', round: '1/4 финала', anchor: 24, ko: true, weak: ['ы', 'ф'] },
  { code: 'А6.К6', num: 'К6', round: '1/2 финала', anchor: 28, ko: true, weak: ['р', 'э'] },
  { code: 'А6.К7', num: 'К7', round: 'Финал Кубка двора', anchor: 32, ko: true, weak: ['ы', 'э'] },
];
const PEAKS = [5, 9, 14, 18, 21, 24, 29, 32];
const CUP_GIBBERISH = new Set(['фыва', 'олдж', 'авыф', 'ждло', 'фжф', 'жфж']);
const DOUBLE_LETTER_RE = /^([а-яё])\1+$/u;

/** Число попаданий слабых клавиш weakKeys в строке. */
function countWeakHits(line, weakKeys) {
  const weakSet = new Set(weakKeys);
  let hits = 0;
  for (const ch of line) {
    if (weakSet.has(ch)) hits++;
  }
  return hits;
}

/** Выбор лучшего из 3 дублёров слота по числу попаданий слабых клавиш. */
function pickWeakVariant(variants, weakKeys) {
  let bestIdx = 0;
  let bestHits = -1;
  for (let i = 0; i < variants.length; i++) {
    const hits = countWeakHits(variants[i], weakKeys);
    if (hits > bestHits) {
      bestHits = hits;
      bestIdx = i;
    }
  }
  return { idx: bestIdx, line: variants[bestIdx], hits: bestHits };
}

/** Разворот паттерна атаки ('AABBC', 'ABABC', ...) уже ПОСЛЕ выбора дублёров по логическим слотам. */
function expandCupAttack(attack, weakKeys, forcedIdx = null) {
  const picked = attack.units.map((variants) =>
    forcedIdx === null ? pickWeakVariant(variants, weakKeys).line : variants[forcedIdx],
  );
  return [...attack.pattern].map((ch) => {
    const idx = ch.charCodeAt(0) - 65;
    if (idx < 0 || idx >= picked.length) {
      throw new Error(`паттерн «${attack.pattern}» ссылается на слот ${ch}, но слотов только ${picked.length}`);
    }
    return picked[idx];
  });
}

/** Средняя длина слова в строке (для проверки лесенки К2). */
const avgWordLen = (s) => {
  const toks = s.split(/\s+/).filter(Boolean);
  return toks.length ? toks.reduce((sum, w) => sum + w.length, 0) / toks.length : 0;
};

/** Жёсткий анти-«каша» страж и проверка моторного почерка для всех 3 дублёров каждого слота Кубка. */
function validateCupRecipe(r, rec, anchorLesson, bad) {
  const anchorLines = new Set([
    ...anchorLesson.half1.flatMap((a) => a.rows),
    ...anchorLesson.half2.flatMap((a) => a.rows),
  ]);
  const checkLine = (where, s, checkSlotLen) => {
    if (checkSlotLen && (s.length < 19 || s.length > 29)) {
      bad.push(`${r.code}, ${where}: длина ${s.length} вне 19..29 («${s}»)`);
    }
    if (anchorLines.has(s)) {
      bad.push(`${r.code}, ${where}: совпадение со строкой якорного урока ${r.anchor} («${s}»)`);
    }
    const toks = s.split(/\s+/).filter(Boolean);
    for (const tok of toks) {
      if (tok.length === 1) bad.push(`${r.code}, ${where}: однобуквенный токен «${tok}» в «${s}»`);
      if (DOUBLE_LETTER_RE.test(tok)) bad.push(`${r.code}, ${where}: удвоенная буква-тренажёр «${tok}» в «${s}»`);
      if (CUP_GIBBERISH.has(tok)) bad.push(`${r.code}, ${where}: сырой набор «${tok}» в «${s}»`);
    }
  };

  rec.warmup.forEach((kick, ki) => kick.forEach((s, ri) => checkLine(`разминка ${ki + 1}.${ri + 1}`, s, false)));
  const blocks = [
    ...rec.half1.map((a, i) => ({ name: `1-й тайм, атака ${i + 1}`, a })),
    ...rec.half2.map((a, i) => ({ name: `2-й тайм, атака ${i + 1}`, a })),
    { name: 'доп. атака', a: rec.extra },
  ];
  for (const { name, a } of blocks) {
    a.units.forEach((variants, ui) => {
      if (variants.length !== 3) bad.push(`${r.code}, ${name}, слот ${ui + 1}: ${variants.length} вариантов вместо 3`);
      variants.forEach((s, vi) => checkLine(`${name}, слот ${String.fromCharCode(65 + ui)}[v${vi}]`, s, true));
    });
    for (let vi = 0; vi < 3; vi++) {
      const seen = new Map();
      a.units.forEach((variants, ui) => {
        const s = variants[vi];
        const prev = seen.get(s);
        if (prev !== undefined) {
          bad.push(
            `${r.code}, ${name}[v${vi}]: дубль строки в слотах ${String.fromCharCode(65 + prev)} и ${String.fromCharCode(65 + ui)} («${s}»)`,
          );
        } else {
          seen.set(s, ui);
        }
      });
    }
  }

  const halves = [
    ['1-й тайм', rec.half1],
    ['2-й тайм', rec.half2],
  ];
  for (const [hName, h] of halves) {
    if (r.anchor === 9 || r.anchor === 18) {
      h[0].units.forEach((vs, ui) => vs.forEach((s, vi) => {
        const toks = s.split(/\s+/).filter(Boolean);
        if (new Set(toks).size !== 1 || toks.length < 3) bad.push(`${r.code}, ${hName} атака 1 слот ${ui + 1}[v${vi}]: ожидалось моно-слово 3+× («${s}»)`);
      }));
    }
    if (r.anchor === 14) {
      for (let vi = 0; vi < 3; vi++) {
        const [a0, a2, a4] = [0, 2, 4].map((u) => avgWordLen(h[0].units[u][vi]));
        if (!(a0 < a2 && a2 < a4)) bad.push(`${r.code}, ${hName} атака 1[v${vi}]: лесенка длин не растёт (${a0.toFixed(1)}→${a2.toFixed(1)}→${a4.toFixed(1)})`);
      }
    }
    if (r.anchor === 21) {
      h[0].units[0].forEach((s, vi) => { if (s.split(/\s+/).filter(Boolean).length < 5) bad.push(`${r.code}, ${hName} атака 1 A[v${vi}]: < 5 слов («${s}»)`); });
      [1, 2].forEach((ui) => h[0].units[ui].forEach((s, vi) => {
        if (s.split(/\s+/).filter(Boolean).length !== 2) bad.push(`${r.code}, ${hName} атака 1 слот ${ui + 1}[v${vi}]: не ровно 2 слова («${s}»)`);
      }));
    }
    if (r.anchor === 24) {
      h[0].units.forEach((vs, ui) => vs.forEach((s, vi) => { if (s.split(/\s+/).filter(Boolean).length !== 2) bad.push(`${r.code}, ${hName} атака 1 слот ${ui + 1}[v${vi}]: не 2 слова («${s}»)`); }));
      h[1].units.forEach((vs, ui) => vs.forEach((s, vi) => { if (new Set(s.split(/\s+/).filter(Boolean)).size !== 1) bad.push(`${r.code}, ${hName} атака 2 слот ${ui + 1}[v${vi}]: не моно-слово («${s}»)`); }));
      h[2].units.forEach((vs, ui) => vs.forEach((s, vi) => { if (s.split(/\s+/).filter(Boolean).length !== 3) bad.push(`${r.code}, ${hName} атака 3 слот ${ui + 1}[v${vi}]: не 3 слова («${s}»)`); }));
    }
    if (r.anchor === 28) {
      h[0].units.forEach((vs, ui) => vs.forEach((s, vi) => { if (s.split(/\s+/).filter(Boolean).length !== 3) bad.push(`${r.code}, ${hName} атака 1 слот ${ui + 1}[v${vi}]: не 3 слова («${s}»)`); }));
    }
  }

  for (let vi = 0; vi < 3; vi++) {
    const sample = {
      id: `${r.code}[v${vi}]`,
      n: r.anchor,
      stage: anchorLesson.stage,
      rows: rec.rows,
      rowWidth: anchorLesson.rowWidth,
      allowMono: Boolean(rec.allowMono),
      warmup: rec.warmup,
      half1: rec.half1.map((a) => ({ rows: expandCupAttack(a, r.weak, vi) })),
      half2: rec.half2.map((a) => ({ rows: expandCupAttack(a, r.weak, vi) })),
      extra: { rows: expandCupAttack(rec.extra, r.weak, vi) },
    };
    validateLesson(sample, bad);
  }
}

/** Пороги голов/сейвов/пропусков Методики v2.5 по числу строк в атаке (без 3/6). */
function thresholdsV25(rows) {
  if (rows <= 1) return { g: 0, c: 3, saves: 2, maxErr3: 2 };
  if (rows === 2) return { g: 1, c: 4, saves: 2, maxErr3: 3 };
  if (rows === 3) return { g: 1, c: 5, saves: 3, maxErr3: 4 };
  if (rows === 4) return { g: 2, c: 5, saves: 2, maxErr3: 5 };
  return { g: 2, c: 6, saves: 3, maxErr3: 6 };
}

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const raw = readYardLessons();
const stageName = new Map(raw.stages.map((s) => [s.n, s.name]));
const stageKeys = (stage) => new Set(raw.stages.filter((s) => s.n <= stage).flatMap((s) => [...s.newKeys]));

/** Отрицательное биномиальное ожидание голов (наших и соперника) за два тайма при точности acc. */
function expectedScore(attacks, g, c, acc) {
  const p = 1 - acc;
  let me = 0;
  let opp = 0;
  for (const len of attacks) {
    let pk = Math.pow(1 - p, len);
    let cdf = 0;
    let goal = 0;
    for (let k = 0; k < c; k++) {
      if (k === g) goal = cdf + pk;
      cdf += pk;
      pk = (pk * (len + k) * p) / (k + 1);
    }
    me += 2 * goal;
    opp += 2 * (1 - cdf);
  }
  return { me: Number(me.toFixed(1)), opp: Number(opp.toFixed(1)) };
}

/** Сумма знаков в массиве строк атаки (включая пробелы на стыках строк). */
const attackLen = (rows) => rows.join(' ').length;

const STOP_TOKENS = new Set([
  'пэр', 'эол', 'джо', 'додж', 'дылда', 'фал', 'фава', 'пава', 'павы', 'подвода', 'жор', 'лорд', 'ражоп',
]);
const STOP_TAILS = [' вы', ' по', ' до', ' да', ' ор', ' про', ' ф', ' ж', ' во'];
const LETTER_LESSONS = new Set([1, 2, 3, 6, 10]);
const PHRASE_LESSONS = new Set([27, 28, 29, 31, 32]);

/** Проверка одного урока или матча Кубка v2.5: 3/3 атак, клавиши, ширина ≤ 29, чистота словаря, хвосты и повторы. */
function validateLesson(l, bad) {
  if (l.half1.length !== 3 || l.half2.length !== 3) {
    bad.push(`${l.id}: атак ${l.half1.length}/${l.half2.length} вместо 3/3`);
  }
  const allowed = stageKeys(l.stage);
  const all = [
    ...l.warmup.flatMap((kick, i) => kick.map((s) => ({ where: `разминка ${i + 1}`, s }))),
    ...l.half1.flatMap((a, i) => a.rows.map((s) => ({ where: `1-й тайм, атака ${i + 1}`, s }))),
    ...l.half2.flatMap((a, i) => a.rows.map((s) => ({ where: `2-й тайм, атака ${i + 1}`, s }))),
    ...l.extra.rows.map((s) => ({ where: 'доп. атака', s })),
  ];
  for (const { where, s } of all) {
    if (s.length === 0 || s.length > l.rowWidth) bad.push(`${l.id}, ${where}: длина ${s.length} вне 1..${l.rowWidth} («${s}»)`);
    const lost = [...new Set([...s].filter((ch) => ch !== ' ' && !allowed.has(ch)))];
    if (lost.length > 0) bad.push(`${l.id}, ${where}: «${lost.join('')}» не открыты в «${s}»`);
    if (s.toLowerCase().includes('жоп')) bad.push(`${l.id}, ${where}: стоп-подстрока в «${s}»`);
    const toks = s.split(/\s+/).filter(Boolean);
    for (const tok of toks) {
      if (STOP_TOKENS.has(tok)) bad.push(`${l.id}, ${where}: стоп-слово «${tok}» в «${s}»`);
    }
    if (!LETTER_LESSONS.has(l.n)) {
      if (!l.allowMono) {
        for (let i = 0; i <= toks.length - 4; i++) {
          if (toks[i].length > 1 && toks[i] === toks[i + 1] && toks[i] === toks[i + 2] && toks[i] === toks[i + 3]) {
            bad.push(`${l.id}, ${where}: слово «${toks[i]}» 4+ раза подряд в «${s}»`);
          }
        }
      }
      const tails = PHRASE_LESSONS.has(l.n) ? [...STOP_TAILS, ' два'] : STOP_TAILS;
      for (const tail of tails) {
        if (s.endsWith(tail)) bad.push(`${l.id}, ${where}: хвост-затычка «${tail.trim()}» в «${s}»`);
      }
    }
  }
  for (const a of [...l.half1, ...l.half2, l.extra]) {
    if (a.rows.length !== l.rows) bad.push(`${l.id}: ${a.rows.length} строк вместо ${l.rows}`);
    if (a.rows.length >= 4 && new Set(a.rows).size === 1) bad.push(`${l.id}: 4 одинаковые строки подряд («${a.rows[0]}»)`);
  }
}

/** Проверка восходящего хребта 8 пиков (≥ +110 зн.) и плавной синусоиды 24*→25→26→27→28→29*. */
function validateHills(lessons, bad) {
  const byN = new Map(lessons.map((l) => [l.n, l.totalChars]));
  let prevPeak = 0;
  for (const p of PEAKS) {
    const val = byN.get(p) ?? 0;
    const left = byN.get(p - 1);
    const right = byN.get(p + 1);
    if (left !== undefined && val - left < 110) bad.push(`пик ${p} (${val}) выше урока ${p - 1} (${left}) только на ${val - left} < 110`);
    if (right !== undefined && val - right < 110) bad.push(`пик ${p} (${val}) выше урока ${p + 1} (${right}) только на ${val - right} < 110`);
    if (val <= prevPeak) bad.push(`пик ${p} (${val}) не выше предыдущего пика (${prevPeak})`);
    prevPeak = val;
  }
  const sineChecks = [
    [24, 25, 140],
    [25, 26, 110],
    [26, 27, 50],
    [28, 27, 170],
    [29, 28, 170],
  ];
  for (const [hi, lo, minGap] of sineChecks) {
    const gap = (byN.get(hi) ?? 0) - (byN.get(lo) ?? 0);
    if (gap < minGap) bad.push(`синусоида 24→29: разрыв ур. ${hi} (${byN.get(hi)}) − ур. ${lo} (${byN.get(lo)}) = ${gap} < ${minGap}`);
  }
}

const server = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, hmr: false },
});

let lessons;
let cupMatches;
let coachMinute;
try {
  const { parseLessons } = await server.ssrLoadModule('/src/engine/plan/parseLessons.ts');
  const { keymap } = await server.ssrLoadModule('/src/engine/typing/layouts.ts');
  const { accuracyFor, winChance } = await server.ssrLoadModule('/src/engine/plan/odds.ts');
  const { coachLesson } = await server.ssrLoadModule('/src/engine/coach/minute.ts');
  const { makeCourseHalf } = await server.ssrLoadModule('/src/engine/plan/attack.ts');
  const { parseDictionary } = await server.ssrLoadModule('/src/engine/plan/dictionary.ts');

  const course = readJson('src/content/courses/ru/course.json');
  const frame = readJson('src/content/courses/ru/leagues.json').find((f) => f.id === LEAGUE);
  const baseLessons = parseLessons(readYardPack(), { lang: 'ru', layout: course.layout, keymap, league: LEAGUE, lessons: frame.lessons });
  const dict = parseDictionary(readJson('src/content/dictionary.json'), keymap, course.layout, 'ru');

  lessons = baseLessons.map((orig) => {
    const rec = V22_RECIPES[orig.id];
    if (!rec) throw new Error(`нет рецепта v2.5 для ${orig.id}`);
    const { g, c, saves, maxErr3 } = thresholdsV25(rec.rows);
    const half1 = rec.half1.map((rows) => ({ line: rows.join(' '), rows }));
    const half2 = rec.half2.map((rows) => ({ line: rows.join(' '), rows }));
    const extra = { line: rec.extra.join(' '), rows: rec.extra };
    const attacks = rec.half1.map((rows, i) => Math.max(attackLen(rows), attackLen(rec.half2[i])));
    const warmupLength = rec.warmup.flat().reduce((s, r) => s + r.length, 0);
    const scoredChars = [...rec.half1, ...rec.half2].reduce((s, rows) => s + attackLen(rows), 0);
    const totalChars = warmupLength + scoredChars;
    const shape = { attacks, g, c };
    const s95 = expectedScore(attacks, g, c, 0.95);
    const s98 = expectedScore(attacks, g, c, 0.98);
    const ladder = orig.ladder.length === attacks.length ? orig.ladder : Array(attacks.length).fill(orig.material);
    return {
      id: orig.id,
      n: orig.n,
      stage: orig.stage,
      stageName: stageName.get(orig.stage) ?? '',
      name: orig.name,
      archetype: rec.archetype,
      repeatMode: rec.repeatMode,
      material: orig.material,
      ladder,
      newKeys: [...orig.newKeys],
      keys: [...orig.keys],
      focus: [...orig.focus],
      focusWeak: orig.focusWeak,
      g,
      c,
      saves,
      maxErr3,
      rows: rec.rows,
      rowWidth: orig.rowWidth,
      trap: orig.trap,
      friendly: orig.friendly,
      control: orig.control,
      noWords: orig.noWords,
      chants: orig.chants,
      wordLen: orig.wordLen ?? null,
      attacks,
      warmupLength,
      scoredChars,
      totalChars,
      warmupShare: Math.round((100 * warmupLength) / totalChars),
      cupAnchor: CUP_ANCHORS.has(orig.n),
      peak: PEAKS.includes(orig.n),
      a80: Number((accuracyFor(shape, 0.8) * 100).toFixed(1)),
      win97: Math.round(winChance(shape, 0.97) * 100),
      score95: `${s95.me}:${s95.opp}`,
      score98: `${s98.me}:${s98.opp}`,
      score98WithPen: `${Number((s98.me + 1).toFixed(1))}:${s98.opp}`,
      warmup: rec.warmup,
      half1,
      half2,
      extra,
      tips: rec.tips ?? orig.tips,
    };
  });

  const lessonByN = new Map(lessons.map((l) => [l.n, l]));

  cupMatches = CUP_ROUNDS.map((r) => {
    const anchorLesson = lessonByN.get(r.anchor);
    const rec = V25_CUP_RECIPES[r.anchor];
    if (!anchorLesson) throw new Error(`нет якорного урока ${r.anchor} для ${r.code}`);
    if (!rec) throw new Error(`нет авторского рецепта Кубка v2.5 для якоря ${r.anchor} (${r.code})`);
    const h1Rows = rec.half1.map((a) => expandCupAttack(a, r.weak));
    const h2Rows = rec.half2.map((a) => expandCupAttack(a, r.weak));
    const extraRows = expandCupAttack(rec.extra, r.weak);
    const { g, c, saves, maxErr3 } = thresholdsV25(rec.rows);
    const half1 = h1Rows.map((rows) => ({ line: rows.join(' '), rows }));
    const half2 = h2Rows.map((rows) => ({ line: rows.join(' '), rows }));
    const extra = { line: extraRows.join(' '), rows: extraRows };
    const attacks = h1Rows.map((rows, i) => Math.max(attackLen(rows), attackLen(h2Rows[i])));
    const warmupLength = rec.warmup.flat().reduce((s, row) => s + row.length, 0);
    const scoredChars = [...h1Rows, ...h2Rows].reduce((s, rows) => s + attackLen(rows), 0);
    const totalChars = warmupLength + scoredChars;
    const shape = { attacks, g, c };
    const s95 = expectedScore(attacks, g, c, 0.95);
    const s98 = expectedScore(attacks, g, c, 0.98);
    const score95 = `${s95.me}:${s95.opp}`;
    const score98 = `${s98.me}:${s98.opp}`;
    const score98WithPen = r.ko ? `${Number((s98.me + 1).toFixed(1))}:${s98.opp}` : score98;
    const makeSlotSample = (label, variants) => {
      const picked = pickWeakVariant(variants, r.weak);
      return {
        label,
        variants: variants.map((line, i) => ({
          slant: rec.slants[i],
          line,
          hits: countWeakHits(line, r.weak),
          chosen: i === picked.idx,
        })),
      };
    };
    const slotSamples = [
      makeSlotSample(rec.sampleLabels[0], rec.half1[0].units[0]),
      makeSlotSample(rec.sampleLabels[1], rec.half1[1].units[0]),
    ];
    return {
      code: r.code,
      id: r.code,
      num: r.num,
      round: r.round,
      anchor: r.anchor,
      anchorId: anchorLesson.id,
      anchorName: anchorLesson.name,
      n: r.anchor,
      stage: anchorLesson.stage,
      archetype: rec.archetype,
      repeatMode: rec.repeatMode,
      shortTag: rec.shortTag,
      character: rec.character,
      allowMono: Boolean(rec.allowMono),
      ko: r.ko,
      weak: r.weak,
      keys: [...anchorLesson.keys],
      g,
      c,
      saves,
      maxErr3,
      rows: rec.rows,
      rowWidth: anchorLesson.rowWidth,
      attacks,
      warmupLength,
      scoredChars,
      totalChars,
      warmupShare: Math.round((100 * warmupLength) / totalChars),
      a80: Number((accuracyFor(shape, 0.8) * 100).toFixed(1)),
      win97: Math.round(winChance(shape, 0.97) * 100),
      score95,
      score98,
      score98WithPen,
      warmup: rec.warmup,
      half1,
      half2,
      extra,
      slotSamples,
    };
  });

  const lesson10 = baseLessons.find((l) => l.n === 10);
  if (!lesson10) throw new Error('нет урока 10 для Минуты тренера');
  const coachBase = { ...lesson10, recipe: undefined };
  const hardKeys = ['д', 'о'];
  const kinds = ['пары', 'сочетания', 'слова'];
  const steps = Array.from({ length: 6 }, (_, step) => {
    const cl = coachLesson(coachBase, hardKeys.join(''), step, dict);
    const line = makeCourseHalf(cl, dict, keymap, SEED + step, undefined, false)[0] ?? '';
    return { step: step + 1, kind: kinds[step % 3], line };
  });
  coachMinute = {
    code: 'А6.МТ',
    afterLesson: 10,
    availableKeys: [...lesson10.keys],
    hardKeys,
    durationSec: 60,
    coinsPerCorrect: 20,
    rowWidth: lesson10.rowWidth,
    steps,
  };
} finally {
  await server.close();
}

const bad = [];
const lessonByNMap = new Map(lessons.map((l) => [l.n, l]));
for (const l of lessons) validateLesson(l, bad);
for (const m of cupMatches) validateLesson(m, bad);
for (const r of CUP_ROUNDS) validateCupRecipe(r, V25_CUP_RECIPES[r.anchor], lessonByNMap.get(r.anchor), bad);
if (new Set(cupMatches.map((m) => m.archetype)).size !== 7) bad.push('Кубок: archetype не уникальны среди 7 раундов');
if (new Set(cupMatches.map((m) => m.repeatMode)).size !== 7) bad.push('Кубок: repeatMode не уникальны среди 7 раундов');
for (const st of coachMinute.steps) {
  if (st.line.length === 0 || st.line.length > coachMinute.rowWidth) {
    bad.push(`${coachMinute.code}, шаг ${st.step}: длина ${st.line.length} вне 1..${coachMinute.rowWidth} («${st.line}»)`);
  }
}
validateHills(lessons, bad);

const warmupTotal = lessons.reduce((s, l) => s + l.warmupLength, 0);
const scoredTotal = lessons.reduce((s, l) => s + l.scoredChars, 0);
const lessonsTotal = warmupTotal + scoredTotal;
const cupScoredOnly = cupMatches.reduce((s, m) => s + m.scoredChars, 0);
const cupTotal = cupMatches.reduce((s, m) => s + m.totalChars, 0);
const warmupShare = Number(((100 * warmupTotal) / lessonsTotal).toFixed(1));

let lettersAll = 0;
let yCount = 0;
for (const l of lessons) {
  const lines = [...l.warmup.flat(), ...l.half1.flatMap((a) => a.rows), ...l.half2.flatMap((a) => a.rows)];
  for (const line of lines) {
    for (const ch of line) {
      if (ch !== ' ') {
        lettersAll++;
        if (ch === 'ы') yCount++;
      }
    }
  }
}
const yShare = Number(((100 * yCount) / lettersAll).toFixed(2));
if (lessonsTotal < 15100) bad.push(`lessonsTotal ${lessonsTotal} < 15100`);
if (lessonsTotal + cupScoredOnly < 20500) bad.push(`lessonsTotal+cupScoredOnly ${lessonsTotal + cupScoredOnly} < 20500`);
if (lessonsTotal + cupTotal < 20800) bad.push(`grandTotal ${lessonsTotal + cupTotal} < 20800`);
if (warmupShare < 9.0 || warmupShare > 11.0) bad.push(`warmupShare ${warmupShare}% вне 9..11%`);
if (yShare < 5.8) bad.push(`доля клавиши «ы» ${yShare}% < 5.8%`);

if (bad.length > 0) {
  console.error(`lessons-sheet-v21 (v2.5): нарушений — ${bad.length}\n${bad.join('\n')}`);
  process.exit(1);
}

const summary = {
  warmupTotal,
  scoredTotal,
  lessonsTotal,
  cupTotal,
  grandTotal: lessonsTotal + cupTotal,
  warmupShare,
  yShare,
};

const out = {
  about:
    'Методика keykick v2.5 (Моменты 16, 23 и 24): единые 3 атаки в каждом тайме во всех 32 уроках и 7 матчах Кубка двора, новые пороги g/c (без 3/6), 8 восходящих вершин, синусоида 24–29 и образец «Минуты тренера» (А6.МТ).',
  built: '2026-12-23',
  seed: SEED,
  summary,
  lessons,
  cupMatches,
  coachMinute,
};
writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(
  `lessons-sheet-v25: ${lessons.length} уроков + ${cupMatches.length} Кубка + МТ → docs/analysis/a6-lessons-v21.json | разминка ${warmupTotal} (${summary.warmupShare}%), таймы ${scoredTotal}, всего ${lessonsTotal}, с Кубком ${summary.grandTotal} (без разм. Кубка ${lessonsTotal + cupScoredOnly}), доля «ы» ${yShare}%`,
);
console.log('волны:', lessons.map((l) => `${l.n}:${l.totalChars}${l.peak ? '*' : ''}`).join(' | '));
