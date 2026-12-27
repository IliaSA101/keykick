/**
 * Охрана входа (063 design §1–2, К9): чистая функция `enter`; значения ключей v1 не читаются (З5). У каждого теста строка «Ловит:».
 */
import { describe, expect, it, vi } from 'vitest';
import { hasV1Keys } from '../../src/app/players/v1';
import { createKeyValue } from '../../src/app/save/storage';
import { enter, type EntryInput } from '../../src/engine/players/entry';
import { createPlayer } from '../../src/engine/save/envelope';
import { SECTIONS } from '../../src/app/save/sections';
import { buildPlayerCards, lessonNumberOf, pluralRu, safeBackPath } from '../../src/app/players/cards';
import { buildSplashCards, pickSplashPlayer } from '../../src/screens/start/splashModel';
import { resolveStartMode } from '../../src/engine/club/start';
import { ru } from '../../src/i18n/ru';
import { MemStorage } from '../fixtures/storageKit';

const base = (over: Partial<EntryInput> = {}): EntryInput => ({
  device: 'ok',
  players: ['a'],
  tabPid: 'a',
  player: 'ok',
  pack: 'ok',
  route: '#/home',
  crash: false,
  ...over,
});

describe('охрана входа (К9)', () => {
  it('К9: устройства нет (первый вход, стёрто Safari) — на #/start; на нём же — остаёмся', () => {
    // Ловит: первый вход попадает в пустой Дом (З2) или зацикливается на #/start.
    expect(enter(base({ device: 'absent', players: [], tabPid: undefined, player: 'none' }))).toEqual({ kind: 'go', to: '#/start' });
    expect(enter(base({ device: 'absent', players: [], tabPid: undefined, player: 'none', route: '#/start' }))).toEqual({ kind: 'stay' });
    expect(enter(base({ device: 'denied', players: [], tabPid: undefined, player: 'none' }))).toEqual({ kind: 'go', to: '#/start' });
    expect(enter(base({ players: [], tabPid: undefined, player: 'none' }))).toEqual({ kind: 'go', to: '#/start' });
  });

  it('К9: двое игроков и вкладка без выбора — #/who; один игрок — выбрать его; pid не из списка — как пустой', () => {
    // Ловит: ребёнок попадает в чужой клуб без вопроса «Кто играет?» (ТЗ-12.10); `tabPid` удалённого игрока ведёт в никуда.
    const two = { players: ['a', 'b'], tabPid: undefined, player: 'none' as const };
    expect(enter(base(two))).toEqual({ kind: 'go', to: '#/who' });
    expect(enter(base({ ...two, route: '#/who' }))).toEqual({ kind: 'stay' });
    expect(enter(base({ ...two, tabPid: 'zzz' }))).toEqual({ kind: 'go', to: '#/who' });
    expect(enter(base({ tabPid: undefined, player: 'none' }))).toEqual({ kind: 'choose', pid: 'a' });
    expect(enter(base({ ...two, tabPid: 'b' }))).toEqual({ kind: 'choose', pid: 'b' });
    expect(enter(base({ players: ['a', 'b'], tabPid: 'b' }))).toEqual({ kind: 'stay' });
  });

  it('К9: #/parent — всегда, при любом состоянии сохранения и пакета', () => {
    // Ловит: родитель не может открыть страницу выгрузки, когда сохранение битое/новее/пустое (тогда она нужнее всего).
    for (const device of ['absent', 'broken', 'newer', 'denied', 'ok'] as const) {
      expect(enter(base({ device, route: '#/parent', pack: 'offline', player: 'none', tabPid: undefined }))).toEqual({ kind: 'stay' });
    }
    expect(enter(base({ device: 'broken', route: '#/parent?tab=file' }))).toEqual({ kind: 'stay' });
  });

  it('К9: crash — поверх всего, даже поверх #/parent', () => {
    // Ловит: «что-то сломалось» прячется за экраном, который сам сломан.
    expect(enter(base({ crash: true }))).toEqual({ kind: 'crash' });
    expect(enter(base({ crash: true, route: '#/parent' }))).toEqual({ kind: 'crash' });
  });

  it('К9: устройство broken/newer и игрок broken — «позови взрослого»; newer и busy у игрока — вход есть', () => {
    // Ловит: битый клуб открывается как пустой (затирание) или newer-игрок выгнан вместо просмотра (063-Р15, Р16).
    expect(enter(base({ device: 'broken', players: [], tabPid: undefined, player: 'none' }))).toEqual({ kind: 'help', why: 'device-broken' });
    expect(enter(base({ device: 'newer', players: [], tabPid: undefined, player: 'none' }))).toEqual({ kind: 'help', why: 'device-newer' });
    expect(enter(base({ player: 'broken' }))).toEqual({ kind: 'help', why: 'player-broken' });
    expect(enter(base({ player: 'newer' }))).toEqual({ kind: 'stay' });
    expect(enter(base({ player: 'busy' }))).toEqual({ kind: 'stay' });
  });

  it('К9: пакет не ok — экран ошибки пакета, не пустой Дом; на #/start и #/who пакет не нужен', () => {
    // Ловит: без сети Дом рисуется пустым; первый запуск ждёт пакет, которого ему не нужно.
    for (const pack of ['loading', 'offline', 'forbidden', 'bad', 'shell-old'] as const) {
      expect(enter(base({ pack }))).toEqual({ kind: 'pack', state: pack });
    }
    expect(enter(base({ pack: 'offline', route: '#/who', players: ['a', 'b'] }))).toEqual({ kind: 'stay' });
    expect(enter(base({ pack: 'offline', device: 'absent', players: [], tabPid: undefined, player: 'none', route: '#/start' }))).toEqual({ kind: 'stay' });
  });

  it('К13 (072 Т36): пустой адрес и #/ остаются на живой заставке П17 и для игрока, и для чистого устройства; сбой и телефон — выше', () => {
    // Ловит: заставка #/ перенаправляется на /home или /start, мешая Э9.01/Э9.02 и клику по логотипу.
    expect(enter(base({ route: '' }))).toEqual({ kind: 'stay' });
    expect(enter(base({ route: '#/' }))).toEqual({ kind: 'stay' });
    expect(enter(base({ device: 'absent', players: [], tabPid: undefined, player: 'none', route: '#/' }))).toEqual({ kind: 'stay' });
    expect(enter(base({ device: 'broken', players: [], tabPid: undefined, player: 'none', route: '#/' }))).toEqual({ kind: 'help', why: 'device-broken' });
    expect(enter(base({ phone: true, route: '#/' }))).toEqual({ kind: 'go', to: '#/phone' });
    expect(enter(base({ crash: true, route: '#/' }))).toEqual({ kind: 'crash' });
  });
});

