/**
 * Награды задним числом (071 Т14, §1.13, К4): `prizesDue` / `grantDue` — недостающие призы по порогам звёзд и титулу Кубка.
 */
import { describe, expect, it } from 'vitest';
import { prizeOf } from '../../src/engine/album/kit';
import { grantDue, prizesDue, starsTotal } from '../../src/engine/album/prizes';
import { albumDef } from '../../src/engine/album/section';
import { PRIZE_IDS } from '../../src/engine/album/order';

const empty = albumDef.empty();

describe('071 Т14: награды задним числом', () => {
  it('Ловит: 85★ без формы после обновления — обе звёздные формы выдаются', () => {
    // Ловит: пороги 30 и 80 не выдают или выдают не те id; на 29★ и 79★ приз выдаётся раньше порога.
    expect(prizesDue(empty, 85)).toEqual(['p-star1', 'p-star2']);
    expect(prizesDue(empty, 29)).toEqual([]);
    expect(prizesDue(empty, 30)).toEqual(['p-star1']);
    expect(prizesDue(empty, 79)).toEqual(['p-star1']);
    expect(prizesDue(empty, 80)).toEqual(['p-star1', 'p-star2']);
    expect(PRIZE_IDS).toEqual(expect.arrayContaining(['p-star1', 'p-star2']));
  });

  it('Ловит: повторная выдача — второй вызов с тем же альбомом ничего не добавляет', () => {
    // Ловит: приз выдаётся дважды (дубль в prize) или альбом пересоздаётся без нужды (лишняя запись).
    const once = grantDue(empty, 85);
    expect(once.fresh).toEqual(['p-star1', 'p-star2']);
    expect(once.album.prize).toEqual(['p-star1', 'p-star2']);
    const twice = grantDue(once.album, 85);
    expect(twice.fresh).toEqual([]);
    expect(twice.album).toBe(once.album);
  });

  it('Ловит: золотой титул не выдаёт обе титульные формы, серебро или пустой Кубок — выдаёт', () => {
    // Ловит: нашивка и «Чемпионская» только за золото (068-Р23); уже полученная форма не дублируется.
    expect(prizesDue(empty, 0, { title: 'gold' })).toEqual(['p-ystars', 'p-champ']);
    expect(prizesDue(empty, 0, { title: 'silver' })).toEqual([]);
    expect(prizesDue(empty, 0, null)).toEqual([]);
    expect(prizesDue({ prize: ['p-ystars', 'p-star1'] }, 85, { title: 'gold' })).toEqual(['p-star2', 'p-champ']);
  });

  it('Ловит: сумма звёзд курса считается не по лучшим отметкам уроков', () => {
    expect(starsTotal({ lessons: { a: { stars: 3 }, b: { stars: 2 }, c: { stars: 0 } } })).toBe(5);
    expect(starsTotal({ lessons: {} })).toBe(0);
  });

  it('К4 (076 Т4b): «Звёздная I» и «Звёздная II» обе имеют sheen: true, кант и своё число звёзд вехи', () => {
    // Ловит: потеря sheen: true у p-star2 (80 ★) или сброс kant/stars у p-star1/p-star2.
    expect(prizeOf('p-star1')?.deco).toEqual({ kant: true, sheen: true, stars: 1 });
    expect(prizeOf('p-star2')?.deco).toEqual({ kant: true, sheen: true, stars: 2 });
  });
});
