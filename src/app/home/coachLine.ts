/**
 * Закрытая реплика тренера на Доме (071 Т6, Р7): запись в `seen.firsts`, id `coach-<8 знаков отпечатка текста>` → день закрытия.
 * Реплика, которую ребёнок закрыл, после перезагрузки не всплывает (Г.31); другой текст — другой id, показывается заново.
 * Чистые функции: день и текст приходят снаружи, запись делает экран через `session.save`.
 */
import { markFirst, type Seen } from '../../engine/seen/section';
import { fnv1a } from '../../engine/save/hash';

/** Отпечаток текста — FNV-1a (`fnv1a`), 8 шестнадцатеричных знаков; id проходит проверку раздела (`^[a-z][a-z0-9-]{0,31}$`). */
export const coachLineId = (text: string): string => `coach-${fnv1a(text).toString(16).padStart(8, '0')}`;

/** Игровой день `ГГГГ-ММ-ДД` по времени последнего матча, мс — начало паузы; матчей не было — `null`. */
export const pauseFrom = (lastMs: number | null): string | null => (lastMs === null ? null : new Date(lastMs).toLocaleDateString('sv-SE'));

/**
 * Показывать ли реплику. Записи о закрытии нет — показать (старое сохранение, новый игрок). Запись есть — не показывать, кроме
 * реплики после паузы: `since` — начало паузы (день последнего матча), закрытие в этот день или раньше — прошлый возврат, показать снова.
 */
export function coachLine(seen: Seen, text: string, since: string | null = null): boolean {
  if (text === '') return false;
  const closed = seen.firsts[coachLineId(text)];
  if (closed === undefined) return true;
  return since !== null && closed <= since;
}

/** Патч раздела `seen` при закрытии реплики в день `day`; `null` — писать нечего (текста нет, уже закрыта в этот день или в `firsts` нет места). */
export function closeCoachLine(seen: Seen, text: string, day: string): { seen: Seen } | null {
  if (text === '') return null;
  const next = markFirst(seen, coachLineId(text), day, { overwrite: true });
  return next === null ? null : { seen: next };
}
