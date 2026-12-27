/**
 * Выбор фона по настоящему состоянию экрана матча (Момент 14, 072 Т54): активная печать — трибуны,
 * чтение задачи пенальти и учебные мини-игры перерыва — тишина (`off`), пауза и окна перерыва — музыка.
 */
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

export function matchSoundScene(input: MatchSoundInput): 'match' | 'break' | 'off' {
  if (!input.started || input.overlay !== 'none' || input.covered) return 'break';
  // Момент 14: при чтении задачи пенальти и в учебных мини-играх перерыва выключаем фоновый гул совсем (0 %).
  if (input.learning || input.penalty === 'ask') return 'off';
  if (input.phase === 'break' || input.penalty === 'done') return 'break';
  return 'match';
}
