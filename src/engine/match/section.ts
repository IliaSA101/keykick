/**
 * Раздел `match` v1 (071-Т65-Р2, 074-Р1): персональные пороги атаки и пресет строгости.
 * `custom:false` — по пресету (`classic`/`soft`/`strict`), `true` — ручная ступень (`custom`).
 * Раздела в старом сохранении нет: открывается пустым, прежнее правило 0/3; без `preset` читается `custom ? 'custom' : 'classic'`.
 */
import { isInt, isRecord, type SectionDef } from '../save/section';

export const STRICT_PRESETS = ['classic', 'soft', 'strict', 'custom'] as const;
export type StrictPreset = (typeof STRICT_PRESETS)[number];

export interface MatchSettings {
  goalMax: number;
  concedeMin: number;
  custom: boolean;
  /** Пресет строгости (074-Р1, Момент 24 ч. 3). Отсутствие в старом профиле → `custom ? 'custom' : 'classic'`. */
  preset?: StrictPreset;
}

export const presetOf = (s?: Partial<MatchSettings>): StrictPreset => s?.preset ?? (s?.custom ? 'custom' : 'classic');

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
    return why;
  },
};
