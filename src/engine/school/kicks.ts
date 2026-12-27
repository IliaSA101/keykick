/**
 * «Штрафные» (ТЗ-6.14): после остальных матчей дня — 3 задачи знакомых видов, идут в «Знатока» (ТЗ-6.6), монет нет;
 * «Дальше» пропускает — ничего не списывается (`finishKicks` просто не зовут). Шаг ответа — тот же `step` тура.
 * Какое звено показать после матча — `engine/day/chain.ts`.
 */
import cfg from '../../content/school.json';
import { createRandom } from '../random';
import { KINDS, REPEAT_KIND, kindOf, lastNumbered } from './order';
import { pickTasks, poolOf, type Tour } from './tour';
import type { School } from './section';
import type { Task } from './tasks';

export const KICKS_KIND = 'kicks';

/** Знакомые виды: виды пройденных туров нумерации и текущий вид; туров ещё не было — первый вид. */
function knownAnswers(school: School): string[] {
  const seen = new Set(school.tours.filter((t) => t.kind !== REPEAT_KIND).map((t) => t.kind));
  seen.add(kindOf(Math.max(1, lastNumbered(school))).id);
  return KINDS.filter((k) => seen.has(k.id) || k.id === KINDS[0]?.id).flatMap((k) => k.answers);
}

/** План «штрафных»: `kicks.size` задач знакомых видов, нерешённые раньше; зерно и выученные буквы — снаружи.
 * При нехватке задач в авторском пуле добирает из резерва `fallback` (`gen.ts`), если передан. Задач нет — `null`. */
export function kicksPlan(
  school: School,
  tasks: readonly Task[],
  grade: number | null,
  seed: number,
  letters?: string,
  fallback?: (grade: number | null, seed: number) => Task,
): Tour | null {
  if (tasks.length === 0) return null;
  const pool = poolOf(tasks, knownAnswers(school), grade, letters);
  const picked = pickTasks(pool, cfg.kicks.size, school, createRandom(seed >>> 0));
  const list = [...picked.tasks];
  if (fallback !== undefined && list.length < cfg.kicks.size) {
    const used = new Set(list.map((t) => t.id));
    for (let k = 0; list.length < cfg.kicks.size && k < cfg.kicks.size * 2; k++) {
      const gen = fallback(grade, ((seed >>> 0) + Math.imul(k + 1, 0x9e3779b1)) >>> 0);
      if (used.has(gen.id)) continue;
      used.add(gen.id);
      list.push(gen);
    }
  }
  if (list.length === 0) return null;
  return { n: 0, kind: KICKS_KIND, repeat: false, waiting: null, trainer: null, hint: false, retake: false, cap: null, sid: seed >>> 0, line: picked.line, tasks: list, i: 0, firsts: [], fixed: [] };
}