describe('живая заставка входа П17 (072 Т36)', () => {
  it('К13 072 Т36: карточка заставки выбирает lastPid с надетой формой и звёздами; без игроков — null (Э9.02)', () => {
    // Ловит: на Э9.01 показан не последний игрок, потерян wornLook/звёзды или чистое устройство Э9.02 падает на пустом списке.
    const p1 = createPlayer({ pid: 'p1', name: 'Саша' }, SECTIONS);
    const p2 = createPlayer({ pid: 'p2', name: 'Миша' }, SECTIONS);
    const p2Course = { ...(p2.sections['course:ru']!.data as { lessons: Record<string, { stars: number }> }), lessons: { 'ru.yard.ao': { stars: 3 }, 'ru.yard.vl': { stars: 2 } } };
    p2.sections['course:ru'] = { ...p2.sections['course:ru']!, data: p2Course };
    const dev = { kind: 'keykick-device' as const, fmt: 1, rev: 3, players: [{ pid: 'p1', order: 0 }, { pid: 'p2', order: 1 }], uiLang: 'ru', sound: {}, parent: { gate: 'none' }, lastPid: 'p2' };

    const cards = buildSplashCards(dev, [p2, p1]);
    expect(cards.map((c) => c.pid)).toEqual(['p1', 'p2']);
    const active = pickSplashPlayer(dev, cards);
    expect(active?.pid).toBe('p2');
    expect(active?.stars).toBe(5);
    expect(active?.look.kit).toBeDefined();
    expect(pickSplashPlayer(dev, cards, 'p1')?.pid).toBe('p1');
    expect(pickSplashPlayer({ ...dev, lastPid: 'missing' }, cards)?.pid).toBe('p1');
    expect(pickSplashPlayer(null, [])).toBeNull();
  });

  it('К13 072 Т52: карточки П16 #/who отдают спину формы, лицо тренера, номер урока, безопасный возврат и склонение мест', () => {
    // Ловит: на П16 пропадают имя/номер на спине, аватар тренера или номер урока; safeBackPath уводит на #/parent или внешнюю ссылку; неверное склонение мест.
    const p1 = createPlayer({ pid: 'p1', name: 'Саша' }, SECTIONS);
    const club = p1.sections.club!.data as Record<string, unknown>;
    p1.sections.club = { ...p1.sections.club!, data: { ...club, name: 'Фрегат', backName: 'Саша', backNumber: 10, coach: 'veteran' } };
    const course = p1.sections['course:ru']!.data as { current: string; lessons: Record<string, { stars: number }> };
    p1.sections['course:ru'] = { ...p1.sections['course:ru']!, data: { ...course, current: 'ru.yard.l3', lessons: { 'ru.yard.ao': { stars: 3 }, 'ru.yard.vl': { stars: 2 } } } };

    const cards = buildPlayerCards(null, [p1], ['ru.yard.ao', 'ru.yard.vl', 'ru.yard.l3']);
    expect(cards[0]?.back).toEqual({ name: 'Саша', number: 10 });
    expect(cards[0]?.coachAvatar).toBe('coachFaceVeteran');
    expect(cards[0]?.lessonNo).toBe(3);
    expect(lessonNumberOf({ lessons: { a: { stars: 3 }, b: { stars: 1 } } })).toBe(3);
    expect(lessonNumberOf({ current: 'ru.yard.vl', lessons: {} }, ['ru.yard.ao', 'ru.yard.vl'])).toBe(2);

    expect(safeBackPath('/', false)).toBe('/');
    expect(safeBackPath('/home', true)).toBe('/home');
    expect(safeBackPath('/map?tab=1', true)).toBe('/map?tab=1');
    expect(safeBackPath('/who', true)).toBe('/home');
    expect(safeBackPath('/parent', true)).toBe('/home');
    expect(safeBackPath('//evil.example', false)).toBe('/');
    expect(safeBackPath(undefined, true)).toBe('/home');
    expect(safeBackPath(undefined, false)).toBe('/');

    const forms = ['место', 'места', 'мест'] as const;
    expect([1, 2, 4, 5, 11, 14, 16].map((n) => pluralRu(n, forms))).toEqual(['место', 'места', 'места', 'мест', 'мест', 'мест', 'мест']);
  });
});

