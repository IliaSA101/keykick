/** Выбор фона по настоящему состоянию экрана матча: активный ответ — трибуны, чтение и окна — музыка. */
import type { Overlay } from '../../app/match/run';
import type { PenaltyFlow } from '../../app/match/penaltyFlow';
import type { MatchState } from '../../engine/match';

export interface MatchSoundInput {
  started: boolean;
  phase: MatchState['phase'] | 'idle';
  overlay: Overlay;
  penalty: PenaltyFlow['stage'] | null;
  /** Открыта активная учебная игра, а не карточка перерыва или окно прав. */
  learning: boolean;
  /** Микроразминка или «Права на компьютер» поверх матча. */
  covered: boolean;
}

export function matchSoundScene(input: MatchSoundInput): 'match' | 'break' {
  if (!input.started || input.overlay !== 'none' || input.covered) return 'break';
  // Учебная игра идёт в фазе break: активный ответ важнее названия фазы движка.
  if (input.learning || input.penalty === 'ask') return 'match';
  if (input.phase === 'break' || input.penalty === 'done') return 'break';
  return 'match';
}
