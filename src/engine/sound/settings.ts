/**
 * Настройки звука из записи устройства (071-Р8, ТЗ-11.14, Момент 14): общий «без звука», раздельные каналы
 * (звуки игры / трибуны / щелчок клавиш / музыка / голос), общая громкость и индивидуальные уровни каналов с
 * запоминанием прошлого уровня при выключении тумблера. Чистые функции: хранилища и часов нет.
 */
import type { Device } from '../save/device';

export type SoundKind = 'sfx' | 'stands' | 'music' | 'keyClick' | 'voice';
export type SoundControl = 'on' | SoundKind;
export type SoundLevels = Record<SoundKind, number>;

export interface SoundSettings {
  /** Общий «без звука»: false гасит всё. */
  on: boolean;
  sfx: boolean;
  /** Фоновый гул трибун стадиона (отдельно от разовых звуков игры, Момент 14). */
  stands: boolean;
  /** Мягкий щелчок обычной клавиши при печати (по умолчанию выключен — ребёнок слышит свою клавиатуру). */
  keyClick: boolean;
  music: boolean;
  voice: boolean;
  /** Общая громкость, 0…1. */
  vol: number;
  /** Индивидуальные уровни каналов, 0…1 (множители к общей громкости; сохраняются при mute). */
  levels: SoundLevels;
}

/** Патч настроек допускает частичное обновление `levels`. */
export type SoundPatch = Omit<Partial<SoundSettings>, 'levels'> & { levels?: Partial<SoundLevels> };

export const DEFAULT_LEVELS: Readonly<SoundLevels> = {
  sfx: 1,
  stands: 1,
  music: 1,
  keyClick: 1,
  voice: 1,
};

export const DEFAULT_SOUND: Readonly<SoundSettings> = {
  on: true,
  sfx: true,
  stands: true,
  keyClick: false,
  music: true,
  voice: true,
  vol: 0.7,
  levels: { ...DEFAULT_LEVELS },
};

const BOOLS = ['on', 'sfx', 'stands', 'keyClick', 'music', 'voice'] as const;
const KINDS: readonly SoundKind[] = ['sfx', 'stands', 'music', 'keyClick', 'voice'];

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function levelsFrom(raw: unknown): SoundLevels {
  const src = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: SoundLevels = { ...DEFAULT_LEVELS };
  for (const k of KINDS) {
    const v = src[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = clamp01(v);
  }
  return out;
}

/** Настройки из `device.sound` (что угодно): каждое негодное поле берёт значение по умолчанию, громкости сжаты в 0…1. */
export function soundFrom(raw: unknown): SoundSettings {
  const src = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: SoundSettings = { ...DEFAULT_SOUND, levels: levelsFrom(src.levels) };
  for (const k of BOOLS) {
    const v = src[k];
    if (typeof v === 'boolean') out[k] = v;
  }
  if (typeof src.vol === 'number' && Number.isFinite(src.vol)) out.vol = clamp01(src.vol);
  return out;
}

/** Звучит ли вид звука: общий «без звука» выше раздельных. */
export function allows(s: SoundSettings, kind: SoundKind): boolean {
  return s.on && s[kind];
}

/** Громкость, с которой играть вид звука; 0 — не играть вовсе. */
export function levelOf(s: SoundSettings, kind: SoundKind): number {
  return allows(s, kind) ? clamp01(s.vol * s.levels[kind]) : 0;
}

/** Уровень, который показывает ползунок канала в UI: при выключенном тумблере — 0, при включённом — сохранённый уровень. */
export function shownLevel(s: SoundSettings, key: SoundControl): number {
  if (!s[key]) return 0;
  return key === 'on' ? s.vol : s.levels[key];
}

/**
 * Переключить тумблер канала (или «Весь звук»): выключение сохраняет прошлый уровень громкости,
 * а включение возвращает его (если уровень был 0 — восстанавливает значение по умолчанию).
 */
export function toggleChannel(s: SoundSettings, key: SoundControl): SoundPatch {
  const nextOn = !s[key];
  if (!nextOn) return { [key]: false };
  if (key === 'on') return s.vol > 0 ? { on: true } : { on: true, vol: DEFAULT_SOUND.vol };
  return s.levels[key] > 0 ? { [key]: true } : { [key]: true, levels: { [key]: DEFAULT_LEVELS[key] } };
}

/**
 * Установить уровень ползунка канала (0…1): увод в 0 выключает тумблер без потери прошлого ненулевого уровня,
 * а любое положительное значение включает канал и запоминает новый уровень.
 */
export function setChannelLevel(_s: SoundSettings, key: SoundControl, value: number): SoundPatch {
  const v = Number.isFinite(value) ? clamp01(value) : 0;
  if (v === 0) return { [key]: false };
  if (key === 'on') return { on: true, vol: v };
  return { [key]: true, levels: { [key]: v } };
}

/** Устройство с новыми настройками: `rev + 1`, чужие поля `sound` не тронуты. Записать — `store.saveDevice(next, device.rev)`. */
export function withSound(device: Device, s: SoundSettings): Device {
  return { ...device, rev: device.rev + 1, sound: { ...device.sound, ...s, levels: { ...s.levels } } };
}
