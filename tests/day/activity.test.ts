/**
 * Трекер активного времени по 4 категориям и статистика сезона (072 Т58, Момент 11).
 */
import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_IDLE_MS,
  activityAction,
  activityFlush,
  activityKindOf,
  activitySwitch,
  createActivityState,
  formatDuration,
  recentAccuracy,
  seasonTimeMs,
} from '../../src/engine/day/activity';
import { emptyDay, type Day } from '../../src/engine/day/section';

const D1 = '2026-12-13';
const MIN = 60_000;

describe('К13 Момент 11: трекер активного времени по 4 категориям', () => {
  it('К13 activityKindOf: раскладывает маршруты по 4 категориям, override = study перекрывает /match', () => {
    // Ловит: неверную категорию маршрута; учебную игру перерыва в /match, засчитанную как Печать вместо Учебного.
    expect(activityKindOf('/match')).toBe('print');
    expect(activityKindOf('/cup')).toBe('print');
    expect(activityKindOf('/coach')).toBe('print');
    expect(activityKindOf('/school')).toBe('school');
    expect(activityKindOf('/school/tour')).toBe('school');
    expect(activityKindOf('/school/kicks')).toBe('school');
    expect(activityKindOf('/base', { play: 'mouse' })).toBe('study');
    expect(activityKindOf('/match', {}, 'study')).toBe('study');
    expect(activityKindOf('/base/keepy')).toBe('fun');
    expect(activityKindOf('/base/mini')).toBe('fun');
    expect(activityKindOf('/base')).toBeNull();
    expect(activityKindOf('/home')).toBeNull();
    expect(activityKindOf('/parent')).toBeNull();
  });

  it('К13 activityAction / Switch / Flush: порог простоя 4 мин, сброс дельт в addActivity и хвост при смене режима', () => {
    // Ловит: учёт времени простоя > 4 мин; двойной счёт после flush; потерю дельты при смене маршрута.
    let s = createActivityState();
    s = activityAction(s, 'print', 1_000);
    s = activityAction(s, 'print', 21_000); // +20 c
    s = activityAction(s, 'print', 21_000 + ACTIVITY_IDLE_MS + 1); // простой > 4 мин — не начисляется
    s = activityAction(s, 'print', 21_000 + ACTIVITY_IDLE_MS + 10_001); // +10 c
    s = activitySwitch(s, 'school', 21_000 + ACTIVITY_IDLE_MS + 15_001); // +5 c хвост print
    s = activityAction(s, 'school', 21_000 + ACTIVITY_IDLE_MS + 20_001);
    s = activityAction(s, 'school', 21_000 + ACTIVITY_IDLE_MS + 32_001); // +12 c school

    const flushed = activityFlush(s, emptyDay(), D1, 18);
    expect(flushed.changed).toBe(true);
    expect(flushed.day.history).toEqual([{ day: D1, ms: [35_000, 12_000, 0, 0], acc: [], late: false }]);
    // Повторный flush без новых действий — холостой.
    const again = activityFlush(flushed.state, flushed.day, D1, 18);
    expect(again.changed).toBe(false);
    expect(again.day).toBe(flushed.day);
  });

  it('К13 recentAccuracy: среднее по последним 5 матчам из history или fallback из acc; без матчей — null', () => {
    // Ловит: NaN без матчей; игнорирование history; обрезку не с хвоста.
    expect(recentAccuracy(emptyDay())).toBeNull();
    const withHist: Day = {
      ...emptyDay(),
      history: [
        { day: '2026-12-12', ms: [0, 0, 0, 0], acc: [800, 900], late: false },
        { day: D1, ms: [0, 0, 0, 0], acc: [940, 960, 980, 1000], late: false },
      ],
    };
    // Последние 5: 900, 940, 960, 980, 1000 → среднее 956 → 96 %
    expect(recentAccuracy(withHist)).toBe(96);
    const legacy: Day = { ...emptyDay(), acc: { '1': [910, 930], '2': [950] } };
    expect(recentAccuracy(legacy)).toBe(93);
  });

  it('К13 seasonTimeMs и formatDuration: «0 мин», «< 1 мин», минуты и часы', () => {
    // Ловит: показ «0 мин» при ненулевой активности < 1 мин; потерю typedMs в старых сохранениях.
    const u = { min: 'мин', hour: 'ч' };
    expect(formatDuration(0, u)).toBe('0 мин');
    expect(formatDuration(15_000, u)).toBe('< 1 мин');
    expect(formatDuration(59_999, u)).toBe('< 1 мин');
    expect(formatDuration(5 * MIN, u)).toBe('5 мин');
    expect(formatDuration(3_570_000, u)).toBe('1 ч');
    expect(formatDuration(60 * MIN, u)).toBe('1 ч');
    expect(formatDuration(85 * MIN, u)).toBe('1 ч 25 мин');

    const day: Day = {
      ...emptyDay(),
      msDay: D1,
      todayMs: 2 * MIN,
      typedMs: 10 * MIN,
      history: [{ day: D1, ms: [3 * MIN, MIN, 0, 0], acc: [], late: false }],
    };
    expect(seasonTimeMs(day, D1)).toEqual({ todayMs: 4 * MIN, totalMs: 10 * MIN });
  });
});
