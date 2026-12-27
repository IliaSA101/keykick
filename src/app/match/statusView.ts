/**
 * Статус атаки и двухслойные шарики запаса (073 Т2, Момент 1): чистые функции без Vue и DOM.
 * Пороги берутся строго из `state.rules` (`goalMax`, `concedeMin`), а не из `lesson.g`.
 * Лежит в `app/match/`, чтобы `components/match/AttackStatus.vue` не импортировал из `screens/` (страж слоёв).
 */
import type { MatchRules } from '../../engine/match';
import type { Hint } from '../../engine/typing/typing';
import { ru } from '../../i18n/ru';

/** Текущая зона атаки по числу ошибок и правилам `rules`. */
export type AttackZone = 'goal' | 'goalLast' | 'save' | 'danger' | 'concede';

export interface AttackStatusView {
  /** Слой 1 — «голевые мячи» (`goalMax + 1` шт.): `true` — погашен ошибкой. */
  goalBalls: readonly boolean[];
  /** Слой 2 — «сейвы вратаря» (`Math.max(0, concedeMin - goalMax - 1)` шт.): `true` — погашен ошибкой. */
  saveBalls: readonly boolean[];
  /** Активная зона атаки. */
  zone: AttackZone;
  /** Живая подпись статуса зоны. */
  label: string;
}

/** Собирает двухслойные шарики запаса и живую подпись по числу ошибок и порогам `state.rules`. */
export function attackStatusOf(errors: number, rules: Pick<MatchRules, 'goalMax' | 'concedeMin'>): AttackStatusView {
  const errs = Math.max(0, Math.floor(errors));
  const goalMax = Math.max(0, Math.floor(rules.goalMax));
  const concedeMin = Math.max(goalMax + 1, Math.floor(rules.concedeMin));
  const goalCount = goalMax + 1;
  const saveCount = Math.max(0, concedeMin - goalMax - 1);
  const goalBalls = Array.from({ length: goalCount }, (_, i) => i < errs);
  const saveBalls = Array.from({ length: saveCount }, (_, i) => i < Math.max(0, errs - goalCount));
  const zone: AttackZone =
    errs <= goalMax
      ? goalMax > 0 && errs === goalMax
        ? 'goalLast'
        : 'goal'
      : errs >= concedeMin
        ? 'concede'
        : errs === concedeMin - 1
          ? 'danger'
          : 'save';
  return {
    goalBalls,
    saveBalls,
    zone,
    label: ru.match.status.zone[zone],
  };
}

/** Понятный тултип над двухслойными шариками запаса (`⚽⚽ | ●●●`): интервалы ошибок и остаток запаса (075 Т1). */
export function reserveTooltipOf(status: Pick<AttackStatusView, 'goalBalls' | 'saveBalls'>): string {
  const gAll = Math.max(1, status.goalBalls.length);
  const gMax = Math.max(0, gAll - 1);
  const gLeft = status.goalBalls.filter((off) => !off).length;
  const sAll = status.saveBalls.length;
  const sLeft = status.saveBalls.filter((off) => !off).length;
  const cMin = gAll + sAll;
  const tp = ru.match.status.tooltip;
  const goalPart = (gMax === 0 ? tp.goalZero : tp.goalRange.replace('{gMax}', String(gMax)))
    .replace('{gLeft}', String(gLeft))
    .replace('{gAll}', String(gAll));
  const parts = [goalPart];
  if (sAll > 0) {
    const from = gMax + 1;
    const to = cMin - 1;
    const sRange = from === to ? String(from) : `${from}–${to}`;
    parts.push(tp.saves.replace('{sRange}', sRange).replace('{sLeft}', String(sLeft)).replace('{sAll}', String(sAll)));
  }
  parts.push(tp.concede.replace('{cMin}', String(cMin)));
  return parts.join(' · ');
}

/** Текст предупреждения в строке статуса: раскладка, Caps Lock или Numpad. */
export function statusWarnOf(hint: Hint | null | undefined, live?: { capsLock?: boolean; numpad?: boolean } | null): string | null {
  const s = ru.match.status;
  if (hint === 'layout') return s.layout;
  if (hint === 'caps' || live?.capsLock === true) return s.caps;
  if (hint === 'numpad' || live?.numpad === true) return s.numpad;
  return null;
}

/** Безопасно извлекает список ошибочных позиций строки (поддерживает и `ReadonlySet`, и массив из `typing`). */
export function missedListOf(typing: { missed?: ReadonlySet<number> | readonly number[] } | null | undefined): number[] {
  const raw = typing?.missed;
  return raw === undefined ? [] : Array.from(raw);
}

/**
 * Нужен ли мягкий пульс кольца целевого пальца на `<KeyboardHands>`:
 * приоритет у опционального `typing.fingerPulse` (от Т1), затем `typing.hint === 'finger'`, фолбэк `errs >= 2`.
 */
export function fingerPulseOf(
  typing: { fingerPulse?: boolean; hint?: Hint | null } | null | undefined,
  errors: number,
): boolean {
  if (typeof typing?.fingerPulse === 'boolean') return typing.fingerPulse;
  if (typing?.hint === 'finger') return true;
  return errors >= 2;
}
