/**
 * К6: покупка в Лавке (067 Т8, ТЗ-3.6, 3.9). У каждого теста строка «Ловит:».
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import yardText from '../../src/content/packs/ru.yard/text.ru.json';
import yard from '../../src/content/yard.json';
import { walletDef } from '../../src/engine/rewards/section';
import { REWARD_SOURCES } from '../../src/engine/rewards/sources';
import { buy, type BuySave } from '../../src/engine/shop/buy';
import { shopDef } from '../../src/engine/shop/section';
import { buyPatch, shopView } from '../../src/app/shop/input';

const save = (coins: number, bought: string[] = []): BuySave => ({ wallet: { ...walletDef.empty(), coins }, shop: { bought } });
const sticker = yard.catalog[0]!;

type Kid = 'weak' | 'mid' | 'sharp';
interface ModelRow { earned: number; coins: number; bought: string[]; newly: string[]; miles: number[] }
interface KidsModel {
  M: Record<Kid, Record<number, ModelRow>>;
  dayOf: (kid: Kid, cur: number) => number;
}
const modelPath = pathToFileURL(join(import.meta.dirname, '../../tools/a5-econ/model.mjs')).href;
const kidsModel = (await import(/* @vite-ignore */ modelPath)) as unknown as KidsModel;

describe('К6: покупка', () => {
  it('К6: куплено — монеты списаны ровно на цену, вещь в `bought`', () => {
    // Ловит: списание не той суммы, вещь не записана.
    const r = buy(save(100), sticker.id, { cur: sticker.from });
    expect(r.ok).toBe('ok');
    expect(r.save.wallet.coins).toBe(100 - sticker.price);
    expect(r.save.shop.bought).toEqual([sticker.id]);
  });

  it('К6: двойной вызов — списано один раз, второй — «owned»', () => {
    // Ловит: двойное списание на двойном щелчке (ТЗ-3.9).
    const a = buy(save(100), sticker.id, { cur: 30 });
    const b = buy(a.save, sticker.id, { cur: 30 });
    expect(b.ok).toBe('owned');
    expect(b.save).toBe(a.save);
    expect(b.save.wallet.coins).toBe(100 - sticker.price);
  });

  it('К6: мало монет — «coins», списания нет, в минус не уходит', () => {
    // Ловит: уход монет в минус, покупка без денег.
    const s = save(sticker.price - 1);
    expect(buy(s, sticker.id, { cur: 30 })).toEqual({ save: s, ok: 'coins' });
  });

  it('К6: рано (урок раньше `from`) — «early», списания нет; чужой id — «unknown»', () => {
    // Ловит: покупка до своей ступени; покупка вне каталога (ТЗ-3.6: путь, звёзды, паки не продаются).
    const s = save(1000);
    expect(buy(s, sticker.id, { cur: sticker.from - 1 })).toEqual({ save: s, ok: 'early' });
    expect(buy(s, 'pack', { cur: 30 })).toEqual({ save: s, ok: 'unknown' });
  });

  it('К6: вещь уже в `bought`, `paid` пуст — «owned», монеты не тронуты', () => {
    // Ловит: повторное списание за уже купленную вещь после потери списка `paid`.
    const s = save(100, [sticker.id]);
    const r = buy(s, sticker.id, { cur: 30 });
    expect(r.ok).toBe('owned');
    expect(r.save.wallet.coins).toBe(100);
  });

  it('К6: `ref` уже оплачен, вещи нет в `bought` — вещь дописана, второго списания нет', () => {
    // Ловит: монеты ушли, а вещи нет (сбой между списанием и записью `bought`, `again` отдавал «owned»).
    const s: BuySave = { wallet: { ...walletDef.empty(), coins: 50, paid: [`buy-${sticker.id}`] }, shop: { bought: [] } };
    const r = buy(s, sticker.id, { cur: 30 });
    expect(r.ok).toBe('ok');
    expect(r.save.shop.bought).toEqual([sticker.id]);
    expect(r.save.wallet.coins).toBe(50);
  });

  it('К6: плохая цена в каталоге (`bad`) — «unknown», сохранение не тронуто', () => {
    // Ловит: `bad` из кассы выдан за «owned» — вещь пропадала молча.
    const s = save(100);
    const bad = { ...sticker, price: 0 };
    const spy = yard.catalog.indexOf(sticker);
    yard.catalog[spy] = bad;
    try {
      expect(buy(s, sticker.id, { cur: 30 })).toEqual({ save: s, ok: 'unknown' });
    } finally {
      yard.catalog[spy] = sticker;
    }
  });

  it('К6: `shop.check` пускает результат покупки', () => {
    // Ловит: покупка пишет в раздел то, что его check отвергает.
    const r = buy(save(1000), sticker.id, { cur: 30 });
    expect(shopDef.check(r.save.shop)).toEqual([]);
  });
});

