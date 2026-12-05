/**
 * Шапка из одного места (071 Т1, О8): числа строки экрана считает `app/head/useHead.headOf`, окна оболочки живут в адресе (`?win=`).
 * Чистые функции — без Vue и роутера; вид (монеты → Лавка, чип «Лист лиги», плашка сеанса) — кадры и e2e.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { headOf, NO_CLUB } from '../../src/app/head/useHead';
import { windowOf, withWindow } from '../../src/app/head/windows';
import { dreamText } from '../../src/app/home/texts';
import { previewInputOf } from '../../src/app/home/preview';
import { homeView } from '../../src/engine/home';
import { ru } from '../../src/i18n/ru';

const order = (JSON.parse(readFileSync(new URL('../../src/content/packs/ru.yard/lessons.json', import.meta.url), 'utf8')) as { order: string[] }).order;
const today = '2026-11-20';

describe('шапка: данные строки', () => {
  it.each([1, 9, 17, 32])('К1 вход на уроке %i: звёзды, болельщики, монеты и мечта — те же, что у вида Дома', (lesson) => {
    // Ловит: экран считает звёзды/монеты сам и расходится с Домом (копия шапки вернулась).
    const input = previewInputOf(order, lesson, today);
    const view = homeView(input);
    const h = headOf(input, NO_CLUB);
    expect(h.stars).toBe(`${view.stars.n}/${view.stars.of}`);
    expect(h.fans).toBe(view.fans.n);
    expect(h.coins).toBe(view.coins);
    expect(h.dream).toEqual(dreamText(view));
    expect(h.view).toEqual(view);
  });

  it('К1 край: города и имени нет — «Тверь» и «Прогресс» на любом экране; есть — свои', () => {
    // Ловит: «—» вместо города на Доме и Пути, имя клуба вместо города на восьми экранах (расхождение подписи, Г.32).
    const input = previewInputOf(order, 5, today);
    expect(headOf(input, NO_CLUB)).toMatchObject({ city: ru.map.defaultCity, club: ru.home.defaultClub });
    expect(headOf(input, { name: 'Метеор', city: 'Омск' })).toMatchObject({ city: 'Омск', club: 'Метеор' });
  });

  it('К1 край: входа ещё нет — строки нет (null), а не нули', () => {
    // Ловит: строка с нулевыми звёздами и монетами, пока пакет грузится.
    expect(headOf(null, NO_CLUB)).toBeNull();
  });
});

describe('окна оболочки: ключ адреса', () => {
  it('К1 «Лист лиги» и «Клуб» — из адреса; чужое значение — окна нет', () => {
    // Ловит: ?win=что-угодно открывает окно; F5 с ?win=sheet теряет окно.
    expect(windowOf('sheet')).toBe('sheet');
    expect(windowOf('club')).toBe('club');
    expect(windowOf('x')).toBeNull();
    expect(windowOf(undefined)).toBeNull();
    expect(windowOf(['sheet'])).toBeNull();
  });

  it('К1 открыть окно поверх экрана — остальные ключи адреса целы; закрыть — только win уходит (Esc возвращает на тот же экран)', () => {
    // Ловит: окно сбрасывает ?tab=bracket Кубка или ?lesson= Карты; закрытие оставляет win в адресе.
    expect(withWindow({ tab: 'bracket' }, 'sheet')).toEqual({ tab: 'bracket', win: 'sheet' });
    expect(withWindow({ tab: 'bracket', win: 'sheet' }, null)).toEqual({ tab: 'bracket' });
    expect(withWindow({ win: 'club' }, 'sheet')).toEqual({ win: 'sheet' });
    expect(withWindow({}, null)).toEqual({});
  });
});
