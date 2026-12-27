/**
 * Ленивый банк олимпиадных задач «Школы» и пенальти (075 Т4, Орг п. 4): выносит чанк `tasks-*.js` из холодного старта Дома
 * в динамический `import('./tasks')`. Синхронный `tasks.ts` остаётся нетронутым для unit-тестов; при сетевом сбое
 * загрузки чанка `loadTasks()` возвращает `[]`, а пенальти берёт детерминированный `fallbackGeneratedTask`.
 */
import { onUnmounted, watch, type Ref } from 'vue';
import { pickGeneratedTask } from '../../engine/school/gen';
import type { Task } from '../../engine/school/tasks';
import { ru } from '../../i18n/ru';

const EMPTY: readonly Task[] = [];

/** Страховочный резерв задачи из 15 детерминированных генераторов `gen.ts` (доступен синхронно без чанка `tasks-*.js`). */
export function fallbackGeneratedTask(grade: number | null, seed: number): Task {
  return pickGeneratedTask(grade, seed, ({ template, nums }) => {
    let text = ru.school.gen[template] ?? '';
    for (let i = 0; i < nums.length; i++) text = text.split(`{${i}}`).join(String(nums[i]));
    return text;
  });
}

/** Фабрика кэша ленивого банка задач (внедряемый загрузчик для проверки цикла `reject → retry → cached`). */
export function createTasksBank(loader: () => Promise<{ tasks: readonly Task[] }> = () => import('./tasks')) {
  let cached: readonly Task[] | null = null;
  let pending: Promise<readonly Task[]> | null = null;
  return {
    peek: (): readonly Task[] => cached ?? EMPTY,
    load(): Promise<readonly Task[]> {
      if (cached !== null) return Promise.resolve(cached);
      pending ??= loader()
        .then((m) => {
          cached = m.tasks;
          return cached;
        })
        .catch(() => {
          pending = null;
          return EMPTY;
        });
      return pending;
    },
  };
}

const defaultBank = createTasksBank();

/** Уже загруженный банк задач или `[]`, если чанк ещё не подгрузился либо сеть оборвалась. */
export const peekTasks = (): readonly Task[] => defaultBank.peek();

/** Ожидание завершения загрузки пакета лиги (`state !== 'loading'`) для параллельного `Promise.all([waitPack, loadTasks()])`. */
function waitPack(state: Readonly<Ref<string>>): Promise<void> {
  if (state.value !== 'loading') return Promise.resolve();
  return new Promise((resolve) => {
    const stop = watch(
      () => state.value,
      (st) => {
        if (st === 'loading') return;
        stop();
        resolve();
      },
    );
  });
}

/** Параллельное ожидание `Promise.all([pack, loadTasks()])` для экранов «Школы» с защитой от размонтирования. */
export function onSchoolTasksReady(packState: Readonly<Ref<string>>, run: (bank: readonly Task[]) => void): void {
  let alive = true;
  let fired = false;
  onUnmounted(() => {
    alive = false;
  });
  void Promise.all([waitPack(packState), loadTasks()]).then(([, bank]) => {
    if (!alive || fired) return;
    fired = true;
    run(bank);
  });
}

/** Ленивая загрузка чанка `tasks-*.js` с кэшированием и безопасным откатом к `[]` при сетевом сбое. */
export const loadTasks = (): Promise<readonly Task[]> => defaultBank.load();