describe('«Открой на компьютере» в охране входа (К14, 059-В7)', () => {
  it('К14: телефон — на #/phone с любого адреса, раньше родителя и первого запуска; сбой — впереди телефона', () => {
    // Ловит: ребёнок с телефона попадает в #/start или на Дом, родитель — на #/parent без клавиатуры; окно сбоя прячется за заглушкой.
    for (const route of ['#/home', '#/start', '#/who', '#/parent', '#/parent?tab=x', '#/match', '']) {
      expect(enter(base({ phone: true, route })), route).toEqual({ kind: 'go', to: '#/phone' });
    }
    expect(enter(base({ phone: true, device: 'absent', players: [], tabPid: undefined, player: 'none', route: '#/home' }))).toEqual({ kind: 'go', to: '#/phone' });
    expect(enter(base({ phone: true, device: 'newer', route: '#/home' }))).toEqual({ kind: 'go', to: '#/phone' });
    expect(enter(base({ phone: true, route: '#/phone' }))).toEqual({ kind: 'stay' });
    expect(enter(base({ phone: true, crash: true }))).toEqual({ kind: 'crash' });
  });

  it('К14: на компьютере #/phone ведёт домой (планшет повернули, подключили клавиатуру), остальные адреса — как были', () => {
    // Ловит: застрявшая на экране «Открой на компьютере» вкладка после того, как устройство стало компьютером.
    expect(enter(base({ route: '#/phone' }))).toEqual({ kind: 'go', to: '#/home' });
    expect(enter(base({ phone: false, route: '#/phone' }))).toEqual({ kind: 'go', to: '#/home' });
    expect(enter(base({ phone: false, route: '#/home' }))).toEqual({ kind: 'stay' });
    expect(enter(base({ route: '#/parent' }))).toEqual({ kind: 'stay' });
  });
});

