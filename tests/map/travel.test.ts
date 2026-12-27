/**
 * Езда на матч одним нажатием (071 Т4, 1.3; 065-Р188 вместо двух нажатий 065-Р170, 071-Р6): шаг `travelKey` и щелчок по строке урока.
 * Чистые функции движка: экран только держит таймер езды (`rideMs`) и отдаёт нажатия.
 */
import { describe, expect, it } from 'vitest';
import cfg from '../../src/content/map-yard.json';
import { pickLesson, RIDE_MS, rideMs, travelKey, type MapInput, type TravelPhase, type TravelPress } from '../../src/engine/map';
import { lessonsOf, stageOf } from '../../src/engine/home';

const input = (cur: number): MapInput => ({ cur, stars: {}, friendly: new Set(), end: false });

describe('К3 · езда одним нажатием (065-Р188)', () => {
  it('К3 · Enter запускает езду, конец езды — матч, Esc в езде — остаться на Карте', () => {
    // Ловит: второй Enter снова нужен (езда ждёт нажатия вместо конца), Esc в езде уводит на Дом или в матч
    expect(travelKey('idle', 'enter')).toEqual({ phase: 'ride', go: null });
    expect(travelKey('ride', 'end')).toEqual({ phase: 'match', go: 'match' });
    expect(travelKey('ride', 'escape')).toEqual({ phase: 'idle', go: null });
  });

  it('К3 · в езде любая клавиша, кроме Esc, — сразу в матч (езду можно пропустить)', () => {
    // Ловит: езда, которую нельзя пропустить; Esc, спутанный с «любой клавишей»
    expect(travelKey('ride', 'enter')).toEqual({ phase: 'match', go: 'match' });
    expect(travelKey('ride', 'other')).toEqual({ phase: 'match', go: 'match' });
  });

  it('К3 · холостое на Карте: другая клавиша, Esc и конец езды без езды — ничего (Esc вне езды разбирает экран)', () => {
    // Ловит: езду или матч по случайной клавише на обычной Карте, матч от запоздавшего таймера после Esc
    for (const key of ['other', 'escape', 'end'] as const) expect(travelKey('idle', key)).toEqual({ phase: 'idle', go: null });
  });

  it('К3 · двойной Enter и быстрые повторы дают один матч: после матча всё холостое', () => {
    // Ловит: два перехода в матч (двойной Enter, Enter + таймер езды), возврат из матча в езду
    const keys: TravelPress[] = ['enter', 'escape', 'other', 'end'];
    let phase: TravelPhase = 'idle';
    let matches = 0;
    for (const k of ['enter', 'enter', 'enter', 'end', 'enter'] as const) {
      const step = travelKey(phase, k);
      phase = step.phase;
      if (step.go === 'match') matches++;
    }
    expect(matches).toBe(1);
    for (const k of keys) expect(travelKey('match', k)).toEqual({ phase: 'match', go: null });
  });

  it('К3 · «меньше движения»: Enter ведёт в матч сразу, езды нет (срок 0); первый переезд — 2000 мс', () => {
    // Ловит: езду при reduced motion (ребёнок с этой настройкой ждёт анимацию), обрезанную или растянутую езду
    expect(travelKey('idle', 'enter', true)).toEqual({ phase: 'match', go: 'match' });
    expect(rideMs(true)).toBe(0);
    expect(rideMs(true, 10)).toBe(0);
    expect(rideMs(false)).toBe(RIDE_MS);
    expect(rideMs(false, 1)).toBe(RIDE_MS);
    expect(RIDE_MS).toBe(2000);
  });

  it('К3 · обычная длительность растёт по сумме евклидовых длин сырых отрезков: десятый двор — 8218 мс', () => {
    // Ловит: только соседний отрезок вместо полного пути, произвольный cap и скорость, зависящую от номера двора
    const length = (seg: readonly (readonly number[])[]): number => seg.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0]! - seg[i]![0]!, p[1]! - seg[i]![1]!), 0);
    const first = length(cfg.route[0]!);
    for (let stage = 1; stage <= 10; stage++) {
      const full = cfg.route.slice(0, stage).reduce((sum, seg) => sum + length(seg), 0);
      expect(rideMs(false, stage), `двор ${stage}`).toBe(Math.round(RIDE_MS * full / first));
    }
    expect(rideMs(false, 10)).toBe(8218);
    expect(rideMs(false, 10)).toBeGreaterThan(rideMs(false, 9));
  });
});

describe('Г.48 · щелчок по строке урока в окне двора', () => {
  it('Г.48 · строка своего двора, сыгранная или текущая, выбирается; чужой двор, будущий урок и мусор — выбор прежний', () => {
    // Ловит: щелчок по строке, который молчит или уводит выбор за туман, в чужой двор, на несуществующий урок
    const i = input(17);
    const sel = { stage: stageOf(17), lesson: 17 };
    const own = lessonsOf(sel.stage).filter((n) => n < 17);
    expect(own.length).toBeGreaterThan(0);
    expect(pickLesson(i, sel, own[0]!)).toEqual({ stage: sel.stage, lesson: own[0] });
    expect(pickLesson(i, sel, 17)).toEqual(sel);
    expect(pickLesson(i, sel, lessonsOf(stageOf(17) - 1)[0]!)).toEqual(sel);
    expect(pickLesson(i, sel, 18)).toEqual(sel);
    expect(pickLesson(i, sel, 0)).toEqual(sel);
    expect(pickLesson(i, sel, 1.5)).toEqual(sel);
  });
});
