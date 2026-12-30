/** Музей клуба (067 Т11, 068 Т11, 075 Т6): вид полок, живая витрина стадиона и фотоальбом «Как строили „Коробку“». */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { createServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSSRApp, h, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import yard from '../../src/content/yard.json';
import { photoTransformOf } from '../../src/app/home/scene';
import {
  albumInputOf,
  albumKey,
  albumSceneOf,
  albumShopChipsOf,
  albumStepsOf,
  cupWonOf,
  itemStepOf,
  museumDataOf,
  museumEscAction,
} from '../../src/app/museum/provide';
import type { ClubKit } from '../../src/engine/club/section';
import { emptyCup } from '../../src/engine/cup';
import type { HomeInput } from '../../src/engine/home';
import { LEAGUES } from '../../src/engine/nav/leagues';
import { VIDEOS_TOTAL, museumView, papersShelf, videosOpen } from '../../src/engine/museum';
import { styleLineCount } from '../guards/arch-v2.test';

const ids = yard.catalog.map((c) => c.id);
const none = { videos: 0, cupWon: false };

describe('Музей: полки', () => {
  it('067 Т11 §6 пустой поставщик: ничего не куплено, «0 из 4», все кубки лиг — силуэты', () => {
    const v = museumView([], none);
    expect(v).toEqual({ bought: 0, boughtOf: ids.length, videos: 0, videosOf: VIDEOS_TOTAL, leagues: LEAGUES.map((id) => ({ id, won: false })) });
  });

  it('067 Т11 §6 покупки считаются по каталогу: чужой id и повтор не прибавляют', () => {
    expect(museumView([ids[0]!, ids[0]!, '?нет такой', ids[1]!], none).bought).toBe(2);
    expect(museumView(ids, none).bought).toBe(ids.length);
  });

  it('067 Т11 §6 Кубок двора взят — золотая только первая ячейка («Двор»), остальные лиги — силуэты', () => {
    const l = museumView([], { videos: 0, cupWon: true }).leagues;
    expect(l.map((x) => x.id)).toEqual([...LEAGUES]);
    expect(l[0]!.id).toBe('yard');
    expect(l.map((x) => x.won)).toEqual([true, false, false, false, false, false]);
  });

  it('067 Т11 §6 роликов не больше четырёх и не меньше нуля; дробное режется', () => {
    expect(museumView([], { videos: 9, cupWon: false }).videos).toBe(VIDEOS_TOTAL);
    expect(museumView([], { videos: -2, cupWon: false }).videos).toBe(0);
    expect(museumView([], { videos: 2.9, cupWon: false }).videos).toBe(2);
  });
});

describe('Музей: газеты и ролики (068 Т11)', () => {
  it('068-Т11-К3 стенд газет: восемь ячеек, вышедшие — миниатюры, метка «свежий» только на вышедшем и одном', () => {
    // Ловит: меньше восьми ячеек, «свежий» на не вышедшем выпуске и пустой стенд, у которого есть «последний» выпуск.
    const none = papersShelf([], 3);
    expect(none.cells).toHaveLength(8);
    expect(none).toMatchObject({ have: 0, of: 8, last: null });
    expect(none.cells.some((c) => c.fresh)).toBe(false);
    const s = papersShelf([1, 2, 3, 4, 5], 5);
    expect(s.cells.map((c) => c.have)).toEqual([true, true, true, true, true, false, false, false]);
    expect(s.cells.filter((c) => c.fresh).map((c) => c.n)).toEqual([5]);
    expect(s).toMatchObject({ have: 5, last: 5 });
  });

  it('068-Т11-К4 края стенда: чужой номер и повтор не считаются; свежего нет — метки нет', () => {
    // Ловит: выпуск 9 или 0 в счёте «N из 8» и двойной счёт повторного номера.
    expect(papersShelf([2, 2, 9, 0], null)).toMatchObject({ have: 1, last: 2 });
    expect(papersShelf([1, 2], null).cells.some((c) => c.fresh)).toBe(false);
  });

  it('К5 (074 Т5, 068-Т11-К5, 078 М6) ролики: 5 серий по порогам [8, 11, 25, 33] + золотой Кубок без пересечения с газетами', () => {
    // Ловит: смещение порогов 5-серийной видеохроники или пересечение видео с уроками выхода газет [6, 10, 15, 22].
    expect(VIDEOS_TOTAL).toBe(5);
    expect(videosOpen(1, false)).toBe(0);
    expect(videosOpen(7, false)).toBe(0);
    expect(videosOpen(8, false)).toBe(1);
    expect(videosOpen(10, false)).toBe(1);
    expect(videosOpen(11, false)).toBe(2);
    expect(videosOpen(24, false)).toBe(2);
    expect(videosOpen(25, false)).toBe(3);
    expect(videosOpen(32, false)).toBe(3);
    expect(videosOpen(33, false)).toBe(4);
    expect(videosOpen(33, true)).toBe(VIDEOS_TOTAL);
    expect(videosOpen(99, true)).toBe(VIDEOS_TOTAL);
  });
});

describe('Музей: данные поставщика по титулу Кубка', () => {
  it('К5 (074 Т5, 068-Т11-К6) серебро — не победа: кубок не взят и роликов не больше четырёх; золото — пятый ролик', () => {
    // Ловит: серебряный финал, открывающий золотой зал и 5-й ролик за кубок (038-Р10, 074-Р6).
    const cup = (title: 'gold' | 'silver' | null) => ({ ...emptyCup(), title });
    for (const cur of [1, 17, 33, 99]) {
      const silver = museumDataOf(cup('silver'), cur);
      expect(silver.cupWon).toBe(false);
      expect(silver.videos).toBeLessThanOrEqual(4);
      expect(museumDataOf(cup(null), cur)).toEqual(silver);
      expect(museumDataOf(cup('gold'), cur).videos).toBe(silver.videos + 1);
    }
    expect(cupWonOf(cup('gold'))).toBe(true);
    expect(museumView([], museumDataOf(cup('gold'), 33)).videos).toBe(VIDEOS_TOTAL);
  });
});

describe('К6 (075 Т6): живая витрина стадиона и фотоальбом «Как строили „Коробку“»', () => {
  const allStars = Object.fromEntries(Array.from({ length: 32 }, (_, i) => [i + 1, 3]));
  const baseInput: HomeInput = {
    cur: 33,
    day: 20,
    matchesToday: 2,
    played: 40,
    stars: allStars,
    best: 140,
    coins: 300,
    fans: 26000,
    bought: ids,
    boots: 'box',
    friendly: false,
    round: null,
    end: true,
    region: false,
    pause5: false,
    extras: { papers: 8, paperDay: 20, emblemN: 10 },
  };
  const redKit: ClubKit = { pattern: 'solid', body: '#c92a2a', sleeves: '#ffffff', trim: '#ffffff' };
  const greenKit: ClubKit = { pattern: 'solid', body: '#239b56', sleeves: '#ffffff', trim: '#f4c24a' };

  it('К13 / К6: albumSceneOf передаёт decorOf(kit) (ТАБУ на красных флагах), фильтрует bought по from и отключает showSoon', () => {
    // Ловит: звезду gold-*-8 на красных/бордовых флагах (ТАБУ!), утечку поздних покупок на ранние ступени и призраков ghost/team-o на фото.
    const red8 = albumSceneOf(8, baseInput, redKit, true, 1);
    const green8 = albumSceneOf(8, baseInput, greenKit, true, 1);
    const keysOf = (s: typeof red8) => [...s.under, ...s.over].map((p) => p.key);
    expect(keysOf(green8)).toContain('gold8');
    expect(keysOf(red8)).not.toContain('gold8');
    expect(keysOf(red8)).toContain('gold1');

    // День 1 · Пустырь (step = 0): ни одной покупки Лавки, ни золота, ни контуров будущих игроков.
    const day1 = albumSceneOf(0, baseInput, greenKit, true, 1);
    expect(day1.base).toBe('art/home/base-0.webp');
    expect(day1.ghost).toBeNull();
    expect(keysOf(day1).filter((k) => k.startsWith('item-') || k === 'seats' || k.startsWith('gold'))).toEqual([]);
    expect(day1.team.some((p) => /team-o/.test(p.file))).toBe(false);

    // Ступень 2 (разметка, from ≤ 6..9): наклейка (from 3) и круг (from 6) видны, сиденья (from 10) и растяжка (from 25) отфильтрованы.
    const step2 = albumSceneOf(2, baseInput, greenKit, true, 1);
    expect(step2.base).toBe('art/home/base-2.webp');
    expect(step2.ghost).toBeNull();
    expect(keysOf(step2)).toContain('item-sticker');
    expect(keysOf(step2)).toContain('item-circle');
    expect(keysOf(step2)).not.toContain('seats');
    expect(keysOf(step2)).not.toContain('item-banner');
    expect(step2.team.some((p) => /team-o/.test(p.file))).toBe(false);

    // Тумблер «Покупки Лавки: выкл» (withShop = false): убирает все вещи Лавки, сохраняя ступень и позолоту.
    const noShop8 = albumSceneOf(8, baseInput, greenKit, false, 1);
    expect(noShop8.base).toBe('art/home/base-8.webp');
    expect(keysOf(noShop8).filter((k) => k.startsWith('item-') || k === 'seats')).toEqual([]);
    expect(keysOf(noShop8)).toContain('gold1');
  });

  it('К13 / К6: photoTransformOf симметрично держит оба ворота вокруг оси поля x = 960 в витрине, ТВ .tvs и при fullScene = false', () => {
    // Ловит: старый сдвиг вправо (593…1479), срезавший левые ворота x = 535, или пустые поля на экране ТВ 4:3.
    for (const [w, h] of [[226.36, 130.16], [58.93, 45.01], [640, 368]] as const) {
      const { left, top, k } = photoTransformOf(w, h);
      expect(left + 960 * k).toBeCloseTo(w / 2, 3);
      const leftGoalMargin = left + 535 * k;
      const rightGoalMargin = w - (left + 1383 * k);
      expect(leftGoalMargin).toBeGreaterThan(0);
      expect(rightGoalMargin).toBeGreaterThan(0);
      expect(Math.abs(leftGoalMargin - rightGoalMargin)).toBeLessThan(k * 3);
      expect(top).toBeLessThanOrEqual(0);
      expect(top + 1072 * k).toBeGreaterThanOrEqual(h - 1e-6);
    }
  });

  it('К4 (076 Т4b): photoTransformOf(778, 432, true) показывает всю ширину панорамы 1920×1072 без боковой обрезки', () => {
    // Ловит: обрезку Раздевалки, Школы, Базы и Музея в фотоальбоме по узкому PHOTO_CROP или пустые поля.
    const { left, top, k } = photoTransformOf(778, 432, true);
    expect(k).toBeCloseTo(Math.max(778 / 1920, 432 / 1072), 6);
    expect(left).toBeCloseTo(0, 6);
    expect(left + 1920 * k).toBeCloseTo(778, 4);
    expect(top).toBeCloseTo((432 - 1072 * k) / 2, 6);
    expect(top).toBeLessThanOrEqual(0);
    expect(top + 1072 * k).toBeGreaterThanOrEqual(432 - 1e-6);
    // по умолчанию остаётся крупный план ворот для MuseumStadium и ТВ
    expect(photoTransformOf(778, 432).k).toBeGreaterThan(k);
  });

  it('К13 / К6: лента вех 0…built, чипы покупок Лавки, навигация ← / → и защита Esc при открытом фотоальбоме', () => {
    // Ловит: выброс из Музея в Дом по Esc при открытом фотоальбоме (!albumOn.value), второй <HomeScene> в модалке или перерост <style> в HomeScene.vue.
    expect(albumStepsOf(0).map((s) => s.step)).toEqual([0]);
    expect(albumStepsOf(0)[0]?.title).toBe('День 1 · Пустырь');
    expect(albumStepsOf(4).map((s) => s.step)).toEqual([0, 1, 2, 3, 4]);
    expect(albumStepsOf(10)).toHaveLength(11);
    expect(albumStepsOf(10)[10]?.title).toContain('«Открытие»');

    const chips = albumShopChipsOf(['banner', '?чужой', 'gate-sticker']);
    expect(chips.map((c) => [c.id, c.step])).toEqual([
      ['gate-sticker', itemStepOf(3)],
      ['banner', itemStepOf(25)],
    ]);
    expect(chips[1]?.step).toBe(7);

    expect(albumKey('ArrowLeft', 0, 5)).toEqual({ kind: 'step', step: 0 });
    expect(albumKey('ArrowLeft', 3, 5)).toEqual({ kind: 'step', step: 2 });
    expect(albumKey('ArrowRight', 5, 5)).toEqual({ kind: 'step', step: 5 });
    expect(albumKey('ArrowRight', 2, 5)).toEqual({ kind: 'step', step: 3 });
    expect(albumKey('Escape', 2, 5)).toEqual({ kind: 'close' });
    expect(albumKey('Enter', 2, 5)).toBeNull();

    expect(museumEscAction({ paperOpen: false, comicOpen: false, videoOpen: false, albumOpen: true })).toBe('ignore');
    expect(museumEscAction({ paperOpen: false, comicOpen: false, videoOpen: false, albumOpen: false })).toBe('home');

    const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
    const museumSrc = src('src/screens/museum/MuseumScreen.vue');
    expect(museumSrc).toContain('!albumOn.value');
    expect(museumSrc).toContain('<MuseumStadium');
    expect(museumSrc).toContain('<MuseumAlbumModal');

    const modalTpl = src('src/screens/museum/MuseumAlbumModal.vue').match(/<template\b[^>]*>([\s\S]*?)<\/template>/)?.[1] ?? '';
    expect(modalTpl.match(/<HomeScene\b/g)).toHaveLength(1);

    const homeSceneSrc = src('src/components/home/HomeScene.vue');
    expect(styleLineCount(homeSceneSrc)).toBeLessThanOrEqual(177);
  });

  it('К13 / К6 / К4 (075 Т6, 076 Т4b): крупная панорама 784×438 с photo-full, перенос 11 вех и 11 чипов и потолок CSS ≤ 180', () => {
    // Ловит: откат рамки к 600 px, потерю photo-full / photoFull, обрезку .milestones/.shop-bar, рост CSS HomeScene или выход в Дом при зажатом Esc.
    const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
    const modal = src('src/screens/museum/MuseumAlbumModal.vue');
    expect(modal).toContain('const PHOTO_W = 784;');
    expect(modal).toContain('const PHOTO_H = 438;');
    expect(modal).toContain('const SCENE_W = PHOTO_W - 6;');
    expect(modal).toContain('const SCENE_H = PHOTO_H - 6;');
    expect(modal).toContain('photo-full');
    expect(styleLineCount(modal)).toBeLessThanOrEqual(180);
    expect(modal.match(/\.photo-frame\s*\{[\s\S]*?\}/)?.[0] ?? '').toContain('box-sizing: border-box');
    expect(modal.match(/\.album-modal\s*\{[\s\S]*?\}/)?.[0] ?? '').toMatch(/padding:\s*5px 16px 6px/);
    expect(modal.match(/\.album-modal\s*\{[\s\S]*?\}/)?.[0] ?? '').toMatch(/gap:\s*4px/);
    expect(modal.match(/\.step-pill\s*\{[\s\S]*?\}/)?.[0] ?? '').toContain('padding: 3px 6px');
    expect(modal.match(/\.step-pill\s*\{[\s\S]*?\}/)?.[0] ?? '').toContain('11.5px');
    expect(modal.match(/\.shop-chips\s*\{[\s\S]*?\}/)?.[0] ?? '').toContain('display: contents');
    for (const sel of ['.milestones', '.shop-bar']) {
      const rule = modal.match(new RegExp(`\\${sel}\\s*\\{[\\s\\S]*?\\}`))?.[0] ?? '';
      expect(rule).toContain('flex-wrap: wrap');
      expect(rule).toContain('justify-content: center');
    }
    const shopBarRule = modal.match(/\.shop-bar\s*\{[\s\S]*?\}/)?.[0] ?? '';
    expect(shopBarRule).not.toContain('min-height:');
    expect(shopBarRule).toContain('gap: 3px 5px');
    expect(shopBarRule).toContain('padding: 4px 10px');
    const homeScene = src('src/components/home/HomeScene.vue');
    expect(homeScene).toContain('photoFull?: boolean;');
    expect(homeScene).toContain('photoTransformOf(props.width, props.photoHeight, Boolean(props.photoFull))');
    expect(styleLineCount(homeScene)).toBeLessThanOrEqual(177);
    const stadium = src('src/screens/museum/MuseumStadium.vue');
    const bhBold = stadium.match(/\.bh b\s*\{[\s\S]*?\}/)?.[0] ?? '';
    const chipRule = stadium.match(/\.chip\s*\{[\s\S]*?\}/)?.[0] ?? '';
    expect(bhBold).toContain('font-size: 12px');
    expect(bhBold).toContain('letter-spacing: -0.2px');
    expect(chipRule).toContain('font-size: 11px');
    expect(chipRule).toContain('padding: 2px 6px');
    expect(src('src/screens/museum/MuseumScreen.vue')).toContain('!e.repeat');
    expect(modal).toContain('if (!withShop.value) pickedId.value = null;');
    const hist = albumInputOf(5, { ...baseInput, stars: { 1: 3, 20: 3, 32: 3 } }, true);
    expect(hist.stars[1]).toBe(3);
    expect(hist.stars[32]).toBeUndefined();
  });
});

describe('К3 (077 Т3): силуэты Музея, Комиксы · N из 3 и табличка 96 ★ «Идеальный двор»', () => {
  let server: Awaited<ReturnType<typeof createServer>>;
  let MuseumComics: Component;
  let MuseumCup: Component;
  let comicsShelfOf: (comics: Record<string, number>) => { have: number; of: number; items: { id: string | null; label: string; open: boolean }[] };

  beforeAll(async () => {
    server = await createServer({
      root: fileURLToPath(new URL('../..', import.meta.url)),
      configFile: false,
      plugins: [vue()],
      define: { __NEXT_TOOLS__: true },
      appType: 'custom',
      logLevel: 'silent',
      optimizeDeps: { noDiscovery: true },
      server: { middlewareMode: true, hmr: false, watch: null },
    });
    const comicsMod = await server.ssrLoadModule('/src/screens/museum/MuseumComics.vue');
    MuseumComics = comicsMod.default as Component;
    comicsShelfOf = comicsMod.comicsShelfOf as typeof comicsShelfOf;
    const cupMod = await server.ssrLoadModule('/src/screens/museum/MuseumCup.vue');
    MuseumCup = cupMod.default as Component;
  });
  afterAll(async () => void (await server.close()));

  it('К13 К3 (077 Т3): MuseumComics считает 0..3 из 3 по 3 вехам (без 4 из 3) и показывает силуэты, а MuseumPapers — вехи закрытых', async () => {
    // Ловит: «4 из 3» при открытых серебре и золоте, скрытие полки комиксов при 0 открытых или пропажу именных вех на силуэтах газет.
    expect(comicsShelfOf({})).toMatchObject({ have: 0, of: 3 });
    expect(comicsShelfOf({}).items.map((i) => i.open)).toEqual([false, false, false]);
    expect(comicsShelfOf({ intro: 0 })).toMatchObject({ have: 1, of: 3 });
    expect(comicsShelfOf({ intro: 0, group: 5, silver: 10 })).toMatchObject({ have: 3, of: 3 });
    const both = comicsShelfOf({ intro: 0, group: 5, silver: 10, final: 12 });
    expect(both).toMatchObject({ have: 3, of: 3 });
    expect(both.items.filter((i) => i.open).map((i) => i.id)).toEqual(['intro', 'group', 'silver', 'final']);

    const emptyHtml = await renderToString(createSSRApp({ render: () => h(MuseumComics, { comics: {} }) }));
    expect(emptyHtml).toContain('Комиксы · 0 из 3');
    expect(emptyHtml).toContain('comic-lock');
    const bothHtml = await renderToString(createSSRApp({ render: () => h(MuseumComics, { comics: { intro: 0, group: 5, silver: 10, final: 12 } }) }));
    expect(bothHtml).toContain('Комиксы · 3 из 3');
    expect(bothHtml).not.toContain('4 из 3');

    const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
    const comicsSrc = src('src/screens/museum/MuseumComics.vue');
    expect(comicsSrc).not.toContain('v-if="opened.length > 0"');
    const papersSrc = src('src/screens/museum/MuseumPapers.vue');
    expect(papersSrc).toContain('hintOf(c.n)');
    const museumSrc = src('src/screens/museum/MuseumScreen.vue');
    expect(museumSrc).toContain(':issues="released"');
    expect(museumSrc).toContain(':on-select=');
    expect(museumSrc.match(/<NewsWindow\b/g)).toHaveLength(1);
  });

  it('К13 К3 (077 Т3, Т6): латунная CSS-табличка 96 ★ «Идеальный двор» в MuseumCup в габарите тумбы (58–72 px) и 0 новых строк CSS в MuseumScreen', async () => {
    // Ловит: табличку у новичка 0/0, сырую ★ в <template>, возврат широкой plate.webp или рост CSS в MuseumScreen.vue.
    const noPlaqueHtml = await renderToString(createSSRApp({ render: () => h(MuseumCup, { won: true, stage: '', width: 1138, perfect: false }) }));
    expect(noPlaqueHtml).not.toContain('class="plaque"');
    const plaqueHtml = await renderToString(createSSRApp({ render: () => h(MuseumCup, { won: true, stage: '', width: 1138, perfect: true, stars: { n: 96, of: 96 } }) }));
    expect(plaqueHtml).toContain('class="plaque"');
    expect(plaqueHtml).toContain('Идеальный двор');
    expect(plaqueHtml).toContain('96 из 96');
    expect(plaqueHtml).not.toContain('plate.webp');

    const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
    const cupSrc = src('src/screens/museum/MuseumCup.vue');
    expect(cupSrc).toContain('perfect?: boolean');
    expect(cupSrc).not.toContain("artUrl('albumPlate')");
    expect(cupSrc).toContain('ru.home.plaque');
    expect(cupSrc).toContain('linear-gradient(180deg, #f6d98a 0%, #d9a441 54%, #b37d22 100%)');
    expect(cupSrc).toContain('1.5px solid #7a5012');
    const wMatch = cupSrc.match(/PLAQUE_W\s*=\s*(\d+)/);
    expect(Number(wMatch?.[1])).toBeGreaterThanOrEqual(58);
    expect(Number(wMatch?.[1])).toBeLessThanOrEqual(72);
    const cupTpl = cupSrc.match(/<template\b[^>]*>([\s\S]*?)<\/template>/)?.[1] ?? '';
    expect(cupTpl).not.toContain('★');

    const museumSrc = src('src/screens/museum/MuseumScreen.vue');
    expect(museumSrc).toContain('view.value.stars.of > 0 && view.value.stars.n >= view.value.stars.of');
    expect(museumSrc).toContain(':perfect="perfect"');
    expect(styleLineCount(museumSrc)).toBeLessThanOrEqual(189);
  });

  it('К13 М6 (078 Т1): MuseumScreen помечает выпуск прочитанным через watch(openN) и markPaperShown при stand === null и status === ok', () => {
    // Ловит: повторный показ уже прочитанной в Музее газеты на Доме (вкл. листание :on-select) или запись со стенда кадров.
    const museumSrc = readFileSync(new URL('../../src/screens/museum/MuseumScreen.vue', import.meta.url), 'utf8');
    expect(museumSrc).toContain('const { session, player, input, data } = useHomeInput();');
    expect(museumSrc).toMatch(/watch\(openN,\s*\(n\)\s*=>\s*\{[\s\S]*?stand !== null \|\| session\.status\.value !== 'ok'[\s\S]*?markPaperShown\(story\.value,\s*n\)[\s\S]*?session\.save\(\{\s*story:\s*next\s*\}\)/);
    expect(styleLineCount(museumSrc)).toBeLessThanOrEqual(189);
  });
});
