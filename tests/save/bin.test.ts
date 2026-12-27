/**
 * Корзина игроков (063-Р62, 059-В10): чистые правила движка и запись через хранилище с замками. Другая подготовка, чем у session.test:
 * хранилище и замки напрямую, без Vue. У каждого теста строка «Ловит:».
 */
import { describe, expect, it } from 'vitest';
import { createBin } from '../../src/app/save/bin';
import { newDevice, type Store } from '../../src/app/save/store';
import { binEntries, canDelete, clearConfirmed, clearPhrase, halfDeleted, restoreCheck, trashMeta, trashName } from '../../src/engine/save/bin';
import { deviceProblems, resolveLastPlayer, withBinCleared, withLastPlayer, withoutBinDay, withPlayer, withoutPlayer, type Device } from '../../src/engine/save/device';
import { MAX_PLAYERS } from '../../src/engine/save/import';
import { createPlayer } from '../../src/engine/save/envelope';
import type { LocksApi } from '../../src/app/save/locks';
import { P, defs, fakeLocks, player, setup } from '../fixtures/storageKit';

const NAMES: Record<string, string> = { p1: 'Саша', p2: 'Миша', p3: 'Аня', p4: 'Коля', p5: 'Вера' };

/** Устройство с игроками `pids` (файлы записаны, имена — из `NAMES`). */
function club(store: Store, pids: string[]): Device {
  for (const pid of pids) expect(store.savePlayer(pid, createPlayer({ pid, name: NAMES[pid] ?? pid }, defs), null)).toEqual({ ok: true });
  const device: Device = { ...newDevice(), rev: 1, players: pids.map((pid, order) => ({ pid, order })) };
  expect(store.saveDevice(device, null)).toEqual({ ok: true });
  return device;
}
const listed = (store: Store): string[] => {
  const d = store.loadDevice();
  return d.kind === 'ok' ? d.device.players.map((p) => p.pid) : [];
};
const entry = (pid: string, name: string, day: string | null = null) => ({ pid, name, day, days: null });
const named = (...names: string[]) => names.map((n, i) => entry(`q${i}`, n));

describe('К14: корзина — правила движка', () => {
  it('К14: подтверждение очистки — тот же текст; регистр и пробелы не важны, лишняя буква важна; пустая корзина — нечего подтверждать', () => {
    // Ловит: очистка по любому вводу или только по точному регистру («миша» не пускает); очистка пустой корзины «подтверждается» пустой строкой.
    const one = [entry('p2', 'Миша')];
    expect(clearConfirmed(one, 'Миша')).toBe(true);
    expect(clearConfirmed(one, '  мИШа ')).toBe(true);
    expect(clearConfirmed([entry('p2', 'Ваня  Иванов')], ' ваня иванов')).toBe(true);
    expect(clearConfirmed(one, 'Миш')).toBe(false);
    expect(clearConfirmed(one, 'Ми ша')).toBe(false);
    expect(clearConfirmed(one, '')).toBe(false);
    expect(clearConfirmed([], '')).toBe(false);
    expect(clearPhrase([entry('p2', 'Миша'), entry('p3', 'Аня')])).toBe('Миша Аня');
    expect(clearConfirmed([entry('p2', 'Миша'), entry('p3', 'Аня')], 'миша аня')).toBe(true);
    expect(clearConfirmed([entry('p2', 'Миша'), entry('p3', 'Аня')], 'Миша')).toBe(false);
  });

  it('К13 (063-Р66, Р70) очистка корзины: порядок имён не важен, регистр и пробелы не важны, каждое имя ровно один раз; лишнее, нехватка и пустая корзина — нет', () => {
    // Ловит: имена принимаются только в порядке заголовка (поле «молчит» при верном вводе в другом порядке); лишнее или недостающее имя пропускается; пустая корзина «подтверждается».
    expect(clearConfirmed(named('Миша', 'Аня'), 'Миша Аня')).toBe(true);
    expect(clearConfirmed(named('Миша', 'Аня'), '  аня   МИША ')).toBe(true);
    expect(clearConfirmed(named('Миша', 'Аня'), 'Миша')).toBe(false);
    expect(clearConfirmed(named('Миша', 'Аня'), 'Миша Аня Аня')).toBe(false);
    expect(clearConfirmed(named('Миша', 'Аня'), 'Миша Ань')).toBe(false);
    expect(clearConfirmed(named('Миша'), '')).toBe(false);
    expect(clearConfirmed([], '')).toBe(false);
    expect(clearConfirmed([], 'Миша')).toBe(false);
  });

  it('К13 (063-Р66, Р70) имена из нескольких слов и одинаковые имена: «Ваня Иванов» целиком в любом порядке; два Саши — два раза, не больше и не меньше; имя не читается — вводится pid', () => {
    // Ловит: многословное имя разбито по пробелам и не принято; два одинаковых имени сведены в одно (множество вместо набора) или принято третье.
    expect(clearConfirmed(named('Ваня Иванов', 'Аня'), 'аня ваня иванов')).toBe(true);
    expect(clearConfirmed(named('Ваня Иванов', 'Аня'), 'ваня иванов')).toBe(false);
    expect(clearConfirmed(named('Ваня Иванов', 'Аня'), 'ваня аня иванов')).toBe(false);
    expect(clearConfirmed(named('Саша', 'Саша'), 'Саша Саша')).toBe(true);
    expect(clearConfirmed(named('Саша', 'Саша'), 'Саша')).toBe(false);
    expect(clearConfirmed(named('Саша', 'Саша'), 'Саша Саша Саша')).toBe(false);
    expect(clearConfirmed(named('Саша', 'Саша', 'Миша'), 'саша миша саша')).toBe(true);
    expect(clearConfirmed(named('Ваня', 'Ваня Иванов'), 'Ваня Иванов Ваня')).toBe(true);
    expect(clearConfirmed([{ pid: 'p7', name: null, day: null, days: null }, entry('p2', 'Миша')], 'миша p7')).toBe(true);
  });

  it('К14: последнего игрока не удалить; вернуть нельзя при MAX_PLAYERS (16, 072-Р5) и тому, кто уже в списке', () => {
    // Ловит: «Удалить» у единственного игрока (клуб остаётся без игроков); возврат 17-го игрока сверх лимита.
    expect(canDelete({ players: [{ pid: 'p1', order: 0 }] })).toBe(false);
    expect(canDelete({ players: [{ pid: 'p1', order: 0 }, { pid: 'p2', order: 1 }] })).toBe(true);
    const full = { players: Array.from({ length: MAX_PLAYERS }, (_, order) => ({ pid: `p${order + 1}`, order })) };
    expect(restoreCheck(full, 'extra')).toBe('limit');
    expect(restoreCheck({ players: full.players.slice(0, MAX_PLAYERS - 1) }, 'extra')).toBe('ok');
    expect(restoreCheck(full, 'p1')).toBe('listed');
  });

  it('К14: строки корзины — свежее выше, дни хранения от «сегодня»; имя читается из сырого, битое — null', () => {
    // Ловит: порядок строк прыгает; «сколько хранится» считается не от дня удаления; битый конверт роняет раздел.
    const device = { bin: { p2: '2026-11-10', p3: '2026-11-16' } };
    const raws = { p2: '{"name":"Миша"}', p3: '{"name":"Аня"}', p4: 'не json' };
    const rows = binEntries(['p2', 'p4', 'p3'], raws, device, '2026-11-18');
    expect(rows.map((r) => [r.pid, r.name, r.days])).toEqual([['p3', 'Аня', 2], ['p2', 'Миша', 8], ['p4', null, null]]);
    expect(trashName('{"name":""}')).toBeNull();
    expect(trashName('[1]')).toBeNull();
  });

  it('К14: запись устройства — игрок уходит с днём и возвращается в конец без дня; очистка стирает дни; игрока нет — тот же объект', () => {
    // Ловит: день корзины остаётся после возврата; возврат вставляет игрока не в конец; пустая правка повышает rev.
    const base: Device = { ...newDevice(), rev: 3, players: [{ pid: 'p1', order: 0 }, { pid: 'p2', order: 1 }] };
    const gone = withoutPlayer(base, 'p1', '2026-11-18');
    expect(gone).toMatchObject({ rev: 4, players: [{ pid: 'p2', order: 1 }], bin: { p1: '2026-11-18' } });
    const back = withPlayer(gone, 'p1');
    expect(back.players.map((p) => p.pid)).toEqual(['p2', 'p1']);
    expect(back.bin).toBeUndefined();
    expect(withBinCleared(gone).bin).toBeUndefined();
    expect(withoutPlayer(base, 'p9', '2026-11-18')).toBe(base);
    expect(withBinCleared(base)).toBe(base);
    expect(halfDeleted(base, ['p2', 'p7'])).toEqual(['p2']);
  });
});

