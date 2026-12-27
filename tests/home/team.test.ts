/**
 * Команда Дома из одного источника (071 Т9, 1.10, ТЗ-5.11, Г.39): `players.json` — кто и когда приходит; поле Дома, страница «Игроки» Раздевалки
 * и Мини-футбол читают его. У каждого теста строка «Ловит:» — какую поломку он видит.
 */
import { describe, expect, it } from 'vitest';
import art from '../../src/content/home-art.json';
import players from '../../src/content/players.json';
import { mateTag, placedOf } from '../../src/app/home/team';
import { arrivedAt, fingerName, nextArrivals, playersView } from '../../src/engine/album/players';
import { teamSize } from '../../src/engine/base/games/mini';
import { emptyForm } from '../../src/engine/form/rank';
import { ru } from '../../src/i18n/ru';

const here = (cur: number): number => placedOf(cur, false).length;

describe('команда: один источник (071 Т9)', () => {
  it('К Т9 Ловит: на Доме 4 игрока, в Раздевалке 6 — на каждом уроке 1–33 число пришедших у Дома и у страницы «Игроки» одно', () => {
    for (let cur = 1; cur <= 33; cur++) {
      const room = playersView(emptyForm(), cur).filter((c) => c.here).length;
      expect(here(cur), `урок ${cur}`).toBe(room);
      expect(room).toBe(arrivedAt(cur).length);
    }
    expect([1, 3, 6, 10].map(here)).toEqual([2, 4, 6, 8]); // группы по `from` players.json: А О | В Л | Ы Д | Ф Ж
  });

  it('К Т9 Ловит: Мини-футбол играет больше игроков, чем пришло (формат 2×2 → 4×4 — потолок, не вторая правда)', () => {
    for (let cur = 1; cur <= 33; cur++) expect(teamSize(cur), `урок ${cur}`).toBeLessThanOrEqual(Math.max(2, arrivedAt(cur).length));
  });

  it('К Т9 Ловит: у игрока списка нет места на поле Дома или на поле место без игрока (пальцы не сходятся)', () => {
    expect(art.team.players.map((p) => p.finger).sort()).toEqual(players.team.map((p) => p.finger).sort());
    expect(Object.keys(art.team.players[0]!)).not.toContain('from'); // срок — только в players.json
  });

  it('К Т9 Ловит: контур следующей группы — не тем игрокам, остался после прихода всех', () => {
    const soon = (cur: number) => placedOf(cur).filter((p) => p.soon).map((p) => p.mate.key);
    expect(soon(1)).toEqual(['в', 'л']);
    expect(soon(3)).toEqual(['ы', 'д']);
    expect(soon(10)).toEqual([]);
    expect(nextArrivals(1).map((m) => m.key)).toEqual(['в', 'л']);
  });

  it('К Т9 Ловит: подпись игрока не из players.json — чужая клавиша, чужая группа или не тот урок', () => {
    const a = placedOf(1).find((p) => !p.soon && p.mate.key === 'а')!;
    expect(mateTag(a)).toEqual({ name: fingerName('li'), rows: [ru.home.team.key.replace('{key}', '«а»'), ru.home.team.open] });
    const vl = placedOf(1).find((p) => p.soon)!;
    expect(mateTag(vl).name).toBe(ru.home.team.soon.replace('{keys}', `«в»${ru.club.hardAnd}«л»`));
    expect(mateTag(vl).rows[0]).toBe(ru.home.team.soonFrom.replace('{lesson}', '3'));
  });
});
