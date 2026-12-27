/**
 * Состояние перерыва на устройстве (071-Т65-Р3): только `loadDevice` + `saveDevice` с ожиданием `rev`.
 * Настройки и часы пишутся по свежему снимку, поэтому игроки, корзина, выгрузка и соседние поля сохраняются.
 * Подключения к вводу, маршрутам и Vue здесь нет.
 */
import { applyBreakSettings } from '../../engine/break/clock';
import { emptyBreak, type BreakClock, type BreakSettings, type BreakState } from '../../engine/break/model';
import { parseBreak } from '../../engine/break/parse';
import type { Device } from '../../engine/save/device';
import type { SaveErr, Store } from './store';

export type BreakDisk = Pick<Store, 'loadDevice' | 'saveDevice'>;
export type BreakRead = { ok: true; value: BreakState } | { ok: false; err: 'denied' | 'readonly' | 'broken' };
export type BreakWrite = { ok: true } | { ok: false; err: 'absent' | 'broken' | SaveErr | 'invalid'; why?: string[] };

/** Один уже прочитанный Device делят Session и контроллер: повторного чтения и гонки rev между ними нет. */
export function readBreak(got: ReturnType<BreakDisk['loadDevice']>): BreakRead {
  if (got.kind === 'ok' || got.kind === 'absent') return { ok: true, value: got.kind === 'ok' ? parseBreak(got.device.parent.break) : emptyBreak() };
  if (got.kind === 'newer') return { ok: false, err: 'readonly' };
  return { ok: false, err: got.kind };
}

/** Отсутствующее устройство и старое устройство без поля читаются как default/empty, но ничего не записывают. */
export function loadBreak(disk: BreakDisk): BreakRead {
  return readBreak(disk.loadDevice());
}

function writeBreak(disk: BreakDisk, change: (current: BreakState) => BreakState): BreakWrite {
  const got = disk.loadDevice();
  if (got.kind !== 'ok') {
    if (got.kind === 'newer') return { ok: false, err: 'readonly' };
    return { ok: false, err: got.kind };
  }
  const current = got.device.parent.break ?? emptyBreak();
  const next: Device = {
    ...got.device,
    rev: got.device.rev + 1,
    parent: { ...got.device.parent, break: change(current) },
  };
  return disk.saveDevice(next, got.device.rev);
}

export function saveBreakSettings(disk: BreakDisk, settings: BreakSettings): BreakWrite {
  return writeBreak(disk, (current) => {
    const next = { ...current.settings, ...settings };
    return { ...current, settings: next, clock: applyBreakSettings(current.clock, next) };
  });
}

export function saveBreakClock(disk: BreakDisk, clock: BreakClock): BreakWrite {
  return writeBreak(disk, (current) => ({ ...current, clock: { ...current.clock, ...clock } }));
}
