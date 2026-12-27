/**
 * Родительская сводка времени (071-Т65-Р6): сегодня, последние семь активных дней и метки ритма.
 * Только структура для будущего экрана: местная дата приходит снаружи, тексты и часы здесь не вычисляются.
 */
import type { ActivityMs, Day, DayHistory } from '../day/section';

const MINUTE = 60_000;
const HOUR_RUN = 60 * MINUTE;
const WEEK_ACTIVE = 7;
const ACC_DROP = 30; // 3 процентных пункта; точность хранится в промилле.

export interface ParentTimeDay {
  day: string;
  ms: ActivityMs;
  totalMs: number;
  late: boolean;
  accDrop: boolean;
}

export interface Over60Run {
  from: string;
  to: string;
  days: number;
}

export interface ParentTimeSummary {
  today: ActivityMs;
  week: ActivityMs;
  /** Не больше семи столбиков; при отсутствии активности сегодня последний столбик — нулевой `today`. */
  days: ParentTimeDay[];
  marks: {
    over60: Over60Run[];
    late: string[];
    accDrop: string[];
  };
}

const zeroMs = (): ActivityMs => [0, 0, 0, 0];
const totalOf = (h: DayHistory): number => h.ms.reduce((sum, ms) => sum + ms, 0);
const accDropOf = (h: DayHistory): boolean => h.acc.length >= 2 && h.acc[0]! - h.acc.at(-1)! >= ACC_DROP;
const emptyHistory = (day: string): DayHistory => ({ day, ms: zeroMs(), acc: [], late: false });
const toBar = (h: DayHistory): ParentTimeDay => ({ day: h.day, ms: [...h.ms], totalMs: totalOf(h), late: h.late, accDrop: accDropOf(h) });

function sumDays(days: readonly DayHistory[]): ActivityMs {
  return days.reduce<ActivityMs>((sum, h) => {
    for (let i = 0; i < sum.length; i += 1) sum[i] = sum[i]! + h.ms[i]!;
    return sum;
  }, zeroMs());
}

/** Отрезки трёх и более подряд активных дней с суммой строго больше 60 минут; календарные пропуски серию не обрывают. */
function over60Runs(days: readonly ParentTimeDay[]): Over60Run[] {
  const out: Over60Run[] = [];
  let run: ParentTimeDay[] = [];
  const flush = (): void => {
    if (run.length >= 3) out.push({ from: run[0]!.day, to: run.at(-1)!.day, days: run.length });
  };
  for (const day of days) {
    if (day.totalMs > HOUR_RUN) run.push(day);
    else { flush(); run = []; }
  }
  flush();
  return out;
}

/** Сводка по фактической истории; будущие относительно `today` записи и старый `typedMs` не участвуют. */
export function timeSummary(day: Day, today: string): ParentTimeSummary {
  const active = [...(day.history ?? [])].filter((h) => h.day <= today).sort((a, b) => a.day.localeCompare(b.day));
  const week = active.slice(-WEEK_ACTIVE);
  const chart = [...week];
  if (chart.at(-1)?.day !== today) chart.push(emptyHistory(today));
  const bars = chart.slice(-WEEK_ACTIVE).map(toBar);
  const weekBars = week.map(toBar);
  return {
    today: [...(active.find((h) => h.day === today)?.ms ?? zeroMs())],
    week: sumDays(week),
    days: bars,
    marks: {
      over60: over60Runs(weekBars),
      late: week.filter((h) => h.late).map((h) => h.day),
      accDrop: week.filter(accDropOf).map((h) => h.day),
    },
  };
}
