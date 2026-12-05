/**
 * Раздел `match` v1 (071-Т65-Р2): персональные пороги атаки. `custom:false` — по методике, `true` — ручная ступень.
 * Раздела в старом сохранении нет: открывается пустым, прежнее правило 0/3. Миграций нет; `coach` не меняется.
 */
import { isInt, isRecord, type SectionDef } from '../save/section';

export interface MatchSettings {
  goalMax: number;
  concedeMin: number;
  custom: boolean;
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
    const concede = isInt(d.concedeMin) && d.concedeMin >= 1 && d.concedeMin <= 6;
    if (!goal) why.push('goalMax');
    if (!concede) why.push('concedeMin');
    if (goal && concede && (d.concedeMin as number) <= (d.goalMax as number)) why.push('order');
    if (typeof d.custom !== 'boolean') why.push('custom');
    return why;
  },
};
