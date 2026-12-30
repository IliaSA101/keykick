/**
 * Что показывает экран матча (065 Т9б): табло, строка набора, статус — чистая функция от состояния матча, без Vue и DOM.
 * Экран ничего не считает сам: «Атака 4 из 4», запас ошибок, цель и палец берутся отсюда (тест `tests/match/run.test.ts`).
 * Тексты («1-й тайм», «Атака») — из `ru.match`, сюда приходят уже готовые слова.
 */
import { expectedHit, expectedThumb } from '../../engine/typing/typing';
import { findChar, type Keymap, type Layout, type Thumb } from '../../engine/typing/keymap';
import { starCeiling, totalOf, type RunningMatch, type StrictPreset } from '../../engine/match';
import type { FrameShow } from '../../app/match/frame';
import { attackStatusOf, fingerPulseOf, missedListOf, statusWarnOf, type AttackStatusView } from '../../app/match/statusView';
import { ru } from '../../i18n/ru';
import { plural } from '../../i18n/plural';

export interface MatchView {
  /** Табло слева: фаза («1-й тайм»). */
  phase: string;
  /** Табло справа: подробность («Атака 4 из 4»); пусто — ничего. */
  detail: string;
  score: { me: number; opp: number };
  /** Строка «Строка N из M» атаки; `null` — строки нет (перерыв, итог). */
  line: { n: number; of: number } | null;
  /** Запас ошибок: по шарику на каждую ошибку до гола соперника, `true` — шарик погашен. */
  balls: boolean[];
  /** Двухслойные шарики запаса и живой статус зоны (073 Т2, Момент 1). */
  attackStatus?: AttackStatusView;
  /** Код клавиши-цели (`KeyboardEvent.code`), флаг Shift и половина пробела, если цель — пробел. */
  target: { code: string; shift: boolean; thumb: Thumb | null; finger: string } | null;
  /** Знаки строки: напечатано, текущая, опциональный след ошибок и вспышка промаха; следующие строки атаки. */
  typed: { text: string; pos: number; err?: boolean; missed?: readonly number[]; errSeq?: number } | null;
  next: string[];
  /** Существующая подсказка движка о чужой раскладке (065 Т12). */
  layoutHint?: string | null;
  /** Полное предупреждение строки статуса от движка (раскладка, Caps Lock, Numpad; 073 Т2). */
  warnHint?: string | null;
  /** Пульс кольца целевого пальца на клавиатуре при ошибках (073 Т2). */
  fingerPulse?: boolean;
}

/** Коды клавиш новых букв урока — на клавиатуре вступления они светятся (Э1.01: В и Л). */
export const litCodes = (newKeys: string, keymap: Keymap, layout: Layout): string[] =>
  [...newKeys].flatMap((ch) => findChar(keymap, layout, ch)?.key.code ?? []);

/** «1 атака», «4 атаки», «5 атак» — число атак тайма во вступлении. */
export const attacksText = (n: number): string => `${n} ${plural(n, ru.match.intro.attacks)}`;

export function matchFlow(plan: RunningMatch['plan']): string[] {
  const t = ru.match.intro;
  const perHalf = (phase: 'half1' | 'half2'): number => plan.filter((a) => a.phase === phase).length;
  const hasWarm = plan.some((a) => a.phase === 'warmup');
  const steps = [`${t.flowHalf1}: ${attacksText(perHalf('half1'))}`, t.flowBreak, `${t.flowHalf2}: ${attacksText(perHalf('half2'))}`];
  return hasWarm ? [t.flowWarm, ...steps] : steps;
}

export interface IntroRuleItem {
  dot: 'goal' | 'save' | 'conceded';
  text: string;
}

/** Динамические пороги атаки во вступлении матча (074-Р3, Момент 9 и 24 ч. 2). */
export function introRules(r: Pick<RunningMatch['rules'], 'goalMax' | 'concedeMin'>): IntroRuleItem[] {
  const tr = ru.match.rules;
  const errUnit = ru.parent.keys.errors;
  const goalText = r.goalMax === 0
    ? tr.goal
    : `0–${r.goalMax} ${plural(r.goalMax, errUnit)} — ${ru.result.goals.unit.one}`;
  const out: IntroRuleItem[] = [{ dot: 'goal', text: goalText }];
  if (r.concedeMin - r.goalMax > 1) {
    const from = r.goalMax + 1;
    const to = r.concedeMin - 1;
    const range = from === to ? `${from}` : `${from}–${to}`;
    out.push({ dot: 'save', text: `${range} ${plural(to, errUnit)} — ${ru.parent.attack.saved}` });
  }
  out.push({ dot: 'conceded', text: `${r.concedeMin} ${tr.concede}` });
  return out;
}

