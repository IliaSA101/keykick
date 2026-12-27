/**
 * Страница родителя (063 Т11): числа игрока, «последний файл» и строки «Что изменится» при загрузке файла. Чистые функции:
 * сегодняшний день и порядок уроков приходят снаружи, хранилища и Vue нет.
 */
import { restoreFacts, type Fact } from '../club/start';
import type { CourseProgress } from '../course/reconcile';
import type { Day } from '../day/section';
import type { Envelope } from '../save/envelope';
import type { ImportPlan } from '../save/import';
import type { Pick } from '../save/restore';
import { dayNo } from '../save/remind';
import { isDay } from '../save/section';
import { isObj, num, playedOf, summarize } from '../save/snapshot';

/** Что показываем в плитках; `null` — раздела нет или он не той формы (плитки нет, не «0»). */
export interface ProgressFacts {
  coins: number | null;
  stars: number | null;
  matches: number | null;
  days: number | null;
  /** Номер текущего урока в курсе (1…) и сколько уроков в курсе; без порядка уроков — `null`. */
  lessonNo: number | null;
  lessonsAll: number | null;
  passed: number | null;
}

export function progressFacts(env: Envelope, order: readonly string[]): ProgressFacts {
  const own = (name: string): unknown => (Object.hasOwn(env.sections, name) ? env.sections[name]?.data : undefined);
  const sum = summarize(env);
  const day = own('day');
  const course = own(`course:${env.course}`);
  const at = sum.lesson === null ? -1 : order.indexOf(sum.lesson);
  const passed = isObj(course) && isObj(course.lessons) ? Object.values(course.lessons).filter((m) => isObj(m) && (num(m.stars) ?? 0) > 0).length : null;
  return {
    coins: sum.coins,
    stars: sum.stars,
    matches: playedOf(env),
    days: isObj(day) ? num(day.days) : null,
    lessonNo: at >= 0 ? at + 1 : null,
    lessonsAll: order.length > 0 ? order.length : null,
    passed,
  };
}

/** Подпись вкладки игрока и заголовка копий (Момент 5, 13.12): название клуба (пусто — новый клуб) и номер текущего урока. */
export interface PlayerSubtitle {
  club: string;
  lessonNo: number | null;
}

export function playerSubtitle(env: Envelope, order: readonly string[]): PlayerSubtitle {
  const clubData = Object.hasOwn(env.sections, 'club') ? env.sections.club?.data : undefined;
  const club = isObj(clubData) && typeof clubData.name === 'string' ? clubData.name.trim() : '';
  return { club, lessonNo: progressFacts(env, order).lessonNo };
}

/**
 * «Поставить урок» (Момент 11, 08.12): двусторонний переход по всему курсу `order` (1–32).
 * Вперёд (`at > cur`): пропущенным без отметки добавляется проход без звёзд с `back: true`; существующие отметки не меняются.
 * Назад (`at < cur`): `current = target`, отметки прохождения у уроков с индексом `≥ at` очищаются; архив и `leaguesDone` сохраняются.
 * Отказ — `null`, вход и `order` не мутируются; повтор текущего урока возвращает прежний объект.
 */
export function setLesson(progress: CourseProgress, target: string, order: readonly string[], day: string): CourseProgress | null {
  const at = order.indexOf(target);
  if (order.length === 0 || at < 0) return null;
  if (progress.current === target) return progress;
  const cur = order.indexOf(progress.current);
  let lessons = progress.lessons;
  if (cur >= 0 && at < cur) {
    for (let i = at; i < order.length; i += 1) {
      const id = order[i]!;
      if (!Object.hasOwn(lessons, id)) continue;
      if (lessons === progress.lessons) lessons = { ...lessons };
      delete lessons[id];
    }
    return { ...progress, current: target, lessons };
  }
  for (let i = 0; i < at; i += 1) {
    const id = order[i]!;
    if (Object.hasOwn(lessons, id)) continue;
    if (lessons === progress.lessons) lessons = { ...lessons };
    lessons[id] = { stars: 0, best: 0, tries: 0, done: day, back: true };
  }
  return { ...progress, current: target, lessons };
}

