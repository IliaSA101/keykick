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
import type { Day } from '../../engine/day/section';
import type { MatchSettings } from '../../engine/match/section';
import { defaultPicks, setLesson, trimDaySeries } from '../../engine/parent/progress';
import type { CourseProgress } from '../../engine/course/reconcile';
import { setGrade } from '../../engine/school/level';
import { emptySchool, schoolDef, type School } from '../../engine/school/section';
import { ru } from '../../i18n/ru';

const p = ru.parent;
export type Area = 'lesson' | 'grade' | 'rule' | 'rest' | 'copies' | 'copiesAll' | 'rename' | 'add' | 'restart';
const PLAYER_AREAS: readonly Area[] = ['lesson', 'grade', 'rule', 'copies', 'rename', 'restart'];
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
  const notes = reactive<Record<Area, string>>({
    lesson: '',
    grade: '',
    rule: '',
    rest: '',
    copies: '',
    copiesAll: '',
    rename: '',
    add: '',
    restart: '',
  });
  const working = ref(false);

  function clearPlayerNotes(): void {
    for (const a of PLAYER_AREAS) notes[a] = '';
  }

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
    clearPlayerNotes,
    /** «Поставить урок»: вперёд или назад по курсу (`setLesson`); монеты, клуб, формы, рекорды и время не меняются. */
    lesson: (pid: string, courseKey: string, course: CourseProgress, target: string, order: readonly string[]) =>
      run('lesson', async () => {
        if (course.current === target) return p.lesson.same;
        const next = setLesson(course, target, order, day());
        if (next === null) return p.lesson.refused;
        const patch: Record<string, unknown> = { [courseKey]: next };
        if (order.indexOf(target) < order.indexOf(course.current)) {
          const curDay = session.transfer.here().players.find((e) => e.pid === pid)?.sections.day?.data as Day | undefined;
          const trimmed = trimDaySeries(curDay, target, order);
          if (trimmed !== undefined) patch.day = trimmed;
        }
        return settle(await session.transfer.updateSections(pid, patch), p.lesson.done);
      }),
    rule: (pid: string, next: MatchSettings) => run('rule', async () => settle(await session.transfer.updateSections(pid, { match: next }, { backup: false }), '')),
    grade: (pid: string, next: number) =>
      run('grade', async () => {
        const raw = session.transfer.here().players.find((e) => e.pid === pid)?.sections.school?.data;
        const cur: School = schoolDef.check(raw).length === 0 ? (raw as School) : emptySchool();
        const updated = setGrade(cur, next);
        return settle(await session.transfer.updateSections(pid, { school: updated }, { backup: false }), ru.school.grade.saved);
      }),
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
    /** Удаление одной резервной копии игрока со сдвигом оставшихся вверх (Момент 10, 17.12). */
    copyDrop: (pid: string, slot: 1 | 2 | 3) =>
      run('copies', () =>
        session.status.value === 'readonly' ? p.players.readonly : session.transfer.dropSlot(pid, slot).ok ? p.copies.deleted : p.copies.deleteFail,
      ),
    /** Очистка резервных копий одного игрока (`pid`) или всех игроков устройства (Момент 10, 17.12). */
    clearCopies: (pid?: string) =>
      run(pid === undefined ? 'copiesAll' : 'copies', () =>
        session.status.value === 'readonly' ? p.players.readonly : session.transfer.clearCopies(pid).ok ? p.copies.cleared : p.copies.clearFail,
      ),
    rename: (pid: string, name: string) => run('rename', async () => settle(await session.transfer.rename(pid, name, { backup: false }), p.manage.renamed)),
    add: (name: string, grade?: number | null) =>
      run('add', async () => {
        const done = await session.add({ name });
        if (done.ok) {
          if (typeof grade === 'number' && Number.isInteger(grade) && grade >= 1 && grade <= 8) {
            await session.transfer.updateSections(done.pid, { school: setGrade(emptySchool(), grade) }, { backup: false });
          }
          return p.manage.added;
        }
        return done.why === 'limit' ? p.manage.addLimit : done.why === 'invalid' ? p.manage.emptyName : done.why === 'readonly' ? p.players.readonly : done.why === 'conflict' ? p.players.conflict : p.file.fail;
      }),
    /** Здоровый игрок «начат заново»: те же pid и имя, прежнее — в копиях; первый запуск клуба покажет сама игра. */
    restart: (pid: string, name: string) =>
      run('restart', async () => settle(await session.transfer.setSections(pid, {}), `${name} ${p.players.stuck.restarted}`)),
  };
}
