/**
 * Журнал «Школы» (067 Т14, кадры Э3.08–14): чистые функции без Vue — строки журнала, часть эмблемы, «Знаток», вопрос класса.
 * Экран только показывает; что в какой строке и когда спрашивать класс — решает этот файл (тест — tests/school/tour.test.ts).
 */
import { TACTIC_IDS, tacticTour } from '../../engine/base/games/mini';
import { rivalBodyOf } from '../../engine/club/rival';
import { rivalOf } from '../../engine/cup/teams';
import type { Day } from '../../engine/day/section';
import type { HomeInput } from '../../engine/home';
import { stadiumView } from '../../engine/home/stadium';
import { tacticForTour } from '../../engine/school/finish';
import { EMBLEM_FULL, emblemN, expertProgress, partOf } from '../../engine/school/medal';
import { KINDS, REPEAT_KIND, kindOf, lastNumbered, repeatDue, repeatStep, waitingKind } from '../../engine/school/order';
import type { School, Tour } from '../../engine/school/section';
import { wornOf } from '../base/play';

/** Туры, за которые даётся тактика мини-футбола (ТЗ-6.6). */
export const TACTIC_TOURS: readonly number[] = [4, 8, 12, 16];
/** Журнал сразу показывает все 18 основных туров (9 видов × 2 тура, 075-Р2). */
const MIN_ROWS = 18;

export interface JournalRow {
  type: 'tour' | 'repeat' | 'now' | 'next';
  n: number;
  kind: string;
  /** Медаль 0…3; у будущих строк 0. */
  medal: number;
  /** Столбец «Разобрано» (067-Р88): «разобрать» — в записи есть неразобранные промахи (`miss`), «разобрано» — были и разобраны, иначе пусто. */
  fixed: 'none' | 'done' | 'todo';
  /** Номер тура для «Реванша» из журнала — у строки «разобрать», иначе null. */
  fixN: number | null;
  tactic: boolean;
  /** Id тактики мини-футбола (`wing` | `press` | `short` | `counter`), если тур открывает тактику, иначе null. */
  tacticId: string | null;
  /** Этот тур принёс клубу долю щита своего вида (первая медаль вида, Момент 28). */
  emblemPart: boolean;
  /** Повтор ждёт своего часа (`repeatDue`). */
  waits: boolean;
}

export interface JournalView {
  rows: JournalRow[];
  /** Сколько видов ещё впереди после последней строки; 0 — строки нет. */
  ahead: number;
  emblem: number;
  /** Эмблема собрана (067-Р177): «Ещё тур» вместо «Тур N», заголовок «Эмблема собрана». */
  done: boolean;
  /** Сколько строк `rows` показано (все строки без обрезки пустого журнала, 075-Р2). */
  shown: number;
  /** Скрытых строк ниже нет (`0`, 075-Р2). */
  below: number;
  parts: { kind: string; on: boolean }[];
  tactics: { n: number; of: number; open: string[] };
  expert: { left: number; pct: number; done: boolean; bonusSteps: number };
  nowN: number;
  nowKind: string;
  /** Текущий тур — 2-й тур вида, чья доля щита уже собрана в 1-м туре (Момент 28). */
  nowPartTaken: boolean;
  due: boolean;
}

/**
 * Столбец «Разобрано» по записи тура (067-Р88, Р94). Нет `miss` (старая запись, тур без промахов) и повтор — пусто;
 * непусто — «разобрать»; `[]` — промахи были и все разобраны.
 */
export function fixedOf(t: Tour): JournalRow['fixed'] {
  if (t.kind === REPEAT_KIND || t.miss === undefined) return 'none';
  return t.miss.length > 0 ? 'todo' : 'done';
}

/** Вопрос «В каком ты классе?» — один раз: пока класса нет. Раздела нет (игрок не открыт) — не спрашиваем. */
export const needsGrade = (school: School | null): boolean => school !== null && school.grade === null;

/**
 * Ждёт ли тур на Доме (ТЗ-6.1): сегодня сыгран хотя бы один матч и тур дня ещё не взят. Тур дня — запись нумерации за сегодня;
 * повтор по расписанию (025 А7-Р9) его не заменяет. Но пока следующий тур — ожидание тренажёра (`waitingKind`), все туры идут
 * видом повтора, и любая запись за сегодня — это тур дня (067-Р146), иначе «Тур ждёт» зовёт после каждого матча вечно.
 * `done` — виды с взятым тренажёром (Р203): ожидание снято, тур дня за сегодня — только запись нумерации.
 */
export function tourWaits(school: School, day: Pick<Day, 'today' | 'todayN'>, today: string, done: readonly string[]): boolean {
  const todays = school.tours.filter((t) => t.day === today);
  const taken = todays.some((t) => t.kind !== REPEAT_KIND) || (todays.length > 0 && waitingKind(school, done) !== null);
  return day.today === today && day.todayN >= 1 && !taken;
}

/** Поставщик Дома (`HomeExtras`): число собранных частей эмблемы и «тур ждёт». */
export const schoolExtras = (school: School, day: Pick<Day, 'today' | 'todayN'>, today: string, done: readonly string[]): { emblemN: number; tourWaits: boolean } => ({
  emblemN: emblemN(school.emblem),
  tourWaits: tourWaits(school, day, today, done),
});

