/**
 * Перенос клуба файлом (063 Т11, К11): выгрузка снимка всех игроков устройства и загрузка файла в хранилище.
 * Чистая часть — `engine/save/{snapshot,import,restore}.ts`; здесь только чтение и запись через `Store`.
 * Строит перенос только мост сеанса (`session.transfer`, 063-Р5): экраны `createStore` и `Store` не трогают. Часы и адрес приходят снаружи.
 *
 * Порядок записи при загрузке (`restoreSteps`): отказы без записи (устройство новее или нечитаемо, игрок новее без записи в списке, чужая вкладка)
 * → копии проигравших → игроки → запись устройства. Не легло на любом шаге — стоп с причиной; уже записанные игроки без записи в списке
 * устройства — осиротевшие файлы, не потеря: повторная загрузка того же файла узнаёт их на диске и дописывает список (063-Р53).
 */
import { normalizePlayerName } from '../../engine/players/name';
import { trashName } from '../../engine/save/bin';
import { withBinCleared, withoutPlayer, withPlayer, type Device } from '../../engine/save/device';
import { createPlayer, PLAYER_KIND, writePlayer, type Envelope } from '../../engine/save/envelope';
import { planImport, type ImportPlan } from '../../engine/save/import';
import { openPlayer } from '../../engine/save/open';
import { restoreSteps, type Disk, type Pick, type Refusal } from '../../engine/save/restore';
import type { SectionDef } from '../../engine/save/section';
import { exportFileName, makeSnapshot, serializeSnapshot } from '../../engine/save/snapshot';
import { readCopyPreviews } from '../parent/copies';
import type { Hold } from './locks';
import { SECTIONS } from './sections';
import { newDevice, type DeviceLoaded, type Store } from './store';

export interface TransferDeps {
  store: Store;
  /** Разделы сборки; по умолчанию — реестр `sections.ts`. */
  defs?: readonly SectionDef<unknown>[];
  /** Версия программы, записывается в файл. */
  app: string;
  /** Игрока держит эта вкладка (замок уже наш): его второй раз не берём — иначе вкладка «занята сама собой». */
  own?: (pid: string) => boolean;
}

/**
 * Игрок из списка устройства, которого не открыть (063-Р65): файл битый, новее программы, ключа нет (как `broken`, Р31) или нет доступа.
 * `binned` — ключа нет, а конверт лежит в корзине: оборванное удаление (063-Р65, ревью). Не поломка — «Начать заново» не предлагаем (оно писало бы
 * пустого игрока поверх несохранённого прогресса); родитель возвращает его из корзины, а `settle` при открытии страницы дописывает удаление.
 */
export interface Stuck {
  pid: string;
  kind: 'broken' | 'newer' | 'denied' | 'binned';
  /** Имя из лежащего конверта (у `binned` — из корзины); не читается или ключа нет — `null` (экран подставит «Игрок»). */
  name: string | null;
}

/**
 * Что есть на устройстве сейчас: запись устройства (`null` — нет или не читается), открытые конверты игроков
 * и те, кого открыть нельзя (`stuck`, в порядке списка) — страница родителя не пишет «нет игроков», когда игрок есть.
 * `state` — что с самим устройством: `broken`/`newer` — место для «Новый клуб» и тексту про новую версию (063-Р65).
 */
export interface Here {
  device: Device | null;
  players: Envelope[];
  stuck: Stuck[];
  state: DeviceLoaded['kind'];
}

export type ExportResult = { ok: true; name: string; text: string } | { ok: false; why: 'no-device' };
export type CopySnapshotResult =
  | { ok: true; name: string; text: string }
  | { ok: false; why: 'no-device' | 'no-copy' | 'unreadable' | 'denied' };
export type ApplyResult =
  /**
   * `written` — `pid` игроков, чей файл записан (сеанс перечитывает своего игрока, только если он среди них).
   * `binLeft` — игроки, чей прежний конверт остался в корзине: копия не легла (063-Р64), игрок и в списке, и в корзине до очистки; страница пишет «<Имя> остался в корзине» (`ru.parent.file.binLeft`).
   */
  | { ok: true; added: number; replaced: number; kept: number; written: string[]; binLeft: string[] }
  /** `busy` — игрока `name` держит другая вкладка: «<имя> играет в другой вкладке», ничего не записано. */
  | { ok: false; why: 'busy'; name: string; written?: never }
  /** `written` есть — отказ пришёл после первой записи игрока: на диске уже есть изменения, сеанс обязан перечитаться (устройство или игрока). */
  | { ok: false; why: Refusal | 'quota' | 'conflict' | 'invalid'; written?: string[] };

