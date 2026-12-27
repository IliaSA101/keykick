// Задачи «Школы» и пенальти: аддитивная сборка из content-файлов, проверка — в движке (тест падает на ошибке в JSON).
import tasksJson from '../../content/tasks.json';
import tasks12 from '../../content/tasks-1-2.json';
import tasks34 from '../../content/tasks-3-4.json';
import tasks56 from '../../content/tasks-5-6.json';
import tasks78 from '../../content/tasks-7-8.json';
import { pickGeneratedTask, type GeneratedTask } from '../../engine/school/gen';
import { parseTasks, type Task } from '../../engine/school/tasks';
import { ru } from '../../i18n/ru';

export const tasks = parseTasks([...tasksJson, ...tasks12, ...tasks34, ...tasks56, ...tasks78]);

/** Форматирование условия задачи из параметрического генератора `gen.ts` по словарю `ru.school.gen`. */
export function formatGeneratedTask(g: GeneratedTask): string {
  const tpl = ru.school.gen[g.template] ?? '';
  return g.nums.reduce((s, n, i) => s.replaceAll(`{${i}}`, String(n)), tpl);
}

/** Страховочный резерв задачи из 15 детерминированных генераторов `gen.ts` при исчерпании авторского пула. */
export const fallbackGeneratedTask = (grade: number | null, seed: number): Task => pickGeneratedTask(grade, seed, formatGeneratedTask);
