/**
 * Раздел `day` (065-Р9): игровые дни и доигранные матчи (ТЗ-10.2, 10.9). Игровой день — календарный день с ≥ 1 доигранным
 * матчем; пропуски ничего не сжигают. Чистые функции: день и часы приходят снаружи.
 * v2 (068 Т3): время печати (ТЗ-10.3, 10.5, 10.7), точности матчей по ступеням и серия матчей одного урока за день для
 * «пальцы устали» (ТЗ-10.4, 068-Р6, 068-Р18).
 */
import { badCounters, isDay, isInt, isRecord, type SectionDef } from '../save/section';

export interface Day {
  /** Доигранных матчей всего. */
  played: number;
  /** Игровых дней всего. */
  days: number;
  /** Последний игровой день `ГГГГ-ММ-ДД`; `null` — матчей ещё не было. */
  today: string | null;
  /** Доигранных матчей в день `today`. */
  todayN: number;
  /** Время последнего доигранного матча, мс (для «Капитан вернулся!», ТЗ-2.11); `null` — не было. */
  last: number | null;
  // Поля v2 необязательны на чтении: фикстуры стенда кадров (`tools/accepted/states.mjs`) пишут разделы сырыми, без `up`;
  // новые сохранения `empty()` и `up` дают их всегда. Станут обязательными, когда генератор фикстур их допишет.
  /** Время ввода за всё время, мс (матчи и уроки; одно поле на ритм и страницу родителя). */
  typedMs?: number;
  /** Время ввода в день `msDay`, мс. */
  todayMs?: number;
  /** День `ГГГГ-ММ-ДД`, к которому относится `todayMs`; `null` — печати ещё не было. */
  msDay?: string | null;
  /** Значение `typedMs` на последней разминке (или в начале дня): с него считаем ≈ 20 мин до следующей (ТЗ-10.5). */
  warmFrom?: number;
  /** Точности последних доигранных матчей по ступени (ключ — номер ступени строкой), ‰, старые слева, не больше `ACC_KEEP` (ТЗ-10.4). */
  acc?: Record<string, number[]>;
  /** Серия последних доигранных матчей одного урока в один игровой день (068-Р18): `n` — сколько подряд; `null` — матчей не было. */
  series?: Series | null;
  /** День `ГГГГ-ММ-ДД`, в который итог дня уже пора было показать, а карточка его не показала («Застрял», 068-Р70): следующий матч этого дня покажет. Нет или другой день — долга нет. */
  summaryMissed?: string | null;
  /** Фактическая активность по дням (071-Т65-Р6): только новые дельты, старый `typedMs` сюда не переносится. */
  history?: DayHistory[];
}

/** Миллисекунды в порядке Р6: печать / Школа / учебное / развлечения. */
export type ActivityMs = [number, number, number, number];
export const ACTIVITY_KINDS = ['print', 'school', 'study', 'fun'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];
export const HISTORY_KEEP = 14;

/** Один активный день: точности идут в порядке финальных свистков, `late` — любой шаг в 21:00 или позже. */
export interface DayHistory {
  day: string;
  ms: ActivityMs;
  acc: number[];
  late: boolean;
}

/** Серия: урок, игровой день `ГГГГ-ММ-ДД` и число его доигранных матчей подряд в этот день. */
export interface Series {
  lessonId: string;
  day: string;
  n: number;
}

/** Сколько последних точностей ступени хранить: норма — медиана пяти матчей (ТЗ-10.4). */
export const ACC_KEEP = 5;

export const emptyDay = (): Day => ({ played: 0, days: 0, today: null, todayN: 0, last: null, typedMs: 0, todayMs: 0, msDay: null, warmFrom: 0, acc: {}, series: null });

/** Финальный свисток матча в день `day` в момент `now`: матч засчитан, день — при первом матче дня. */
export function playedMatch(d: Day, day: string, now: number): Day {
  const same = d.today === day;
  return { ...d, played: d.played + 1, days: same ? d.days : d.days + 1, today: day, todayN: same ? d.todayN + 1 : 1, last: now };
}

/** Время ввода `ms` в день `day`: в новый день счёт дня и разминки начинается заново (story.md §4а). Дробное и отрицательное — к целому ≥ 0. */
export function addTyped(d: Day, day: string, ms: number): Day {
  const add = Number.isFinite(ms) ? Math.round(Math.max(0, ms)) : 0;
  const fresh = d.msDay !== day;
  const typed = d.typedMs ?? 0;
  return { ...d, typedMs: typed + add, todayMs: (fresh ? 0 : (d.todayMs ?? 0)) + add, msDay: day, warmFrom: fresh ? typed : (d.warmFrom ?? 0) };
}

const emptyHistory = (day: string): DayHistory => ({ day, ms: [0, 0, 0, 0], acc: [], late: false });

