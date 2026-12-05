/**
 * Автобус едет по отрезку (071 Т5, 1.4; 065-Р172, 071-Р5): где он в момент `t` и каким боком к нам. Чистые функции движка;
 * картинку и часы кадров держат `MapBoard` и `MapScreen`.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import cfg from '../../src/content/map-yard.json';
import { busFacing, easeRideBack, RIDE_MS, rideAt, STAND_SHARE } from '../../src/engine/map';
import { atShare, easeRide, type Pt } from '../../src/engine/map/ride';
import { pointOf } from '../../src/components/home/yardGeometry';
import { legOf, routeTo, smooth } from '../../src/screens/map/geometry';

const MS = 1000;
const line = (dx: number, dy: number): Pt[] => [[100, 100], [100 + dx, 100 + dy]];
/** Все десять отрезков Карты Двора в px сцены 1138. */
const legs = (): Pt[][] => Array.from({ length: 10 }, (_, i) => legOf(cfg.frame.w, i + 1));

describe('К1.4 · автобус едет по пути (071-Р5)', () => {
  it('К1.4 · на отрезках четырёх направлений ракурс — как у busFacing: вверх по карте — спиной, вниз — лицом, вбок — боком', () => {
    // Ловит: автобус едет боком вверх по карте (ракурс не следует за путём), зеркало не в ту сторону
    const dirs: [number, number][] = [[200, 0], [-200, 0], [0, -200], [0, 200], [150, -150], [-150, 150]];
    for (const [dx, dy] of dirs) {
      for (const t of [100, 500, 900]) {
        const at = rideAt(line(dx, dy), t, MS);
        expect({ view: at.view, flip: at.flip }, `${dx},${dy} t=${t}`).toEqual(busFacing(dx, dy));
      }
    }
    expect(rideAt(line(200, 0), 500, MS)).toMatchObject({ view: 'side', flip: false });
    expect(rideAt(line(-200, 0), 500, MS)).toMatchObject({ view: 'side', flip: true });
    expect(rideAt(line(0, -200), 500, MS)).toMatchObject({ view: 'back', flip: false });
    expect(rideAt(line(0, 200), 500, MS)).toMatchObject({ view: 'front', flip: false });
  });

  it('К1.4 · t ≥ длины езды и «меньше движения» (ms = 0, RIDE_MS: 0) — точка двора, конец пути', () => {
    // Ловит: автобус не доезжает до двора к концу езды; в «меньше движения» стоит у начала пути
    for (const leg of legs()) {
      const end = leg[leg.length - 1]!;
      for (const [t, ms] of [[MS, MS], [MS + 500, MS], [0, 0], [300, 0], [RIDE_MS, RIDE_MS]] as const) {
        const at = rideAt(leg, t, ms);
        expect(at.x).toBeCloseTo(end[0], 6);
        expect(at.y).toBeCloseTo(end[1], 6);
      }
      const start = rideAt(leg, 0, MS);
      expect(start.x).toBeCloseTo(leg[0]![0], 6);
      expect(start.y).toBeCloseTo(leg[0]![1], 6);
      expect(rideAt(leg, -50, MS)).toEqual(start); // до начала езды (кадр раньше часов) — у начала
    }
  });

  it('К1.4 · по ходу езды автобус не возвращается и не прыгает: путь от начала к двору идёт вперёд мелкими шагами', () => {
    // Ловит: рывок или откат на изломе пути (звенья кривой склеены не по порядку), ступенчатый ход
    for (const leg of legs()) {
      let prev = rideAt(leg, 0, MS);
      let run = 0;
      for (let t = 20; t <= MS; t += 20) {
        const at = rideAt(leg, t, MS);
        const step = Math.hypot(at.x - prev.x, at.y - prev.y);
        expect(step).toBeLessThan(40); // 50 шагов на отрезок длиной до ≈ 600 px, с ускорением ≤ 2×
        run += step;
        prev = at;
      }
      expect(run).toBeGreaterThan(Math.hypot(leg[leg.length - 1]![0] - leg[0]![0], leg[leg.length - 1]![1] - leg[0]![1]) - 1);
    }
  });

  it('К1.4 · на настоящих отрезках — только пять ракурсов с файлами, у «к нам» (отрезок наоборот) начало — у них, конец — у нас', () => {
    // Ловит: ракурс вне набора спрайтов (картинки нет), перепутанные начало и конец у соперника
    const views = new Set(['front', 'front34', 'side', 'back34', 'back']);
    const widths = Object.keys(cfg.busWidth).sort();
    expect(widths).toEqual([...views].sort());
    for (const leg of legs()) {
      for (let t = 0; t <= MS; t += 50) expect(views.has(rideAt(leg, t, MS).view)).toBe(true);
      const back = [...leg].reverse();
      expect(rideAt(back, 0, MS).x).toBeCloseTo(leg[leg.length - 1]![0], 6);
      expect(rideAt(back, MS, MS).x).toBeCloseTo(leg[0]![0], 6);
    }
    for (const v of widths) expect(existsSync(join(import.meta.dirname, '../../public/art/map', `bus-${v}.webp`)), v).toBe(true);
  });

  it('К1.4 · кадр Э2.08 — 60 % пути в гости и 35 % к нам: обратная кривая хода даёт ту же долю пути (стенд кадра)', () => {
    // Ловит: кадр с автобусом не там, где принят (кривая хода и стенд разошлись)
    const leg = legs()[5]!;
    for (const k of ['away', 'incoming'] as const) {
      const share = STAND_SHARE[k];
      expect(easeRide(easeRideBack(share))).toBeCloseTo(share, 9);
      const at = rideAt(leg, easeRideBack(share) * MS, MS);
      const want = atShare(leg, share);
      expect(at.x).toBeCloseTo(want.x, 6);
      expect(at.y).toBeCloseTo(want.y, 6);
    }
    expect(easeRide(0)).toBe(0);
    expect(easeRide(1)).toBe(1);
  });

  it('К1.4 · длина езды — одна константа в content/map-yard.json', () => {
    // Ловит: срок езды в двух местах (экран и контент разошлись)
    expect(RIDE_MS).toBe(cfg.RIDE_MS);
  });

  it('К1.4 · путь автобуса и золотая линия — одна кривая: smooth считается по тем же звеньям, что и ход', () => {
    // Ловит: автобус едет мимо нарисованной дороги (разные формулы кривой)
    expect(smooth([[0, 0], [10, 0], [20, 0]])).toBe('M0.0 0.0 C1.7 0.0 6.7 0.0 10.0 0.0 C13.3 0.0 18.3 0.0 20.0 0.0');
  });

  it('К1.4 · полный маршрут к каждому из 10 дворов: от Нашего двора до цели, стыки без повторов и разрывов', () => {
    // Ловит: только соседний отрезок вместо пути от Нашего двора; повтор или потерю точки на стыке отрезков
    for (let stage = 1; stage <= 10; stage++) {
      const route = routeTo(cfg.frame.w, stage);
      expect(route[0], `старт ${stage}`).toEqual(pointOf(cfg.frame.w, cfg.home.at));
      expect(route.at(-1), `финиш ${stage}`).toEqual(pointOf(cfg.frame.w, cfg.yards[stage - 1]!.at));
      let offset = 0;
      for (let i = 0; i < stage; i++) {
        const seg = cfg.route[i]!.map((p) => pointOf(cfg.frame.w, p));
        const skip = i ? 1 : 0;
        expect(route.slice(offset, offset + seg.length - skip), `отрезок ${stage}/${i + 1}`).toEqual(seg.slice(skip));
        if (i) expect(route[offset - 1], `стык ${stage}/${i + 1}`).toEqual(seg[0]);
        offset += seg.length - skip;
      }
      expect(route, `длина маршрута ${stage}`).toHaveLength(offset);
    }
  });
});