describe('К14: корзина — запись через хранилище', () => {
  it('К14: удалить → в корзину, вернуть → в конец списка с тем же файлом; последнего удалить нельзя', async () => {
    // Ловит: файл игрока теряется по дороге; удалённый остаётся в списке; единственного игрока удаляют.
    const { store } = setup();
    club(store, ['p1', 'p2']);
    const bin = createBin({ store });
    expect(await bin.remove('p2', '2026-11-18')).toEqual({ ok: true });
    expect(listed(store)).toEqual(['p1']);
    expect(bin.list('2026-11-18').map((e) => [e.pid, e.name, e.day])).toEqual([['p2', 'Миша', '2026-11-18']]);
    expect(await bin.remove('p1', '2026-11-18')).toEqual({ ok: false, why: 'last' });
    expect(bin.restore('p2')).toEqual({ ok: true });
    expect(listed(store)).toEqual(['p1', 'p2']);
    expect(store.loadPlayer('p2')).toMatchObject({ kind: 'ok', env: { name: 'Миша' } });
    expect(bin.list('2026-11-18')).toEqual([]);
  });

  it('К14: вернуть при MAX_PLAYERS (16, 072-Р5) — отказ limit, игрок остаётся в корзине', async () => {
    // Ловит: возврат сверх лимита MAX_PLAYERS или потеря игрока при отказе.
    const { store } = setup();
    const pids = Array.from({ length: MAX_PLAYERS }, (_, i) => `p${i + 1}`);
    const last = pids[pids.length - 1]!;
    club(store, pids);
    const bin = createBin({ store });
    expect(await bin.remove(last, '2026-11-18')).toEqual({ ok: true });
    expect(store.savePlayer('extra', createPlayer({ pid: 'extra', name: 'Вера' }, defs), null)).toEqual({ ok: true });
    const d = store.loadDevice();
    if (d.kind !== 'ok') throw new Error('device');
    expect(store.saveDevice(withPlayer(d.device, 'extra'), d.device.rev)).toEqual({ ok: true });
    expect(bin.restore(last)).toEqual({ ok: false, why: 'limit' });
    expect(listed(store)).toEqual([...pids.slice(0, -1), 'extra']);
    expect(bin.list('2026-11-18').map((e) => e.pid)).toEqual([last]);
  });

  it('К13 (063-Р70) очистка в хранилище по тому же правилу, что на экране: два игрока в корзине — имена в обратном порядке принимаются, одно имя — phrase', async () => {
    // Ловит: второе правило в хранилище (фраза только в порядке заголовка) — экран говорит «готово», а запись отказывает phrase.
    const { store, mem } = setup();
    club(store, ['p1', 'p2', 'p3']);
    const bin = createBin({ store });
    await bin.remove('p2', '2026-11-18');
    await bin.remove('p3', '2026-11-19');
    const [first = '', second = ''] = bin.list('2026-11-20').map((e) => e.name ?? '');
    expect(bin.empty(first)).toEqual({ ok: false, why: 'phrase' });
    expect(bin.empty(`${second} ${first}`.toUpperCase())).toEqual({ ok: true, count: 2 });
    expect(mem.map.has(`${P}trash.p2`) || mem.map.has(`${P}trash.p3`)).toBe(false);
  });

  it('К14: очистить при пустой корзине — отказ empty; чужое имя — phrase, ничего не стёрто; верное (другой регистр, пробелы) — стёрто насовсем', async () => {
    // Ловит: очистка без подтверждения или по чужому имени; очистка пустой корзины «успешна»; данные игрока остаются после очистки.
    const { store, mem } = setup();
    club(store, ['p1', 'p2']);
    const bin = createBin({ store });
    expect(bin.empty('')).toEqual({ ok: false, why: 'empty' });
    await bin.remove('p2', '2026-11-18');
    expect(bin.empty('Саша')).toEqual({ ok: false, why: 'phrase' });
    expect(bin.empty('')).toEqual({ ok: false, why: 'phrase' });
    expect(mem.map.has(`${P}trash.p2`)).toBe(true);
    expect(bin.empty('  миша  ')).toEqual({ ok: true, count: 1 });
    expect(mem.map.has(`${P}trash.p2`)).toBe(false);
    expect(bin.list('2026-11-18')).toEqual([]);
    expect(bin.restore('p2')).toMatchObject({ ok: false });
    const d = store.loadDevice();
    expect(d.kind === 'ok' ? d.device.bin : 'нет устройства').toBeUndefined();
  });

  it('К14: запись устройства не легла (quota) — удаление откатывает конверт из корзины на место (063-Р31)', async () => {
    // Ловит: игрок «в списке без файла» после сбоя второй записи удаления (нет `store.restore` в remove).
    const { store } = setup();
    club(store, ['p1', 'p2']);
    const failing: Store = { ...store, saveDevice: () => ({ ok: false, err: 'quota' }) };
    expect(await createBin({ store: failing }).remove('p2', '2026-11-18')).toEqual({ ok: false, why: 'quota' });
    expect(listed(store)).toEqual(['p1', 'p2']);
    expect(store.loadPlayer('p2')).toMatchObject({ kind: 'ok', env: { name: 'Миша' } });
    expect(createBin({ store }).list('2026-11-18')).toEqual([]);
  });

  it('К14: запись устройства не легла (conflict) — возврат кладёт конверт снова в корзину, игрок не потерян (063-Р31)', async () => {
    // Ловит: игрок потерян (ни в списке, ни в корзине) после сбоя второй записи возврата (нет `store.trash` в restore).
    const { store } = setup();
    club(store, ['p1', 'p2']);
    expect(await createBin({ store }).remove('p2', '2026-11-18')).toEqual({ ok: true });
    const failing: Store = { ...store, saveDevice: () => ({ ok: false, err: 'conflict' }) };
    expect(createBin({ store: failing }).restore('p2')).toEqual({ ok: false, why: 'conflict' });
    expect(listed(store)).toEqual(['p1']);
    expect(store.loadPlayer('p2').kind).toBe('absent');
    expect(createBin({ store }).list('2026-11-18').map((e) => e.pid)).toEqual(['p2']);
  });

  it('К14 (063-Р65, ревью) оборванное удаление: игрок в списке, файла нет, конверт в корзине — «Начать заново» отказывает binned и не пишет поверх; settle доводит удаление, «Вернуть» отдаёт прогресс', async () => {
    // Ловит: «Начать заново» затирает пустым игроком единственный целый конверт (потеря прогресса); settle не доводит удаление без открытого игрока.
    const { store } = setup();
    club(store, ['p1', 'p2']);
    expect(store.savePlayer('p2', player('p2', 7), 0)).toEqual({ ok: true }); // игрок с прогрессом: stars 7
    expect(store.trash('p2')).toEqual({ ok: true }); // оборвалось: конверт в корзине, устройство ещё со списком из двух
    const bin = createBin({ store, defs });
    expect(await bin.restart('p2', 'Игрок')).toEqual({ ok: false, why: 'binned' });
    expect(store.loadPlayer('p2').kind).toBe('absent'); // поверх ничего не записано
    expect(store.peekTrash('p2').ok).toBe(true);
    expect(await bin.settle('2026-11-19')).toBe(true); // как при открытии страницы: игрока вкладки нет, замков нет
    expect(listed(store)).toEqual(['p1']);
    expect(bin.restore('p2')).toEqual({ ok: true });
    const back = store.loadPlayer('p2');
    expect(back.kind === 'ok' ? back.env.sections.club?.data : null).toEqual({ stars: 7 });
    expect(listed(store)).toEqual(['p1', 'p2']);
  });

  it('К14 (063-Р65, ревью) «Начать заново»: игрока держит другая вкладка — busy, ничего не записано', async () => {
    // Ловит: «Начать заново» стирает битого игрока, пока другая вкладка с ним играет (нет hold в restart).
    const locks = fakeLocks();
    const first = setup({ locks });
    club(first.store, ['p1', 'p2']);
    first.mem.map.set(`${P}player.p2`, '{"name":"Миша","rev":4}');
    const other = first.open(defs, locks);
    const held = await other.hold('p2');
    expect(held.kind).toBe('held');
    expect(await createBin({ store: first.store, defs }).restart('p2', 'Игрок')).toEqual({ ok: false, why: 'busy' });
    expect(first.mem.map.get(`${P}player.p2`)).toBe('{"name":"Миша","rev":4}');
    if (held.kind === 'held') held.release();
  });

  it('К14 (063-Р71) settle не трогает игрока под замком другой вкладки: сирота и оборванное удаление остаются как были, пока замок занят; после отпускания — подбираются', async () => {
    // Ловит: settle кладёт в корзину файл, который другая вкладка сейчас пишет (create между файлом и устройством), и дописывает чужое удаление (у той вкладки saveDevice потом даёт conflict).
    const locks = fakeLocks();
    const first = setup({ locks });
    club(first.store, ['p1', 'p2']);
    expect(first.store.savePlayer('p9', createPlayer({ pid: 'p9', name: 'Новичок' }, defs), null)).toEqual({ ok: true }); // сирота
    expect(first.store.trash('p2')).toEqual({ ok: true }); // оборванное удаление: конверт в корзине, в списке ещё есть
    const other = first.open(defs, locks);
    const heldNew = await other.hold('p9');
    const heldOld = await other.hold('p2');
    expect(heldNew.kind).toBe('held');
    expect(heldOld.kind).toBe('held');
    const before = first.mem.snapshot();
    const bin = createBin({ store: first.store, defs });
    expect(await bin.settle('2026-11-19')).toBe(false);
    expect(first.mem.snapshot()).toEqual(before);
    if (heldNew.kind === 'held') heldNew.release();
    if (heldOld.kind === 'held') heldOld.release();
    await new Promise((r) => setTimeout(r, 0)); // замок отпускается на следующем такте
    expect(await bin.settle('2026-11-19')).toBe(true);
    expect(listed(first.store)).toEqual(['p1']);
    expect(first.mem.map.has(`${P}trash.p9`)).toBe(true);
    expect(first.mem.map.has(`${P}player.p9`)).toBe(false);
    // Замки settle отпущены после записи (finally): обе вкладки могут взять тех же игроков.
    await new Promise((r) => setTimeout(r, 0));
    const again = await other.hold('p9');
    const againOld = await other.hold('p2');
    expect(again.kind).toBe('held');
    expect(againOld.kind).toBe('held');
    if (again.kind === 'held') again.release();
    if (againOld.kind === 'held') againOld.release();
  });

  it('К14 (063-Р71, Р74) settle перечитывает устройство после замков: пока ждал замок, другая вкладка записала нового игрока и положила файл-сироту — оба на месте, устройство не откатывается', async () => {
    // Ловит: settle пишет устройство по прочитанному до замков (`const d = first`) — запись нового игрока другой вкладки откатывается или даёт conflict, день корзины не ложится; settle кладёт в корзину файл, которого не было в списке замков (сирота другой вкладки, ещё без записи устройства).
    const base = fakeLocks();
    let fired = false;
    const first = setup();
    const other = first.open(defs); // вкладка без замков: пишет мимо них, как create между файлом и устройством
    const dev = club(first.store, ['p1']);
    expect(first.store.savePlayer('p9', createPlayer({ pid: 'p9', name: 'Старый' }, defs), null)).toEqual({ ok: true }); // сирота из списка settle
    const locks: LocksApi = {
      request(name, options, callback) {
        if (!fired) {
          fired = true; // в момент первого замка: новый игрок записан целиком, ещё один файл — без устройства
          expect(other.savePlayer('p10', createPlayer({ pid: 'p10', name: 'Новый' }, defs), null)).toEqual({ ok: true });
          expect(other.saveDevice(withPlayer(dev, 'p10'), dev.rev)).toEqual({ ok: true });
          expect(other.savePlayer('p11', createPlayer({ pid: 'p11', name: 'Пишется' }, defs), null)).toEqual({ ok: true });
        }
        return base.request(name, options, callback);
      },
    };
    const store = first.open(defs, locks);
    expect(await createBin({ store, defs }).settle('2026-11-19')).toBe(true);
    expect(listed(store)).toEqual(['p1', 'p10']);
    const d = store.loadDevice();
    expect(d.kind === 'ok' ? d.device.bin?.p9 : null).toBe('2026-11-19');
    expect(first.mem.map.has(`${P}player.p10`)).toBe(true);
    expect(first.mem.map.has(`${P}trash.p10`)).toBe(false);
    expect(first.mem.map.has(`${P}player.p11`)).toBe(true);
    expect(first.mem.map.has(`${P}trash.p11`)).toBe(false);
    expect(first.mem.map.has(`${P}trash.p9`)).toBe(true);
  });

  it('К14: игрока держит другая вкладка — busy с именем, ничего не тронуто', async () => {
    // Ловит: удаление игрока, который сейчас играет в другой вкладке (у него пропал бы файл под руками).
    const locks = fakeLocks();
    const first = setup({ locks });
    club(first.store, ['p1', 'p2']);
    const other = first.open(defs, locks);
    const held = await other.hold('p2');
    expect(held.kind).toBe('held');
    const bin = createBin({ store: first.store });
    expect(await bin.remove('p2', '2026-11-18')).toEqual({ ok: false, why: 'busy', name: 'Миша' });
    expect(listed(first.store)).toEqual(['p1', 'p2']);
    expect(bin.list('2026-11-18')).toEqual([]);
    if (held.kind === 'held') held.release();
    await new Promise((r) => setTimeout(r, 0)); // замок отпускается на следующем такте
    expect(await bin.remove('p2', '2026-11-18')).toEqual({ ok: true });
  });

  it('К14: перезагрузка посреди удаления — конверт в корзине, игрок в списке: settle дописывает устройство, целый игрок не трогается', async () => {
    // Ловит: игрок «в списке без файла» навсегда после обрыва; settle убирает из списка игрока, чей файл ещё на диске.
    const { store } = setup();
    const device = club(store, ['p1', 'p2', 'p3']);
    const bin = createBin({ store });
    expect(await bin.settle('2026-11-18')).toBe(false);
    // оборвалось: конверт p2 уже в корзине, устройство не записано
    expect(store.trash('p2')).toEqual({ ok: true });
    expect(listed(store)).toEqual(['p1', 'p2', 'p3']);
    expect(await bin.settle('2026-11-18')).toBe(true);
    expect(listed(store)).toEqual(['p1', 'p3']);
    expect(bin.list('2026-11-18').map((e) => [e.pid, e.day])).toEqual([['p2', '2026-11-18']]);
    expect(device.players).toHaveLength(3);
    // файл p3 есть и на диске, и в корзине (trash.p3 — старый конверт, p3 — игрок, записанный заново): список и файл на месте
    expect(store.trash('p3')).toEqual({ ok: true });
    expect(store.savePlayer('p3', createPlayer({ pid: 'p3', name: 'Аня' }, defs), null)).toEqual({ ok: true });
    expect(store.peekTrash('p3').ok).toBe(true);
    expect(await bin.settle('2026-11-19')).toBe(false);
    expect(listed(store)).toEqual(['p1', 'p3']);
    expect(store.loadPlayer('p3')).toMatchObject({ kind: 'ok', env: { name: 'Аня' } });
  });
  it('К14 (063-Р66) игрок и в списке, и в корзине: удаление кладёт живого в корзину, старый конверт — в копии; не легла копия — отказ listed, ничего не стёрто', async () => {
    // Ловит: удаление такого дубля отказывает `exists`/«нет места» на ровном месте; старый конверт из корзины затирается без копии.
    const { store, mem } = setup();
    club(store, ['p1', 'p2', 'p3']);
    expect(store.trash('p3')).toEqual({ ok: true }); // оборвалось: старый конверт «Аня» в корзине, игрок — в списке
    const oldRaw = mem.map.get(`${P}trash.p3`);
    expect(store.savePlayer('p3', createPlayer({ pid: 'p3', name: 'Новая' }, defs), null)).toEqual({ ok: true });
    const bin = createBin({ store });
    expect(await bin.remove('p3', '2026-11-19')).toEqual({ ok: true });
    expect(listed(store)).toEqual(['p1', 'p2']);
    expect(JSON.parse(mem.map.get(`${P}trash.p3`) ?? '{}')).toMatchObject({ name: 'Новая' });
    expect(mem.map.get(`${P}player.p3.c1`)).toBe(oldRaw);
    expect(store.loadPlayer('p3').kind).toBe('absent');
    expect(bin.list('2026-11-19').map((e) => [e.pid, e.name, e.day])).toEqual([['p3', 'Новая', '2026-11-19']]);
    // копия не ложится — старый конверт остаётся, живой игрок цел
    const full = setup();
    club(full.store, ['p1', 'p2', 'p3']);
    full.store.trash('p3');
    full.store.savePlayer('p3', createPlayer({ pid: 'p3', name: 'Новая' }, defs), null);
    const keep = full.mem.map.get(`${P}trash.p3`);
    const set = full.mem.setItem.bind(full.mem);
    full.mem.setItem = (k, v) => {
      if (k.startsWith(`${P}player.p3.c`)) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
      set(k, v);
    };
    expect(await createBin({ store: full.store }).remove('p3', '2026-11-19')).toEqual({ ok: false, why: 'listed' });
    expect(full.mem.map.get(`${P}trash.p3`)).toBe(keep);
    expect(listed(full.store)).toEqual(['p1', 'p2', 'p3']);
    expect(full.store.loadPlayer('p3')).toMatchObject({ kind: 'ok', env: { name: 'Новая' } });
  });
  it('К14 (063-Р65) двойной отказ при возврате (устройство и корзина не легли): игрок — файл без записи; settle кладёт его в корзину, а listed, копии и уже лежащее в корзине не трогает', async () => {
    // Ловит: игрок потерян из виду после двойного отказа restore (ни в списке, ни в корзине); settle подбирает копии `.c1` или живых игроков списка как «сирот».
    const { store, mem } = setup();
    club(store, ['p1', 'p2', 'p3']);
    expect(await createBin({ store }).remove('p2', '2026-11-18')).toEqual({ ok: true });
    expect(await createBin({ store }).remove('p3', '2026-11-18')).toEqual({ ok: true });
    expect(store.putCopy('p1', createPlayer({ pid: 'p1', name: 'Саша' }, defs))).toEqual({ ok: true });
    const failing: Store = { ...store, saveDevice: () => ({ ok: false, err: 'conflict' }), trash: () => ({ ok: false, err: 'quota' }) };
    expect(createBin({ store: failing }).restore('p2')).toEqual({ ok: false, why: 'conflict' });
    expect(mem.map.has(`${P}player.p2`)).toBe(true); // файл на диске
    expect(mem.map.has(`${P}trash.p2`)).toBe(false); // и из корзины ушёл
    expect(listed(store)).toEqual(['p1']);
    const bin = createBin({ store });
    expect(await bin.settle('2026-11-19')).toBe(true);
    expect(mem.map.has(`${P}player.p2`)).toBe(false);
    expect(bin.list('2026-11-19').map((e) => [e.pid, e.day])).toEqual([['p2', '2026-11-19'], ['p3', '2026-11-18']]);
    expect(listed(store)).toEqual(['p1']);
    expect(store.loadPlayer('p1')).toMatchObject({ kind: 'ok' });
    expect(await bin.settle('2026-11-20')).toBe(false);
    expect(bin.restore('p2')).toEqual({ ok: true }); // и вернуть его можно
    expect(listed(store)).toEqual(['p1', 'p2']);
  });

  it('К14 (063-Р65) свежий файл без данных (rev 0) тоже сирота — уходит в корзину; ключи не игроков (карантин, чужие) не трогаются', async () => {
    // Ловит: сирота rev 0 остаётся (его «пустота» принимается за готовность); settle забирает чужие ключи или карантин.
    const { store, mem } = setup();
    club(store, ['p1', 'p2']);
    expect(store.savePlayer('p9', createPlayer({ pid: 'p9', name: 'Новичок' }, defs), null)).toEqual({ ok: true });
    mem.map.set(`${P}quarantine.p1.1`, '{не json');
    const before = mem.snapshot();
    const bin = createBin({ store });
    expect(await bin.settle('2026-11-19')).toBe(true);
    const after = mem.snapshot();
    expect(Object.keys(before).filter((k) => !(k in after))).toEqual([`${P}player.p9`]);
    expect(Object.keys(after).filter((k) => !(k in before))).toEqual([`${P}trash.p9`]);
    expect(bin.list('2026-11-19').map((e) => [e.pid, e.name, e.day])).toEqual([['p9', 'Новичок', '2026-11-19']]);
  });
  it('К14 (063-Р65) «Начать заново»: битый игрок — сырое в карантине, пустой игрок с тем же pid и именем из конверта; здоровый — healthy, «новее» — readonly, нет в списке — absent', async () => {
    // Ловит: «Начать заново» стирает сырое без карантина, теряет имя, трогает здорового игрока или игрока «новее».
    const { store, mem } = setup();
    club(store, ['p1', 'p2', 'p3']);
    const bin = createBin({ store, defs });
    expect(await bin.restart('p1', 'Игрок')).toEqual({ ok: false, why: 'healthy' });
    expect(await bin.restart('p9', 'Игрок')).toEqual({ ok: false, why: 'absent' });
    mem.map.set(`${P}player.p2`, '{"name":"Миша","rev":4}');
    mem.map.set(`${P}player.p3`, JSON.stringify({ ...createPlayer({ pid: 'p3', name: 'Аня' }, defs), fmt: 99 }));
    expect(await bin.restart('p3', 'Игрок')).toEqual({ ok: false, why: 'readonly' });
    expect(await bin.restart('p2', 'Игрок')).toEqual({ ok: true });
    expect(store.loadPlayer('p2')).toMatchObject({ kind: 'ok', env: { pid: 'p2', name: 'Миша', rev: 0 } });
    expect(store.quarantined('p2')).toEqual(['{"name":"Миша","rev":4}']);
    expect(listed(store)).toEqual(['p1', 'p2', 'p3']);
    mem.map.delete(`${P}player.p1`); // ключа нет — имени взять неоткуда: запасное
    expect(await bin.restart('p1', 'Запас')).toEqual({ ok: true });
    expect(store.loadPlayer('p1')).toMatchObject({ kind: 'ok', env: { name: 'Запас' } });
  });

  it('К14 (063-Р65) «Начать заново»: нет места (quota) или карантин не лёг — отказ, сырое на диске как было; устройство «новее» — readonly', async () => {
    // Ловит: при отказе записи битый игрок пропадает (сырое стёрто без копии); устройство «новее» перезаписывается.
    const { store, mem } = setup();
    club(store, ['p1', 'p2']);
    mem.map.set(`${P}player.p2`, '{"name":"Миша"}');
    const full: Store = { ...store, savePlayer: () => ({ ok: false, err: 'quota' }) };
    expect(await createBin({ store: full, defs }).restart('p2', 'Игрок')).toEqual({ ok: false, why: 'quota' });
    const noQuarantine: Store = { ...store, loadPlayer: () => ({ kind: 'broken', raw: 'x', why: [], quarantined: false }) };
    expect(await createBin({ store: noQuarantine, defs }).restart('p2', 'Игрок')).toEqual({ ok: false, why: 'quota' });
    expect(mem.map.get(`${P}player.p2`)).toBe('{"name":"Миша"}');
    mem.map.set(`${P}device`, JSON.stringify({ kind: 'keykick-device', fmt: 99, rev: 1, players: [] }));
    expect(await createBin({ store: setup().store }).restart('p2', 'Игрок')).toEqual({ ok: false, why: 'absent' });
    expect(await createBin({ store: { ...store } }).restart('p2', 'Игрок')).toEqual({ ok: false, why: 'readonly' });
  });

  it('К14 (063-Р65) «Новый клуб»: битое устройство — новое поверх карантина, файлы прежних игроков уходят в корзину; quota — отказ, битое на месте; читается — healthy; «новее» — readonly', async () => {
    // Ловит: «Новый клуб» затирает битое без карантина; прежние игроки остаются сиротами; живое устройство перезаписывается.
    const { store, mem } = setup();
    club(store, ['p1', 'p2']);
    const bin = createBin({ store });
    expect(await bin.newClub('2026-11-19')).toEqual({ ok: false, why: 'healthy' });
    mem.map.set(`${P}device`, '{не json');
    const full: Store = { ...store, saveDevice: () => ({ ok: false, err: 'quota' }) };
    expect(await createBin({ store: full }).newClub('2026-11-19')).toEqual({ ok: false, why: 'quota' });
    expect(mem.map.get(`${P}device`)).toBe('{не json');
    expect(await bin.newClub('2026-11-19')).toEqual({ ok: true });
    expect(store.quarantined('device')).toEqual(['{не json']);
    expect(listed(store)).toEqual([]);
    expect(bin.list('2026-11-19').map((e) => [e.pid, e.name])).toEqual([['p1', 'Саша'], ['p2', 'Миша']]);
    mem.map.set(`${P}device`, JSON.stringify({ kind: 'keykick-device', fmt: 99, rev: 1, players: [] }));
    expect(await createBin({ store: setup().store }).newClub('2026-11-19')).toEqual({ ok: false, why: 'absent' }); // устройства нет — это первый запуск, а не тупик
    expect(await createBin({ store: { ...store, loadDevice: () => ({ kind: 'newer', raw: 'x' }) } }).newClub('2026-11-19')).toEqual({ ok: false, why: 'readonly' });
  });

  it('К14 (063-Р65) очистка корзины при устройстве «новее» — readonly, корзина не тронута', async () => {
    // Ловит: empty() стирает конверты, не спросив устройство, — дни не поправить, а читать его нельзя.
    const { store, mem } = setup();
    club(store, ['p1', 'p2']);
    await createBin({ store }).remove('p2', '2026-11-18');
    const newer: Store = { ...store, loadDevice: () => ({ kind: 'newer', raw: 'x' }) };
    expect(createBin({ store: newer }).empty('Миша')).toEqual({ ok: false, why: 'readonly' });
    expect(mem.map.has(`${P}trash.p2`)).toBe(true);
  });
});