/** Вставить день по дате, не оставляя дубля и сохраняя только 14 последних активных дат. */
function keepHistory(history: readonly DayHistory[] | undefined, next: DayHistory): DayHistory[] {
  return [...(history ?? []).filter((h) => h.day !== next.day), next].sort((a, b) => a.day.localeCompare(b.day)).slice(-HISTORY_KEEP);
}

/** Активная дельта `ms` в категорию `kind`; местные день и час приходят снаружи. Нулевая/битая дельта день не создаёт. */
export function addActivity(d: Day, day: string, kind: ActivityKind, ms: number, hour: number): Day {
  const add = Number.isFinite(ms) ? Math.round(Math.max(0, ms)) : 0;
  const at = ACTIVITY_KINDS.indexOf(kind);
  if (!isDay(day) || at < 0 || add === 0) return d;
  const old = d.history?.find((h) => h.day === day) ?? emptyHistory(day);
  const values = [...old.ms] as ActivityMs;
  values[at] = values[at]! + add;
  const late = old.late || (Number.isInteger(hour) && hour >= 21 && hour <= 23);
  return { ...d, history: keepHistory(d.history, { ...old, ms: values, late }) };
}

/**
 * Доигранный матч урока `lessonId` ступени `stage` в игровой день `day` с точностью `permille`: точность — в окно пяти последних
 * матчей ступени (округлена и зажата в 0…1000), серия растёт, если прошлый матч — того же урока в тот же день, иначе — заново с 1.
 * Общий финальный свисток также добавляет точность в хронологию активного дня (071-Т65-Р6).
 */
export function addAcc(d: Day, day: string, lessonId: string, stage: number, permille: number): Day {
  const p = Number.isFinite(permille) ? Math.round(Math.min(1000, Math.max(0, permille))) : 0;
  const key = String(stage);
  const was = d.acc?.[key] ?? [];
  const s = d.series;
  const n = s !== null && s !== undefined && s.lessonId === lessonId && s.day === day ? s.n + 1 : 1;
  let history = d.history;
  if (isDay(day)) {
    const old = history?.find((h) => h.day === day) ?? emptyHistory(day);
    history = keepHistory(history, { ...old, acc: [...old.acc, p] });
  }
  return { ...d, acc: { ...d.acc, [key]: [...was, p].slice(-ACC_KEEP) }, series: { lessonId, day, n }, ...(history === undefined ? {} : { history }) };
}

/** Ошибки необязательной истории: форма записей, строгая хронология и предел четырнадцати дней. */
function checkHistory(value: unknown): string[] {
  if (!Array.isArray(value)) return ['history'];
  const why: string[] = [];
  const mark = (code: string): void => { if (!why.includes(code)) why.push(code); };
  if (value.length > HISTORY_KEEP) mark('history:limit');
  let previous: string | null = null;
  for (const item of value) {
    if (!isRecord(item)) { mark('history:v'); continue; }
    if (!isDay(item.day)) mark('history:day');
    else {
      if (previous !== null && item.day <= previous) mark('history:order');
      previous = item.day;
    }
    if (typeof item.late !== 'boolean') mark('history:late');
    if (!Array.isArray(item.ms) || item.ms.length !== ACTIVITY_KINDS.length || !item.ms.every((ms) => isInt(ms) && ms >= 0)) mark('history:ms');
    if (!Array.isArray(item.acc) || !item.acc.every((p) => isInt(p) && p >= 0 && p <= 1000)) mark('history:acc');
  }
  return why;
}

export const dayDef: SectionDef<Day> = {
  name: 'day',
  v: 2,
  empty: emptyDay,
  // v1 → v2: счётчики те же, печати и точностей нет — считаем с нуля (формат свободен до выпуска, 060-Р7)
  up: { 2: (d) => (isRecord(d) ? { ...emptyDay(), ...d } : d) },
  check(d) {
    if (!isRecord(d)) return ['shape'];
    const x = d;
    const why = badCounters(x, ['played', 'days', 'todayN']);
    if (x.today !== null && !isDay(x.today)) why.push('today');
    if (x.last !== null && (!isInt(x.last) || x.last < 0)) why.push('last');
    why.push(...badCounters(x, ['typedMs', 'todayMs', 'warmFrom'].filter((k) => x[k] !== undefined)));
    if (x.msDay !== undefined && x.msDay !== null && !isDay(x.msDay)) why.push('msDay');
    if (x.summaryMissed !== undefined && x.summaryMissed !== null && !isDay(x.summaryMissed)) why.push('summaryMissed');
    if (x.series !== undefined && x.series !== null && !(isRecord(x.series) && typeof x.series.lessonId === 'string' && isDay(x.series.day) && isInt(x.series.n) && x.series.n >= 1)) why.push('series');
    if (x.acc !== undefined) {
      if (!isRecord(x.acc)) why.push('acc');
      else if (!Object.values(x.acc).every((a) => Array.isArray(a) && a.length <= ACC_KEEP && a.every((p) => isInt(p) && p >= 0 && p <= 1000))) why.push('acc:v');
    }
    if (x.history !== undefined) why.push(...checkHistory(x.history));
    return why;
  },
};
