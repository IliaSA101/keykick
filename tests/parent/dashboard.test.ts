/**
 * Тесты 074 Т6 (К6): 4 под-вкладки `#/parent`, 4-блочный аналитический дашборд навыка (`skillDashboard`),
 * переключатель 4 пресетов строгости (`presetStep`/`presetRules`/`starCeiling`), выбор класса `1–8` при добавлении
 * игрока (`useParentOps.add`) и потолок `ParentScreen.vue < 250` строк.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/save/session';
import { SECTIONS } from '../../src/app/save/sections';
import { newDevice } from '../../src/app/save/store';
import type { CourseProgress } from '../../src/engine/course/reconcile';
import { emptyMatch, presetOf, presetRules, starCeiling, STRICT_PRESETS } from '../../src/engine/match';
import { parseParentTab, resolveActivePid, resolveParentMode, skillDashboard } from '../../src/engine/parent/dashboard';
import { changeRows } from '../../src/engine/parent/progress';
import { presetStep, stepRule } from '../../src/engine/parent/view';
import { createPlayer, writePlayer } from '../../src/engine/save/envelope';
import type { ImportPlan } from '../../src/engine/save/import';
import { ru } from '../../src/i18n/ru';
import { useParentOps } from '../../src/screens/parent/actions';
import { resolveStandMode } from '../../src/screens/parent/stand';
import { findMultilineOrClippedButtons, findWrappedButtonRows } from '../e2e/helpers/overlap';
import { setup } from '../fixtures/storageKit';

const kid = (pid: string, name: string, patch: Record<string, unknown> = {}) => writePlayer(createPlayer({ pid, name }, SECTIONS), patch);
const ORDER = ['ru.yard.ao', 'ru.yard.fj', 'ru.yard.dk'];

describe('К6 (074 Т6): 4 под-вкладки, дашборд навыка, 4 пресета строгости и класс при добавлении игрока', () => {
  it('К6 parseParentTab: 4 под-вкладки + probe только вне релиза, дефолт stats', () => {
    // Ловит: неверную вкладку по умолчанию или утечку вкладки probe в релиз.
    expect(parseParentTab(undefined, false)).toBe('stats');
    expect(parseParentTab('unknown', true)).toBe('stats');
    expect(parseParentTab('level', false)).toBe('level');
    expect(parseParentTab('saves', false)).toBe('saves');
    expect(parseParentTab('danger', false)).toBe('danger');
    expect(parseParentTab('probe', false)).toBe('stats');
    expect(parseParentTab('probe', true)).toBe('probe');
  });

  it('К6 skillDashboard: собирает 4 блока без миграции; клавиши строго строчные', () => {
    // Ловит: потерю метрик курса/скорости/пальцев/Школы/Базы/Кубка, .toUpperCase() на клавишах или падение на пустом профиле.
    const env = kid('p-a', 'Саша', {
      'course:ru': {
        current: 'ru.yard.dk',
        lessons: {
          'ru.yard.ao': { stars: 3, best: 120, bestAcc: 990, tries: 1, done: '2026-12-10' },
          'ru.yard.fj': { stars: 2, best: 140, bestAcc: 970, tries: 2, done: '2026-12-12' },
        },
        archive: {},
        leaguesDone: {},
      },
      day: {
        played: 7,
        days: 4,
        today: '2026-12-20',
        todayN: 2,
        history: [
          { day: '2026-12-08', ms: [600_000, 0, 0, 0], acc: [960], late: false },
          { day: '2026-12-19', ms: [300_000, 180_000, 0, 0], acc: [975, 985], late: false },
          { day: '2026-12-20', ms: [240_000, 0, 120_000, 0], acc: [990], late: false },
        ],
      },
      form: { fingers: { li: { w: '1111111110', max: 2, cand: { rank: 0, n: 0 } } } },
      coach: {
        keys: {
          а: '1'.repeat(50),
          о: `${'1'.repeat(40)}${'0'.repeat(10)}`,
          д: `${'1'.repeat(45)}${'0'.repeat(5)}`,
        },
      },
      school: {
        knower: 5,
        grade: 4,
        tours: [{ n: 1, kind: 'number', medal: 3, first: 4, day: '2026-12-15' }],
        emblem: 0b101,
        solved: ['t1', 't2', 't3'],
        level: {},
        trainerSkip: [],
      },
      learn: { games: { pairs: { step: 3, plays: 2, best: 30_000, last: '2026-12-18' } }, recent: ['pairs'] },
      base: { day: '2026-12-20', today: 1, records: { keepy: { n: 24, day: '2026-12-20' } }, lastN: {}, played: [], last: null, seen: [] },
      cup: {
        tours: [
          { me: 3, opp: 1, tries: 0 },
          { me: 2, opp: 2, tries: 0 },
          { me: null, opp: null, tries: 0 },
        ],
        ko: {
          r16: { tries: 0, won: false, me: null, opp: null, series: null },
          qf: { tries: 0, won: false, me: null, opp: null, series: null },
          sf: { tries: 0, won: false, me: null, opp: null, series: null },
          f: { tries: 0, won: false, me: null, opp: null, series: null },
        },
        first: { me: 3, opp: 1 },
        packs: [],
        title: null,
        titleDay: null,
        replays: 0,
      },
    });
    const d = skillDashboard(env, ORDER, { 'ru.yard.ao': 'А и О', 'ru.yard.fj': 'Ф и Ж', 'ru.yard.dk': 'Д и К' }, '2026-12-20');
    expect(d.course.passed).toBe(2);
    expect(d.course.stars).toBe(5);
    expect(d.course.starCounts).toEqual({ s3: 1, s2: 1, s1: 0 });
    expect(d.course.weekMin).toBe(24);
    expect(d.course.twoWeeksMin).toBe(24);
    expect(d.pace.avgSpeed).toBe(130);
    expect(d.pace.maxSpeed).toBe(140);
    expect(d.pace.avgAcc).toBe(980);
    expect(d.pace.recentAcc).toEqual([960, 975, 985, 990]);
    expect(d.pace.lessons).toHaveLength(2);
    expect(d.keys.fingers).toHaveLength(8);
    expect(d.keys.hard[0]?.ch).toBe('о');
    expect(d.keys.strong[0]?.ch).toBe('а');
    for (const k of [...d.keys.hard, ...d.keys.strong]) expect(k.ch).toBe(k.ch.toLowerCase());
    expect(d.extras.school).toMatchObject({ grade: 4, solved: 3, knower: 5, tours: 1, emblem: 2, emblemAll: 10 });
    expect(d.extras.learn.medals.gold).toBe(1);
    expect(d.extras.base.records).toEqual([{ id: 'keepy', n: 24 }]);
    expect(d.extras.cup).toEqual({ groupPlayed: 2, koWon: 0, title: null });

    // Край: пустой профиль без разделов не падает
    const empty = skillDashboard({ ...env, sections: {} }, ORDER, {}, '2026-12-20');
    expect(empty.course.passed).toBe(0);
    expect(empty.pace.avgSpeed).toBeNull();
    expect(empty.keys.hard).toEqual([]);
    expect(empty.extras.school.grade).toBeNull();
  });

  it('К6 presetStep: переключение 4 пресетов строгости classic/soft/strict/custom и потолок ★★★', () => {
    // Ловит: неправильные флаги preset/custom, потерянный потолок ★★★ или отказ ручного concedeMin = 7.
    const lesson = { g: 1, c: 5, rows: 3 };
    expect(STRICT_PRESETS).toEqual(['classic', 'soft', 'strict', 'custom']);

    const soft = presetStep(emptyMatch(), 'soft', lesson);
    expect(soft).toEqual({ goalMax: 2, concedeMin: 6, custom: false, preset: 'soft' });
    expect(presetOf(soft!)).toBe('soft');
    expect(starCeiling(lesson.rows, 'soft')).toBeNull();

    const strict = presetStep(soft!, 'strict', lesson);
    expect(strict).toEqual({ goalMax: 1, concedeMin: 4, custom: false, preset: 'strict' });
    expect(starCeiling(lesson.rows, 'strict')).toBe(2);

    const classic = presetStep(strict!, 'classic', lesson);
    expect(classic).toEqual({ goalMax: 1, concedeMin: 5, custom: false, preset: 'classic' });
    expect(starCeiling(lesson.rows, 'classic')).toBe(4);
    expect(presetStep(classic!, 'classic', lesson)).toBeNull(); // холостой повтор

    const custom = presetStep(classic!, 'custom', lesson);
    expect(custom).toEqual({ goalMax: 1, concedeMin: 5, custom: true, preset: 'custom' });
    // Новый профиль (в сохранении 0/3) на уроке 4 строк (классика 2/5): «Свои» наследует показанные 2/5, а не 0/3 (ревью 074 Т12).
    const inherited = presetStep(emptyMatch(), 'custom', { g: 2, c: 5, rows: 4 });
    expect(inherited).toEqual({ goalMax: 2, concedeMin: 5, custom: true, preset: 'custom' });
    const up6 = stepRule(custom!, 'concedeMin', 1);
    const up7 = stepRule(up6, 'concedeMin', 1);
    expect(up7).toEqual({ goalMax: 1, concedeMin: 7, custom: true, preset: 'custom' });
    expect(presetRules({ g: 2, c: 6, rows: 5 }, { preset: 'soft', custom: false })).toEqual({ goalMax: 3, concedeMin: 7, custom: false, preset: 'soft' });
    // Смена строгости не сбрасывает выбранный объём (078 Т2)
    const withVol = presetStep({ ...classic!, volumePreset: 'shortAttacks' }, 'soft', lesson);
    expect(withVol).toEqual({ goalMax: 2, concedeMin: 5, custom: false, preset: 'soft', volumePreset: 'shortAttacks' });
  });

  it('К6 useParentOps.add: выбор класса 1–8 сразу записывает school.grade новому игроку', async () => {
    // Ловит: выбранный класс теряется при создании игрока со страницы родителя.
    const s = setup({});
    const store = s.open(SECTIONS);
    const a = kid('p-a', 'Саша');
    expect(store.savePlayer('p-a', a, null)).toEqual({ ok: true });
    expect(store.saveDevice({ ...newDevice(), rev: 1, players: [{ pid: 'p-a', order: 0 }] }, null)).toEqual({ ok: true });
    const session = createSession({ store, defs: SECTIONS, newPid: () => 'p-b' });
    await session.init({ look: true });
    const ops = useParentOps(session, () => {});
    await ops.add('Миша', 5);
    const added = session.transfer.here().players.find((e) => e.pid === 'p-b');
    expect(added?.name).toBe('Миша');
    expect((added?.sections.school?.data as { grade?: number } | undefined)?.grade).toBe(5);
  });

  it('К6 ParentScreen.vue строго короче 250 строк (потолок Замка v2)', () => {
    // Ловит: разрастание ParentScreen.vue выше потолка 250 строк.
    const lines = readFileSync(new URL('../../src/screens/parent/ParentScreen.vue', import.meta.url), 'utf8').split('\n').length;
    expect(lines).toBeLessThan(250);
  });

  it('К5 (075 Т5) защита c1…c3 (backup: false): rule, grade, add с классом и rename не засоряют копии, а lesson и restart пишут копию', async () => {
    // Ловит: спам в кольцо резервных копий c1…c3 при мелких правках профиля или пропажу копии перед откатом урока / «Начать заново».
    const s = setup({});
    const store = s.open(SECTIONS);
    const a = kid('p-a', 'Саша', {
      'course:ru': { current: 'ru.yard.fj', lessons: { 'ru.yard.ao': { stars: 3, best: 120, tries: 1, done: '2026-12-10' } }, archive: {}, leaguesDone: {} },
      wallet: { coins: 75, rest: 0, paid: [] },
    });
    expect(store.savePlayer('p-a', a, null)).toEqual({ ok: true });
    expect(store.saveDevice({ ...newDevice(), rev: 1, players: [{ pid: 'p-a', order: 0 }] }, null)).toEqual({ ok: true });
    const session = createSession({ store, defs: SECTIONS, newPid: () => 'p-b' });
    await session.init({ look: true });
    const ops = useParentOps(session, () => {});

    // Мелкие недеструктивные правки со страницы родителя и переименование при старте клуба (StartScreen.vue)
    await ops.rule('p-a', { goalMax: 2, concedeMin: 6, custom: false, preset: 'soft' });
    await ops.grade('p-a', 4);
    await ops.rename('p-a', 'Александр');
    await session.transfer.rename('p-a', 'Саша', { backup: false });
    await ops.add('Миша', 2);

    expect(session.transfer.copies('p-a')).toEqual({ ok: true, value: [] });
    expect(session.transfer.copies('p-b')).toEqual({ ok: true, value: [] });

    // Деструктивные замены (постановка/откат урока и «Начать заново») обязаны писать копию в c1…c3 по умолчанию
    const curCourse = session.transfer.here().players.find((e) => e.pid === 'p-a')!.sections['course:ru']!.data as CourseProgress;
    await ops.lesson('p-a', 'course:ru', curCourse, 'ru.yard.ao', ORDER);
    const copiesAfterLesson = session.transfer.copies('p-a');
    expect(copiesAfterLesson.ok && copiesAfterLesson.value).toHaveLength(1);

    await ops.restart('p-a', 'Саша');
    const copiesAfterRestart = session.transfer.copies('p-a');
    expect(copiesAfterRestart.ok && copiesAfterRestart.value).toHaveLength(2);
  });

  it('К5 (075 Т5) масштаб #/parent: автооткрытие Общих при 0 игроков, пресеты stand.ts и клуб у тёзок в «Что изменится»', () => {
    // Ловит: пустые личные вкладки при 0 игроков, слом ?tab=probe, неверный масштаб кадров Э6 и неразличимых тёзок при импорте файла.
    expect(resolveParentMode({ playersCount: 0 })).toEqual({ scope: 'shared', tab: 'stats' });
    expect(resolveParentMode({ scope: 'player', playersCount: 0 })).toEqual({ scope: 'shared', tab: 'stats' });
    expect(resolveParentMode({ playersCount: 2 })).toEqual({ scope: 'player', tab: 'stats' });
    expect(resolveParentMode({ scope: 'shared', tab: 'level', playersCount: 2 })).toEqual({ scope: 'shared', tab: 'level' });
    expect(resolveParentMode({ tab: 'saves', playersCount: 1 })).toEqual({ scope: 'player', tab: 'saves' });
    expect(resolveParentMode({ tab: 'probe', playersCount: 2, allowProbe: true })).toEqual({ scope: 'probe', tab: 'stats' });
    expect(resolveParentMode({ scope: 'probe', playersCount: 0, allowProbe: true })).toEqual({ scope: 'probe', tab: 'stats' });
    expect(resolveParentMode({ tab: 'probe', playersCount: 2, allowProbe: false })).toEqual({ scope: 'player', tab: 'stats' });

    // Пресеты стенда Э6
    expect(resolveStandMode({})).toEqual({ scope: 'player', tab: 'stats' });
    expect(resolveStandMode({ section: 'level' })).toEqual({ scope: 'player', tab: 'level' });
    expect(resolveStandMode({ section: 'danger', step: 'ask' })).toEqual({ scope: 'player', tab: 'danger' });
    expect(resolveStandMode({ fileText: '{"kind":"keykick-club"}' })).toEqual({ scope: 'shared', tab: 'stats' });
    expect(resolveStandMode({ section: 'danger', step: 'clear' })).toEqual({ scope: 'shared', tab: 'stats' });
    expect(resolveStandMode({ section: 'danger', step: 'back' })).toEqual({ scope: 'shared', tab: 'stats' });
    expect(resolveStandMode({ section: 'danger', scroll: 'players' }, { hasBinned: true })).toEqual({ scope: 'shared', tab: 'stats' });
    expect(resolveStandMode({ section: 'probe' })).toEqual({ scope: 'probe', tab: 'stats' });

    // Тёзки в таблице «Что изменится»: у двух «Саша» добавляется клуб, у уникального «Миша» — нет
    const s1 = kid('p-1', 'Саша', { club: { name: 'Фрегат', city: 'Тверь', kit: { body: 0, sleeve: 0, trim: 0, pattern: 0 } } });
    const s2 = kid('p-2', '  саша ', { club: { name: 'Вымпел', city: 'Тверь', kit: { body: 0, sleeve: 0, trim: 0, pattern: 0 } } });
    const m1 = kid('p-3', 'Миша', { club: { name: 'Двор-7', city: 'Тверь', kit: { body: 0, sleeve: 0, trim: 0, pattern: 0 } } });
    const plan: ImportPlan = {
      kind: 'ok',
      add: [s2],
      clash: [{ pid: 'p-1', mine: { name: 'Саша', lesson: null, stars: null, coins: null }, theirs: { name: 'Саша', lesson: null, stars: null, coins: null }, file: s1 }],
      overLimit: false,
      file: { app: '2.0.0', made: '2026-12-25T10:00:00.000Z' },
    };
    const rows = changeRows(plan, [s1, m1], ORDER);
    expect(rows.find((r) => r.pid === 'p-1')?.club).toBe('Фрегат');
    expect(rows.find((r) => r.pid === 'p-2')?.club).toBe('Вымпел');
    expect(rows.find((r) => r.pid === 'p-3')?.club).toBeUndefined();
  });

  it('К5 (075 Т5) однострочность кнопок «Файл и копии игрока» на 1920 (1046 px) и 1024 (940 px)', () => {
    // Ловит: двухколоночное сжатие копий, перенос группы [Сохранить файлом] [Восстановить] [Удалить] на 2-ю строку или отсутствие white-space: nowrap.
    const copiesVue = readFileSync(new URL('../../src/components/parent/ParentCopies.vue', import.meta.url), 'utf8');
    const blocksCss = readFileSync(new URL('../../src/components/parent/blocks.css', import.meta.url), 'utf8');
    const screenVue = readFileSync(new URL('../../src/screens/parent/ParentScreen.vue', import.meta.url), 'utf8');

    // Вкладка saves одноколоночная (без .pa-cols), в ParentCopies есть group.sub, прежнее имя и .pa-copy-row / .pa-copy-acts с nowrap
    expect(copiesVue).toContain('group.sub');
    expect(copiesVue).toContain('t.prevName');
    expect(copiesVue).toContain('class="pa-copy-row"');
    expect(copiesVue).toContain('class="pa-copy-acts"');
    expect(blocksCss).toMatch(/\.pa-copy-row\s*\{[^}]*flex-wrap:\s*nowrap/);
    expect(blocksCss).toMatch(/\.pa-copy-acts\s*\{[^}]*white-space:\s*nowrap/);
    expect(screenVue).toContain("import { ProbeBlock } from '../probe/lazy'");

    // Геометрическая проверка строки копии на 1920 (ширина 1046 px) и 1024 (ширина 940 px) через findWrappedButtonRows
    for (const rowWidth of [1046, 940]) {
      const btnWidths = [164, 134, 96] as const;
      const gap = 8;
      const totalBtns = btnWidths[0] + btnWidths[1] + btnWidths[2] + gap * 2;
      const actsLeft = rowWidth - totalBtns;
      const labelRight = actsLeft - 12;
      expect(labelRight).toBeGreaterThan(360);
      const buttons = [
        { id: 'Сохранить файлом', left: actsLeft, top: 8, right: actsLeft + btnWidths[0], bottom: 52, width: btnWidths[0], height: 44 },
        { id: 'Восстановить', left: actsLeft + btnWidths[0] + gap, top: 8, right: actsLeft + btnWidths[0] + gap + btnWidths[1], bottom: 52, width: btnWidths[1], height: 44 },
        { id: 'Удалить', left: rowWidth - btnWidths[2], top: 8, right: rowWidth, bottom: 52, width: btnWidths[2], height: 44 },
      ];
      const labels = [
        { id: 'Копия 1', left: 0, top: 21, right: 62, bottom: 39, width: 62, height: 18 },
        { id: 'прежнее имя: Александр · запись 12', left: 74, top: 21, right: labelRight, bottom: 39, width: labelRight - 74, height: 18 },
      ];
      expect(findWrappedButtonRows([{ rowId: `#pa-copies li (${rowWidth}px)`, buttons, labels }])).toEqual([]);
      expect(findMultilineOrClippedButtons(buttons.map((b) => ({ id: b.id, lineTops: [b.top + 13], overflowX: 0 })))).toEqual([]);
    }
  });

  it('К5 (075 Т5 ревью) выбор активного игрока при битом tabPid и изоляция заметок rename / add / restart при смене игрока', async () => {
    // Ловит: пустую личную вкладку при битом session.tabPid и утечку заметок между «Переименовать», «Добавить игрока» и «Начать заново».
    const healthy = [{ pid: 'p1' }, { pid: 'p3' }];
    expect(resolveActivePid(healthy, 'p3', 'p1')).toBe('p3');
    expect(resolveActivePid(healthy, '', 'p2')).toBe('p1'); // p2 битый (нет в healthy) — берём первого здорового p1
    expect(resolveActivePid(healthy, 'p9', 'p3')).toBe('p3');
    expect(resolveActivePid([], '', 'p2')).toBe('');

    const s = setup({});
    const store = s.open(SECTIONS);
    expect(store.savePlayer('p-a', kid('p-a', 'Саша'), null)).toEqual({ ok: true });
    expect(store.saveDevice({ ...newDevice(), rev: 1, players: [{ pid: 'p-a', order: 0 }] }, null)).toEqual({ ok: true });
    const session = createSession({ store, defs: SECTIONS, newPid: () => 'p-b' });
    await session.init({ look: true });
    const ops = useParentOps(session, () => {});

    await ops.add('Миша', 2);
    expect(ops.notes.add).not.toBe('');
    expect(ops.notes.rename).toBe('');
    expect(ops.notes.restart).toBe('');

    await ops.rename('p-a', 'Александр');
    expect(ops.notes.rename).not.toBe('');
    expect(ops.notes.restart).toBe('');

    await ops.restart('p-a', 'Александр');
    expect(ops.notes.restart).not.toBe('');
    expect(ops.notes.rename).not.toBe('');

    ops.clearPlayerNotes();
    expect(ops.notes.rename).toBe('');
    expect(ops.notes.restart).toBe('');
    expect(ops.notes.lesson).toBe('');
    expect(ops.notes.grade).toBe('');
    expect(ops.notes.rule).toBe('');
    expect(ops.notes.copies).toBe('');
    expect(ops.notes.add).not.toBe(''); // общая заметка «Общих» не сбрасывается при смене выбранного игрока
  });

  it('К13 (078 Т6 R1) ParentAttack: сетка 2×2 пресетов строгости на 1920, ровные счётчики объёма и «макс.» у потолка ★★★', () => {
    // Ловит: 3+1 сетку пресетов строгости на 1920, съезд счётчиков custom и двусмысленное «до» вместо «макс.».
    const blocksCss = readFileSync(new URL('../../src/components/parent/blocks.css', import.meta.url), 'utf8');
    expect(blocksCss).toContain('@media (min-width: 1101px)');
    expect(blocksCss).toContain('#pa-attack > .pa-presets { grid-template-columns: repeat(2, minmax(0, 1fr)); }');
    expect(blocksCss).toContain('.pa-vol .pa-rule > span:first-child { min-width: 156px; }');
    expect(ru.parent.attack.presets.ceilingErr).toBe('макс.');
  });
});