describe('072 Т1 (ТЗ-3.1): последний игрок устройства — чистые правила', () => {
  const base: Device = { ...newDevice(), rev: 3, players: [{ pid: 'p2', order: 1 }, { pid: 'p1', order: 0 }, { pid: 'p3', order: 2 }] };

  it('К3.1: старое сохранение без lastPid валидно; lastPid — непустая строка, иначе запись негодна', () => {
    // Ловит: выпущенные записи устройства объявляются битыми; пустой или нестроковый lastPid проходит в диск.
    expect(deviceProblems({ ...base })).toBe(false);
    expect(deviceProblems({ ...base, lastPid: 'p1' })).toBe(false);
    for (const bad of ['', 7, null, {}]) expect(deviceProblems({ ...base, lastPid: bad })).toBe(true);
  });

  it('К3.1: withLastPlayer — пишет pid с rev + 1; тот же pid или чужой — тот же объект', () => {
    // Ловит: повтор входа раздувает rev; в lastPid попадает игрок вне списка.
    const set = withLastPlayer(base, 'p2');
    expect(set).toMatchObject({ rev: 4, lastPid: 'p2' });
    expect(base.lastPid).toBeUndefined();
    expect(withLastPlayer(set, 'p2')).toBe(set);
    expect(withLastPlayer(base, 'p9')).toBe(base);
    expect(withLastPlayer(set, 'p3')).toMatchObject({ rev: 5, lastPid: 'p3' });
  });

  it('К3.1: resolveLastPlayer — запомненный здоровый; иначе первый здоровый по order; иначе null', () => {
    // Ловит: вход ведёт к больному или удалённому игроку; «первый» берётся по месту в массиве, а не по order; пустой список роняет.
    const mem = withLastPlayer(base, 'p2');
    expect(resolveLastPlayer(mem, ['p1', 'p2', 'p3'])).toBe('p2');
    expect(resolveLastPlayer(mem, ['p3', 'p1'])).toBe('p1');
    expect(resolveLastPlayer(base, ['p3', 'p2'])).toBe('p2');
    expect(resolveLastPlayer(base, ['p2', 'p1'])).toBe('p1'); // p1 первый по order, хоть в массиве стоит позже p2
    expect(resolveLastPlayer({ ...base, lastPid: 'p9' }, ['p9', 'p3'])).toBe('p3');
    expect(resolveLastPlayer(mem, [])).toBeNull();
    expect(resolveLastPlayer({ ...base, players: [] }, ['p1'])).toBeNull();
  });

  it('К3.1: удаление «последнего» игрока сбрасывает lastPid; удаление другого его не трогает', () => {
    // Ловит: после удаления вход открывает игрока из корзины.
    const mem = withLastPlayer(base, 'p1');
    const gone = withoutPlayer(mem, 'p1', '2026-12-05');
    expect(gone.lastPid).toBeUndefined();
    expect('lastPid' in gone).toBe(false);
    expect(withoutPlayer(mem, 'p3', '2026-12-05').lastPid).toBe('p1');
  });
});

