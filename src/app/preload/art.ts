/**
 * Графика экрана для догрузки (067 Т23): какие файлы экран попросит при первом открытии. Статичные экраны — списки `screenArt`
 * (`src/art/assets.ts`), Дом — функция от урока и покупок (манифест `home-art.json`, ступень по `builtOf` — тем же путём, что рисует Дом), Карта и Путь — манифест
 * и `artPath*`. Чистые функции: состояние приходит снаружи (`ArtCtx`). Пути — от корня сайта, без `BASE_URL`.
 */
import art from '../../content/home-art.json';
import { artFiles, artPathEager, artPathLazy, screenArt, type ArtKey } from '../../art/assets';
import { builtOf } from '../../engine/home/stadium';
import { baseOf, ITEM_OF, seatsKind } from '../home/scene';
import type { BootId } from '../../engine/album/section';
import { lockerOf, teamOf } from '../home/team';
import { reach, type PreloadScreen } from './graph';
import type { Plan } from './queue';

/** Что догрузка знает о состоянии: урок Дома (`null` — ещё не известен) и купленное. */
export interface ArtCtx {
  cur: number | null;
  bought: readonly string[];
  /** Надетая пара бутс (071 Т8); нет — лучшая из купленных. */
  boots?: BootId;
}

const uniq = (files: readonly string[]): string[] => [...new Set(files)];

/** Дом: основа и заготовка ступени, золото и углы ступени, арка урока, Музей (закрыт и открыт), купленное, команда на поле. */
export function homeArtFiles(cur: number, bought: readonly string[], boots?: BootId): string[] {
  const built = builtOf(cur);
  const ofStage = (list: readonly { n: number; file: string }[]): string[] => list.filter((x) => x.n === built).map((x) => x.file);
  const items = art.overlays.items as unknown as Record<string, { file: string }>;
  const boughtFiles = Object.entries(ITEM_OF)
    .filter(([id]) => bought.includes(id))
    .map(([, key]) => items[key]?.file ?? '');
  const kind = bought.includes('seats-club') ? seatsKind(cur, built) : null;
  return uniq([
    baseOf(built),
    ...ofStage(art.ghosts),
    ...ofStage(art.golds),
    ...ofStage(art.overlays.corner),
    ...ofStage(art.overlays.flags),
    ...art.overlays.arch.filter((a) => a.lesson === Math.min(cur, 33)).map((a) => a.file),
    art.overlays.museum.closed.file,
    art.overlays.museum.open.file,
    ...boughtFiles,
    ...(kind ? [art.overlays.seats[kind].file] : []),
    ...(cur > 18 ? [art.overlays.sector.file, art.overlays.sign.file] : []), // растяжка и вывеска — по условиям вида, которых догрузка не знает: файлы по 2 КБ
    ...teamOf(cur, bought, built, true, boots).map((p) => p.file),
    ...lockerOf(bought, boots).map((p) => p.file),
  ]).filter((f) => f !== '');
}

/** Автобус на Карте: пять ракурсов (зеркало — в CSS, 071 Т5). */
const BUS_FILES = ['front', 'front34', 'side', 'back34', 'back'].map((v) => `art/map/bus-${v}.webp`);
/** Карта: основа, вырезки Двора, облака и автобус. */
export const mapArtFiles = (): string[] => uniq([art.map.base, art.map.yard.empty.file, art.map.yard.full.file, ...[1, 2, 3, 4, 5, 6].map((n) => `art/map/cloud-${n}.webp`), ...BUS_FILES]);

/** Путь клуба: сразу — облака, кубок мира, основа Двора; следующий уровень (первый из ленивых) — вдогонку. */
export const pathArtFiles = (): string[] => uniq([...artPathEager.map((k) => artFiles[k]), art.map.base, art.map.yard.empty.file, art.map.yard.full.file, artFiles[artPathLazy[0]!]]);

const screenArtFiles = (screen: string): string[] => ((screenArt as Partial<Record<string, readonly ArtKey[]>>)[screen] ?? []).map((k) => artFiles[k]);

/** Все файлы экрана при первом открытии (без общего каркаса: шапка, значки). Кубок и Клуб без своих картинок отдают пусто или список. */
export function filesOf(screen: PreloadScreen, ctx: ArtCtx): string[] {
  if (screen === 'home') return homeArtFiles(ctx.cur ?? 1, ctx.bought, ctx.boots);
  if (screen === 'map') return mapArtFiles();
  if (screen === 'path') return pathArtFiles();
  // Музей: свои картинки и врезка Двора (основа ступени, как на Доме; `MuseumScreen`).
  if (screen === 'museum') return uniq([...screenArtFiles('museum'), baseOf(builtOf(ctx.cur ?? 1))]);
  return screenArtFiles(screen);
}

/** План очереди для экрана: он сам — только пометка (грузит себя сам), соседи на один переход — в порядке графа (067-Р248). */
export function planOf(screen: PreloadScreen, ctx: ArtCtx): Plan {
  return { now: filesOf(screen, ctx), near: reach(screen).flatMap((s) => filesOf(s, ctx)) };
}