/** Прокрутка журнала к строке «сейчас» (Э3.09–14, 075-Р2): активный тур и две строки за ним в окне, верх окна — на границе строки. */
export function journalScrollOf(nowIdx: number, clientH: number, maxScroll: number, rowH: number): { target: number; tail: number } {
  if (nowIdx <= 0 || clientH <= 0 || rowH <= 0) return { target: 0, tail: 0 };
  const need = Math.max(0, (nowIdx + 3) * rowH - clientH);
  const target = Math.ceil(need / rowH) * rowH;
  return { target, tail: Math.max(0, target - Math.max(0, maxScroll)) };
}

/** Данные окна всех 4 тактик мини-футбола в «Школе» (адаптация Э4.50, 075-Р2): поле ступени ребёнка, цвета формы клуба и соперника, статусы туров 4/8/12/16. */
export interface TacticModalCard {
  id: string;
  tour: number;
  open: boolean;
}
export interface TacticModalView {
  built: number;
  gold: boolean;
  ours: string;
  trim: string | undefined;
  rival: string;
  cards: TacticModalCard[];
}
export function tacticModalView(
  open: readonly string[],
  sections: Parameters<typeof wornOf>[0],
  input: HomeInput | null,
): TacticModalView {
  const stadium = input ? stadiumView(input) : null;
  const worn = wornOf(sections);
  const rival = rivalBodyOf(rivalOf(input?.cur ?? 1), worn.kit);
  return {
    built: stadium?.built ?? 0,
    gold: stadium?.golds.includes(1) ?? false,
    ours: worn.kit.body,
    trim: worn.kit.trim,
    rival,
    cards: TACTIC_IDS.map((id) => ({ id, tour: tacticTour(id), open: open.includes(id) })),
  };
}

export function journalView(school: School): JournalView {
  const numbered = school.tours.filter((t) => t.kind !== REPEAT_KIND);
  const due = repeatDue(school);
  const nowN = lastNumbered(school) + 1;
  const nowKind = kindOf(nowN).id;
  const seenPartKinds = new Set<string>();
  const rows: JournalRow[] = school.tours.map((t) => {
    const isRepeat = t.kind === REPEAT_KIND;
    const tacticId = isRepeat ? null : tacticForTour(t.n);
    const givesPart = !isRepeat && t.medal >= 1 && partOf(t.kind) >= 0 && !seenPartKinds.has(t.kind);
    if (givesPart) seenPartKinds.add(t.kind);
    return {
      type: isRepeat ? 'repeat' : 'tour',
      n: t.n,
      kind: t.kind,
      medal: t.medal,
      fixed: fixedOf(t),
      fixN: fixedOf(t) === 'todo' ? t.n : null,
      tactic: tacticId !== null,
      tacticId,
      emblemPart: givesPart,
      waits: false,
    };
  });
  const blank = (type: JournalRow['type'], n: number): JournalRow => {
    const tacticId = type === 'repeat' ? null : tacticForTour(n);
    return { type, n, kind: kindOf(n).id, medal: 0, fixed: 'none', fixN: null, tactic: tacticId !== null, tacticId, emblemPart: false, waits: false };
  };
  if (due) {
    // ждущий повтор стоит там, где подошёл срок: после тура, на котором набралось нужное число (Э3.14: после 12-го, 13-й уже сыгран; 067-Р179)
    const { every } = repeatStep(school);
    const lastRep = school.tours.map((t) => t.kind === REPEAT_KIND).lastIndexOf(true);
    const dueAfter = school.tours.map((t, i) => ({ t, i })).filter(({ t, i }) => i > lastRep && t.kind !== REPEAT_KIND)[every - 1];
    const at = dueAfter !== undefined ? dueAfter.i + 1 : rows.length;
    rows.splice(at, 0, { ...blank('repeat', nowN), kind: REPEAT_KIND, waits: true });
  }
  rows.push(blank('now', nowN));
  const lastShown = Math.max(MIN_ROWS, nowN + 2);
  for (let n = nowN + 1; n <= lastShown; n++) rows.push(blank('next', n));
  const exp = expertProgress(school);
  const openTactics = numbered
    .filter((t) => t.medal >= 1)
    .map((t) => tacticForTour(t.n))
    .filter((id): id is string => id !== null);
  const openUnique = [...new Set(openTactics)];
  const nowIdx = partOf(nowKind);
  const nowPartTaken = nowIdx >= 0 && ((school.emblem & (1 << nowIdx)) !== 0 || seenPartKinds.has(nowKind));
  return {
    rows,
    done: emblemN(school.emblem) >= EMBLEM_FULL,
    shown: rows.length,
    below: 0,
    ahead: KINDS.filter((k) => k.from > lastShown).length,
    emblem: emblemN(school.emblem),
    parts: KINDS.map((k, i) => ({ kind: k.id, on: (school.emblem & (1 << i)) !== 0 })),
    tactics: { n: openUnique.length, of: TACTIC_TOURS.length, open: openUnique },
    expert: { left: exp.left, pct: Math.min(100, Math.round((exp.steps / exp.target) * 100)), done: exp.done, bonusSteps: exp.bonusSteps },
    nowN,
    nowKind,
    nowPartTaken,
    due,
  };
}
