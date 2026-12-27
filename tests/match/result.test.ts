/**
 * Вид итога матча (065 Т10а): выбор карточки по `ResultView` — победа, поражение, «Застрял», звёзды без пенальти (М4), рекорд,
 * обмен итогом между экранами (итог один раз). Чистые функции `app/result/card.ts` и `app/match/handoff.ts`, без браузера.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { putFinished, takeFinished, takeMeta } from '../../src/app/match/handoff';
import { cardOf, goalLine, kindOf } from '../../src/app/result/card';
import { COUNT_UP_MS, countUpValue, easeOutCubic, formatCounted, parseCount } from '../../src/app/result/countUp';
import {
  CONFETTI_COLORS,
  CONFETTI_COUNT,
  CONFETTI_EMIT_MS,
  CONFETTI_SHAPES,
  confetti,
  confettiCycleEnd,
  confettiDelay,
  confettiFall,
  confettiParticles,
  sampleConfettiPiece,
} from '../../src/app/result/confetti';
import { matchRead } from '../../src/app/match/finish';
import { finishMatch, type MatchResult, type ResultView } from '../../src/engine/match';
import { chainNext, cupPackShown, escChain, nextStep, READY_STEPS, rememberCupPack, STEP_PATH } from '../../src/app/result/chain';
import { routes } from '../../src/app/router/routes';
import type { Step } from '../../src/engine/day/chain';
import { MemStorage, P } from '../fixtures/storageKit';

const base: ResultView = {
  verdict: 'win',
  total: { me: 3, opp: 1 },
  stars: 1,
  starsAll: 1,
  newStars: 1,
  record: { kind: 'beaten', delta: 1, best: { cpm: 13, permille: 920 } },
  permille: 920,
  cpm: 13,
  correct: 552,
  coins: 27,
  fans: 552,
  grew: [],
  missing: { kind: 'clean' },
  replay: null,
  passed: true,
  help: 'none',
  rest: false,
  back: false,
  knower: false,
};
const lost: ResultView = { ...base, verdict: 'loss', total: { me: 1, opp: 3 }, stars: 0, starsAll: 0, newStars: 0, passed: false, replay: 'half2', missing: { kind: 'goals', n: 3 }, record: { kind: 'kept', delta: 0, best: { cpm: 12, permille: 900 } } };

describe('вид итога', () => {
  it('К7 победа — «Победа!», звёзды и кнопка «Дальше» ведёт на карту', () => {
    const c = cardOf(base);
    expect(kindOf(base)).toBe('win');
    expect(c.title).toBe('Победа!');
    expect(c.stars).toBe(1);
    expect(c.primary).toEqual({ label: 'Дальше', go: 'map' });
    expect(c.record?.badge).toBe('Новый рекорд!');
    expect(c.record?.line).toBe('быстрее прошлого на 1 знак в минуту');
    expect(c.stats).toEqual({ acc: '92 %', cpm: '13' });
    expect(c.note).toEqual({ lead: '+1 новая звезда.', text: 'До ★★ — выиграть, не пропустив ни одного гола.' });
  });

  it('М4 победа только за счёт пенальти: звёзд ноль, «новой звезды» нет — карточка берёт звёзды движка, не счёт', () => {
    const penaltyWin: ResultView = { ...base, total: { me: 2, opp: 1 }, stars: 0, starsAll: 2, newStars: 0, missing: null };
    const c = cardOf(penaltyWin);
    expect(c.title).toBe('Победа!');
    expect(c.stars).toBe(0);
    expect(c.note).toBeNull();
  });

  it('К7 поражение — «Не беда!», «Ещё 3 гола — и победа», «Переиграть тайм», рекорд без значка', () => {
    const c = cardOf(lost, { half1: { me: 1, opp: 1 } });
    expect(kindOf(lost)).toBe('loss');
    expect(c.title).toBe('Не беда!');
    expect(c.goal).toBe('Ещё 3 гола — и победа');
    expect(c.primary).toEqual({ label: 'Переиграть тайм', go: 'replay' });
    expect(c.record).toEqual({ badge: null, line: 'Рекорд: 12 знаков в минуту' });
    expect(c.note?.text).toBe('1-й тайм — 1 : 1, его счёт сохранится. Переиграй только второй.');
  });

  it('край: счёт 1-го тайма движок в вид не кладёт — строка без счёта, а не «undefined : undefined»', () => {
    expect(cardOf(lost).note?.text).toBe('1-й тайм сохранится. Переиграй только второй.');
    expect(cardOf({ ...lost, replay: 'both' }).primary.label).toBe('Переиграть матч');
  });

  it('К7 «Застрял»: провал с помощью дальше — вторая карточка со счётом, помощью и «На сегодня хватит»', () => {
    const stuck: ResultView = { ...lost, total: { me: 2, opp: 3 }, missing: { kind: 'goals', n: 2 }, help: 'reserve', rest: true, replay: 'both' };
    const c = cardOf(stuck);
    expect(kindOf(stuck)).toBe('stuck');
    expect(c.stars).toBeNull();
    expect(c.side).toBe('2 : 3 · Ещё 2 гола — и победа');
    expect(c.help).toEqual({ label: 'С запасом', note: '+1 ошибка в каждой атаке · звёзды до ★★' });
    expect(c.primary.label).toBe('Переиграть матч');
    expect(kindOf({ ...stuck, help: 'coach' })).toBe('stuck');
    expect(cardOf({ ...stuck, help: 'coach' }).help?.label).toBe('С тренером');
    expect(kindOf({ ...stuck, help: 'minute' })).toBe('loss'); // минута тренера — Т10б
  });

  it('К13 Р282: кнопка «Минута тренера» — только при провале с советом minute/coach; reserve, none и победа — без неё (кадры Э1.23, Э1.24)', () => {
    // Ловит: кнопку минуты на принятых кадрах (reserve, «Не беда» без совета) или на победе с хвостом помощи.
    const stuck: ResultView = { ...lost, total: { me: 2, opp: 3 }, missing: { kind: 'goals', n: 2 }, help: 'reserve', rest: true, replay: 'both' };
    expect(cardOf({ ...lost, help: 'minute' }).minute).toBe('Минута тренера');
    expect(cardOf({ ...stuck, help: 'coach' }).minute).toBe('Минута тренера');
    expect(cardOf(stuck).minute).toBeNull();
    expect(cardOf(lost).minute).toBeNull();
    expect(cardOf({ ...base, help: 'minute' }).minute).toBeNull();
    expect(cardOf({ ...base, help: 'coach' }).minute).toBeNull();
  });

  it('край: засчитанная ничья (товарищеский) — «Ничья!», проход; склонение голов', () => {
    expect(cardOf({ ...base, verdict: 'draw', total: { me: 1, opp: 1 } }).title).toBe('Ничья!');
    expect(goalLine({ kind: 'goals', n: 1 })).toBe('Ещё 1 гол — и победа');
    expect(goalLine({ kind: 'goals', n: 5 })).toBe('Ещё 5 голов — и победа');
    expect(goalLine(null)).toBe('');
  });

  it('К1 (074-Р1): сухая победа 96,5 % → missing to:2 («До ★★ — точность не ниже 97 %.»), soft 97,2 % → missing to:3 («До ★★★ — точность не ниже 97,5 %.»)', () => {
    // Ловит: ложное «До ★★★» при ★ (сухая победа ниже 97 %) и округление 97,5 % до 98 %.
    const makeRes = (correct: number, errors: number): MatchResult => ({
      verdict: 'win',
      score: { me: 3, opp: 0 },
      total: { me: 3, opp: 0 },
      penalty: { offered: false, scored: false },
      half1: { me: 2, opp: 0 },
      half2: { me: 1, opp: 0 },
      extra: { me: 0, opp: 0 },
      replay: null,
      counted: true,
      stats: { correct, errors, keyErrors: {}, fingerErrors: {}, startedAt: 0, lastAt: 60_000, intervals: [] },
      play: { correct, errors, keyErrors: {}, fingerErrors: {}, startedAt: 0, lastAt: 60_000, intervals: [] },
      presses: [],
    });
    const classic = finishMatch(matchRead(undefined), makeRes(965, 35), {
      now: 1000,
      day: '2026-12-24',
      lessonId: 'ru.yard.vl-combos',
      matchId: 'm-965',
      maxErrors: 4,
      twoStarPermille: 970,
    });
    expect(classic.view?.stars).toBe(1);
    expect(classic.view?.missing).toEqual({ kind: 'accuracy', permille: 970, to: 2 });
    expect(cardOf(classic.view!).note?.text).toBe('До ★★ — точность не ниже 97 %.');

    const soft = finishMatch(matchRead(undefined), makeRes(972, 28), {
      now: 2000,
      day: '2026-12-24',
      lessonId: 'ru.yard.vl-combos',
      matchId: 'm-972',
      maxErrors: null,
      twoStarPermille: 0,
      threeStarPermille: 975,
    });
    expect(soft.view?.stars).toBe(2);
    expect(soft.view?.missing).toEqual({ kind: 'accuracy', permille: 975, to: 3 });
    expect(cardOf(soft.view!).note?.text).toBe('До ★★★ — точность не ниже 97,5 %.');
  });

  it('К7 итог забирается один раз: второй заход (F5, повтор) — пусто, экран идёт в Дом', () => {
    putFinished({ kind: 'done', view: base, saved: true }, { lesson: 'ru.yard.ao', no: 1 });
    expect(takeFinished().kind).toBe('done');
    expect(takeMeta().lesson).toBe('ru.yard.ao');
    expect(takeFinished()).toEqual({ kind: 'none' });
    expect(takeMeta().lesson).toBe('');
  });

  it('К13 Т10: 160 обрывков, первые 38 байт-в-байт прежние, раскладка детерминирована и без запретных цветов', () => {
    const a = confetti();
    expect(a).toHaveLength(CONFETTI_COUNT);
    expect(CONFETTI_COUNT).toBe(160);
    expect(a.slice(0, 38)).toEqual(confetti(38));
    expect(confetti()).toEqual(a);
    expect(a[0]).toEqual({ left: 353, top: 83, color: '#f4c24a', rot: 21 });
    expect(a.every((p) => p.left >= 0 && p.left <= 720 && p.top >= 4 && p.top <= 144)).toBe(true);
    for (const c of CONFETTI_COLORS) {
      const [r = 0, g = 0, b = 0] = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
      expect(b <= Math.max(r, g)).toBe(true); // синее не главный канал: нет синих обрывков
      expect(r > g + 100 && r > b + 100).toBe(false); // и нет красных
    }
  });

  it('К13 Т10: непрерывная интенсивность sin² около 4,0–4,2 с без 10 жёстких волн', () => {
    // Ловит: возврат 10 дискретных волн, резкий старт и выход цикла за 4,0–4,2 с.
    const particles = confettiParticles();
    const delays = particles.map((p) => p.delay);
    expect(delays).toEqual(particles.map((_, i) => confettiDelay(i)));
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(delays[0]).toBe(0);
    expect(delays.at(-1)).toBe(CONFETTI_EMIT_MS);
    expect(new Set(delays).size).toBeGreaterThanOrEqual(140); // непрерывный поток, не 10 ступенек
    const buckets = [0, 0, 0, 0, 0];
    for (const d of delays) {
      const idx = Math.min(4, Math.floor((d / CONFETTI_EMIT_MS) * 5));
      buckets[idx] = (buckets[idx] ?? 0) + 1;
    }
    expect(buckets[2]!).toBeGreaterThan(buckets[0]! * 3); // пик в середине плотнее спокойного начала
    expect(buckets[2]!).toBeGreaterThan(buckets[4]! * 3); // и плотнее мягкого затухания
    expect(Math.abs(buckets[0]! - buckets[4]!)).toBeLessThanOrEqual(2); // симметрия sin²
    const total = confettiCycleEnd(particles);
    expect(total).toBeGreaterThanOrEqual(4000);
    expect(total).toBeLessThanOrEqual(4200);
    for (const seed of [1, 7, 42, 999]) {
      expect(confettiCycleEnd(confettiParticles(undefined, seed))).toBeLessThanOrEqual(4200);
    }
    expect(confettiParticles()).toEqual(particles);
  });

  it('К13 Т10: 3 формы, 2 плана глубины, маятник, 3D-переворот, падение к низу ворот и пустой конец', () => {
    const particles = confettiParticles();
    const shapes = new Set(particles.map((p) => p.shape));
    expect(shapes).toEqual(new Set(CONFETTI_SHAPES));
    expect(new Set(particles.map((p) => p.depth))).toEqual(new Set([0, 1]));

    const falls = particles.map((p, i) => confettiFall(p, i));
    expect(falls).toEqual(particles.map((p, i) => confettiFall(p, i)));
    expect(particles.every((p, i) => p.top + falls[i]! >= 210 && p.top + falls[i]! <= 230)).toBe(true);
    expect(particles.every((p) => p.fallTo >= 210 && p.fallTo <= 230)).toBe(true);

    const samplePiece = particles[10]!;
    expect(sampleConfettiPiece(samplePiece, Math.max(0, samplePiece.delay - 1)).visible).toBe(false);
    const early = sampleConfettiPiece(samplePiece, samplePiece.delay + Math.round(samplePiece.duration * 0.2));
    const mid = sampleConfettiPiece(samplePiece, samplePiece.delay + Math.round(samplePiece.duration * 0.5));
    const late = sampleConfettiPiece(samplePiece, samplePiece.delay + Math.round(samplePiece.duration * 0.85));
    expect(early.visible && mid.visible && late.visible).toBe(true);
    expect(early.y).toBeLessThan(mid.y);
    expect(mid.y).toBeLessThan(late.y);
    expect(late.y).toBeLessThanOrEqual(samplePiece.fallTo + 0.5);
    expect(late.alpha).toBeLessThan(mid.alpha); // плавное затухание за плашкой «Победа»
    expect(new Set([early.scaleY, mid.scaleY, late.scaleY]).size).toBeGreaterThan(1); // 3D-переворот

    // Торможение воздухом: скорость падения dy/dt в начале выше, чем в середине полёта.
    const yAt = (p: typeof samplePiece, frac: number) =>
      sampleConfettiPiece(p, p.delay + Math.round(p.duration * frac)).y;
    for (const p of particles.slice(0, 12)) {
      const earlySpeed = yAt(p, 0.15) - yAt(p, 0.05);
      const midSpeed = yAt(p, 0.55) - yAt(p, 0.45);
      expect(earlySpeed).toBeGreaterThan(midSpeed);
    }

    // Горизонтальное отклонение, колебание маятника x и наличие glint/backside за время 3D-переворота.
    const trace = Array.from({ length: 40 }, (_, step) =>
      sampleConfettiPiece(samplePiece, samplePiece.delay + Math.round((samplePiece.duration * step) / 40)),
    );
    const maxDx = Math.max(...trace.map((s) => Math.abs(s.x - samplePiece.left)));
    expect(maxDx).toBeGreaterThan(2);
    const hasOscillation = particles.slice(0, 20).some((p) => {
      const xs = Array.from({ length: 30 }, (_, k) =>
        sampleConfettiPiece(p, p.delay + Math.round((p.duration * k) / 30)).x,
      );
      let hasPos = false;
      let hasNeg = false;
      for (let i = 1; i < xs.length; i++) {
        const dx = xs[i]! - xs[i - 1]!;
        if (dx > 0.2) hasPos = true;
        if (dx < -0.2) hasNeg = true;
      }
      return hasPos && hasNeg;
    });
    expect(hasOscillation).toBe(true);
    expect(trace.some((s) => s.glint > 0)).toBe(true);
    expect(trace.some((s) => s.backside)).toBe(true);
    expect(trace.some((s) => !s.backside)).toBe(true);

    const total = confettiCycleEnd(particles);
    expect(particles.every((p) => !sampleConfettiPiece(p, total).visible)).toBe(true);
  });
});

describe('К6: цепочка после итога (067 Т12, К-Б)', () => {
  const day = (todayN: number) => ({ todayN });
  /** Все звенья готовы — порядок цепочки, каким он станет после Т16 и волны 5. */
  const ALL: readonly Step[] = ['pack', 'celebrate', 'tourWaits', 'kicks'];
  const cup = { view: { pack: true } };
  let session: MemStorage;
  beforeEach(() => {
    session = new MemStorage();
    session.map.set(`${P}tab`, 'p1');
    vi.stubGlobal('sessionStorage', session);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('К6 порядок: пак → «Тур ждёт» (первый матч дня) → конец; пак показан — звено уходит', () => {
    // Ловит: перестановку звеньев, пак после тура, повторный показ показанного пака.
    const s = { album: { packs: 5, shown: 4 }, day: day(1) };
    expect(chainNext(s, true, null, 0, ALL)?.step).toBe('pack');
    expect(chainNext(s, true, 'pack', 0, ALL)?.step).toBe('tourWaits');
    expect(chainNext(s, true, 'tourWaits', 0, ALL)).toBeNull();
    expect(chainNext({ ...s, album: { packs: 5, shown: 5 } }, true, null, 0, ALL)?.step).toBe('tourWaits');
    expect(chainNext({ ...s, day: day(2) }, true, 'pack', 0, ALL)?.step).toBe('kicks');
    expect(chainNext(s, false, 'pack', 0, ALL)).toBeNull();
  });

  it('К6 Р70: каждое звено цепочки ведёт на готовый экран, а не на заглушку «строится»; без звеньев — Карта остаётся целью', () => {
    // Ловит: со дня 2 после каждой победы ребёнка уводило на /school/kicks (заглушка), а Карта — цель «Дальше» — терялась.
    const stub = (path: string) => routes.find((r) => r.path === path)?.props !== undefined; // у заглушек есть `props.title`, у живых экранов нет
    for (const packs of [0, 1, 5]) {
      for (const todayN of [1, 2, 4]) {
        for (const open of [true, false]) {
          const s = { album: { packs, shown: 0 }, day: day(todayN) };
          for (const after of [null, 'pack', 'tourWaits', 'kicks'] as const) {
            const next = chainNext(s, open, after, 0);
            if (next === null) continue;
            expect(READY_STEPS, `${packs}/${todayN}/${open}/${after}`).toContain(next.step);
            expect(stub(next.path), next.path).toBe(false);
          }
        }
      }
    }
    expect(Object.entries(STEP_PATH).filter(([step]) => READY_STEPS.includes(step as Step)).every(([, path]) => routes.some((r) => r.path === path && r.props === undefined))).toBe(true);
    // «Штрафные» — живое звено (Т16, Р131): со дня 2 при открытой Школе цепочка ведёт на них.
    expect(chainNext({ album: { packs: 3, shown: 3 }, day: day(2) }, true, null, 0)).toEqual({ step: 'kicks', path: '/school/kicks' });
    // День 1: «Тур ждёт» — живое звено, адрес из STEP_PATH (мутант адреса)
    expect(chainNext({ album: { packs: 3, shown: 3 }, day: day(1) }, true, null, 0)).toEqual({ step: 'tourWaits', path: '/school/waits' });
    // Карта — цель без звеньев: Школа закрыта (Дом не собран) — звеньев нет, цепочка кончается сразу.
    expect(chainNext({ album: { packs: 3, shown: 3 }, day: day(2) }, false, null, 0)).toBeNull();
  });

  it('4.17: переход от итога Кубка несёт источник пака в адресе, обычный итог — прежний адрес', () => {
    // Ловит: потерю источника между итогом и паком — экран снова подписывает награду Кубка номером урока.
    const s = { album: { packs: 5, shown: 4 }, day: day(2) };
    expect(chainNext(s, true, null, 0, ALL, cup)).toEqual({ step: 'pack', path: '/pack?source=cup' });
    expect(chainNext(s, true, null, 0, ALL)).toEqual({ step: 'pack', path: '/pack' });
  });

  it('К13 4.17: без нового пака Кубка накопленный обычный не получает кубковый источник', () => {
    // Ловит: повтор засчитанного раунда или поражение подписывает старый обычный пак как награду Кубка.
    const s = { album: { packs: 5, shown: 4 }, day: day(2) };
    expect(chainNext(s, true, null, 0, ALL, { view: { pack: false } })).toEqual({ step: 'pack', path: '/pack' });
  });

  it('К13 4.17: в очереди кубковым отмечен только выданный сейчас последний пак', () => {
    // Ловит: кубковую подпись у старшего обычного пака и потерю признака до перехода к настоящему паку Кубка.
    const s = { album: { packs: 5, shown: 3 }, day: day(2) };
    expect(chainNext(s, true, null, 0, ALL, cup)).toEqual({ step: 'pack', path: '/pack?cupPack=5' });
    expect(chainNext({ ...s, album: { ...s.album, shown: 4 } }, true, null, 0, ALL, cup)).toEqual({ step: 'pack', path: '/pack?source=cup' });
  });

  it('К13 4.17: Esc на закрытом → повтор без пака → кубковая подпись сохранилась', () => {
    // Ловит: Esc помнит непоказанный пак, но обычный итог и повтор Кубка без награды возвращают чистый `/pack` и подпись урока.
    const s = { album: { packs: 5, shown: 4 }, day: day(2) };
    expect(chainNext(s, true, null, 0, ALL, cup)?.path).toBe('/pack?source=cup');
    rememberCupPack(5);
    escChain();
    expect([
      chainNext(s, true, null, 0, ALL),
      chainNext(s, true, null, 0, ALL, { view: { pack: false } }),
    ]).toEqual([
      { step: 'pack', path: '/pack?source=cup' },
      { step: 'pack', path: '/pack?source=cup' },
    ]);

    const queued = { album: { packs: 5, shown: 3 }, day: day(2) };
    expect(chainNext(queued, true, null, 0, ALL, cup)?.path).toBe('/pack?cupPack=5');
    rememberCupPack(5);
    escChain();
    expect(chainNext(queued, true, null, 0, ALL)?.path).toBe('/pack?cupPack=5');
    expect(chainNext({ ...queued, album: { ...queued.album, shown: 4 } }, true, null, 0, ALL)?.path).toBe('/pack?source=cup');
  });

  it('К13 4.17: Esc → F5 на Доме → повтор без пака возвращает кубковый источник из sessionStorage', async () => {
    // Ловит: источник живёт только в переменной модуля и исчезает при перезагрузке вкладки на Доме.
    const s = { album: { packs: 5, shown: 4 }, day: day(2) };
    expect(chainNext(s, true, null, 0, ALL, cup)?.path).toBe('/pack?source=cup');
    rememberCupPack(5);
    escChain();
    vi.resetModules(); // новый модуль при том же sessionStorage — то же, что F5 в этой вкладке
    const fresh = await import('../../src/app/result/chain');
    expect(fresh.chainNext(s, true, null, 0, ALL, { view: { pack: false } })).toEqual({ step: 'pack', path: '/pack?source=cup' });
  });

  it('К13 4.17: A → B → A не отдаёт и не стирает кубковый источник другого pid', () => {
    // Ловит: общую для игроков память вкладки; ключ обязан включать pid, канал и мажор из префикса.
    const s = { album: { packs: 5, shown: 4 }, day: day(2) };
    expect(chainNext(s, true, null, 0, ALL, cup)?.path).toBe('/pack?source=cup');
    rememberCupPack(5);
    escChain();
    session.map.set(`${P}tab`, 'p2');
    expect(chainNext(s, true, null, 0, ALL, { view: { pack: false } })).toEqual({ step: 'pack', path: '/pack' });
    expect(session.map.get(`${P}cupPack.p1`)).toBe('5');
    session.map.set(`${P}tab`, 'p1');
    expect(chainNext(s, true, null, 0, ALL, { view: { pack: false } })).toEqual({ step: 'pack', path: '/pack?source=cup' });
  });

  it('К13 4.17: после показа кубкового пака его pending-ключ очищается', () => {
    // Ловит: показанный пак оставляет pending в sessionStorage и позже подписывает обычную очередь как кубковую.
    session.map.set(`${P}cupPack.p1`, '5');
    cupPackShown(5);
    expect(session.map.has(`${P}cupPack.p1`)).toBe(false);
    session.map.set(`${P}cupPack.p1`, '5');
    const shown = { album: { packs: 5, shown: 5 }, day: day(2) };
    chainNext(shown, true, null, 0, ALL);
    expect(session.map.has(`${P}cupPack.p1`)).toBe(false);
  });

  it('К6 Esc на звене: Дом, пак не потерян (следующий заход снова с пака)', () => {
    // Ловит: потерю звена на Esc (Esc не пишет в сохранение, звенья считаются от него заново).
    const s = { album: { packs: 5, shown: 4 }, day: day(1) };
    expect(escChain()).toBe('/home');
    expect(chainNext(s, true, null, 0)?.step).toBe('pack');
    expect(nextStep(['kicks', 'pack'], null)).toBe('pack');
    expect(nextStep(['pack'], 'pack')).toBeNull();
  });
});

