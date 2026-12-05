/**
 * Презентационные типы блоков страницы родителя (071-Т65): без импортов из подсистемы `parent` (страж С3 `e1.test.ts`).
 */

export interface LessonItem {
  readonly id: string;
  readonly no: number;
  readonly name: string;
}

export type CopyRowState = 'ok' | 'broken' | 'newer' | 'wrong-pid';

export interface CopyRowView {
  readonly slot: 1 | 2 | 3;
  readonly pid: string;
  readonly name: string | null;
  readonly rev: number | null;
  readonly app: string | null;
  readonly state: CopyRowState;
}

export interface CopyGroup {
  readonly pid: string;
  readonly name: string;
  readonly copies: readonly CopyRowView[];
}

export interface AttackSteps {
  readonly goalMax: { readonly minus: boolean; readonly plus: boolean };
  readonly concedeMin: { readonly minus: boolean; readonly plus: boolean };
}

export interface TimeRowView {
  readonly todayMin: number;
  readonly weekMin: number;
}

export interface TimeDayBarView {
  readonly day: string;
  readonly minutes: number;
  readonly px: readonly number[];
}

export interface TimeView {
  readonly rows: readonly TimeRowView[];
  readonly totalTodayMin: number;
  readonly totalWeekMin: number;
  readonly days: readonly TimeDayBarView[];
  readonly marks: {
    readonly over60: readonly { readonly from: string; readonly to: string; readonly days: number }[];
    readonly late: readonly string[];
    readonly accDrop: readonly string[];
  };
}