/**
 * Подпись цели ★★★ во вступлении матча (074-Р3, 078 Т2):
 * при наличии снимка `maxErrors` из `state.rules` (число или `null` в мягком режиме) берётся он,
 * чтобы нарезанные атаки не подменяли потолок всего матча; без него — расчёт по `starCeiling(rows, preset)`.
 */
export function starGoalText(rows: number, preset: StrictPreset = 'classic', maxErrors?: number | null): string {
  const tr = ru.match.rules;
  const ceiling = maxErrors !== undefined ? maxErrors : starCeiling(rows, preset);
  if (ceiling !== null) return tr.threeStarErrors.replace('{n}', String(ceiling));
  return preset === 'soft' ? tr.threeStarSoft : tr.threeStarCustom;
}

const phaseName = (p: RunningMatch['phase']): string => {
  const m = ru.match.phase;
  if (p === 'half1') return m.half1;
  if (p === 'half2' || p === 'penalty') return m.half2; // пенальти — во 2-м тайме: слева «2-й тайм», «Пенальти» справа (Э1.18)
  if (p === 'warmup') return m.warmup;
  if (p === 'break') return m.break;
  if (p === 'extra') return m.extra;
  return m.result;
};

/** Название пальца цели для строки «Бей пальцем» (пробел — большой нужной руки). */
export function fingerName(finger: string, thumb: Thumb | null): string {
  const f = ru.match.status.fingers;
  if (finger === 'th') return thumb === 'left' ? f.thl : f.thr;
  return f[finger as keyof typeof f];
}

export function viewOf(s: RunningMatch): MatchView {
  const attack = s.plan[s.at];
  const inPhase = attack === undefined ? 0 : s.plan.filter((a) => a.phase === attack.phase).length;
  const d = ru.match.detail;
  const playing = s.typing !== null && attack !== undefined;
  let detail = '';
  if (s.phase === 'warmup') detail = d.warmupNoScore;
  else if (s.phase === 'extra') detail = d.extraOne;
  else if (s.phase === 'penalty') detail = ru.match.phase.penalty;
  else if ((s.phase === 'half1' || s.phase === 'half2') && attack !== undefined) detail = `${d.attack} ${attack.index + 1} ${d.of} ${inPhase}`;
  const errors = s.attackErrors + (s.typing?.lineErrors ?? 0);
  const hit = s.typing === null ? null : expectedHit(s.keymap, s.typing);
  const thumb = s.typing === null ? null : expectedThumb(s.keymap, s.typing);
  const missed = missedListOf(s.typing);
  const err = s.typing?.last === 'error';
  const errSeq = s.typing?.stats.errors ?? s.typing?.streak ?? 0;
  return {
    phase: phaseName(s.phase),
    detail,
    score: totalOf(s), // на табло — с голом пенальти (ТЗ-2.6: в звёзды он не идёт, это решает итог)
    line: playing ? { n: s.row + 1, of: attack.rows.length } : null,
    balls: Array.from({ length: s.rules.concedeMin }, (_, i) => i < errors),
    attackStatus: attackStatusOf(errors, s.rules),
    target: hit === null ? null : { code: hit.key.code, shift: hit.shift, thumb, finger: fingerName(hit.key.finger, thumb) },
    typed: s.typing === null
      ? null
      : { text: s.typing.text, pos: s.typing.pos, ...(err ? { err: true } : {}), ...(missed.length > 0 ? { missed } : {}), ...(errSeq > 0 ? { errSeq } : {}) },
    next: playing ? attack.rows.slice(s.row + 1) : [],
    layoutHint: s.typing?.hint === 'layout' ? ru.match.status.layout : null,
    warnHint: statusWarnOf(s.typing?.hint),
    fingerPulse: fingerPulseOf(s.typing, s.typing?.streak ?? 0),
  };
}

/** Пока лист пенальти на экране (в том числе вердикт «гол»), справа на табло — «Пенальти», а не номер атаки (Э1.19; 067 Т22). */
export const withPenaltySheet = (v: MatchView): MatchView => ({ ...v, detail: ru.match.phase.penalty });

/** Кадр стенда (065-Р96): подставляет строки, цель и номер строки из кадра; без `show` — вид как есть. Неизвестная клавиша — ошибка. */
export function withShow(v: MatchView, show: FrameShow | undefined, keymap: Keymap): MatchView {
  if (show === undefined) return v;
  const out: MatchView = { ...v };
  if (show.text !== undefined) out.typed = { text: show.text, pos: show.pos ?? 0 };
  if (show.next !== undefined) out.next = show.next;
  if (show.row !== undefined) out.line = show.row;
  if (show.target !== undefined) {
    const key = keymap.byCode.get(show.target);
    if (key === undefined) throw new Error(`withShow: unknown key ${show.target}`);
    const thumb = key.finger === 'th' ? (show.thumb ?? 'right') : null;
    out.target = { code: key.code, shift: false, thumb, finger: fingerName(key.finger, thumb) };
  }
  return out;
}
