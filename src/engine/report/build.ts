/** Общий отчёт для разбора (069-Р7): чистая сборка из готовых частей; время и сведения о браузере приходят снаружи. */
import type { Channel } from '../release/keys';

export interface Unavailable {
  unavailable: string;
}

export interface ReportBrowser {
  ua: string;
  lang: string;
  window: [number, number];
  screen: [number, number];
  dpr: number;
}

export interface ReportMeta {
  made: string;
  app: string;
  channel: Channel;
  base: string;
  route: string;
  browser: ReportBrowser;
}

export interface ReportParts {
  save: string | Unavailable;
  matches: readonly unknown[] | Unavailable;
  events: readonly unknown[] | Unavailable;
}

export interface KeykickReport extends ReportMeta, ReportParts {
  kind: 'keykick-report';
  fmt: 1;
}

/** Собирает объект без чтения окружения: отказы частей уже представлены как `unavailable`. */
export function buildReport(meta: ReportMeta, parts: ReportParts): KeykickReport {
  return { kind: 'keykick-report', fmt: 1, ...meta, ...parts };
}

/** `keykick-report-ГГГГ-ММ-ДД-ЧЧММ.json` из ISO-времени, без зависимости от локали. */
export function reportFileName(made: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(made);
  if (!match) throw new RangeError('reportFileName: ISO time expected');
  return `keykick-report-${match[1]}-${match[2]?.replace(':', '')}.json`;
}
