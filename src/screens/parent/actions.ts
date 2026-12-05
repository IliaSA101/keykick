/**
 * Действия страницы родителя (071-Т65-Р1…Р7): урок, правило атаки, перерыв, копии и игроки. Всё пишется через `session.transfer`
 * и `session.setBreakSettings` (свои замки, копия прежнего, `rev`); страница только смотрит (063-Р59). Отказ — строка заметки блока,
 * успех — перечитывание диска (`refresh`). Двойной клик: пока операция идёт, вторая не стартует.
 */
import { reactive, ref } from 'vue';
import { saveTextFile } from '../../app/parent/download';
import type { Session } from '../../app/save/session';
import type { SetResult } from '../../app/save/transfer';
import type { BreakSettings } from '../../engine/break/model';
import type { MatchSettings } from '../../engine/match/section';
import { defaultPicks, setLesson } from '../../engine/parent/progress';
import type { CourseProgress } from '../../engine/course/reconcile';
import { ru } from '../../i18n/ru';

const p = ru.parent;
export type Area = 'lesson' | 'rule' | 'rest' | 'copies' | 'players';
const day = (): string => new Date().toLocaleDateString('sv-SE');
const origin = (): string => globalThis.location.origin + globalThis.location.pathname;

/** Причина отказа записи → строка блока; `busy` — с именем занятого игрока. */
function refusal(res: Exclude<SetResult, { ok: true }>): string {
  if (res.why === 'busy') return `${res.name} ${ru.frame.notice.busyTail}`;
  if (res.why === 'conflict') return p.players.conflict;
  if (res.why === 'readonly') return p.players.readonly;
  return p.file.fail;
}

export function useParentOps(session: Session, refresh: () => void) {
  const notes = reactive<Record<Area, string>>({ lesson: '', rule: '', rest: '', copies: '', players: '' });
  const working = ref(false);

  /** Одна операция за раз: второй клик, пока первая пишет, ничего не делает. */
  async function run(area: Area, job: () => Promise<string> | string): Promise<void> {
    if (working.value) return;
    working.value = true;
    notes[area] = '';
    try {
      notes[area] = await job();
    } finally {
      working.value = false;
      refresh();
    }
  }
  const settle = (res: SetResult, ok: string): string => (res.ok ? ok : refusal(res));

  return {
    notes,
    working,
    /** «Поставить урок»: только вперёд (`setLesson`); звёзды, рекорды и клуб не меняются. */
    lesson: (pid: string, courseKey: string, course: CourseProgress, target: string, order: readonly string[]) =>
      run('lesson', async () => {
        if (course.current === target) return p.lesson.same;
        const next = setLesson(course, target, order, day());
        if (next === null) return p.lesson.refused;
        return settle(await session.transfer.updateSections(pid, { [courseKey]: next }), p.lesson.done);
      }),
    rule: (pid: string, next: MatchSettings) => run('rule', async () => settle(await session.transfer.updateSections(pid, { match: next }), '')),
    rest: (next: BreakSettings) => run('rest', () => (session.setBreakSettings(next).ok ? '' : p.rest.fail)),
    copyFile: (pid: string, slot: 1 | 2 | 3) =>
      run('copies', () => {
        const out = session.transfer.copySnapshot(pid, slot, new Date().toISOString(), origin());
        return out.ok && saveTextFile(out.name, out.text) ? '' : p.file.saveFail;
      }),
    /** Восстановление копии — обычная загрузка файла: копия текущего, замки, `rev` (071-Т65-Р7). */
    copyRestore: (pid: string, slot: 1 | 2 | 3) =>
      run('copies', async () => {
        const out = session.transfer.copySnapshot(pid, slot, new Date().toISOString(), origin());
        if (!out.ok) return p.copies.fail;
        const plan = session.transfer.plan(out.text);
        if (plan.kind !== 'ok') return p.copies.fail;
        const picks = Object.fromEntries(Object.keys(defaultPicks(plan)).map((id) => [id, 'file' as const]));
        const done = await session.transfer.apply(plan, picks);
        if (done.ok) return p.copies.restored;
        return done.why === 'busy' ? `${done.name} ${ru.frame.notice.busyTail}` : done.why === 'conflict' ? p.players.conflict : p.copies.fail;
      }),
    rename: (pid: string, name: string) => run('players', async () => settle(await session.transfer.rename(pid, name), p.manage.renamed)),
    add: (name: string) =>
      run('players', async () => {
        const done = await session.add({ name });
        if (done.ok) return p.manage.added;
        return done.why === 'limit' ? p.manage.addLimit : done.why === 'invalid' ? p.manage.emptyName : done.why === 'readonly' ? p.players.readonly : done.why === 'conflict' ? p.players.conflict : p.file.fail;
      }),
    /** Здоровый игрок «начат заново»: те же pid и имя, прежнее — в копиях; первый запуск клуба покажет сама игра. */
    restart: (pid: string, name: string) =>
      run('players', async () => settle(await session.transfer.setSections(pid, {}), `${name} ${p.players.stuck.restarted}`)),
  };
}
