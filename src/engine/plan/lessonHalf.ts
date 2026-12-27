/**
 * Куски строк по ступеням (буквы по весам, пара, сочетание, слово из пула, ловушка смены) — общие для генератора v2
 * (`course/attack.ts`). Сборка тайма v1 (makeHalf) убрана в 016-Т6.
 */
import { findChar, type Keymap } from '../typing/keymap';
import { fail, lettersOf, type Lesson } from './lessonModel';
import { TRAP_FROM, TRAP_TO, type LineSpec } from './lessonPlan';
import { randomInt } from '../random';

/** Меньше настоящих слов из букв урока — строки слов разбавляются псевдословами. */
export const MIN_POOL = 8;
/**
 * Доля коротких слов среди пар и сочетаний у уроков основного ряда до слов (3–5): «да», «лад»,
 * «вода» вместо части бессмысленных пар (04.11).
 */
export const LESSON_WORD_SHARE = 1 / 3;

/** Буква по весам. */
export function weightedLetter(rnd: () => number, weights: ReadonlyMap<string, number>): string {
  let total = 0;
  for (const w of weights.values()) total += w;
  let x = rnd() * total;
  for (const [ch, w] of weights) {
    x -= w;
    if (x < 0) return ch;
  }
  return [...weights.keys()].at(-1) ?? fail('weights', 'empty');
}

/** Псевдослово: буквы по весам, без трёх одинаковых подряд — такое не печатают. */
export function pseudoWord(rnd: () => number, weights: ReadonlyMap<string, number>, length: number): string {
  let w = '';
  while (w.length < length) {
    const ch = weightedLetter(rnd, weights);
    if (w.length >= 2 && w.at(-1) === ch && w.at(-2) === ch) continue;
    w += ch;
  }
  return w;
}

/** Сочетание букв по весам без двух одинаковых подряд («ао», «вла»), если в уроке их больше одной. */
export function distinctWord(rnd: () => number, weights: ReadonlyMap<string, number>, length: number): string {
  let w = '';
  while (w.length < length) {
    const ch = weightedLetter(rnd, weights);
    if (weights.size > 1 && w.at(-1) === ch) continue;
    w += ch;
  }
  return w;
}

/** Пара букв: тройки — уже ступень сочетаний, на уроках «Ы и Д», «Ф и Ж» их рано. */
export function pairToken(rnd: () => number, weights: ReadonlyMap<string, number>, room: number): string {
  return distinctWord(rnd, weights, Math.min(room, 2));
}

/**
 * Буквы урока по рядам клавиатуры, в ряду — по месту («фываолдж»). Пробежка идёт только
 * внутри ряда: «зхъфы» — буквы урока, но пальцы так не бегут (стык верхнего и среднего ряда).
 * Знаков нет: точка в нижнем ряду дала бы пробежку «бю.» (спека 009).
 */
export function keyboardRows(lesson: Pick<Lesson, 'keys' | 'layout'>, map: Keymap): string[][] {
  const rows = new Map<number, { ch: string; at: number }[]>();
  for (const ch of lettersOf(lesson)) {
    const key = findChar(map, lesson.layout, ch)?.key;
    if (!key) continue;
    const row = rows.get(key.row) ?? [];
    row.push({ ch, at: map.rows[key.row]?.indexOf(key) ?? 0 });
    rows.set(key.row, row);
  }
  return [...rows.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, row]) => row.sort((a, b) => a.at - b.at).map((k) => k.ch));
}

/**
 * «Слово ряда» 3–5 букв: половина — пробежка соседних клавиш («ыва», «олдж», «ждло» в обратную),
 * от буквы по весам; половина — сочетание букв по весам без двух одинаковых подряд.
 */
export function comboToken(
  rnd: () => number,
  weights: ReadonlyMap<string, number>,
  rows: readonly (readonly string[])[],
  room: number,
): string {
  const length = Math.min(room, 3 + randomInt(rnd, 3));
  if (length >= 3 && rnd() < 0.5) {
    const first = weightedLetter(rnd, weights);
    const order = rows.find((r) => r.includes(first)) ?? [];
    const start = order.indexOf(first);
    let dir = rnd() < 0.5 ? 1 : -1;
    const span = (d: number): number => (d > 0 ? order.length - start : start + 1);
    if (span(dir) < 3) dir = -dir;
    const n = Math.min(length, span(dir));
    if (start >= 0 && n >= 3) return Array.from({ length: n }, (_, i) => order[start + dir * i]).join('');
  }
  return distinctWord(rnd, weights, length);
}

