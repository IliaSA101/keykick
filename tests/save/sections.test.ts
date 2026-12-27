/**
 * Мост сохранения: перенос и постановка разделов (063-Р5 Т11, 069 Т2 К5). Вынесено из `session.test.ts` (файл разросся): та же подготовка —
 * сеанс поверх хранилища в памяти (`sessionKit`), общие помощники — в `tests/fixtures`. У каждого теста строка «Ловит:».
 */
import { describe, expect, it } from 'vitest';
import fixtureJson from '../fixtures/accepted/cup-awards.r-replay-end.json';
import { P } from '../fixtures/storageKit';
import { asFrame } from '../../src/screens/probe/asFrame';
import { loadFixture } from '../../src/screens/frame/frameFixture';
import { PRIZES_TITLE } from '../../src/engine/album/prizes';
import { guardRoute } from '../../src/app/router/guard';
import { BACK_NAME_MAX } from '../../src/engine/club/section';
import { createPlayer, serializePlayer } from '../../src/engine/save/envelope';
import { SECTIONS } from '../../src/app/save/sections';
import type { FrameFixture } from '../../src/screens/frame/frameSession';
import { browser, disk, rev, withClub } from '../fixtures/sessionKit';

const MADE = '2026-11-18T10:00:00.000Z';
const FROM = 'https://example.org/keykick/next/';

describe('session.transfer: один мост к хранилищу (063-Р5, Т11)', () => {

  it('К11 сеанс не отдаёт Store наружу; запись файла на чистом устройстве перечитывает сеанс сама', async () => {
    // Ловит: экран получает `store` в обход моста, или после «Вернуть клуб» сеанс остаётся пустым (Дом без игрока до перезагрузки).
    const { session: source } = await withClub();
    const out = source.transfer.exportText(MADE, 'https://example.org/keykick/next/');
    if (!out.ok) throw new Error('export');
    const { tab } = browser();
    const { session } = tab();
    await session.init();
    expect('store' in session).toBe(false);
    expect(session.device.value.kind).toBe('absent');
    expect((await session.transfer.apply(session.transfer.plan(out.text), {})).ok).toBe(true);
    expect(session.entryState()).toMatchObject({ device: 'ok', players: ['p1'], player: 'ok' });
    expect(session.status.value).toBe('ok');
  });

  it('К11 отметка выгрузки обновляет устройство в сеансе: следующий create пишет по свежему rev, а не conflict', async () => {
    // Ловит: markExported двигает rev устройства на диске, а сеанс держит старый — «новый игрок» после выгрузки падает в conflict.
    const { session } = await withClub();
    expect(session.transfer.markExported('2026-11-18')).toBe(true);
    expect(await session.create({ name: 'Маша' })).toEqual({ ok: true, pid: 'p2' });
  });

  it('К11 отказ записи после первой записи своего игрока: сеанс всё равно перечитывается и видит диск', async () => {
    // Ловит: apply записал игрока вкладки, упал на списке устройства, а сеанс показывает прежнего игрока (следующий save затрёт записанное).
    const source = await withClub('Источник');
    await source.session.create({ name: 'Маша' });
    const out = source.session.transfer.exportText(MADE, 'https://example.org/keykick/next/');
    if (!out.ok) throw new Error('export');
    const local = await withClub('Местный');
    const set = local.mem.setItem.bind(local.mem);
    local.mem.setItem = (k, v) => {
      if (k === `${P}device`) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
      set(k, v);
    };
    const res = await local.session.transfer.apply(local.session.transfer.plan(out.text), { p1: 'file' });
    expect(res).toMatchObject({ ok: false, why: 'quota', written: ['p1', 'p2'] });
    const cur = local.session.player.value;
    expect(cur.kind === 'ok' && (cur.env.sections.club!.data as { name: string }).name).toBe('Источник');
  });

  it('К11 чужие записи не стирают память своего игрока: квота у своего, apply дописал другого — сыгранное цело', async () => {
    // Ловит: после apply сеанс перечитывает своего игрока с диска, хотя apply его не писал, — результат, что был только в памяти (квота), пропадает.
    const source = await withClub('Другой');
    const out = source.session.transfer.exportText(MADE, 'https://example.org/keykick/next/');
    if (!out.ok) throw new Error('export');
    const local = await withClub('Местный');
    const set = local.mem.setItem.bind(local.mem);
    let full = true;
    local.mem.setItem = (k, v) => {
      if (full && k.startsWith(`${P}player.`)) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
      set(k, v);
    };
    const club = (local.session.player.value as { env: { sections: Record<string, { data: object }> } }).env.sections.club!.data;
    expect(local.session.save({ club: { ...club, city: 'Тверь' } })).toMatchObject({ ok: false });
    expect(local.session.status.value).toBe('quota');
    // Файл другого игрока (p1 источника) получает свой pid: переименуем так, чтобы он не совпал со своим.
    const text = out.text.replaceAll('"p1"', '"p9"');
    full = false;
    const res = await local.session.transfer.apply(local.session.transfer.plan(text), {});
    expect(res).toMatchObject({ ok: true, added: 1, written: ['p9'] });
    expect(local.session.device.value.kind === 'ok' && local.session.device.value.value.players.map((p) => p.pid)).toEqual(['p1', 'p9']);
    const cur = local.session.player.value;
    expect(cur.kind === 'ok' && (cur.env.sections.club!.data as { city: string }).city).toBe('Тверь');
    expect(local.session.status.value).toBe('quota');
  });
});

