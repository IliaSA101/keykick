/**
 * Настройки звука из записи устройства (071-Р8, ТЗ-11.14): общий «без звука», раздельные звуки / музыка / голос и одна
 * общая громкость. Чистые функции: хранилища и часов нет. Кривое поле — по умолчанию, игру не роняет.
 */
import type { Device } from '../save/device';

export interface SoundSettings {
  /** Общий «без звука»: false гасит всё. */
  on: boolean;
  sfx: boolean;
  /** Мягкий щелчок обычной клавиши при печати (по умолчанию выключен — ребёнок слышит свою клавиатуру). */
  keyClick: boolean;
  music: boolean;
  voice: boolean;
  /** Одна общая громкость, 0…1. */
  vol: number;
}

export type SoundKind = 'sfx' | 'music' | 'voice';

export const DEFAULT_SOUND: Readonly<SoundSettings> = { on: true, sfx: true, keyClick: false, music: true, voice: true, vol: 0.7 };

const BOOLS = ['on', 'sfx', 'keyClick', 'music', 'voice'] as const;

/** Настройки из `device.sound` (что угодно): каждое негодное поле берёт значение по умолчанию, громкость сжата в 0…1. */
export function soundFrom(raw: unknown): SoundSettings {
  const src = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: SoundSettings = { ...DEFAULT_SOUND };
  for (const k of BOOLS) {
    const v = src[k];
    if (typeof v === 'boolean') out[k] = v;
  }
  if (typeof src.vol === 'number' && Number.isFinite(src.vol)) out.vol = Math.min(1, Math.max(0, src.vol));
  return out;
}

/** Звучит ли вид звука: общий «без звука» выше раздельных. */
export function allows(s: SoundSettings, kind: SoundKind): boolean {
  return s.on && s[kind];
}

/** Громкость, с которой играть вид звука; 0 — не играть вовсе. */
export function levelOf(s: SoundSettings, kind: SoundKind): number {
  return allows(s, kind) ? s.vol : 0;
}

/** Устройство с новыми настройками: `rev + 1`, чужие поля `sound` не тронуты. Записать — `store.saveDevice(next, device.rev)`. */
export function withSound(device: Device, s: SoundSettings): Device {
  return { ...device, rev: device.rev + 1, sound: { ...device.sound, ...s } };
}
