/**
 * Управление листом пенальти на экране матча (вынесено из MatchScreen.vue, Ц4.0c).
 */
import { ref, type Ref, type ShallowRef } from 'vue';
import type { AnswerInput } from '../../engine/school/answers';
import { parseTasks, pickPenaltyTask, type Task } from '../../engine/school/tasks';
import { fallbackGeneratedTask, loadTasks, peekTasks } from '../school/tasksBank';
import type { FrameMatch } from './frame';
import { framePenalty, openPenalty, skipPenalty, submitPenalty, typeInto, type PenaltyFlow } from './penaltyFlow';
import { feed, hold, isWhistle, release, type Run } from './run';

/** Недавно показанные задачи пенальти по игроку (анти-повтор без утечки между профилями, Момент 7). */
const RECENT_MAX = 16;
const recentByPid = new Map<string, string[]>();

function recentOf(pid: string): string[] {
  const key = pid === '' ? '_' : pid;
  let list = recentByPid.get(key);
  if (list === undefined) {
    list = [];
    recentByPid.set(key, list);
  }
  return list;
}

function rememberRecent(pid: string, id: string): void {
  const list = recentOf(pid);
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
  list.push(id);
  if (list.length > RECENT_MAX) list.shift();
}

export function useMatchPenalty(deps: {
  run: ShallowRef<Run | null>;
  lessonNo: Ref<number>;
  finished: Ref<boolean>;
  now: () => number;
  apply: (out: ReturnType<typeof feed>) => void;
  finish: (r: Run) => void;
  /** Профиль, класс 1…8 или `null`, решённые id, сохранённый хвост `recent` и выученные буквы (Момент 7, 078 М11). */
  pid?: () => string;
  grade?: () => number | null;
  solved?: () => readonly string[];
  recent?: () => readonly string[] | undefined;
  letters?: () => string | undefined;
}) {
  const flow = ref<PenaltyFlow | null>(null);
  let holding = false;
  let doneAt = 0;
  let scoredTaskId: string | undefined;
  let shownId: string | undefined;

  function reset(): void {
    flow.value = null;
    holding = false;
    doneAt = 0;
    scoredTaskId = undefined;
    shownId = undefined;
  }

  function openFrame(show: NonNullable<FrameMatch['show']>): void {
    const raw = show.task;
    const task: Task | undefined = typeof raw === 'string' ? peekTasks().find((x) => x.id === raw) : parseTasks([raw])[0];
    if (task === undefined) throw new Error(`frame: no task ${typeof raw === 'string' ? raw : 'inline'}`);
    flow.value = framePenalty(task, show);
  }

  function openIfNeeded(seed: number): void {
    if (flow.value !== null) return;
    scoredTaskId = undefined;
    shownId = undefined;
    const pid = deps.pid?.() ?? '';
    const letters = deps.letters?.();
    const bank = peekTasks();
    if (bank.length === 0) void loadTasks();
    const savedRecent = deps.recent?.() ?? [];
    const memRecent = recentOf(pid);
    const mergedRecent = [...savedRecent.filter((id) => !memRecent.includes(id)), ...memRecent];
    const task = pickPenaltyTask(bank, seed, deps.lessonNo.value, {
      grade: deps.grade?.() ?? null,
      solved: deps.solved?.() ?? [],
      ...(letters === undefined ? {} : { letters }),
      recent: mergedRecent,
      fallback: fallbackGeneratedTask,
    });
    shownId = task.id;
    rememberRecent(pid, task.id);
    flow.value = openPenalty(task);
  }

  function send(out: { flow: PenaltyFlow; sent: 'hit' | 'miss' | 'skip' | null }): void {
    const r = deps.run.value;
    flow.value = out.flow;
    if (out.sent === null || !r) return;
    if (out.sent === 'hit') scoredTaskId = out.flow.task.id;
    holding = out.sent !== 'skip';
    deps.apply(feed(r, { type: 'penalty', t: deps.now(), answer: out.sent }));
    if (out.sent === 'skip') flow.value = null;
    else {
      doneAt = deps.now();
      if (deps.run.value) deps.run.value = hold(deps.run.value);
    }
  }

  const answer = (): void => void (flow.value && send(submitPenalty(flow.value)));
  const skip = (): void => void (flow.value && send(skipPenalty(flow.value)));
  const type = (v: AnswerInput): void => void (flow.value && (flow.value = typeInto(flow.value, v)));
  function after(): void {
    const f = flow.value;
    if (!f || f.stage !== 'done' || !deps.run.value) return;
    flow.value = null;
    holding = false;
    deps.run.value = release(deps.run.value);
    if (isWhistle(deps.run.value) && !deps.finished.value) deps.finish(deps.run.value);
  }

  return { flow, isHolding: () => holding, doneAt: () => doneAt, penaltyTaskId: () => scoredTaskId, shownTaskId: () => shownId, reset, openFrame, openIfNeeded, answer, skip, after, type };
}