describe('session.transfer.setSections/updateSections: постановка и точечное обновление разделов (069 Т2 К5, 071 Т65)', () => {
  const wallet = (coins: number) => ({ coins, rest: 0, paid: [] as string[] });
  const player = async () => {
    const kid = await withClub('Метеор');
    expect(kid.session.save({ wallet: wallet(5), shop: { bought: ['drum'] } })).toEqual({ ok: true });
    return kid;
  };
  const sectionsOnDisk = (mem: Parameters<typeof disk>[0]) => disk(mem, 'player.p1').sections;

  it('К5 разделы поставлены, клуб прежний, остальное пустое, rev + 1, копия прежнего легла, сеанс игрока перечитан', async () => {
    // Ловит: постановка пишет мимо замка и копии, стирает клуб, оставляет прежние покупки или не обновляет сеанс (Дом показал бы старое до F5).
    const kid = await player();
    const before = rev(kid.mem, 'p1');
    const res = await kid.session.transfer.setSections('p1', { wallet: wallet(77) }, ['club']);
    expect(res).toEqual({ ok: true });
    expect(rev(kid.mem, 'p1')).toBe(before + 1);
    const now = sectionsOnDisk(kid.mem);
    expect(now.wallet!.data).toEqual(wallet(77));
    expect((now.club!.data as { name: string }).name).toBe('Метеор');
    expect(now.shop!.data).toEqual({ bought: [] });
    const copy = JSON.parse(kid.mem.map.get(`${P}player.p1.c1`) ?? '{}') as { rev: number; sections: Record<string, { data: unknown }> };
    expect(copy.rev).toBe(before);
    expect(copy.sections.wallet!.data).toEqual(wallet(5));
    expect(copy.sections.shop!.data).toEqual({ bought: ['drum'] });
    const cur = kid.session.player.value;
    expect(cur.kind === 'ok' && cur.env.sections.wallet!.data).toEqual(wallet(77));
    // игрок вкладки остался под замком: следующая запись игры идёт без отказа
    expect(kid.session.save({ wallet: wallet(78) })).toEqual({ ok: true });
  });

  it('К5 игрока держит другая вкладка: отказ busy с именем, на диске ни байта и копии нет', async () => {
    // Ловит: постановка из вкладки родителя пишет поверх игрока, который в эту минуту играет, — потеря сыгранного.
    const kid = await player();
    const parent = kid.tab();
    await parent.session.init({ look: true });
    const before = JSON.stringify(sectionsOnDisk(kid.mem));
    const res = await parent.session.transfer.setSections('p1', { wallet: wallet(77) }, ['club']);
    expect(res).toEqual({ ok: false, why: 'busy', name: 'Саша' });
    expect(JSON.stringify(sectionsOnDisk(kid.mem))).toBe(before);
    expect(kid.mem.map.has(`${P}player.p1.c1`)).toBe(false);
    expect(kid.session.status.value).toBe('ok');
  });

  it('К5 негодные данные раздела: отказ invalid, на диске прежнее', async () => {
    // Ловит: постановка пишет конверт в обход `envelopeProblems` — сохранение игрока портится, при загрузке — «не открывается».
    const kid = await player();
    const before = JSON.stringify(sectionsOnDisk(kid.mem));
    const revBefore = rev(kid.mem, 'p1');
    const res = await kid.session.transfer.setSections('p1', { wallet: wallet(-1) }, ['club']);
    expect(res).toEqual({ ok: false, why: 'invalid' });
    expect(JSON.stringify(sectionsOnDisk(kid.mem))).toBe(before);
    expect(rev(kid.mem, 'p1')).toBe(revBefore);
  });

  it('К5 игрока записали, пока писали копию: конфликт, чужая запись цела (ждём прежний rev)', async () => {
    // Ловит: постановка пишет по устаревшему конверту и затирает то, что другая запись положила между чтением и записью.
    const kid = await player();
    const key = `${P}player.p1`;
    const set = kid.mem.setItem.bind(kid.mem);
    kid.mem.setItem = (k, v) => {
      set(k, v);
      if (k === `${key}.c1`) {
        const env = JSON.parse(kid.mem.map.get(key)!) as { rev: number };
        kid.mem.map.set(key, JSON.stringify({ ...env, rev: env.rev + 1 }));
      }
    };
    const before = rev(kid.mem, 'p1');
    const res = await kid.session.transfer.setSections('p1', { wallet: wallet(77) }, ['club']);
    expect(res).toEqual({ ok: false, why: 'conflict' });
    expect(rev(kid.mem, 'p1')).toBe(before + 1);
    expect(sectionsOnDisk(kid.mem).wallet!.data).toEqual(wallet(5));
  });

  it('К5 копия не легла (нет места) — отказ quota, на диске прежнее; игрока нет — absent', async () => {
    // Ловит: запись без копии прежнего, когда копию положить нельзя (прежний игрок пропал бы без возврата).
    const kid = await player();
    const set = kid.mem.setItem.bind(kid.mem);
    kid.mem.setItem = (k, v) => {
      if (k.endsWith('.c1')) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
      set(k, v);
    };
    const before = JSON.stringify(sectionsOnDisk(kid.mem));
    expect(await kid.session.transfer.setSections('p1', { wallet: wallet(77) }, ['club'])).toEqual({ ok: false, why: 'quota' });
    expect(JSON.stringify(sectionsOnDisk(kid.mem))).toBe(before);
    expect(await kid.session.transfer.setSections('p9', { wallet: wallet(77) }, ['club'])).toEqual({ ok: false, why: 'absent' });
  });

  it('К13 (071-Т65-Р1) updateSections меняет только названные разделы: club, монеты и даже незнакомый раздел целы; вход не мутирован', async () => {
    // Ловит: родительская постановка урока затирает клуб, кошелёк, покупки или раздел более новой версии; либо правит объект вызывающего.
    const kid = await player();
    const key = `${P}player.p1`;
    const raw = JSON.parse(kid.mem.map.get(key)!) as { sections: Record<string, unknown> };
    raw.sections.future = { v: 99, data: { keep: 'да' } };
    kid.mem.map.set(key, JSON.stringify(raw));
    const before = sectionsOnDisk(kid.mem);
    const beforeRev = rev(kid.mem, 'p1');
    const input = { wallet: wallet(77) };
    const inputBefore = JSON.stringify(input);
    expect(await kid.session.transfer.updateSections('p1', input)).toEqual({ ok: true });
    const now = sectionsOnDisk(kid.mem);
    expect(now.wallet!.data).toEqual(wallet(77));
    for (const name of ['club', 'shop', 'course:ru', 'future']) expect(now[name]).toEqual(before[name]);
    expect(rev(kid.mem, 'p1')).toBe(beforeRev + 1);
    expect(JSON.stringify(input)).toBe(inputBefore);
    const copy = JSON.parse(kid.mem.map.get(`${key}.c1`) ?? '{}') as { rev: number };
    expect(copy.rev).toBe(beforeRev);
  });

  it('К13 (071-Т65-Р1) updateSections при busy не пишет ни игрока, ни копию', async () => {
    // Ловит: страница родителя без своего сеансного замка пишет поверх играющего ребёнка или оставляет копию при отказе.
    const kid = await player();
    const parent = kid.tab();
    await parent.session.init({ look: true });
    const before = kid.mem.map.get(`${P}player.p1`);
    expect(await parent.session.transfer.updateSections('p1', { wallet: wallet(77) })).toEqual({ ok: false, why: 'busy', name: 'Саша' });
    expect(kid.mem.map.get(`${P}player.p1`)).toBe(before);
    expect(kid.mem.map.has(`${P}player.p1.c1`)).toBe(false);
  });

  it('К13 (071-Т65-Р1) updateSections проверяет целый конверт обычным savePlayer: invalid оставляет игрока прежним', async () => {
    // Ловит: новая операция обходит проверку разделов и молча портит сохранение.
    const kid = await player();
    const before = kid.mem.map.get(`${P}player.p1`);
    expect(await kid.session.transfer.updateSections('p1', { wallet: wallet(-1) })).toEqual({ ok: false, why: 'invalid' });
    expect(kid.mem.map.get(`${P}player.p1`)).toBe(before);
  });

  it('К13 (071-Т65-Р1) updateSections ждёт rev, прочитанный повторно под замком: conflict не затирает чужую запись', async () => {
    // Ловит: между копией и записью конкурент поднял rev, а операция всё равно перезаписала его конверт.
    const kid = await player();
    const key = `${P}player.p1`;
    const set = kid.mem.setItem.bind(kid.mem);
    kid.mem.setItem = (k, v) => {
      set(k, v);
      if (k === `${key}.c1`) {
        const env = JSON.parse(kid.mem.map.get(key)!) as { rev: number };
        kid.mem.map.set(key, JSON.stringify({ ...env, rev: env.rev + 1 }));
      }
    };
    const beforeRev = rev(kid.mem, 'p1');
    expect(await kid.session.transfer.updateSections('p1', { wallet: wallet(77) })).toEqual({ ok: false, why: 'conflict' });
    expect(rev(kid.mem, 'p1')).toBe(beforeRev + 1);
    expect(sectionsOnDisk(kid.mem).wallet!.data).toEqual(wallet(5));
  });
  it('К13 (071-Т65-Р7) copySnapshot сохраняет uiLang/sound/parent, но ограничивает снимок одним игроком', async () => {
    // Ловит: файл копии пересобирает устройство по умолчанию и теряет общие настройки и отметку родителя.
    const kid = await player();
    const d = kid.store.loadDevice();
    if (d.kind !== 'ok') throw new Error('device');
    const settings = { uiLang: 'en', sound: { on: false, volume: 0.4 }, parent: { gate: 'set', exported: '2026-11-18' } };
    expect(kid.store.saveDevice({ ...d.device, ...settings, rev: d.device.rev + 1 }, d.device.rev)).toEqual({ ok: true });
    const current = kid.store.loadPlayer('p1');
    if (current.kind !== 'ok') throw new Error('player');
    expect(kid.store.putCopy('p1', current.env)).toEqual({ ok: true });
    const out = kid.session.transfer.copySnapshot('p1', 1, MADE, FROM);
    if (!out.ok) throw new Error('copySnapshot');
    const snap = JSON.parse(out.text) as { device: typeof settings & { players: unknown[]; bin?: unknown } };
    expect(snap.device).toMatchObject(settings);
    expect(snap.device.players).toEqual([{ pid: 'p1', order: 0 }]);
    expect(snap.device.bin).toBeUndefined();
  });

  it('К13 (071-Т65-Р7) copySnapshot: no-copy/denied/broken/newer/wrong-pid — отказ без записи и карантина', async () => {
    // Ловит: отсутствующая или нечитаемая копия выдаётся за здоровый снимок, а отказ меняет хранилище.
    const kid = await player();
    const key = `${P}player.p1.c1`;
    const before = kid.mem.snapshot();
    expect(kid.session.transfer.copySnapshot('p1', 1, MADE, FROM)).toEqual({ ok: false, why: 'no-copy' });
    expect(kid.mem.snapshot()).toEqual(before);

    const get = kid.mem.getItem.bind(kid.mem);
    kid.mem.getItem = (k) => {
      if (k === key) throw new Error('SecurityError');
      return get(k);
    };
    expect(kid.session.transfer.copySnapshot('p1', 1, MADE, FROM)).toEqual({ ok: false, why: 'denied' });
    expect(kid.mem.snapshot()).toEqual(before);
    kid.mem.getItem = get;

    const broken = ['{', JSON.stringify({ ...createPlayer({ pid: 'p1', name: 'Саша' }, SECTIONS), fmt: 99 }), serializePlayer(createPlayer({ pid: 'p2', name: 'Миша' }, SECTIONS))];
    for (const raw of broken) {
      kid.mem.map.set(key, raw);
      const snap = kid.mem.snapshot();
      expect(kid.session.transfer.copySnapshot('p1', 1, MADE, FROM)).toEqual({ ok: false, why: 'unreadable' });
      expect(kid.mem.snapshot()).toEqual(snap);
    }
  });

  it('К13 (071-Т65-Р7) create/add: пробельное имя — invalid до чтения rev, замка и записи; ввод нормализуется до 12 знаков', async () => {
    // Ловит: create/add принимает пустое имя, не схлопывает пробелы или до отказа успевает создать pid и поднять rev.
    const { mem, tab } = browser();
    const { session } = tab();
    await session.init();
    for (const method of ['create', 'add'] as const) {
      for (const name of ['', '  \t\n  ']) {
        const before = mem.snapshot();
        expect(await session[method]({ name })).toEqual({ ok: false, why: 'invalid' });
        expect(mem.snapshot()).toEqual(before);
      }
    }
    expect(await session.create({ name: `  ${'С'.repeat(BACK_NAME_MAX + 3)}  ` })).toEqual({ ok: true, pid: 'p1' });
    expect(disk(mem, 'player.p1')).toMatchObject({ name: 'С'.repeat(BACK_NAME_MAX) });
    expect(await session.add({ name: '  Маша  \t  Пётр  ' })).toEqual({ ok: true, pid: 'p2' });
    expect(disk(mem, 'player.p2')).toMatchObject({ name: 'Маша Пётр' });
    expect(session.tabPid.value).toBe('p1');
    expect(disk(mem, 'device').players).toHaveLength(2);
  });

  it('К13 (071-Т65-Р7) add → create в одном полёте: один игрок, create выбирает его и держит замок', async () => {
    // Ловит: create делит промис с ранним add, но теряет свой выбор — tabPid и игровой замок не появляются.
    const { mem, tab } = browser();
    const { session } = tab();
    await session.init({ look: true });
    const [added, created] = await Promise.all([session.add({ name: 'Саша' }), session.create({ name: 'Саша' })]);
    expect(added).toEqual({ ok: true, pid: 'p1' });
    expect(created).toEqual(added);
    expect(disk(mem, 'device').players).toEqual([{ pid: 'p1', order: 0 }]);
    expect([...mem.map.keys()].filter((k) => k.startsWith(`${P}player.`))).toEqual([`${P}player.p1`]);
    expect(session.tabPid.value).toBe('p1');
    expect(session.player.value).toMatchObject({ kind: 'ok', pid: 'p1' });
    const other = tab();
    await other.session.init();
    await other.session.choose('p1');
    expect(other.session.status.value).toBe('busy');
  });

  it('К13 (071-Т65-Р7) create → add: create выбирает; add → add: без выбора; повторы не создают второго', async () => {
    // Ловит: выбор зависит от порядка вызовов, а не от намерения create; либо повторный add плодит второго игрока.
    const first = browser();
    const one = first.tab();
    await one.session.init({ look: true });
    const [created, added] = await Promise.all([one.session.create({ name: 'Саша' }), one.session.add({ name: 'Саша' })]);
    expect(created).toEqual({ ok: true, pid: 'p1' });
    expect(added).toEqual(created);
    expect(one.session.tabPid.value).toBe('p1');
    expect(disk(first.mem, 'device').players).toHaveLength(1);

    const second = browser();
    const two = second.tab();
    await two.session.init({ look: true });
    const [a, b] = await Promise.all([two.session.add({ name: 'Саша' }), two.session.add({ name: 'Саша' })]);
    expect(a).toEqual({ ok: true, pid: 'p1' });
    expect(b).toEqual(a);
    expect(two.session.tabPid.value).toBeUndefined();
    expect(two.session.player.value.kind).toBe('none');
    expect(disk(second.mem, 'device').players).toHaveLength(1);
    expect([...second.mem.map.keys()].filter((k) => k.startsWith(`${P}player.`))).toHaveLength(1);
  });

  it('К13 (071-Т65-Р7) rename: имя меняется, pid и все разделы целы, прежний конверт в c1; повтор имени холостой', async () => {
    // Ловит: переименование пересоздаёт игрока, теряет разделы или прежний конверт, либо сдвигает копию при повторном имени.
    const kid = await player();
    const key = `${P}player.p1`;
    const raw = kid.mem.map.get(key)!;
    const before = disk(kid.mem, 'player.p1');
    expect(await kid.session.transfer.rename('p1', 'Миша')).toEqual({ ok: true });
    const now = disk(kid.mem, 'player.p1');
    expect(now).toMatchObject({ rev: before.rev + 1 });
    expect(now.sections).toEqual(before.sections);
    expect(JSON.parse(kid.mem.map.get(key)!) as { pid: string; name: string }).toMatchObject({ pid: 'p1', name: 'Миша' });
    expect(kid.mem.map.get(`${key}.c1`)).toBe(raw);
    expect(kid.session.player.value).toMatchObject({ kind: 'ok', pid: 'p1', env: { name: 'Миша' } });
    expect(await kid.session.transfer.rename('p1', 'Миша')).toEqual({ ok: true });
    expect(rev(kid.mem, 'p1')).toBe(before.rev + 1);
    expect(kid.mem.map.get(`${key}.c1`)).toBe(raw);
  });

  it('К13 (071-Т65-Р7) rename: пустое имя — invalid до замка/копии/rev; пробелы и граница 12 — как у create', async () => {
    // Ловит: rename записывает пустое имя, не нормализует ввод или до отказа сдвигает копии и ревизию.
    const kid = await player();
    for (const name of ['', ' \t\n ']) {
      const before = kid.mem.snapshot();
      expect(await kid.session.transfer.rename('p1', name)).toEqual({ ok: false, why: 'invalid' });
      expect(kid.mem.snapshot()).toEqual(before);
    }
    expect(await kid.session.transfer.rename('p1', `  ${'М'.repeat(BACK_NAME_MAX + 2)}  `)).toEqual({ ok: true });
    expect(disk(kid.mem, 'player.p1')).toMatchObject({ name: 'М'.repeat(BACK_NAME_MAX) });
    const before = rev(kid.mem, 'p1');
    expect(await kid.session.transfer.rename('p1', ` ${'М'.repeat(BACK_NAME_MAX)} `)).toEqual({ ok: true });
    expect(rev(kid.mem, 'p1')).toBe(before);
  });

  it('К13 (071-Т65-Р7) rename сохраняет незнакомые разделы и поля конверта дословно', async () => {
    // Ловит: переименование пересобирает конверт и теряет данные более новой подсистемы, которых эта сборка не знает.
    const kid = await player();
    const key = `${P}player.p1`;
    const raw = JSON.parse(kid.mem.map.get(key)!) as ReturnType<typeof createPlayer> & { futureTop: { kept: boolean } };
    raw.futureTop = { kept: true };
    raw.sections.future = { v: 99, data: { kept: ['да', 7] } };
    const before = serializePlayer(raw);
    kid.mem.map.set(key, before);
    expect(await kid.session.transfer.rename('p1', 'Миша')).toEqual({ ok: true });
    const now = JSON.parse(kid.mem.map.get(key)!) as typeof raw;
    expect(now.futureTop).toEqual({ kept: true });
    expect(now.sections.future).toEqual({ v: 99, data: { kept: ['да', 7] } });
    expect(kid.mem.map.get(`${key}.c1`)).toBe(before);
  });

  it('К13 (071-Т65-Р7) rename при busy: отказ с именем, игрок и копии не тронуты', async () => {
    // Ловит: родитель переименовывает играющего в другой вкладке или оставляет копию при отказе.
    const kid = await player();
    const parent = kid.tab();
    await parent.session.init({ look: true });
    const before = kid.mem.map.get(`${P}player.p1`);
    expect(await parent.session.transfer.rename('p1', 'Миша')).toEqual({ ok: false, why: 'busy', name: 'Саша' });
    expect(kid.mem.map.get(`${P}player.p1`)).toBe(before);
    expect(kid.mem.map.has(`${P}player.p1.c1`)).toBe(false);
  });

  it('К13 (071-Т65-Р7) старый раздел + busy: первичный peek без c1/карантина; после свободного замка миграция и rename работают', async () => {
    // Ловит: loadPlayer до takeHolds пишет миграционную копию при busy; либо peek подменяет полноценную миграцию после замка.
    const kid = await player();
    const parent = kid.tab();
    await parent.session.init({ look: true });
    const key = `${P}player.p1`;
    const old = JSON.parse(kid.mem.map.get(key)!) as ReturnType<typeof createPlayer>;
    delete old.sections.story;
    const oldRaw = serializePlayer(old);
    kid.mem.map.set(key, oldRaw);
    const before = kid.mem.snapshot();
    expect(await parent.session.transfer.rename('p1', 'Миша')).toEqual({ ok: false, why: 'busy', name: 'Саша' });
    expect(kid.mem.snapshot()).toEqual(before);

    expect(await kid.session.create({ name: 'Вторая' })).toEqual({ ok: true, pid: 'p2' }); // освободили замок p1
    expect(await parent.session.transfer.rename('p1', 'Миша')).toEqual({ ok: true });
    const now = JSON.parse(kid.mem.map.get(key)!) as ReturnType<typeof createPlayer>;
    expect(now).toMatchObject({ name: 'Миша', rev: old.rev + 1 });
    expect(now.sections.story).toEqual(createPlayer({ pid: 'p1', name: 'Саша' }, SECTIONS).sections.story);
    expect([1, 2, 3].map((slot) => kid.mem.map.get(`${key}.c${slot}`))).toContain(oldRaw);
  });

  it('К13 (071-Т65-Р7) rename по устаревшему rev: conflict, чужая запись цела', async () => {
    // Ловит: между копией и записью конкурент поднял rev, а rename затёр его конверт.
    const kid = await player();
    const key = `${P}player.p1`;
    const set = kid.mem.setItem.bind(kid.mem);
    kid.mem.setItem = (k, v) => {
      set(k, v);
      if (k === `${key}.c1`) {
        const env = JSON.parse(kid.mem.map.get(key)!) as { rev: number };
        kid.mem.map.set(key, JSON.stringify({ ...env, rev: env.rev + 1 }));
      }
    };
    const before = rev(kid.mem, 'p1');
    expect(await kid.session.transfer.rename('p1', 'Миша')).toEqual({ ok: false, why: 'conflict' });
    expect(rev(kid.mem, 'p1')).toBe(before + 1);
    expect((JSON.parse(kid.mem.map.get(key)!) as { name: string }).name).toBe('Саша');
  });

  it('К13 (071-Т65-Р7) rename игрока новее программы: readonly без копии и записи', async () => {
    // Ловит: старая программа затирает конверт новой ради смены имени.
    const kid = await player();
    const key = `${P}player.p1`;
    const raw = JSON.parse(kid.mem.map.get(key)!) as Record<string, unknown>;
    const newer = JSON.stringify({ ...raw, fmt: 99 });
    kid.mem.map.set(key, newer);
    expect(await kid.session.transfer.rename('p1', 'Миша')).toEqual({ ok: false, why: 'readonly' });
    expect(kid.mem.map.get(key)).toBe(newer);
    expect(kid.mem.map.has(`${key}.c1`)).toBe(false);
  });

  it('К13 (071-Т65-Р7) здоровый restart — setSections(pid,{}): пустые разделы первого запуска, прежние pid/name и копия', async () => {
    // Ловит: отдельный reset затирает имя/pid, не оставляет прежний конверт или сохраняет старый прогресс.
    const kid = await player();
    const key = `${P}player.p1`;
    const raw = kid.mem.map.get(key)!;
    const beforeRev = rev(kid.mem, 'p1');
    expect(await kid.session.transfer.setSections('p1', {})).toEqual({ ok: true });
    const now = JSON.parse(kid.mem.map.get(key)!) as ReturnType<typeof createPlayer>;
    expect(now).toMatchObject({ pid: 'p1', name: 'Саша', rev: beforeRev + 1 });
    expect(now.sections).toEqual(createPlayer({ pid: 'p1', name: 'Саша' }, SECTIONS).sections);
    expect(kid.mem.map.get(`${key}.c1`)).toBe(raw);
  });

  it('К13 (071-Т65-Р7) после здорового reset охрана ведёт на первый запуск, а не в пустой Дом', async () => {
    // Ловит: setSections(pid,{}) оставляет выбранного игрока с пустым клубом, и guardRoute пускает его прямо в Дом.
    const kid = await player();
    expect(await kid.session.transfer.setSections('p1', {})).toEqual({ ok: true });
    expect(await guardRoute({ path: '/home', fullPath: '/home' }, kid.session, () => false)).toBe('/start');
    expect(await guardRoute({ path: '/start', fullPath: '/start' }, kid.session, () => false)).toBe(true);
  });
});