/** Постановка разделов игроку (`setSections`, 069 Т2). */
export type SetResult =
  | { ok: true }
  /** `busy` — игрока `name` держит другая вкладка: ничего не записано. */
  | { ok: false; why: 'busy'; name: string }
  /** `absent` — игрока нет, `unreadable` — файл не открывается (битый или новее программы): поверх него не пишем. */
  | { ok: false; why: 'absent' | 'unreadable' | 'quota' | 'conflict' | 'invalid' | 'denied' | 'readonly' };

/** Опции записи игрока: `backup: false` отключает авто-копию в `c1…c3` для мелких недеструктивных правок (075-Р5). */
export interface ChangeOptions {
  backup?: boolean;
}

export interface Transfer {
  here(): Here;
  /**
   * Снимок клуба в текст. `made` — ISO-время (часы снаружи), `from` — origin + путь. `memory` — конверты игроков, что в памяти впереди диска
   * (запись не легла, `quota`): берутся вместо дисковых, чтобы файл не терял сыгранное. `only` — `pid` одного игрока: файл только его
   * («Скачать файл Миши» перед удалением, 063-Р62); игрока нет в списке — файл без игроков.
   */
  exportText(made: string, from: string, memory?: readonly Envelope[], only?: string): ExportResult;
  /** Существующие копии c1…c3 игрока для страницы родителя: только чтение, без миграции и записи (071-Т65-Р7). */
  copies(pid: string): ReturnType<typeof readCopyPreviews>;
  /** Удалить одну резервную копию игрока (слот 1…3) со сдвигом оставшихся вверх (Момент 10, 17.12). */
  dropSlot(pid: string, slot: 1 | 2 | 3): { ok: true } | { ok: false; why: 'denied' };
  /** Очистить резервные копии одного игрока или всех игроков устройства (Момент 5, 13.12). */
  clearCopies(pid?: string): { ok: true; count: number } | { ok: false; why: 'denied' };
  /** Удалить указанных игроков мимо корзины и без ввода имён (тестовый пульт, Момент 5, 13.12). */
  purgePlayers(pids: readonly string[]): Promise<SetResult>;
  /** Очистить все копии и корзину без ввода имён (тестовый пульт, Момент 5, 13.12). */
  clearCopiesAndBin(): { ok: true } | { ok: false; why: 'denied' | 'readonly' };
  /** Сбросить всё хранилище сборки (тестовый пульт, Момент 5, 13.12). */
  wipeAll(): Promise<{ ok: true } | { ok: false; why: 'denied' }>;
  /** Снимок одной здоровой существующей копии; дальше восстановление идёт обычными plan/apply (071-Т65-Р7). */
  copySnapshot(pid: string, slot: 1 | 2 | 3, made: string, from: string): CopySnapshotResult;
  /** Переименование здорового игрока через тот же замок, повторное чтение, копию (по умолчанию) и rev, что у разделов. */
  rename(pid: string, name: string, opts?: ChangeOptions): Promise<SetResult>;
  /** Файл выгрузки отмечен: `device.parent.exported` — день `ГГГГ-ММ-ДД` (напоминание родителю, 063-Р9). `false` — не записалось. */
  markExported(day: string): boolean;
  /** Разбор файла против устройства; ничего не пишет. */
  plan(text: string): ImportPlan;
  /** Запись плана; `picks` — выбор родителя по совпавшим игрокам. Берёт замки записываемых игроков (асинхронно). */
  apply(plan: ImportPlan, picks: Readonly<Record<string, Pick>>): Promise<ApplyResult>;
  /**
   * Поставить игроку `pid` разделы `sections` (имя раздела → данные, 069 Т2): остальные разделы становятся пустыми, кроме перечисленных
   * в `keep` (они остаются прежними — клуб). Порядок как у `apply`: замок игрока (`busy` — отказ с именем), копия прежнего конверта,
   * проверка `envelopeProblems` в `savePlayer` (`invalid` — на диске прежнее), `rev` + 1 и ожидание прежнего `rev` (`conflict`, если игрока успели записать).
   */
  setSections(pid: string, sections: Readonly<Record<string, unknown>>, keep?: readonly string[], opts?: ChangeOptions): Promise<SetResult>;
  /**
   * Обновить целиком только названные разделы, сохранив все остальные (071-Т65-Р1, 063-Р59): родительская операция со своим замком,
   * без записи через сеанс просмотра. Внутри раздела слияния нет — вызывающий передаёт его новое целое значение. Порядок тот же,
   * что у `setSections`: чтение до замка, повторное чтение под ним, копия (по умолчанию `backup: true`), обычный `savePlayer`, `rev` + 1 и `expectRev`.
   */
  updateSections(pid: string, sections: Readonly<Record<string, unknown>>, opts?: ChangeOptions): Promise<SetResult>;
}

