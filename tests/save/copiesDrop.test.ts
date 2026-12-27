/**
 * Точечное удаление слота резервной копии `dropSlot(pid, slot)` со сдвигом оставшихся вверх (073 Т7, Момент 10).
 * У каждого теста строка «Ловит:».
 */
import { describe, expect, it } from 'vitest';
import { serializePlayer } from '../../src/engine/save/envelope';
import { foreignIntact, key, player, seed, setup, stored } from '../fixtures/storageKit';

describe('dropSlot(pid, slot) — удаление отдельной копии со сдвигом (073 Т7)', () => {
  it('К13 (073 Т7) dropSlot: удаление c1/c2/c3 сдвигает оставшиеся вверх без дыр и не трогает чужого игрока', () => {
    // Ловит: удаление слота оставляет дыру в c1…c3, стирает основной ключ или копии другого игрока.
    const { store, mem } = setup();
    seed(store, 'p1');
    seed(store, 'p2');
    const c1 = serializePlayer({ ...player('p1', 1), rev: 1 });
    const c2 = serializePlayer({ ...player('p1', 2), rev: 2 });
    const c3 = serializePlayer({ ...player('p1', 3), rev: 3 });
    const other = serializePlayer({ ...player('p2', 9), rev: 4 });
    mem.map.set(`${key('p1')}.c1`, c1);
    mem.map.set(`${key('p1')}.c2`, c2);
    mem.map.set(`${key('p1')}.c3`, c3);
    mem.map.set(`${key('p2')}.c1`, other);

    // Удаление c1 → c2→c1, c3→c2, c3 отсутствует
    expect(store.dropSlot('p1', 1)).toEqual({ ok: true });
    expect([1, 2, 3].map((n) => mem.map.get(`${key('p1')}.c${n}`))).toEqual([c2, c3, undefined]);
    expect(mem.map.get(`${key('p2')}.c1`)).toBe(other);
    expect(stored(mem, 'p1')).toBeDefined();

    // Восстановим три слота и удалим c2 → c1 остаётся, c3→c2
    mem.map.set(`${key('p1')}.c1`, c1);
    mem.map.set(`${key('p1')}.c2`, c2);
    mem.map.set(`${key('p1')}.c3`, c3);
    expect(store.dropSlot('p1', 2)).toEqual({ ok: true });
    expect([1, 2, 3].map((n) => mem.map.get(`${key('p1')}.c${n}`))).toEqual([c1, c3, undefined]);

    // Удаление последнего существующего слота (c2) → остаётся только c1
    expect(store.dropSlot('p1', 2)).toEqual({ ok: true });
    expect([1, 2, 3].map((n) => mem.map.get(`${key('p1')}.c${n}`))).toEqual([c1, undefined, undefined]);

    // Холостое удаление отсутствующего слота c3 не трогает c1
    expect(store.dropSlot('p1', 3)).toEqual({ ok: true });
    expect([1, 2, 3].map((n) => mem.map.get(`${key('p1')}.c${n}`))).toEqual([c1, undefined, undefined]);

    // Удаление единственного слота c1 → копий нет
    expect(store.dropSlot('p1', 1)).toEqual({ ok: true });
    expect([1, 2, 3].map((n) => mem.map.get(`${key('p1')}.c${n}`))).toEqual([undefined, undefined, undefined]);
    expect(mem.map.get(`${key('p2')}.c1`)).toBe(other);
    foreignIntact(mem);
  });

  it('К13 (073 Т7) dropSlot: отказ доступа хранилища возвращает denied', () => {
    // Ловит: ошибка чтения/записи хранилища при удалении слота проглатывается как ok.
    const { store, mem } = setup();
    mem.map.set(`${key('p1')}.c1`, serializePlayer(player('p1', 1)));
    mem.map.set(`${key('p1')}.c2`, serializePlayer(player('p1', 2)));
    mem.failWrite = 'SecurityError';
    expect(store.dropSlot('p1', 1)).toEqual({ ok: false, err: 'denied' });
  });
});
