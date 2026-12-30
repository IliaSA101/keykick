/**
 * Раздел `match` v1 (071-Т65-Р2, 074-Р1, 078 Т2): персональные пороги атаки, пресет строгости и ритм/объём атак.
 * `custom:false` — по пресету (`classic`/`soft`/`strict`), `true` — ручная ступень (`custom`).
 * Раздела в старом сохранении нет: открывается пустым, прежнее правило 0/3; без `preset` читается `custom ? 'custom' : 'classic'`.
 * Поля `volumePreset`, `maxAttackRows`, `volumePct` опциональны (обратная совместимость со старыми сохранениями).
 */
import { isInt, isRecord, type SectionDef } from '../save/section';

export const STRICT_PRESETS = ['classic', 'soft', 'strict', 'custom'] as const;
export type StrictPreset = (typeof STRICT_PRESETS)[number];

export const VOLUME_PRESETS = ['method', 'shortAttacks', 'compact', 'intensive', 'custom'] as const;
export type VolumePreset = (typeof VOLUME_PRESETS)[number];

export const VOLUME_PCTS = [70, 100, 130, 160] as const;
export type VolumePct = (typeof VOLUME_PCTS)[number];

export const ATTACK_ROW_MIN = 1;
export const ATTACK_ROW_MAX = 5;

export interface MatchSettings {
  goalMax: number;
  concedeMin: number;
  custom: boolean;
  /** Пресет строгости (074-Р1, Момент 24 ч. 3). Отсутствие в старом профиле → `custom ? 'custom' : 'classic'`. */
  preset?: StrictPreset;
  /** Пресет ритма и объёма атак (078 Т2, Момент 10). Отсутствие → `'method'`. */
  volumePreset?: VolumePreset;
  /** Максимум строк в одной атаке (`1..5` или `null` = как в уроке). */
  maxAttackRows?: number | null;
  /** Масштаб общего объёма строк матча в процентах (`70 | 100 | 130 | 160`). */
  volumePct?: VolumePct;
}

export interface VolumeConfig {
  preset: VolumePreset;
  maxAttackRows: number | null;
  volumePct: VolumePct;
}

export const presetOf = (s?: Partial<MatchSettings>): StrictPreset => s?.preset ?? (s?.custom ? 'custom' : 'classic');

export const volumePresetOf = (s?: Partial<MatchSettings>): VolumePreset => s?.volumePreset ?? 'method';

/** Разрешённый ритм и объём атак из настроек игрока (078 Т2). */
export function volumeOf(s?: Partial<MatchSettings>): VolumeConfig {
  const preset = volumePresetOf(s);
  if (preset === 'shortAttacks') return { preset, maxAttackRows: 2, volumePct: 100 };
  if (preset === 'compact') return { preset, maxAttackRows: null, volumePct: 70 };
  if (preset === 'intensive') return { preset, maxAttackRows: null, volumePct: 160 };
  if (preset === 'custom') {
    const rawMax = s?.maxAttackRows;
    const maxAttackRows = rawMax === undefined || rawMax === null
      ? null
      : Math.max(ATTACK_ROW_MIN, Math.min(ATTACK_ROW_MAX, Math.floor(rawMax)));
    const volumePct: VolumePct = s?.volumePct !== undefined && (VOLUME_PCTS as readonly number[]).includes(s.volumePct)
      ? s.volumePct
      : 100;
    return { preset, maxAttackRows, volumePct };
  }
  return { preset: 'method', maxAttackRows: null, volumePct: 100 };
}

/** Признак, что выбран нестандартный ритм или объём атак (не `'method'`). */
export function hasVolumeOverride(s?: Partial<MatchSettings>): boolean {
  const v = volumeOf(s);
  return v.preset !== 'method' || v.maxAttackRows !== null || v.volumePct !== 100;
}

/** Переносит опциональные поля объёма из `source`, не добавляя лишних `undefined`-ключей. */
export function pickVolumeFields(source?: Partial<MatchSettings>): Pick<MatchSettings, 'volumePreset' | 'maxAttackRows' | 'volumePct'> {
  const out: Pick<MatchSettings, 'volumePreset' | 'maxAttackRows' | 'volumePct'> = {};
  if (source?.volumePreset !== undefined) out.volumePreset = source.volumePreset;
  if (source?.maxAttackRows !== undefined) out.maxAttackRows = source.maxAttackRows;
  if (source?.volumePct !== undefined) out.volumePct = source.volumePct;
  return out;
}

export const emptyMatch = (): MatchSettings => ({ goalMax: 0, concedeMin: 3, custom: false });

export const matchDef: SectionDef<MatchSettings> = {
  name: 'match',
  v: 1,
  empty: emptyMatch,
  up: {},
  check(d) {
    if (!isRecord(d)) return ['shape'];
    const why: string[] = [];
    const goal = isInt(d.goalMax) && d.goalMax >= 0 && d.goalMax <= 3;
    const concede = isInt(d.concedeMin) && d.concedeMin >= 1 && d.concedeMin <= 7;
    if (!goal) why.push('goalMax');
    if (!concede) why.push('concedeMin');
    if (goal && concede && (d.concedeMin as number) <= (d.goalMax as number)) why.push('order');
    if (typeof d.custom !== 'boolean') why.push('custom');
    if (d.preset !== undefined && (typeof d.preset !== 'string' || !(STRICT_PRESETS as readonly string[]).includes(d.preset))) {
      why.push('preset');
    }
    if (d.volumePreset !== undefined && (typeof d.volumePreset !== 'string' || !(VOLUME_PRESETS as readonly string[]).includes(d.volumePreset))) {
      why.push('volumePreset');
    }
    if (
      d.maxAttackRows !== undefined &&
      d.maxAttackRows !== null &&
      (!isInt(d.maxAttackRows) || d.maxAttackRows < ATTACK_ROW_MIN || d.maxAttackRows > ATTACK_ROW_MAX)
    ) {
      why.push('maxAttackRows');
    }
    if (d.volumePct !== undefined && (typeof d.volumePct !== 'number' || !(VOLUME_PCTS as readonly number[]).includes(d.volumePct))) {
      why.push('volumePct');
    }
    return why;
  },
};
