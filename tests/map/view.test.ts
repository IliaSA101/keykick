/**
 * Карта Двора (065 Т8, спека 054 «Управление», design §4 «Карта Двора»): вид узлов, туман, «Ты здесь», выбор стрелками, переезд.
 * Метки К1–К3 — запреты Карты: выбор за туманом, «Ты здесь» не у `cur`, автобус и матч без Enter.
 * На фикстурах стенда (`tests/fixtures/accepted/map.*.json`) вид совпадает с входом макета (`fx.home`).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clampSel, cloudVariant, defaultSel, enterLesson, mapView, navigate, pickYard, yardFogStages, type MapInput, type MapKey, type MapSel } from '../../src/engine/map';
import { busFacing, leagueSheet, SHEET_LEFT_FROM, travelOf, type SheetInput } from '../../src/engine/map';
import { alongPath, PICK_CARD_W, pickCardBox, yardAt } from '../../src/screens/map/geometry';
import { offOf as yardOffOf } from '../../src/components/home/yardGeometry';
import { stageScale } from '../../src/components/shell/stageScale';
import { findNewlyClearedFog, fogIdsOf, fogScopeOf } from '../../src/screens/map/fog';
import { selectedPickRow, type PickRow } from '../../src/components/panel/pickRow';
import { isAway, lessonsOf, ROUNDS, stageOf } from '../../src/engine/home';
import mapYard from '../../src/content/map-yard.json';

const input = (cur: number, over: Partial<MapInput> = {}): MapInput => ({ cur, stars: {}, friendly: new Set(), end: false, ...over });
const KEYS: MapKey[] = ['left', 'right', 'up', 'down'];

describe('К1 · выбор за туманом', () => {
  it('туман — за следующим двором: дворы после stageOf(cur)+1 — fog, следующий — near', () => {
    for (let cur = 1; cur <= 32; cur++) {
      const st = stageOf(cur);
      const v = mapView(input(cur));
      for (const n of v.nodes) {
        const want = n.stage < st ? 'done' : n.stage === st ? 'cur' : n.stage === st + 1 ? 'near' : 'fog';
        expect(n.state, `cur ${cur}, двор ${n.stage}`).toBe(want);
      }
    }
  });

  it('К1 · стрелки и клик не уводят выбор дальше двора текущего урока и дальше текущего урока', () => {
    for (let cur = 1; cur <= 33; cur++) {
      const i = input(cur);
      const last = Math.min(cur, 32);
      let sel: MapSel = defaultSel(i);
      for (let k = 0; k < 40; k++) {
        sel = navigate(i, sel, KEYS[k % 3 === 0 ? 1 : k % 4]!);
        expect(sel.stage).toBeLessThanOrEqual(stageOf(last));
        expect(sel.lesson).toBeLessThanOrEqual(last);
        expect(stageOf(sel.lesson)).toBe(sel.stage);
      }
      const before = defaultSel(i);
      for (let stage = stageOf(last) + 1; stage <= 12; stage++) expect(pickYard(i, before, stage)).toBe(before);
    }
  });

  it('К1 · Enter на недопустимом выборе (за туманом, впереди текущего урока) — холостой', () => {
    const i = input(3);
    expect(enterLesson(i, { stage: 5, lesson: 12 })).toBeNull();
    expect(enterLesson(i, { stage: 2, lesson: 4 })).toBeNull();
    expect(enterLesson(i, { stage: 99, lesson: 99 })).toBeNull();
    expect(enterLesson(i, defaultSel(i))).toBe(3);
  });

  it('К1 · устаревший выбор (после смены урока) приводится к текущему, а не остаётся за туманом', () => {
    const i = input(2);
    expect(clampSel(i, { stage: 7, lesson: 22 })).toEqual(defaultSel(i));
    expect(mapView(i, { stage: 7, lesson: 22 }).sel).toEqual({ stage: 1, lesson: 2 });
  });
});

describe('К2 · «Ты здесь» только у cur', () => {
  it('ровно один узел `here` — двор текущего урока; `here` в виде — номер cur', () => {
    for (let cur = 1; cur <= 32; cur++) {
      const v = mapView(input(cur));
      expect(v.here).toBe(cur);
      expect(v.nodes.filter((n) => n.here).map((n) => n.stage)).toEqual([stageOf(cur)]);
    }
  });

  it('К2 · Двор пройден (cur 33) или титул — «Ты здесь» нигде, все дворы пройдены', () => {
    for (const i of [input(33), input(33, { end: true })]) {
      const v = mapView(i);
      expect(v.here).toBeNull();
      expect(v.nodes.some((n) => n.here)).toBe(false);
      expect(v.nodes.every((n) => n.state === 'done' && n.passed)).toBe(true);
    }
  });

  it('выбор другого двора не переносит «Ты здесь»', () => {
    const i = input(17);
    const v = mapView(i, pickYard(i, defaultSel(i), 2));
    expect(v.sel.stage).toBe(2);
    expect(v.nodes.find((n) => n.here)?.stage).toBe(5);
  });
});

describe('К3 · автобус и матч только по Enter', () => {
  // Переезд по 065-Р170 (два Enter, Esc в переезде — на Дом) заменён 065-Р188 и 071-Р6: Enter — езда, конец езды — матч,
  // Esc в езде — остаться на Карте. Те же поломки (матч без езды, езда без Enter, холостые клавиши) ловит tests/map/travel.test.ts (071 Т4).
  it('автобус на пути: точка по доле длины ломаной, направление — знак dx (flip), конец отрезка — его последняя точка', () => {
    // Ловит: доля считается по числу точек, а не по длине; автобус не разворачивается на обратном ходе; выход за конец
    const pts: [number, number][] = [[0, 0], [10, 0], [10, 30]];
    expect(alongPath(pts, 0.25)).toEqual({ x: 10, y: 0, dx: 10 });
    expect(alongPath(pts, 0.5)).toEqual({ x: 10, y: 10, dx: 0 });
    expect(alongPath([...pts].reverse(), 0.1)).toEqual({ x: 10, y: 26, dx: 0 });
    expect(alongPath([[5, 5], [0, 5]], 0.5)).toEqual({ x: 2.5, y: 5, dx: -5 });
    expect(alongPath(pts, 1)).toEqual({ x: 10, y: 30, dx: 0 });
  });

  it('стрелки возвращают только выбор {stage, lesson}; урок на матч даёт один enterLesson', () => {
    const i = input(17);
    for (const key of KEYS) expect(Object.keys(navigate(i, defaultSel(i), key)).sort()).toEqual(['lesson', 'stage']);
  });

  it('переезд: первый матч двора — в гостях (автобус едет к ним), следующий — дома (к нам едет автобус соперника)', () => {
    for (let stage = 1; stage <= 10; stage++) {
      const ls = lessonsOf(stage);
      expect(travelOf(ls[0]!)).toMatchObject({ away: true, bus: 'away', stage });
      if (ls[1] !== undefined) expect(travelOf(ls[1])).toMatchObject({ away: false, bus: 'incoming', stage });
      for (const n of ls) expect(travelOf(n).away).toBe(isAway(n));
    }
    expect(travelOf(17).street).toBe('Полевой');
  });
});

describe('навигация ← → ↑ ↓', () => {
  const i = input(17, { stars: { 1: 3, 2: 3, 3: 2, 4: 1, 5: 2, 6: 1, 7: 2, 8: 1, 9: 1, 10: 3, 12: 1 } });
  it('← → двигают двор, на дворе стоит текущий или первый «за звёздами» урок', () => {
    const cur = defaultSel(i);
    expect(cur).toEqual({ stage: 5, lesson: 17 });
    expect(navigate(i, cur, 'right')).toEqual(cur); // дальше текущего двора нельзя
    const left = navigate(i, cur, 'left');
    expect(left.stage).toBe(4);
    expect(left.lesson).toBe(lessonsOf(4).find((n) => i.stars[n] === 1));
    expect(navigate(i, { stage: 1, lesson: 1 }, 'left')).toEqual({ stage: 1, lesson: 1 });
  });

  it('↑ ↓ двигают урок внутри двора и останавливаются на краях и на текущем уроке', () => {
    const s0: MapSel = { stage: 4, lesson: 10 };
    expect(navigate(i, s0, 'up')).toEqual(s0);
    expect(navigate(i, s0, 'down')).toEqual({ stage: 4, lesson: 11 });
    const ls = lessonsOf(5).filter((n) => n <= 17);
    const sel5 = { stage: 5, lesson: ls[0]! };
    expect(navigate(i, sel5, 'down').lesson).toBe(ls[1]);
    expect(navigate(i, { stage: 5, lesson: 17 }, 'down')).toEqual({ stage: 5, lesson: 17 });
  });

  it('состояния уроков: ★ — done, одна ★ — ring, текущий — cur, дальше — near; флажок — у двора ближайшего раунда Кубка', () => {
    const v = mapView(i);
    const l = (n: number) => v.nodes[stageOf(n) - 1]!.lessons.find((x) => x.n === n)!;
    expect(l(2).state).toBe('done');
    expect(l(4).state).toBe('ring');
    expect(l(17).state).toBe('cur');
    expect(l(18).state).toBe('near');
    expect(l(18).reach).toBe(false);
    const next = ROUNDS.find((r) => r >= 17)!;
    expect(v.nodes.filter((n) => n.flag === 'next').map((n) => n.stage)).toEqual([stageOf(next)]);
    expect(mapView({ ...i, end: true }).nodes.some((n) => n.flag === 'next')).toBe(false);
  });
});

describe('золотая ступень при наведении (Э2.102)', () => {
  it('Ловит: все уроки пройденного двора на ★★★ и порог 70★ дают золото; неполный двор, текущий и недобор — нет', () => {
    // Ловит: карточка появляется по id кадра, без порога 70 ★, у текущего или не полностью золотого двора.
    const stars69 = Object.fromEntries(Array.from({ length: 23 }, (_, k) => [k + 1, 3]));
    const below = mapView(input(25, { stars: stars69 }));
    expect(below.nodes[0]).toMatchObject({ passed: true, full: 2, gold: false });
    expect(below.nodes.every((n) => !n.gold)).toBe(true);

    const stars70 = { ...stars69, 24: 1 };
    const at70 = mapView(input(25, { stars: stars70 }));
    expect(at70.nodes.slice(0, 6).every((n) => n.passed && n.gold)).toBe(true);
    expect(at70.nodes[6]).toMatchObject({ passed: true, gold: false }); // урок 24 на 1★ — двор 7 неполный
    expect(at70.nodes[7]).toMatchObject({ passed: false, gold: false }); // текущий двор 8
    expect(mapView(input(6, { stars: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 } })).nodes[0]?.gold).toBe(false);
  });
});

describe('карточка «На матч»: Кубок после урока N', () => {
  it('cupAfter — ближайший раунд Кубка не раньше текущего урока; после титула и раундов — null', () => {
    const first = ROUNDS[0]!;
    expect(mapView(input(1)).cupAfter).toBe(first);
    expect(mapView(input(first)).cupAfter).toBe(first);
    expect(mapView(input(first + 1)).cupAfter).toBe(ROUNDS.find((r) => r > first));
    expect(mapView(input(ROUNDS.at(-1)! + 1)).cupAfter).toBeNull();
    expect(mapView(input(10, { end: true })).cupAfter).toBeNull();
  });
});

describe('ракурс автобуса', () => {
  it('8 направлений: 5 ракурсов и зеркало, нулевой вектор — спереди', () => {
    expect(busFacing(1, 0)).toEqual({ view: 'side', flip: false });
    expect(busFacing(-1, 0)).toEqual({ view: 'side', flip: true });
    expect(busFacing(0, 1)).toEqual({ view: 'front', flip: false });
    expect(busFacing(0, -1)).toEqual({ view: 'back', flip: false });
    expect(busFacing(1, 1)).toEqual({ view: 'front34', flip: false });
    expect(busFacing(-1, 1)).toEqual({ view: 'front34', flip: true });
    expect(busFacing(1, -1)).toEqual({ view: 'back34', flip: false });
    expect(busFacing(-1, -1)).toEqual({ view: 'back34', flip: true });
    expect(busFacing(0, 0)).toEqual({ view: 'front', flip: false });
  });
});

describe('содержимое карты и фикстуры стенда', () => {
  it('10 дворов в map-yard.json по порядку ступеней, у каждого по отрезку пути', () => {
    expect(mapYard.yards.map((y) => y.stage)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(mapYard.route).toHaveLength(11);
    mapYard.yards.forEach((y, k) => expect(mapYard.route[k]!.at(-1)).toEqual(y.at));
  });

  const dir = new URL('../fixtures/accepted/', import.meta.url);
  const fixtures = readdirSync(dir).filter((f) => f.startsWith('map.')).map((f) => [f, JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as { home: { cur: number; end: boolean; stars: Record<string, number> } }] as const);
  it.each(fixtures)('%s: «Ты здесь» у cur, туман за следующим двором', (_f, fx) => {
    const { cur, end } = fx.home;
    const v = mapView(input(cur, { end, stars: Object.fromEntries(Object.entries(fx.home.stars).map(([k, s]) => [Number(k), s])) }));
    if (cur > 32) expect(v.here).toBeNull();
    else {
      expect(v.here).toBe(cur);
      expect(v.nodes.filter((n) => n.state === 'fog').length).toBe(Math.max(0, 10 - stageOf(cur) - 1));
    }
  });
});

const SHEET: SheetInput['parts'] = { stars: { have: 23, total: 96 }, album: { have: 17, total: 39 }, emblem: { have: 5, total: 10 }, rights: { have: 6, total: 8 } };
const sheetAt = (cur: number, parts: SheetInput['parts'] = SHEET) => leagueSheet({ cur, parts });

describe('К30 · «Лист лиги» (068-Р17): сделано до урока 17, осталось с него', () => {
  it('К30 · режим «осталось» начинается ровно с урока 17', () => {
    expect(sheetAt(SHEET_LEFT_FROM - 1).left).toBe(false);
    expect(sheetAt(SHEET_LEFT_FROM).left).toBe(true);
    expect(SHEET_LEFT_FROM).toBe(17);
  });
  it('К30 · строки по порядку: звёзды, альбом, эмблема, права; «осталось» = всего − сделано (Э2.30: ещё 73 ★)', () => {
    const rows = sheetAt(17).rows;
    expect(rows.map((r) => r.key)).toEqual(['stars', 'album', 'emblem', 'rights']);
    expect(rows.map((r) => r.left)).toEqual([73, 22, 5, 2]);
    expect(rows[0]!.pct).toBeCloseTo((23 / 96) * 100);
  });
  it('К30 · край: сделано больше всего (битые данные) и отрицательное — не выходят за 0…всего', () => {
    const over = sheetAt(20, { ...SHEET, album: { have: 50, total: 39 }, rights: { have: -1, total: 8 } });
    expect(over.rows[1]).toMatchObject({ have: 39, left: 0, pct: 100 });
    expect(over.rows[3]).toMatchObject({ have: 0, left: 8, pct: 0 });
  });
});

describe('сводка звёзд двора на Карте (24.11 п. 7, вариант В)', () => {
  it('К31 · у каждого двора `stars` = сумма звёзд его уроков, `maxStars` = lessons.length * 3', () => {
    // Ловит: неверная сводка ★ набрано/максимум на пройденных дворах; звёзды соседнего двора попадают в сумму; неверный максимум для дворов разной длины.
    const stars = { 1: 3, 2: 2, 3: 1, 4: 3, 5: 2 };
    const v = mapView(input(6, { stars }));
    expect(v.nodes[0]).toMatchObject({ state: 'done', stars: 5, maxStars: lessonsOf(1).length * 3 });
    expect(v.nodes[1]).toMatchObject({ state: 'done', stars: 6, maxStars: lessonsOf(2).length * 3 });
    expect(v.nodes[2]).toMatchObject({ state: 'cur', stars: 0, maxStars: lessonsOf(3).length * 3 });
    expect(v.nodes[3]).toMatchObject({ state: 'near', stars: 0, maxStars: lessonsOf(4).length * 3 });
    expect(v.nodes[4]).toMatchObject({ state: 'fog', stars: 0, maxStars: lessonsOf(5).length * 3 });
  });

  it('К31 · пройденный двор со всеми ★★★ даёт stars === maxStars, без звёзд — 0 / maxStars', () => {
    // Ловит: 0 звёзд даёт NaN/undefined; полный двор не совпадает с максимумом.
    const all3 = Object.fromEntries(lessonsOf(1).map((n) => [n, 3]));
    const v = mapView(input(6, { stars: all3 }));
    expect(v.nodes[0]!.stars).toBe(v.nodes[0]!.maxStars);
    expect(v.nodes[1]!.stars).toBe(0);
    expect(v.nodes[1]!.maxStars).toBe(lessonsOf(2).length * 3);
  });
});

describe('Ц2.6 · безпрыжковая карточка уроков PickCard', () => {
  it('Ц2.6 · selectedPickRow выбирает отмеченную строку и возвращает её ключ `n ?? i`', () => {
    // Ловит: кнопка запуска в подвале теряет номер урока `n` или выбирает не ту строку.
    const rows: PickRow[] = [
      { n: 3, name: 'Урок 3', sub: 'в гостях', stars: '★★★', state: 'done' },
      { n: 4, name: 'Урок 4', sub: 'дома', stars: '★☆☆', state: 'ring', sel: true, play: 'играть' },
      { n: 5, name: 'Урок 5', sub: 'в гостях', stars: '—', state: 'cur', today: 'сегодня' },
    ];
    expect(selectedPickRow(rows)).toEqual({ row: rows[1], key: 4 });
    expect(selectedPickRow([{ name: 'А', sub: 'дома', stars: '', state: 'cur', sel: true, play: 'играть' }])?.key).toBe(0);
    expect(selectedPickRow([])).toBeNull();
  });

  it('Ц2.6 · PickCard.vue и panels.css — без `.act` внутри `.lrow`, стабильный `.pick-foot` с `▶ играть` и `@dblclick`', () => {
    // Ловит: возврат скачущего `.act` в `.lrow`, пропажу кнопки «▶ играть» в `.pick-foot`, пропажу dblclick или hover-подсветки.
    const vue = readFileSync('src/components/panel/PickCard.vue', 'utf8');
    const css = readFileSync('src/styles/kit/panels.css', 'utf8');
    expect(vue).not.toContain('class="act"');
    expect(css).not.toContain('.pickcard .lrow .act');
    expect(vue).toContain('class="pick-foot"');
    expect(vue).toContain('▶ {{ selected.row.play }}');
    expect(vue).toContain("@dblclick=\"$emit('play', row.n ?? i)\"");
    expect(vue).toContain("@click=\"$emit('pick', row.n ?? i)\"");
    expect(css).toContain('.pickcard .lrow:not(.sel):hover');
    expect(css).toContain('.pickcard .pick-foot');
  });

  it('К13 (Ц2.8, 072 Т41) MapBoard / YardClouds / MapScreen: общие облака тумана и расхождение (≤ 480 мс, один раз, pointer-events: none, без стенда)', () => {
    // Ловит: блокировку клика туманом, повторное рассеивание, запуск на стенде, игнор prefers-reduced-motion или расхождение облаков Карты/Пути.
    const board = readFileSync('src/screens/map/MapBoard.vue', 'utf8');
    const clouds = readFileSync('src/components/map/YardClouds.vue', 'utf8');
    const screen = readFileSync('src/screens/map/MapScreen.vue', 'utf8');
    expect(screen).toContain(':static-motion="stand !== null"');
    expect(board).toContain('YardClouds');
    expect(board).toContain('lastFogByScope');
    expect(board).toContain('findNewlyClearedFog');
    expect(board).toContain('pointer-events: none');
    expect(clouds).toContain('clear-l');
    expect(clouds).toContain('clear-r');
    expect(clouds).toContain('@keyframes fog-part-l');
    expect(clouds).toContain('@keyframes fog-part-r');
    expect(clouds).toContain('460ms');
    expect(clouds).toContain('pointer-events: none');
    expect(clouds).toContain('@media (prefers-reduced-motion: no-preference)');
    expect(clouds).toContain('@media (prefers-reduced-motion: reduce)');
    expect(clouds).toContain('var(--motion-k, 1)');
  });

  it('К13 (072 Т41) yardFogStages совпадает с туманными узлами mapView для всех уроков 1..33', () => {
    // Ловит: рассинхрон тумана на уровне 1 Пути клуба и на Карте Двора.
    for (let cur = 1; cur <= 32; cur++) {
      const fromMap = mapView(input(cur)).nodes.filter((n) => n.state === 'fog').map((n) => n.stage);
      expect(yardFogStages(cur, false), `cur ${cur}`).toEqual(fromMap);
    }
    expect(yardFogStages(32, true)).toEqual([]);
    expect(yardFogStages(33, false)).toEqual([]);
    expect(cloudVariant(0, 0)).toBe(1);
    expect(cloudVariant(3, 1)).toBe(2);
  });

  it('К13 (Ц2.8) findNewlyClearedFog: первый вход и повтор без открытий молчат; после матча открытые из fog узлы возвращаются ровно один раз', () => {
    // Ловит: туман не расходится при возврате на Карту после матча (после размонтирования), запускается при первом входе или повторяется без новых открытий.
    const before = mapView(input(1)).nodes; // cur=1: stage 1=cur, 2=near, 3..10=fog
    const afterMatch = mapView(input(3)).nodes; // cur=3: stage 1=done, 2=cur, 3=near, 4..10=fog
    expect(fogScopeOf(before)).toBe(fogScopeOf(afterMatch));
    expect(findNewlyClearedFog(undefined, before)).toEqual([]);
    const prevFog = fogIdsOf(before);
    expect(prevFog.has('3')).toBe(true);
    expect(findNewlyClearedFog(prevFog, before)).toEqual([]);
    expect(findNewlyClearedFog(prevFog, afterMatch)).toEqual([3]);
    const nextFog = fogIdsOf(afterMatch);
    expect(findNewlyClearedFog(nextFog, afterMatch)).toEqual([]);
    // Сброс прогресса (тумана стало больше) не вызывает расхождения
    expect(findNewlyClearedFog(nextFog, before)).toEqual([]);
  });

  it('К8 (074 Т8): PickCard 396 px зажат в границы сцены на 1920 и 1024, а --tail-x привязан к точке двора', () => {
    // Ловит: карточка уроков двора обрезает длинные названия (320 вместо 396) или вылезает за края сцены 1024/1920.
    expect(PICK_CARD_W).toBe(396);
    for (const [vw, vh] of [[1920, 920], [1024, 640]] as const) {
      const W = stageScale(vw, vh).width;
      const inset = Math.max(0, yardOffOf(W));
      for (let stage = 1; stage <= 10; stage++) {
        const at = yardAt(W, stage);
        const box = pickCardBox(W, inset, at);
        expect(box.width).toBe(396);
        expect(box.left, `${vw} stage ${stage}`).toBeGreaterThanOrEqual(12 + inset);
        expect(box.left + box.width, `${vw} stage ${stage}`).toBeLessThanOrEqual(W - inset - 12);
        expect(box.tailX, `${vw} stage ${stage}`).toBeGreaterThanOrEqual(24);
        expect(box.tailX, `${vw} stage ${stage}`).toBeLessThanOrEqual(396 - 24);
        const rawTail = Math.round(at[0] - box.left);
        if (rawTail >= 24 && rawTail <= 396 - 24) expect(box.tailX).toBe(rawTail);
      }
    }
    const panelsCss = readFileSync(new URL('../../src/styles/kit/panels.css', import.meta.url), 'utf8');
    expect(panelsCss).toContain('grid-template-columns: minmax(0, 1fr) auto');
    expect(panelsCss).toContain('text-overflow: ellipsis');
    const boardVue = readFileSync(new URL('../../src/screens/map/MapBoard.vue', import.meta.url), 'utf8');
    expect(boardVue).toContain('if (props.hideHere) return null;');
  });

  it('К13 (078 М13) MapBoard: слой-мост арки с clipPath, YardShade поверх моста, комбинированный filter у .bus.in-arch и нормализованные координаты', () => {
    // Ловит: пропажу накладного моста арки, светлый шов без YardShade поверх моста, синий автобус от перезаписи hue-rotate и сбой координат на 1024/1920.
    const board = readFileSync(new URL('../../src/screens/map/MapBoard.vue', import.meta.url), 'utf8');
    expect(board).toContain('clipPathUnits="objectBoundingBox"');
    expect(board).toContain('0.1875,0.5354 0.2708,0.5354 0.2708,0.7164 0.2490,0.7164 0.2443,0.6660 0.2385,0.6549 0.2313,0.6511 0.2260,0.6521 0.2219,0.6586 0.2203,0.6679 0.2219,0.7164 0.1875,0.7164');
    expect(board).toContain('class="arch-bridge"');
    expect(board).toContain('shade="none"');
    expect(board).toContain('<YardShade');
    expect(board).toContain('.bus.in-arch');
    expect(board).toContain('.bus.rival.in-arch');
    expect(board).toMatch(/\.bus\.in-arch\s*\{[^}]*hue-rotate\(118deg\)[^}]*brightness\(0\.75\)/);
    expect(board).toMatch(/\.bus\.rival\.in-arch\s*\{[^}]*hue-rotate\(28deg\)[^}]*brightness\(0\.75\)/);
    expect(board).toContain('(at.x - off.value) / IW');
    expect(board).toContain('at.y / H');
    // Праздничный свет MapFestive стоит ПОСЛЕ arch-bridge (и с z-index: 3 на .map-fest), чтобы покрывать мост арки без шва на x = 0.1875 и не перебивать PlaceTag.mid.fest на z-index: 4 (078 Т6)
    expect(board.indexOf('<MapFestive')).toBeGreaterThan(board.indexOf('class="arch-bridge"'));
    expect(board.indexOf('<MapFestive')).toBeLessThan(board.indexOf('<YardShade'));
    expect(board).toMatch(/<MapFestive\b[^>]*class="map-fest"/);
    expect(board).toMatch(/\.board\s+:deep\(\.map-fest\)\s*\{[^}]*z-index:\s*3/);
    expect(board).not.toMatch(/\.board\s+:deep\(\.fest\)/);
    expect(board).toMatch(/\.mid,\s*\.kb-gate\s*\{[^}]*z-index:\s*4/);
  });
});