describe('ключи v1 (К9, З5)', () => {
  it('К9: следы v1 ищутся по именам ключей `keykick.*`; значения не читаются, ключи v2 не в счёт', () => {
    // Ловит: загрузка читает значение v1-ключа (импорт v1 запрещён 059-В2) или принимает `keykick2.*` за v1.
    const mem = new MemStorage();
    const kv = createKeyValue(mem);
    const read = vi.spyOn(kv, 'read');
    const getItem = vi.spyOn(mem, 'getItem');
    expect(hasV1Keys(kv)).toBe(false);
    mem.map.set('keykick2.device', '{}');
    mem.map.set('keykick2-next.player.a', '{}');
    expect(hasV1Keys(kv)).toBe(false);
    mem.map.set('keykick.save', '{"v1":1}');
    expect(hasV1Keys(kv)).toBe(true);
    expect(read).not.toHaveBeenCalled();
    expect(getItem).not.toHaveBeenCalled();
    mem.failRead = true;
    expect(hasV1Keys(kv)).toBe(true);
  });
});

describe('достройка пустого профиля на #/start и подпись на #/who (К8, 074 Т8)', () => {
  it('К8: пустой профиль без create=1 достраивается в активный pid без дубля; create=1 создаёт нового; ru.players.noClub задан', () => {
    // Ловит: достройка профиля с пустым клубом создаёт дубль через session.create или показывает лишнее окно «Новый клуб».
    const activeEmpty = { pid: 'p2', name: 'Даня', clubName: '', grade: 4 };
    const completeMulti = resolveStartMode({
      create: false,
      active: activeEmpty,
      playersCount: 2,
    });
    expect(completeMulti).toEqual({
      completePid: 'p2',
      step: 'club',
      backName: 'Даня',
      grade: 4,
      cancelTo: '/who',
    });

    const completeSingle = resolveStartMode({
      create: false,
      active: { pid: 'p1', name: 'Саша', clubName: '', grade: null },
      playersCount: 1,
    });
    expect(completeSingle).toEqual({
      completePid: 'p1',
      step: 'club',
      backName: 'Саша',
      grade: null,
      cancelTo: '/',
    });

    const creatingNew = resolveStartMode({
      queryStep: 'club',
      create: true,
      active: activeEmpty,
      playersCount: 2,
      from: '/who',
    });
    expect(creatingNew).toEqual({
      completePid: null,
      step: 'club',
      backName: '',
      grade: null,
      cancelTo: '/who',
    });

    const firstDevice = resolveStartMode({ create: false, playersCount: 0 });
    expect(firstDevice).toEqual({
      completePid: null,
      step: 'new',
      backName: '',
      grade: null,
      cancelTo: null,
    });

    expect(ru.players.noClub).toBe('Клуб ещё не создан');
  });
});