/** Запись устройства для файла одного игрока: только он в списке, дней корзины нет. */
function forOne(device: Device, listed: Device['players']): Device {
  const one: Device = { ...device, players: listed };
  delete one.bin;
  return one;
}

/** Что вернёт запись: причина отказа копии — как у файла (`quota`, `invalid`, остальное — `denied`). */
const copyWhy = (err: string): 'quota' | 'invalid' | 'denied' => (err === 'quota' ? 'quota' : err === 'invalid' ? 'invalid' : 'denied');

export function createTransfer(deps: TransferDeps): Transfer {
  const { store } = deps;
  const defs = deps.defs ?? SECTIONS;

  /** Замки игроков `list` (своего игрока вкладки не берём — он уже наш). `busy` — имя первого занятого, замки тогда отпущены. */
  async function takeHolds(list: readonly { pid: string; name: string }[]): Promise<{ holds: (Hold & { kind: 'held' })[]; busy: string | null }> {
    const holds: (Hold & { kind: 'held' })[] = [];
    for (const { pid, name } of list) {
      if (deps.own?.(pid)) continue;
      const got = await store.hold(pid);
      if (got.kind === 'busy') {
        for (const h of holds) h.release();
        return { holds: [], busy: name };
      }
      if (got.kind === 'held') holds.push(got);
    }
    return { holds, busy: null };
  }

  /** Копии прежних конвертов перед записью; первый отказ — его причина. */
  function putCopies(list: readonly Envelope[]): 'quota' | 'invalid' | 'denied' | null {
    for (const env of list) {
      const done = store.putCopy(env.pid, env);
      if (!done.ok) return copyWhy(done.err);
    }
    return null;
  }

  function here(): Here {
    const d = store.loadDevice();
    if (d.kind !== 'ok') return { device: null, players: [], stuck: [], state: d.kind };
    const players: Envelope[] = [];
    const stuck: Stuck[] = [];
    for (const { pid } of d.device.players) {
      const got = store.loadPlayer(pid);
      if (got.kind === 'ok') players.push(got.env);
      else if (got.kind === 'broken' || got.kind === 'newer') stuck.push({ pid, kind: got.kind, name: trashName(got.raw) });
      else if (got.kind === 'absent') {
        const bin = store.peekTrash(pid);
        stuck.push(bin.ok ? { pid, kind: 'binned', name: trashName(bin.value) } : { pid, kind: 'broken', name: null });
      } else stuck.push({ pid, kind: 'denied', name: null });
    }
    return { device: d.device, players, stuck, state: 'ok' };
  }

  /** Файл игрока на диске (`loadPlayer` заодно кладёт битое в карантин). */
  function diskOf(pid: string): Disk {
    const got = store.loadPlayer(pid);
    if (got.kind === 'ok') return { kind: 'ok', env: got.env };
    if (got.kind === 'broken') return { kind: 'broken', kept: got.quarantined };
    return { kind: got.kind };
  }

  /** Общий безопасный путь записи игрока: повторное чтение под замком, копия прежнего (по умолчанию `backup = true`) и обычный savePlayer. */
  async function changePlayer(
    pid: string,
    change: (prev: Envelope) => Envelope | null,
    newer: 'unreadable' | 'readonly',
    opts?: ChangeOptions,
  ): Promise<SetResult> {
    // До замка только сырой peek: loadPlayer здесь писал бы миграционную копию и карантин даже при busy.
    const raw = store.peekPlayer(pid);
    if (!raw.ok) return { ok: false, why: raw.err === 'absent' ? 'absent' : 'unreadable' };
    const first = openPlayer(raw.value, defs);
    if (first.kind !== 'ok' || first.env.pid !== pid) return { ok: false, why: first.kind === 'newer' ? newer : 'unreadable' };
    const taken = await takeHolds([{ pid, name: first.env.name }]);
    if (taken.busy !== null) return { ok: false, why: 'busy', name: taken.busy };
    try {
      // Прежнее читаем заново под замком: пока ждали, другая вкладка могла записать игрока.
      const now = store.loadPlayer(pid);
      if (now.kind !== 'ok') return { ok: false, why: now.kind === 'newer' ? newer : 'unreadable' };
      const prev = now.env;
      const next = change(prev);
      if (next === null) return { ok: true }; // холостое действие: ни rev, ни сдвига кольца
      if (opts?.backup !== false) {
        const copyFail = putCopies([prev]);
        if (copyFail !== null) return { ok: false, why: copyFail };
      }
      const done = store.savePlayer(pid, next, prev.rev);
      return done.ok ? { ok: true } : { ok: false, why: done.err };
    } finally {
      for (const hold of taken.holds) hold.release();
    }
  }

  /** `keep: null` — обновление названных разделов поверх всего прежнего конверта. */
  function putSections(pid: string, sections: Readonly<Record<string, unknown>>, keep: readonly string[] | null, opts?: ChangeOptions): Promise<SetResult> {
    return changePlayer(pid, (prev) => {
      const kept = keep === null ? {} : Object.fromEntries(keep.filter((k) => Object.hasOwn(prev.sections, k)).map((k) => [k, prev.sections[k]!.data]));
      const base = keep === null ? prev : createPlayer({ pid, name: prev.name, course: prev.course, explain: prev.explain }, defs);
      return writePlayer({ ...base, rev: prev.rev }, { ...kept, ...sections });
    }, 'unreadable', opts);
  }

  return {
    here,
    exportText(made, from, memory = [], only) {
      const d = store.loadDevice();
      if (d.kind !== 'ok') return { ok: false, why: 'no-device' };
      const players: Envelope[] = [];
      const newer: { pid: string; raw: string }[] = [];
      // Файл одного игрока: без дней корзины других и без карантина устройства — это его файл, не клуба.
      const quarantine: Record<string, string[]> = only === undefined ? { device: store.quarantined('device') } : {};
      const listed = d.device.players.filter((p) => only === undefined || p.pid === only);
      for (const { pid } of listed) {
        const got = store.loadPlayer(pid);
        if (got.kind === 'ok') players.push(memory.find((m) => m.pid === pid && m.kind === PLAYER_KIND) ?? got.env);
        else if (got.kind === 'newer') newer.push({ pid, raw: got.raw });
        else if (got.kind === 'broken') quarantine[pid] = store.quarantined(pid);
      }
      const snap = makeSnapshot(only === undefined ? d.device : forOne(d.device, listed), players, { app: deps.app, made, from, newer, quarantine });
      return { ok: true, name: exportFileName(made), text: serializeSnapshot(snap) };
    },
    copies: (pid) => readCopyPreviews(store, pid, defs),
    dropSlot(pid, slot) {
      const done = store.dropSlot(pid, slot);
      return done.ok ? { ok: true } : { ok: false, why: 'denied' };
    },
    clearCopies(pid) {
      const done = store.clearCopies(pid);
      return done.ok ? { ok: true, count: done.value } : { ok: false, why: 'denied' };
    },
    async purgePlayers(pids) {
      const unique = [...new Set(pids)].filter((id) => id !== '');
      if (unique.length === 0) return { ok: true };
      const first = here();
      const named = unique.map((pid) => ({
        pid,
        name: first.players.find((e) => e.pid === pid)?.name ?? first.stuck.find((s) => s.pid === pid)?.name ?? pid,
      }));
      const taken = await takeHolds(named);
      if (taken.busy !== null) return { ok: false, why: 'busy', name: taken.busy };
      try {
        const d = store.loadDevice();
        if (d.kind === 'newer') return { ok: false, why: 'readonly' };
        if (d.kind === 'denied') return { ok: false, why: 'denied' };
        if (d.kind === 'ok') {
          let next = d.device;
          for (const pid of unique) next = withoutPlayer(next, pid);
          if (next !== d.device) {
            const wrote = store.saveDevice(next, d.device.rev);
            if (!wrote.ok) return { ok: false, why: wrote.err };
          }
        }
        for (const pid of unique) {
          const done = store.purgePlayer(pid);
          if (!done.ok) return { ok: false, why: done.err === 'busy' ? 'conflict' : 'denied' };
        }
        return { ok: true };
      } finally {
        for (const hold of taken.holds) hold.release();
      }
    },
    clearCopiesAndBin() {
      const d = store.loadDevice();
      if (d.kind === 'newer') return { ok: false, why: 'readonly' };
      const c = store.clearCopies();
      if (!c.ok) return { ok: false, why: 'denied' };
      const b = store.emptyTrash();
      if (!b.ok) return { ok: false, why: 'denied' };
      if (d.kind === 'ok') {
        const next = withBinCleared(d.device);
        if (next !== d.device) store.saveDevice(next, d.device.rev);
      }
      return { ok: true };
    },
    wipeAll() {
      const done = store.wipeAll();
      return Promise.resolve(done.ok ? { ok: true } : { ok: false, why: 'denied' });
    },
    copySnapshot(pid, slot, made, from) {
      const d = store.loadDevice();
      if (d.kind !== 'ok') return { ok: false, why: 'no-device' };
      const copies = store.readCopies(pid);
      if (!copies.ok) return { ok: false, why: copies.err };
      const copy = copies.value.find((item) => item.slot === slot);
      if (!copy) return { ok: false, why: 'no-copy' };
      const opened = openPlayer(copy.raw, defs);
      if (opened.kind !== 'ok' || opened.env.pid !== pid) return { ok: false, why: 'unreadable' };
      const one = withPlayer(d.device, pid);
      const snap = makeSnapshot(forOne(one, one.players.filter((p) => p.pid === pid)), [opened.env], { app: deps.app, made, from });
      return { ok: true, name: exportFileName(made), text: serializeSnapshot(snap) };
    },
    markExported(day) {
      const d = store.loadDevice();
      if (d.kind !== 'ok') return false;
      const next: Device = { ...d.device, rev: d.device.rev + 1, parent: { ...d.device.parent, exported: day } };
      return store.saveDevice(next, d.device.rev).ok;
    },
    plan(text) {
      const h = here();
      return planImport(text, { device: h.device ?? { players: [] }, players: h.players }, defs, {});
    },
    async apply(plan, picks) {
      if (plan.kind !== 'ok') return { ok: false, why: 'not-ok' };
      // Устройство, которое нельзя записать, — отказ до первой записи, а не «пусто» (после записи игроков список уже не дописать).
      const d = store.loadDevice();
      if (d.kind === 'newer') return { ok: false, why: 'readonly' };
      if (d.kind === 'denied') return { ok: false, why: 'denied' };
      if (d.kind === 'broken' && !d.quarantined) return { ok: false, why: 'quota' };
      const device = d.kind === 'ok' ? d.device : null;
      const disks = new Map([...plan.clash.map((c) => c.pid), ...plan.add.map((e) => e.pid)].map((pid) => [pid, diskOf(pid)]));
      const steps = restoreSteps(plan, { device }, (pid) => disks.get(pid) ?? { kind: 'absent' }, picks, newDevice());
      if ('refused' in steps) return { ok: false, why: steps.refused };
      const taken = await takeHolds(steps.puts.map(({ env }) => env));
      if (taken.busy !== null) return { ok: false, why: 'busy', name: taken.busy };
      const { holds } = taken;
      try {
        const copyFail = putCopies(steps.copies);
        if (copyFail !== null) return { ok: false, why: copyFail };
        const written: string[] = [];
        const refuse = (why: Refusal | 'quota' | 'conflict' | 'invalid'): ApplyResult =>
          written.length > 0 ? { ok: false, why, written } : { ok: false, why };
        for (const { env, expectRev } of steps.puts) {
          const done = store.savePlayer(env.pid, env, expectRev);
          if (!done.ok) return refuse(done.err);
          written.push(env.pid);
        }
        if (steps.device) {
          const done = store.saveDevice(steps.device, device === null ? null : device.rev);
          if (!done.ok) return refuse(done.err);
        }
        // Игрок вернулся из файла (063-Р64): его конверт в корзине — в копии и из корзины, иначе он и в списке, и в корзине.
        // Копия не легла — корзина остаётся (ничего не теряется, только дубль до очистки), игрок — в `binLeft`: страница скажет (`ParentFile`, `ru.parent.file.binLeft`).
        const binLeft: string[] = [];
        for (const { pid } of plan.add) if (store.peekTrash(pid).ok && !store.trashToCopy(pid).ok) binLeft.push(pid);
        return { ok: true, added: steps.added, replaced: steps.replaced, kept: steps.kept, written, binLeft };
      } finally {
        for (const hold of holds) hold.release();
      }
    },
    setSections(pid, sections, keep = [], opts) {
      return putSections(pid, sections, keep, opts);
    },
    updateSections(pid, sections, opts) {
      return putSections(pid, sections, null, opts);
    },
    rename(pid, name, opts) {
      const clean = normalizePlayerName(name);
      if (clean === null) return Promise.resolve({ ok: false as const, why: 'invalid' as const });
      return changePlayer(pid, (prev) => (prev.name === clean ? null : writePlayer({ ...prev, name: clean }, {})), 'readonly', opts);
    },
  };
}
