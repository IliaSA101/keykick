/**
 * Чистые хелперы тумана Двора (Ц2.8, 072 Т41): расчёт закрытых туманом ступеней по уроку,
 * выбор спрайтов облаков и определение дворов, открывшихся с прошлого показа Карты.
 */
import { lessonsOf, stageOf } from '../home/yard';
import type { YardState } from './view';

const STAGES = 10;
const LAST_LESSON = lessonsOf(STAGES).at(-1)!;

export interface FogNode {
  stage: number;
  state: YardState;
}

export interface YardCloudStage {
  stage: number;
  /** Момент расхождения тумана на стенде (Э2.22). */
  part?: boolean;
  /** Живая анимация расхождения тумана после матча (Ц2.8). */
  clear?: boolean;
}

/** Ключ области карты по составу узлов (без изменения формата сохранения). */
export const fogScopeOf = (nodes: readonly FogNode[]): string => nodes.map((n) => n.stage).join(',');

/** Идентификаторы узлов, сейчас закрытых туманом. */
export const fogIdsOf = (nodes: readonly FogNode[]): Set<string> => new Set(nodes.filter((n) => n.state === 'fog').map((n) => String(n.stage)));

/**
 * Узлы, которые были в `fog` при прошлом показе Карты, а теперь открыты (`state !== 'fog'`).
 * При первом показе (`prevFog === undefined`) возвращает пустой список — анимация не запускается.
 */
export function findNewlyClearedFog(prevFog: ReadonlySet<string> | undefined, nextNodes: readonly FogNode[]): number[] {
  if (!prevFog) return [];
  const cleared: number[] = [];
  for (const n of nextNodes) {
    if (n.state !== 'fog' && prevFog.has(String(n.stage))) cleared.push(n.stage);
  }
  return cleared;
}

/** Номера дворов (1..10), закрытых облаками тумана на уроке `lesson` (1..32); при `done` тумана нет. */
export function yardFogStages(lesson: number, done: boolean): number[] {
  if (done || lesson > LAST_LESSON) return [];
  const curStage = stageOf(Math.max(1, lesson));
  const stages: number[] = [];
  for (let stage = curStage + 2; stage <= STAGES; stage++) stages.push(stage);
  return stages;
}

/** Номер спрайта облака (1..6) для пары `pairIndex` (0 | 1) по индексу `index` (для двора: `stage - 1`, для ворот: `3`). */
export const cloudVariant = (index: number, pairIndex: 0 | 1): number => ((index * 2 + pairIndex) % 6) + 1;