describe('К13 (Ц2.7a): М2 — интерполяция счётчика итога', () => {
  it('К13 (Ц2.7a): countUpValue — 0 на старте, плавный ease-out в середине, точная цель в конце и на краях', () => {
    // Ловит: линейный рывок, выход за границы 0..target и NaN при нулевой длительности.
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
    expect(countUpValue(552, 0)).toBe(0);
    expect(countUpValue(552, -50)).toBe(0);
    const mid = countUpValue(552, COUNT_UP_MS / 2);
    expect(mid).toBeGreaterThan(276);
    expect(mid).toBeLessThan(552);
    expect(countUpValue(552, COUNT_UP_MS)).toBe(552);
    expect(countUpValue(552, COUNT_UP_MS + 500)).toBe(552);
    expect(countUpValue(0, 400)).toBe(0);
    expect(countUpValue(27, 100, 0)).toBe(27);
  });

  it('К13 (Ц2.7a): parseCount и formatCounted — разбор числа и склонение монет/болельщиков', () => {
    // Ловит: потерю знака «+» у болельщиков и неверное склонение в промежуточных кадрах досчёта.
    expect(parseCount('27 монет')).toBe(27);
    expect(parseCount('+552 болельщиков')).toBe(552);
    expect(parseCount('без чисел')).toBe(0);
    expect(formatCounted('27 монет', 1, { one: 'монета', few: 'монеты', many: 'монет' })).toBe('1 монета');
    expect(formatCounted('27 монет', 2, { one: 'монета', few: 'монеты', many: 'монет' })).toBe('2 монеты');
    expect(formatCounted('+552 болельщиков', 0, { one: 'болельщик', few: 'болельщика', many: 'болельщиков' })).toBe('+0 болельщиков');
    expect(formatCounted('+552 болельщиков', 21, { one: 'болельщик', few: 'болельщика', many: 'болельщиков' })).toBe('+21 болельщик');
  });
});
