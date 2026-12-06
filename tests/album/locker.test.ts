/**
 * Бутсы: любая своя пара (071 Т8, ТЗ-3.15, 049-Р13): выбор в разделе `album`, Дом и Раздевалка берут надетую пару из одного места.
 * У каждого теста строка «Ловит:» — какую поломку он видит.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { feetOf, lockerOf, teamOf } from '../../src/app/home/team';
import { wornOf } from '../../src/app/base/play';
import { kitOf, prizeOf } from '../../src/engine/album/kit';
import { bootPairs, lockerWearBoots, wornBoots } from '../../src/engine/album/locker';
import { KIT_IDS } from '../../src/engine/album/order';
import { albumDef } from '../../src/engine/album/section';
import { clubDef, type ClubKit } from '../../src/engine/club/section';
import { insetOf, sceneInsetOf } from '../../src/components/home/geometry';

const BOUGHT = ['boots-yard', 'boots-box'];

describe('бутсы: своя пара (071 Т8)', () => {
  it('Ловит: надел кубковую — Дом в дворовых', () => {
    // Ловит: кубковая пара не доходит до Дома (ноги остаются «коробкой») или падает в кеды; пары кубка в спрайтах нет — игроки в «дворовых».
    const a = { ...albumDef.empty(), boots: 'cup' as const };
    expect(wornBoots(BOUGHT, a.boots, true)).toBe('cup');
    expect(feetOf(BOUGHT, 'cup')).toBe('b');
    expect(teamOf(9, BOUGHT, 1, true, 'cup').map((p) => p.file)).toEqual(teamOf(9, BOUGHT, 1, true, 'yard').map((p) => p.file));
    expect(lockerOf(BOUGHT, 'cup').find((p) => p.key === 'locker-floor')?.filter).toContain('grayscale');
  });

  it('Ловит: надел кеды при купленной «коробке» — Дом остался в зелёных', () => {
    const a = { ...albumDef.empty(), boots: 'basic' as const };
    expect(feetOf(BOUGHT, wornBoots(BOUGHT, a.boots))).toBe('s');
    expect(feetOf(BOUGHT, wornBoots(BOUGHT, null))).toBe('x'); // не выбрана — лучшая купленная, как до выбора
  });

  it('Ловит: чужой, несобранный или неизвестный id пары роняет вид или надевается', () => {
    expect(wornBoots(BOUGHT, 'cup', false)).toBe('box'); // титула нет — кубковой пары нет
    expect(wornBoots([], 'box', false)).toBe('basic'); // не куплена
    expect(wornBoots(BOUGHT, 'neon-pink', true)).toBe('box');
    expect(wornBoots(BOUGHT, 42, true)).toBe('box');
    expect(bootPairs([], null, true).map((b) => b.id)).toEqual(['basic', 'cup']);
    expect(lockerWearBoots(albumDef.empty(), [], false, 'cup').ok).toBe(false);
  });

  it('Ловит: повторное «Надеть» пишет второй раз; новая пара не меняет остальной альбом', () => {
    const a = { ...albumDef.empty(), packs: 3, shown: 3 };
    const r = lockerWearBoots(a, BOUGHT, false, 'yard');
    expect(r).toMatchObject({ ok: true, changed: true, album: { ...a, boots: 'yard' } });
    expect(lockerWearBoots(r.album, BOUGHT, false, 'yard').changed).toBe(false);
    // явный выбор пишется и когда пара совпадает с «лучшей купленной»: выбор переживает покупку новой пары (071-Р43)
    const best = lockerWearBoots(a, BOUGHT, false, 'box');
    expect(best).toMatchObject({ ok: true, changed: true, album: { ...a, boots: 'box' } });
    expect(lockerWearBoots(best.album, BOUGHT, false, 'box').changed).toBe(false);
    expect(wornBoots([...BOUGHT], best.album.boots, false)).toBe('box');
  });

  it('Ловит: Раздевалка Дома без слоя «без бутс» или пара на ступеньке; «коробка» без покупки на полке', () => {
    expect(lockerOf([]).map((p) => p.key)).toEqual(['locker-bare']);
    expect(lockerOf(['boots-yard']).map((p) => p.key)).toEqual(['locker-bare', 'locker-floor']);
    expect(lockerOf(BOUGHT).map((p) => p.key)).toEqual(['locker-bare', 'locker-floor', 'locker-shelf']);
  });
});

describe('albumDef.check: поле boots (071 Т8)', () => {
  it('Ловит: чужой не-id браковал бы раздел не так, а старая запись без поля — вовсе', () => {
    // не-id (число) — отказ по `boots`; чужой, но похожий на id — пропуск (читатели сведут к `null`); нет поля — пропуск
    const ok = { packs: 0, shown: 0, worn: null, prize: [] };
    expect(albumDef.check({ ...ok, boots: 42 })).toEqual(['boots']);
    expect(albumDef.check({ ...ok, boots: 'neon-pink' })).toEqual([]);
    expect(albumDef.check(ok)).toEqual([]);
    expect(albumDef.check({ ...ok, boots: null })).toEqual([]);
  });
});

describe('071-М1.1: широкая сцена Раздевалки и Базы (4.20/4.22)', () => {
  it('071-М1.1-К3 на 1024, 1920×1080 и 1920×920 картинка шкафчика без боковой полосы до 1146, дальше — по центру', () => {
    // Ловит: боковая полоса на обычных окнах (шкаф сдвинулся) или её нет на 1920×920 (шкаф растёт на 15 %, нижняя полка срезана).
    expect(sceneInsetOf(1024)).toBe(0);
    expect(sceneInsetOf(1137.7778)).toBe(0);
    for (const W of [1335, 1517]) {
      const inset = sceneInsetOf(W);
      expect(inset).toBeCloseTo((W - 1920 * (640 / 1072)) / 2, 6);
      expect(W - 2 * inset).toBeCloseTo(1146.27, 1); // рабочая сцена — картинка 1920×1072 по высоте 640 целиком
    }
  });

  it('071-М1.1-К4 фон Базы: полоса только шире 1422 px (2560×1080), на 1920×920 и ниже её нет', () => {
    // Ловит: размытая основа поверх обычной картинки Базы или тёмные полосы по бокам на 2560×1080.
    const BG_W = (640 * 1.25 * 1920) / 1080;
    expect(insetOf(1024, BG_W)).toBe(0);
    expect(insetOf(1335, BG_W)).toBe(0);
    expect(insetOf(1517, BG_W)).toBeCloseTo((1517 - BG_W) / 2, 6);
    expect(insetOf(BG_W + 0.4, BG_W)).toBe(0); // ошибка округления — не широкая сцена
  });
});

describe('Ц2.2: клик по «Назад · Esc» и монетам в PlayersView (п. 3а)', () => {
  it('К13 Ловит: .players перекрывает ScreenHead (.kb-head на 46..86 px) или сдвинул лестницу/карточки', () => {
    const playersVue = readFileSync(new URL('../../src/screens/album/PlayersView.vue', import.meta.url), 'utf8');
    const lockerVue = readFileSync(new URL('../../src/screens/album/LockerScreen.vue', import.meta.url), 'utf8');
    // .players начинается с top: 96px (шапка .kb-head занимает 46..86px), внутренние координаты сдвинуты ровно на -96px
    expect(playersVue).toMatch(/\.players\s*\{[^}]*top:\s*96px;/);
    expect(playersVue).not.toMatch(/\.players\s*\{[^}]*inset:\s*0/);
    expect(playersVue).toMatch(/\.lad\s*\{[^}]*top:\s*8px;/);
    expect(playersVue).toMatch(/\.pad\s*\{[^}]*top:\s*66px;/);
    // в режиме players чип шапки вызывает onChip → leavePlayers, а PlayersView получает надетую форму worn.kit
    expect(lockerVue).toMatch(/<ScreenHead[\s\S]*?@chip="onChip"/);
    expect(lockerVue).toMatch(/if\s*\(mode\.value\s*===\s*'players'\)\s*leavePlayers\(\)/);
    expect(lockerVue).toMatch(/<PlayersView[\s\S]*?:kit="worn\.kit"/);
  });
});

describe('Ц2.2: wornOf — надетая форма из разделов сеанса', () => {
  const clubKit: ClubKit = { pattern: 'plain', body: '#2f9a27', sleeves: '#ffffff', trim: '#ffffff' };
  const makeSections = (worn: string | null) => ({
    club: { data: { ...clubDef.empty(), kit: clubKit } },
    album: { data: { ...albumDef.empty(), worn } },
  });

  it('К13 Ловит: wornOf игнорирует album.worn (призовая или альбомная форма) или не возвращает club.kit при пустом worn', () => {
    const prizeKit = prizeOf('p-turq')!.kit!;
    expect(wornOf(makeSections('p-turq')).kit).toEqual(prizeKit);
    const albumId = KIT_IDS[0]!;
    expect(wornOf(makeSections(albumId)).kit).toEqual(kitOf(albumId)!.kit);
    expect(wornOf(makeSections(null)).kit).toEqual(clubKit);
    expect(wornOf({ club: { data: { ...clubDef.empty(), kit: clubKit } } }).kit).toEqual(clubKit);
  });
});