/** Из трёх случайных слов — самое «трудное» по весам букв: так подстройка работает и в словах. */
export function hardWord(rnd: () => number, pool: readonly string[], weights: ReadonlyMap<string, number>): string {
  let best = '';
  let bestScore = -1;
  for (let i = 0; i < 3; i++) {
    const w = pool[randomInt(rnd, pool.length)] ?? '';
    const score = [...w].reduce((s, ch) => s + (weights.get(ch) ?? 0), 0) / Math.max(1, w.length);
    if (score > bestScore) {
      best = w;
      bestScore = score;
    }
  }
  return best;
}

// Гласные русского алфавита в Unicode-кодах (страж кириллицы tests/guards.test.ts).
const RU_VOWELS = '\u0430\u043e\u044b\u044d\u0435\u0438\u0443\u044f\u044e\u0451';

/** Делит длинное слово (≥ 6 букв) на 2–3 естественных слога длиной ≥ 2 букв для слоговой сборки (Момент 26). */
export function splitSyllables(word: string): string[] {
  const chars = [...word];
  if (chars.length < 6) return [word];
  const vowels: number[] = [];
  chars.forEach((ch, i) => {
    if (RU_VOWELS.includes(ch)) vowels.push(i);
  });
  if (vowels.length < 2) return [word];
  const cuts: number[] = [];
  for (let i = 0; i < vowels.length - 1; i++) {
    const v1 = vowels[i]!;
    const v2 = vowels[i + 1]!;
    const between = v2 - v1 - 1;
    // Закрытый слог при ≥ 2 согласных между гласными («фор-вард»), иначе открытый («про-рыв», «во-до-пад»).
    const cut = between >= 2 ? v1 + 2 : v1 + 1;
    const prev = cuts.at(-1) ?? 0;
    if (cut - prev >= 2 && chars.length - cut >= 2) cuts.push(cut);
  }
  if (cuts.length === 0) return [word];
  // Не больше 3 слогов: лишние внутренние разрезы склеиваем в последний слог.
  const limited = cuts.slice(0, 2);
  const out: string[] = [];
  let start = 0;
  for (const c of limited) {
    out.push(chars.slice(start, c).join(''));
    start = c;
  }
  out.push(chars.slice(start).join(''));
  return out;
}

/** Слоговая сборка длинного слова: «во до пад водопад», «про рыв прорыв», «фор вард форвард». */
export function syllableBuild(
  rnd: () => number,
  pool: readonly string[],
  weights: ReadonlyMap<string, number>,
  room: number,
): string[] | null {
  const longs = pool.filter((w) => w.length >= 6 && w.length <= 10 && w.length * 2 + 3 <= room);
  if (longs.length === 0) return null;
  for (let i = 0; i < 6; i++) {
    const w = hardWord(rnd, longs, weights);
    const syls = splitSyllables(w);
    if (syls.length < 2) continue;
    const chain = [...syls, w];
    if (chain.join(' ').length <= room) return chain;
  }
  return null;
}

/**
 * Ритмическая серия 2–3× одного трудного перехода/слога или перевёртыша («фыва авыф», «фж жф», «фол фол»).
 * Никогда не возвращает 4+ повторов подряд (Момент 26).
 */
export function rhythmBurst(rnd: () => number, base: string, room: number, allowMirror: boolean): string[] {
  const rev = [...base].reverse().join('');
  const useMirror = allowMirror && rev !== base && rnd() < 0.5;
  const want = rnd() < 0.65 ? 2 : 3;
  const seq = Array.from({ length: want }, (_, i) => (useMirror && i % 2 === 1 ? rev : base));
  while (seq.length > 1 && seq.join(' ').length > room) seq.pop();
  return seq;
}

/**
 * Ловушка смены: одна буква, потом другая («в в в в л л л»), смена на TRAP_FROM…TRAP_TO букв строки.
 * Какая первая и где смена — по зерну: место не заучить (003-Р9).
 */
export function trapLine(rnd: () => number, attack: LineSpec, [a, b]: [string, string]): string {
  // Букв n — строка 2n − 1 знаков в пределах атаки.
  const fewest = Math.ceil((attack.min + 1) / 2);
  const n = fewest + randomInt(rnd, Math.floor((attack.max + 1) / 2) - fewest + 1);
  const from = Math.ceil(n * TRAP_FROM);
  const k = from + randomInt(rnd, Math.floor(n * TRAP_TO) - from + 1);
  const [first, second] = rnd() < 0.5 ? [a, b] : [b, a];
  return [...Array<string>(k).fill(first), ...Array<string>(n - k).fill(second)].join(' ');
}
