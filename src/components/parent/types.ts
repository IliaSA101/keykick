/**
 * Презентационные типы блоков страницы родителя (071-Т65): без импортов из подсистемы `parent` (страж С3 `e1.test.ts`).
 */

export interface LessonItem {
  readonly id: string;
  readonly no: number;
  readonly name: string;
  readonly current?: boolean;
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
  readonly sub?: string;
  readonly copies: readonly CopyRowView[];
}

export interface AttackSteps {
  readonly goalMax: { readonly minus: boolean; readonly plus: boolean };
  readonly concedeMin: { readonly minus: boolean; readonly plus: boolean };
}

export interface VolumeSteps {
  readonly maxAttackRows: { readonly minus: boolean; readonly plus: boolean };
  readonly volumePct: { readonly minus: boolean; readonly plus: boolean };
}

export interface MethodLessonView {
  readonly no: number;
  readonly g: number;
  readonly c: number;
  readonly rows: number;
  readonly attacks?: number | undefined;
  readonly rowWidth?: number | undefined;
}

export interface TimeRowView {
  readonly todayMin: number;
  readonly weekMin: number;
  readonly todayLess?: boolean;
  readonly weekLess?: boolean;
}

export interface TimeDayBarView {
  readonly day: string;
  readonly minutes: number;
  readonly less?: boolean;
  readonly px: readonly number[];
}

export interface TimeView {
  readonly rows: readonly TimeRowView[];
  readonly totalTodayMin: number;
  readonly totalWeekMin: number;
  readonly totalTodayLess?: boolean;
  readonly totalWeekLess?: boolean;
  readonly days: readonly TimeDayBarView[];
  readonly marks: {
    readonly over60: readonly { readonly from: string; readonly to: string; readonly days: number }[];
    readonly late: readonly string[];
    readonly accDrop: readonly string[];
  };
}

export interface DashboardLessonRow {
  readonly id: string;
  readonly no: number;
  readonly name: string;
  readonly stars: number;
  readonly best: number;
  readonly bestAcc: number | null;
  readonly tries: number;
}

export interface DashboardFinger {
  readonly finger: string;
  readonly hand: 'left' | 'right';
  readonly rank: number;
  readonly permille: number | null;
  readonly presses: number;
}

export interface DashboardKey {
  readonly ch: string;
  readonly permille: number;
  readonly misses: number;
  readonly presses: number;
  readonly finger: string | null;
}

export interface DashboardMedals {
  readonly bronze: number; readonly silver: number; readonly gold: number;
}

export interface DashboardCourse {
  readonly days: number | null; readonly matches: number | null;
  readonly passed: number; readonly stars: number; readonly starsMax: number | null;
  readonly weekMin: number; readonly twoWeeksMin: number;
  readonly lessonNo: number | null; readonly lessonsAll: number | null;
  readonly starCounts: { readonly s1: number; readonly s2: number; readonly s3: number };
}

export interface DashboardPace {
  readonly avgSpeed: number | null; readonly maxSpeed: number | null; readonly avgAcc: number | null;
  readonly recentAcc: readonly number[]; readonly lessons: readonly DashboardLessonRow[];
}

export interface DashboardKeys {
  readonly fingers: readonly DashboardFinger[];
  readonly hard: readonly DashboardKey[];
  readonly strong: readonly DashboardKey[];
}

export interface DashboardExtras {
  readonly cup: { readonly title: 'gold' | 'silver' | null; readonly koWon: number; readonly groupPlayed: number };
  readonly base: { readonly records: readonly { readonly id: string; readonly n: number; readonly t?: number }[] };
  readonly learn: { readonly total: number; readonly played: number; readonly medals: DashboardMedals };
  readonly school: {
    readonly emblemAll: number; readonly emblem: number; readonly medals: DashboardMedals;
    readonly tours: number; readonly knower: number; readonly solved: number; readonly grade: number | null;
  };
}

export interface DashboardView {
  readonly course: DashboardCourse;
  readonly pace: DashboardPace;
  readonly keys: DashboardKeys;
  readonly extras: DashboardExtras;
}
