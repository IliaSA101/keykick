/**
 * Команда на поле Дома (065 Т7д, Р180; макет — `tools/mock-map/home_team.py`, ТЗ-5.11, 023-Р32 (3)): ребёнок — вратарь в своих
 * воротах с первого урока, полевые игроки приходят с уроками (пальцы левой руки слева, правой справа), белый контур — следующая
 * группа. Чистая функция «урок, покупки, ступень → картинки»: без DOM и случайности. Спрайты запечены в синем и красятся
 * цветом клуба тем же путём, что болельщики (`recolorCrowd`).
 */
import art from '../../content/home-art.json';
import { wornBoots } from '../../engine/album/locker';
import { fingerName, nextArrivalFrom, SQUAD, type Mate } from '../../engine/album/players';
import type { BootId } from '../../engine/album/section';
import { ru } from '../../i18n/ru';
import { BOOT_SILVER } from '../album/locker';
import { fill } from './texts';
import type { Piece } from './scene';

const TEAM = art.team;
const BOOTS_BOX = 'boots-box';
const BOOTS_YARD = 'boots-yard';

/**
 * Бутсы игроков — надетая пара (071 Т8): «коробка» — зелёные, «дворовые» — чёрные, кеды — светлые (ТЗ-3.7). Кубковой пары в спрайтах команды нет:
 * игроки в «дворовых» (071-Р41). Пара не названа — лучшая из купленных, как до выбора пары.
 */
export type Feet = 's' | 'b' | 'x';
const FEET: Record<BootId, Feet> = { basic: 's', yard: 'b', box: 'x', cup: 'b' };
export const feetOf = (bought: readonly string[], worn?: BootId): Feet => FEET[worn ?? wornBoots(bought)];

/**
 * Раздевалка на основе Дома (071 Т8, 1.9): основы запекали две пары с первого дня, теперь на месте — слой без бутс; пары — слоями по покупкам.
 * «Дворовые» — на полу (кубковая надета — та же пара серебром, как ноги игроков в макете `_feet`), «коробка» — на полке, ниже на 3 px и с тенью
 * (кадр макета `home_team.py:117`); на ступеньке пары нет никогда. Слои идут под всё остальное, раньше накладок.
 */
export function lockerOf(bought: readonly string[], worn?: BootId): Piece[] {
  const L = art.locker;
  const pic = (key: 'floor' | 'shelf' | 'bare', extra: Partial<Piece> = {}): Piece => {
    const [x0, y0, x1, y1] = L[key].box as [number, number, number, number];
    return { key: `locker-${key}`, file: L[key].file, x: x0, y: y0, w: x1 - x0, h: y1 - y0, ...extra };
  };
  const out: Piece[] = [pic('bare')];
  const cup = (worn ?? wornBoots(bought)) === 'cup';
  if (cup) out.push(pic('floor', { filter: BOOT_SILVER }));
  else if (bought.includes(BOOTS_YARD)) out.push(pic('floor'));
  if (bought.includes(BOOTS_BOX)) out.push(pic('shelf', { filter: L.shelf.shade }));
  return out;
}

/** Урок, с которого приходит следующая группа игроков; все на поле — `null` (список — `players.json`, одно место с Раздевалкой). */
export { nextArrivalFrom as nextGroupFrom };

/** Игрок на поле Дома: кто (`mate`), пришёл или это контур следующей группы (`soon`), место и размер в кадре 1920×1072. */
export interface Placed {
  /** Номер игрока в `players.json` (порядок клавиатуры). */
  n: number;
  mate: Mate;
  soon: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  slot: (typeof TEAM.players)[number];
}

/**
 * Кто на поле к уроку `cur`: пришедшие игроки списка `players.json` и (при `outline`) следующая группа контуром. Место — по пальцу
 * в `home-art.json` (там только координаты и картинки); нет места у пальца — игрока на поле нет (тест «К Т9» ловит расхождение).
 */
export function placedOf(cur: number, outline = true): Placed[] {
  const next = nextArrivalFrom(cur);
  const out: Placed[] = [];
  SQUAD.forEach((mate, n) => {
    const slot = TEAM.players.find((p) => p.finger === mate.finger);
    const soon = mate.from > cur;
    if (!slot || (soon && !(outline && mate.from === next))) return;
    out.push({ n, mate, soon, slot, x: slot.x - slot.w / 2, y: slot.feet - slot.ch + TEAM.pad, w: slot.w, h: slot.ch });
  });
  return out;
}

/** Подпись игрока при наведении и фокусе: пришедший — позиция, клавиша; контур — «придёт с буквами …» (все буквы группы) и урок. Строки — `ru.home.team`. */
export function mateTag(p: Placed): { name: string; rows: string[] } {
  const t = ru.home.team;
  if (!p.soon) return { name: fingerName(p.mate.finger), rows: [fill(t.key, { key: p.mate.key }), t.open] };
  const keys = SQUAD.filter((m) => m.from === p.mate.from).map((m) => m.key).join(ru.club.hardAnd);
  return { name: fill(t.soon, { keys }), rows: [fill(t.soonFrom, { lesson: p.mate.from }), t.open] };
}

/** Картинка вратаря: призовая форма с урока `prizeFrom`; ближняя сетка у ворот — со ступени `netFrom` (ноги сквозь сетку). */
export function keeperFile(cur: number, built: number): string {
  const k = TEAM.keeper;
  const f = k.files as Record<string, string>;
  return f[`${cur >= k.prizeFrom ? 'p' : ''}${built >= k.netFrom ? 'n' : ''}` || 'r']!;
}

/**
 * Кто на поле. Порядок слоёв — как в макете: вратарь, пришедшие игроки, контур следующей группы (`outline: false` — «фото» газеты:
 * контур на фото читается браком). Файл `team-p…` красится цветом клуба, контур (`team-o…`) — нет.
 */
export function teamOf(cur: number, bought: readonly string[], built: number, outline = true, boots?: BootId): Piece[] {
  const k = TEAM.keeper;
  const out: Piece[] = [{ key: 'team-k', file: keeperFile(cur, built), x: k.x - k.w / 2, y: k.feet - k.ch + TEAM.pad, w: k.w, h: k.ch }];
  const feet = feetOf(bought, boots);
  for (const p of placedOf(cur, outline)) out.push({ key: `team-${p.n}`, file: p.soon ? p.slot.outline : p.slot.files[feet], x: p.x, y: p.y, w: p.w, h: p.h });
  return out;
}
