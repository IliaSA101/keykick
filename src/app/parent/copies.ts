/**
 * Предпросмотр существующих копий c1…c3 (071-Т65-Р7): только чтение сырого и openPlayer в памяти.
 * Здесь нет миграции на диск, карантина и восстановления: файл копии делает transfer.copySnapshot, запись — transfer.plan/apply.
 */
import { openPlayer } from '../../engine/save/open';
import type { SectionDef } from '../../engine/save/section';
import { isObj } from '../../engine/save/snapshot';
import { SECTIONS } from '../save/sections';
import type { Got } from '../save/storage';
import type { Store } from '../save/types';

export type CopyState = 'ok' | 'broken' | 'newer' | 'wrong-pid';

/** Только факты, которые действительно есть в конверте: даты и причины создания копии в формате нет. */
export interface CopyPreview {
  slot: 1 | 2 | 3;
  /** Владелец ключа копии; у wrong-pid pid внутри конверта другой. */
  pid: string;
  name: string | null;
  rev: number | null;
  app: string | null;
  state: CopyState;
}

function facts(raw: string): Pick<CopyPreview, 'name' | 'rev' | 'app'> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObj(parsed)) return { name: null, rev: null, app: null };
    return {
      name: typeof parsed.name === 'string' ? parsed.name : null,
      rev: typeof parsed.rev === 'number' && Number.isFinite(parsed.rev) ? parsed.rev : null,
      app: typeof parsed.app === 'string' ? parsed.app : null,
    };
  } catch {
    return { name: null, rev: null, app: null };
  }
}

/** Существующие слоты в порядке c1…c3; отказ чтения не маскируется пустым списком. */
export function readCopyPreviews(store: Store, pid: string, defs: readonly SectionDef<unknown>[] = SECTIONS): Got<CopyPreview[], 'denied'> {
  const copies = store.readCopies(pid);
  if (!copies.ok) return copies;
  const value: CopyPreview[] = [];
  for (const { slot, raw } of copies.value) {
    const opened = openPlayer(raw, defs);
    const state: CopyState = opened.kind === 'ok' ? (opened.env.pid === pid ? 'ok' : 'wrong-pid') : opened.kind;
    value.push({ slot, pid, ...facts(raw), state });
  }
  return { ok: true, value };
}