describe('К5 (075 Т5): поштучное удаление одной записи корзины dropOne / dropTrash', () => {
  it('К5 bin.dropOne и store.dropTrash: удаляет ровно одну запись по точному имени, оставляя остальных в корзине и никогда не трогая живого player.<pid> и его копии', async () => {
    // Ловит: поштучное удаление стирает всю корзину, принимает чужое имя, оставляет дату в device.bin или задевает живого игрока и его копии при дубле.
    const { store, mem } = setup();
    club(store, ['p1', 'p2', 'p3']);
    const bin = createBin({ store });
    expect(await bin.dropOne('p2', 'Миша')).toEqual({ ok: false, why: 'empty' });
    await bin.remove('p2', '2026-11-18');
    await bin.remove('p3', '2026-11-19');

    // Неверное имя, имя соседа по корзине и живой игрок p1 — отказ без потерь
    expect(await bin.dropOne('p2', '')).toEqual({ ok: false, why: 'phrase' });
    expect(await bin.dropOne('p2', 'Аня')).toEqual({ ok: false, why: 'phrase' });
    expect(await bin.dropOne('p2', 'Миша Аня')).toEqual({ ok: false, why: 'phrase' });
    expect(await bin.dropOne('p1', 'Саша')).toEqual({ ok: false, why: 'absent' });
    expect(store.loadPlayer('p1')).toMatchObject({ kind: 'ok', env: { name: 'Саша' } });

    // Поштучное удаление p2 (регистр и пробелы не важны по 063-Р66): p2 стёрт вместе со своими хвостами, p3 остался в корзине
    expect(store.putCopy('p2', createPlayer({ pid: 'p2', name: 'Миша' }, defs))).toEqual({ ok: true });
    expect(await bin.dropOne('p2', '  мИшА  ')).toEqual({ ok: true, count: 1 });
    expect(mem.map.has(`${P}trash.p2`)).toBe(false);
    expect(mem.map.has(`${P}player.p2.c1`)).toBe(false);
    expect(mem.map.has(`${P}trash.p3`)).toBe(true);
    const d1 = store.loadDevice();
    expect(d1.kind === 'ok' ? d1.device.bin : null).toEqual({ p3: '2026-11-19' });

    // Край безопасности: дубль (p3 снова создан как живой игрок с копией c1, а старый trash.p3 ещё лежит в корзине)
    expect(store.savePlayer('p3', createPlayer({ pid: 'p3', name: 'Аня живая' }, defs), null)).toEqual({ ok: true });
    expect(store.putCopy('p3', createPlayer({ pid: 'p3', name: 'Аня копия' }, defs))).toEqual({ ok: true });
    expect(await bin.dropOne('p3', 'Аня')).toEqual({ ok: true, count: 1 });
    expect(mem.map.has(`${P}trash.p3`)).toBe(false);
    expect(store.loadPlayer('p3')).toMatchObject({ kind: 'ok', env: { name: 'Аня живая' } });
    expect(mem.map.has(`${P}player.p3.c1`)).toBe(true);
    const d2 = store.loadDevice();
    expect(d2.kind === 'ok' ? d2.device.bin : 'ошибка').toBeUndefined();

    // Чистые функции withoutBinDay и trashMeta (подпись клуба и урока для строки корзины)
    expect(withoutBinDay(newDevice(), 'p1')).toEqual(newDevice());
    const rawWithClub = JSON.stringify({
      name: 'Миша',
      course: 'ru',
      sections: { club: { v: 1, data: { name: 'Двор-7' } }, 'course:ru': { v: 1, data: { current: 'ru.yard.yd' } } },
    });
    expect(trashMeta(rawWithClub)).toEqual({ name: 'Миша', club: 'Двор-7', lesson: 'ru.yard.yd' });
    expect(binEntries(['p2'], { p2: rawWithClub }, { bin: { p2: '2026-11-18' } }, '2026-11-20')[0]).toMatchObject({
      pid: 'p2',
      name: 'Миша',
      club: 'Двор-7',
      lesson: 'ru.yard.yd',
      days: 2,
    });
  });

  it('К7 К5 гонка 2 вкладок, readonly и отказ доступа в dropOne / dropTrash: busy, newer → readonly и честный denied без подмены на absent', async () => {
    // Ловит: удаление из корзины без замка hold(pid), стирание корзины при устройстве newer (M05), игнорирование busy в dropTrash и подмену denied на absent.
    const locks = fakeLocks();
    const first = setup({ locks });
    club(first.store, ['p1', 'p2', 'p3']);
    const bin = createBin({ store: first.store });
    await bin.remove('p2', '2026-11-18');
    await bin.remove('p3', '2026-11-18');
    const other = first.open(defs, locks);
    const held = await other.hold('p2');
    expect(held.kind).toBe('held');
    expect(await bin.dropOne('p2', 'Миша')).toEqual({ ok: false, why: 'busy', name: 'Миша' });
    expect(first.store.dropTrash('p2')).toEqual({ ok: false, err: 'busy' });
    expect(first.mem.map.has(`${P}trash.p2`)).toBe(true);
    if (held.kind === 'held') held.release();
    await new Promise((r) => setTimeout(r, 0));

    // Отказ доступа (SecurityError) при чтении ключа корзины: dropTrash и dropOne возвращают denied, а не absent
    const get = first.mem.getItem.bind(first.mem);
    let denyTrash = true;
    first.mem.getItem = (k) => {
      if (denyTrash && k === `${P}trash.p2`) throw Object.assign(new Error('blocked'), { name: 'SecurityError' });
      return get(k);
    };
    expect(await bin.dropOne('p2', 'p2')).toEqual({ ok: false, why: 'denied' });
    expect(first.store.dropTrash('p2')).toEqual({ ok: false, err: 'denied' });
    expect(first.mem.map.has(`${P}trash.p2`)).toBe(true);
    denyTrash = false;
    const newer: Store = { ...first.store, loadDevice: () => ({ kind: 'newer', raw: 'x' }) };
    expect(await createBin({ store: newer }).dropOne('p2', 'Миша')).toEqual({ ok: false, why: 'readonly' });
    expect(first.mem.map.has(`${P}trash.p2`)).toBe(true);
    // Перечитывание после замка: в момент запроса замка другая вкладка вернула p2 из корзины — dropOne видит absent и не трогает живого p2
    let restoredOnLock = false;
    const racing = first.open(defs, {
      request(name, options, cb) {
        if (!restoredOnLock) { restoredOnLock = true; expect(createBin({ store: other }).restore('p2')).toEqual({ ok: true }); }
        return locks.request(name, options, cb);
      },
    });
    expect(await createBin({ store: racing }).dropOne('p2', 'Миша')).toEqual({ ok: false, why: 'absent' });
    expect(first.store.loadPlayer('p2')).toMatchObject({ kind: 'ok', env: { name: 'Миша' } });
    await bin.remove('p2', '2026-11-19');
    expect(await createBin({ store: first.store, own: (id) => id === 'p2' }).dropOne('p2', 'Миша')).toEqual({ ok: true, count: 1 });
    expect(first.mem.map.has(`${P}trash.p2`)).toBe(false);
  });
});