/**
 * Безопасный сброс незавершённой серии в `day` при откате урока назад на `target`:
 * если `day.series` указывает на урок с индексом `≥ target`, сбрасывается только `series` (дни, матчи, история и время сохраняются).
 */
export function trimDaySeries(day: Day | undefined, target: string, order: readonly string[]): Day | undefined {
  if (day === undefined || day.series === undefined || day.series === null) return undefined;
  const at = order.indexOf(target);
  const seriesAt = order.indexOf(day.series.lessonId);
  if (at < 0 || seriesAt < at) return undefined;
  return { ...day, series: null };
}

export type LastFile = { kind: 'never' } | { kind: 'today' } | { kind: 'ago'; days: number };

/** Когда сохраняли файл: `exported` — день `ГГГГ-ММ-ДД` из записи устройства (не день — «ещё не сохраняли»; будущее — «сегодня»). */
export function lastFile(exported: unknown, today: string): LastFile {
  if (!isDay(exported) || !isDay(today)) return { kind: 'never' };
  const days = Math.round(dayNo(today) - dayNo(exported));
  return days <= 0 ? { kind: 'today' } : { kind: 'ago', days };
}

/**
 * Строка «Что изменится»: новый игрок из файла, совпавший (`mine: null` — на компьютере не открывается) или игрок только
 * на компьютере (`here`: в файле его нет — останется как есть, `theirs` пуст; кадр Э6.54).
 */
export interface ChangeRow {
  pid: string;
  name: string;
  /** Название клуба для различения тёзок в таблице «Что изменится» (`''` — новый клуб без названия); у уникальных имён `undefined`. */
  club?: string;
  kind: 'new' | 'clash' | 'here';
  mine: Fact[] | null;
  theirs: Fact[];
  /** Новый игрок из файла лежит в корзине на этом компьютере (в колонке «Сейчас» — «в корзине», а не «нет»). */
  binned?: true;
}

const foldedName = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

export function changeRows(plan: ImportPlan, here: readonly Envelope[], order: readonly string[], binned: ReadonlySet<string> = new Set()): ChangeRow[] {
  if (plan.kind !== 'ok') return [];
  const raw: { row: ChangeRow; club: string }[] = [];
  for (const c of plan.clash) {
    const mine = here.find((e) => e.pid === c.pid);
    raw.push({
      row: { pid: c.pid, name: c.file.name, kind: 'clash', mine: mine ? restoreFacts(mine, order) : null, theirs: restoreFacts(c.file, order) },
      club: playerSubtitle(mine ?? c.file, order).club,
    });
  }
  for (const e of plan.add) {
    raw.push({
      row: { pid: e.pid, name: e.name, kind: 'new', mine: [], theirs: restoreFacts(e, order), ...(binned.has(e.pid) ? { binned: true as const } : {}) },
      club: playerSubtitle(e, order).club,
    });
  }
  const inFile = new Set([...plan.clash.map((c) => c.pid), ...plan.add.map((e) => e.pid)]);
  for (const e of here) {
    if (inFile.has(e.pid)) continue;
    raw.push({
      row: { pid: e.pid, name: e.name, kind: 'here', mine: restoreFacts(e, order), theirs: [] },
      club: playerSubtitle(e, order).club,
    });
  }
  const counts = new Map<string, number>();
  for (const { row } of raw) {
    const k = foldedName(row.name);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return raw.map(({ row, club }) => ((counts.get(foldedName(row.name)) ?? 0) > 1 ? { ...row, club } : row));
}

/** Выбор по умолчанию — «оставить на компьютере»: пока родитель не решил иное, ничего не перезаписывается (063-Р56). */
export function defaultPicks(plan: ImportPlan): Record<string, Pick> {
  return plan.kind === 'ok' ? Object.fromEntries(plan.clash.map((c) => [c.pid, 'mine' as const])) : {};
}

/** Ключ строки для отказа корзины (063-Р66): у каждой причины своя строка, «нет места» — только у `limit`; остальное — общее «не записалось». `busy` — со своим именем, здесь не участвует. */
export type BinNote = 'limit' | 'phrase' | 'conflict' | 'readonly' | 'listed' | 'fail';
export function binNoteKey(why: string): BinNote {
  return why === 'limit' || why === 'phrase' || why === 'conflict' || why === 'readonly' || why === 'listed' ? why : 'fail';
}
