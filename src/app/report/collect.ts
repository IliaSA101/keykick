/** Сбор и локальное скачивание общего отчёта (069 Т3). Каждая часть под защитой; сетевых обращений нет. */
import { buildReport, reportFileName, type KeykickReport, type ReportMeta, type Unavailable } from '../../engine/report/build';
import { exportJournal } from '../../engine/journal';
import { APP_VERSION } from '../../engine/save/envelope';
import { openCrashDb } from '../crash/idb';
import { openIdb } from '../journal/idb';
import { saveTextFile } from '../parent/download';
import { clubText } from '../save/exportFile';
import { channelOf, currentSession } from '../save/session';
import { browserIdb, crashDbName, journalDbName } from '../save/storage';

export interface CollectDeps {
  meta: ReportMeta;
  save: () => string | Promise<string>;
  matches: () => readonly unknown[] | Promise<readonly unknown[]>;
  events: () => readonly unknown[] | Promise<readonly unknown[]>;
}

const reason = (err: unknown): Unavailable => ({ unavailable: err instanceof Error && err.message !== '' ? err.message : String(err) });

async function guarded<T>(read: () => T | Promise<T>): Promise<T | Unavailable> {
  try {
    return await read();
  } catch (err) {
    return reason(err);
  }
}

/** Собирает отчёт даже при синхронном броске или отказе обещания любой из трёх частей. */
export async function collectReport(deps: CollectDeps): Promise<KeykickReport> {
  const [save, matches, events] = await Promise.all([guarded(deps.save), guarded(deps.matches), guarded(deps.events)]);
  return buildReport(deps.meta, { save, matches, events });
}

/** Зависимости живого браузера. Сеанс только подсматривается: на экране сбоя новый сеанс не создаётся. */
export function browserReportDeps(now = new Date()): CollectDeps {
  const made = now.toISOString();
  const base = import.meta.env.BASE_URL;
  const channel = channelOf(base);
  const major = Number(APP_VERSION.split('.')[0]);
  const factory = browserIdb();
  const session = currentSession();
  return {
    meta: {
      made,
      app: APP_VERSION,
      channel,
      base,
      route: globalThis.location.hash,
      browser: {
        ua: globalThis.navigator.userAgent,
        lang: globalThis.navigator.language,
        window: [globalThis.innerWidth, globalThis.innerHeight],
        screen: [globalThis.screen.width, globalThis.screen.height],
        dpr: globalThis.devicePixelRatio,
      },
    },
    save: () => {
      if (!session) throw new Error('session-not-open');
      const out = clubText(session, made, globalThis.location.href);
      if (!out.ok) throw new Error(out.why);
      return out.text;
    },
    matches: async () => {
      const db = await openIdb(factory, journalDbName(major, channel));
      if (!db) throw new Error('indexeddb-unavailable');
      return exportJournal(await db.all());
    },
    events: async () => {
      const db = await openCrashDb(factory, crashDbName(major, channel));
      if (!db) throw new Error('indexeddb-unavailable');
      return db.all();
    },
  };
}

export type DownloadReport = { ok: true; name: string } | { ok: false };

/** Один файл на нажатие; повтор, пока идёт сбор, — холостой. Имя возвращается окну только после успешного скачивания. */
export function createCrashSaver(download: () => Promise<DownloadReport>, saved: (name: string) => void): () => Promise<void> {
  let busy = false;
  return async () => {
    if (busy) return;
    busy = true;
    try {
      const out = await download();
      if (out.ok) saved(out.name);
    } finally {
      busy = false;
    }
  };
}

/** Скачивает локально JSON; отметку «клуб выгружен» и обычный файл сохранения не меняет. */
export async function downloadReport(deps = browserReportDeps(), saveFile = saveTextFile): Promise<DownloadReport> {
  const report = await collectReport(deps);
  const name = reportFileName(report.made);
  return saveFile(name, JSON.stringify(report, null, 2)) ? { ok: true, name } : { ok: false };
}