describe('«Как на кадре»: код доски → разделы фикстуры своему игроку (069 Т2б, К7)', () => {
  const fixture = fixtureJson as unknown as FrameFixture;
  const load = (id: string): Promise<FrameFixture | null> => Promise.resolve(id === fixture.id ? fixture : null);
  const club = (mem: Parameters<typeof disk>[0]) => disk(mem, 'player.p1').sections.club!.data as { name: string; city: string };

  it('К7 код Э5.43 → разделы кадра поставлены, клуб и имя игрока свои, копия прежнего легла', async () => {
    // Ловит: «Как на кадре» затирает клуб игрока клубом фикстуры («Прогресс», Тверь), берёт не тот кадр по коду или пишет мимо копии.
    const kid = await withClub('Метеор');
    const before = rev(kid.mem, 'p1');
    const res = await asFrame('Э5.43', 'p1', { load, transfer: kid.session.transfer });
    expect(res).toEqual({ ok: true });
    const now = disk(kid.mem, 'player.p1').sections;
    expect(now.cup!.data).toEqual(fixture.sections.cup);
    expect(now.wallet!.data).toEqual(fixture.sections.wallet);
    expect(club(kid.mem).name).toBe('Метеор');
    expect(club(kid.mem).city).not.toBe((fixture.sections.club as { city: string }).city);
    // Две записи: постановка кадра и выдача задним числом при перезагрузке сеанса (071 Т14) — у фикстуры золотой титул
    // без титульных форм; третьей записи (повтора выдачи) нет.
    expect(rev(kid.mem, 'p1')).toBe(before + 2);
    expect((now.album?.data as { prize: string[] } | undefined)?.prize ?? []).toEqual(expect.arrayContaining([...PRIZES_TITLE]));
    expect(kid.mem.map.has(`${P}player.p1.c1`)).toBe(true);
  });

  it('К13 Э8.27: «Как на кадре» получает accepted без DEV-состояния стенда', async () => {
    // Ловит: общий loadFixture накладывает DEV-патч стенда, и ProbeBlock записывает игроку золото вместо accepted-серебра.
    const fx = (await loadFixture('learn-pairs.end'))!;
    expect(fx.route).toBe('/match');
    expect(fx.learn?.place).toBe('break');
    const kid = await withClub('Метеор');
    expect(await asFrame('Э8.27', 'p1', { load: loadFixture, transfer: kid.session.transfer })).toEqual({ ok: true });
    const learn = disk(kid.mem, 'player.p1').sections.learn!.data as { games: { pairs: { step: number; best: number } } };
    expect(learn.games.pairs).toMatchObject({ step: 2, best: 48000 });
  });

  it('К7 неизвестный код и пустое поле — отказ unknown, на диске ни байта', async () => {
    // Ловит: неизвестный код ставит пустые разделы (игрок обнулён) или падает исключением вместо строки отказа.
    const kid = await withClub('Метеор');
    const before = JSON.stringify(disk(kid.mem, 'player.p1'));
    for (const code of ['Э9.99', '', '   ']) {
      expect(await asFrame(code, 'p1', { load, transfer: kid.session.transfer })).toEqual({ ok: false, why: 'unknown' });
    }
    expect(JSON.stringify(disk(kid.mem, 'player.p1'))).toBe(before);
    expect(kid.mem.map.has(`${P}player.p1.c1`)).toBe(false);
  });

  it('К7 игрока держит другая вкладка — отказ busy из постановки доходит как есть', async () => {
    // Ловит: asFrame глотает отказ записи и рапортует «готово».
    const kid = await withClub('Метеор');
    const parent = kid.tab();
    await parent.session.init({ look: true });
    expect(await asFrame('Э5.43', 'p1', { load, transfer: parent.session.transfer })).toEqual({ ok: false, why: 'busy', name: 'Саша' });
  });
});