describe('К6: экран Лавки (067 Т12)', () => {
  const at = (cur: number, coins: number, bought: string[] = []) => shopView({ cur, day: 5, coins, bought } as Parameters<typeof shopView>[0]);
  it('К6 состояния: куплено · хватает · «ещё N» · «с урока N»', () => {
    // Ловит: путаницу состояний (кнопка «Купить» у недоступной вещи, «рано» принято за «мало монет»).
    const v = at(9, 45, ['gate-sticker']);
    const st = (id: string) => v.items.find((x) => x.id === id)!;
    expect(st('gate-sticker').state).toBe('bought');
    expect(st('center-circle').state).toBe('can');
    expect(st('boots-yard')).toMatchObject({ state: 'save', left: 75 });
    expect(st('drum')).toMatchObject({ state: 'later', from: 18 });
    expect(at(9, 999).items.find((x) => x.id === 'drum')).toMatchObject({ state: 'later', from: 18 }); // рано при любых монетах
  });

  it('К6 всё куплено: мечты нет, «всё» истинно', () => {
    // Ловит: пустую мечту при полной витрине (кадр Э2К.04).
    const v = at(33, 500, yard.catalog.map((c) => c.id));
    expect(v.all).toBe(true);
    expect(v.dream).toBeNull();
    expect(at(17, 0).all).toBe(false);
  });

  it('К6 двойной Enter: вторая покупка той же вещи не пишет ничего', () => {
    // Ловит: двойное списание на повторном «Купить» (запись только при ok).
    const have = save(100);
    const first = buyPatch(have, sticker.id, 30);
    expect(first.ok).toBe('ok');
    const again = buyPatch({ ...have, ...first.patch! }, sticker.id, 30);
    expect(again).toEqual({ ok: 'owned', patch: null });
    expect(buyPatch(save(1), sticker.id, 30).patch).toBeNull();
  });
});

describe('ТЗ-3.7, 3.8: содержимое каталога Двора', () => {
  it('11 позиций на 1160: убранство 840, бутсы 320; первая вещь ≤ 60, имена позиций не совпадают со ступенями', () => {
    // Ловит: потерянную или лишнюю позицию, сдвиг суммы каталога, дорогой первый шаг лиги и позицию с именем ступени.
    const boots = yard.catalog.filter((item) => item.id.startsWith('boots-'));
    expect(yard.catalog).toHaveLength(11);
    expect(new Set(yard.catalog.map((item) => item.id)).size).toBe(11);
    expect(yard.catalog.reduce((sum, item) => sum + item.price, 0)).toBe(1160);
    expect(boots.reduce((sum, item) => sum + item.price, 0)).toBe(320);
    expect(yard.catalog.filter((item) => !boots.includes(item)).reduce((sum, item) => sum + item.price, 0)).toBe(840);
    expect(sticker.price).toBeLessThanOrEqual(60);
    const stages = new Set(Object.values(yardText.stages).map((name) => name.toLocaleLowerCase('ru')));
    expect(yard.catalog.filter((item) => stages.has(item.name.toLocaleLowerCase('ru'))).map((item) => item.id)).toEqual([]);
  });
});

describe('ТЗ-5.3: паки не входят в торговлю', () => {
  it('источники паков меняют только альбом; в каталоге нет паков и цены за них', () => {
    // Ловит: награду паком, записанную как источник монет, или продажу пака через общий каталог Лавки.
    const packs = REWARD_SOURCES.filter((source) => source.id === 'lesson-pack' || source.id === 'cup-pack');
    expect(packs.map((source) => source.id)).toEqual(['lesson-pack', 'cup-pack']);
    expect(packs.every((source) => source.pays === 'album.packs')).toBe(true);
    expect(yard.catalog.filter((item) => /(?:^|-)pack(?:-|$)/.test(item.id) || /пак/i.test(item.name))).toEqual([]);
  });
});

describe('ТЗ-3.11, 4.6: принятая модель трёх детей', () => {
  it('доход за Двор остаётся в ±10 % от модели, а остаток после каждой покупки неотрицателен', () => {
    // Ловит: подмену итогового дохода слабого, среднего с переигровками или точного; жадную покупку, уводящую кошелёк в минус.
    const expected: Record<Kid, number> = { weak: 1380, mid: 1300, sharp: 1020 };
    for (const kid of ['weak', 'mid', 'sharp'] as const) {
      const rows = Object.values(kidsModel.M[kid]);
      const earned = kidsModel.M[kid][33]!.earned;
      expect(earned, kid).toBeGreaterThanOrEqual(expected[kid] * 0.9);
      expect(earned, kid).toBeLessThanOrEqual(expected[kid] * 1.1);
      expect(rows.every((row) => row.coins >= 0), kid).toBe(true);
      expect(kidsModel.M[kid][33]!.coins, kid).toBeGreaterThanOrEqual(0);
    }
  });

  it('цепочка покупок по игровым дням: пауза между ними не длиннее предела теста — 5 дней', () => {
    // Ловит: провал в темпе покупок, который сумма дохода и полный каталог по отдельности не замечают.
    for (const kid of ['weak', 'mid', 'sharp'] as const) {
      const days = [...new Set(Object.entries(kidsModel.M[kid])
        .filter(([, row]) => row.newly.length > 0)
        .map(([cur]) => kidsModel.dayOf(kid, Number(cur))))].sort((a, b) => a - b);
      expect(days.length, kid).toBeGreaterThan(3);
      for (let i = 1; i < days.length; i++) expect(days[i]! - days[i - 1]! - 1, `${kid}: ${days[i - 1]} → ${days[i]}`).toBeLessThanOrEqual(5);
    }
  });

  it('вехи звёзд к концу Двора: слабый — 2, средний — 3–4, точный — 6', () => {
    // Ловит: сдвиг цепочки звёзд, из-за которого ребёнок получает не тот темп наград при неизменном доходе.
    expect(kidsModel.M.weak[33]!.miles).toHaveLength(2);
    expect(kidsModel.M.mid[33]!.miles.length).toBeGreaterThanOrEqual(3);
    expect(kidsModel.M.mid[33]!.miles.length).toBeLessThanOrEqual(4);
    expect(kidsModel.M.sharp[33]!.miles).toHaveLength(6);
  });
});
