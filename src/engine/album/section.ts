/**
 * Раздел `album` (067 design §7): паки, показ пака, надетая форма, призы. `packs` растёт только через кассу
 * (награда `lesson-pack`); `shown` двигает показ пака на итоге (перезагрузка посреди — показ снова, 067 §6).
 * «Надета — собранная» (ТЗ-5.2): `worn` — форма, собранная по `packs`, или призовая из `prize`; `wear` не пускает остальное.
 */
import { isId, isInt, isRecord, type SectionDef } from '../save/section';
import { isCollected, PACKS_YARD, PRIZE_IDS } from './order';

/** Пара бутс: `basic` — светлые кеды (у всех), `yard` и `box` — из Лавки, `cup` — «За Кубок двора» (владение — золотой титул Кубка, 068-Р23). */
export const BOOT_IDS = ['basic', 'yard', 'box', 'cup'] as const;
export type BootId = (typeof BOOT_IDS)[number];

export interface Album {
  /** Паков выдано всего (только касса). */
  packs: number;
  /** Паков показано; не больше `packs`. */
  shown: number;
  /** Надетая форма — id; `null` — клубная. */
  worn: string | null;
  /** Id полученных призов (фольга и т. п.), без повторов. */
  prize: string[];
  /** Надетая пара бутс (071 Т8, ТЗ-3.15: любая своя); `null` — не выбрана: Дом и Раздевалка берут лучшую купленную (старое сохранение, 071-Р40). */
  boots: BootId | null;
  /** Источник каждого выданного пака по порядку (`lesson:<id>` или `cup:<round>`); у старых сохранений может отсутствовать. */
  sources?: string[];
}

export const albumDef: SectionDef<Album> = {
  name: 'album',
  v: 2,
  empty: () => ({ packs: 0, shown: 0, worn: null, prize: [], boots: null }),
  // v1 → v2 (071 Т8): поле `boots` — `null` («лучшая купленная», как было с 067-Р155); остальное — как есть
  up: { 2: (d) => (isRecord(d) ? { ...d, boots: null } : d) },
  check(d) {
    if (!isRecord(d)) return ['shape'];
    const why: string[] = [];
    if (!isInt(d.packs) || d.packs < 0 || d.packs > PACKS_YARD) why.push('packs');
    if (!isInt(d.shown) || d.shown < 0 || (isInt(d.packs) && d.shown > d.packs)) why.push('shown');
    if (d.worn !== null && (!isId(d.worn) || !(isInt(d.packs) && isCollected(d.packs, d.worn)) && !(Array.isArray(d.prize) && d.prize.includes(d.worn)))) why.push('worn');
    if (!Array.isArray(d.prize) || !d.prize.every(isId) || new Set(d.prize).size !== d.prize.length || !d.prize.every((p) => PRIZE_IDS.includes(p))) why.push('prize');
    // чужой id пары (запись новее или битая) разделом не бракуется: читатели сводят его к `null`; бракуется только не-id
    if (d.boots !== undefined && d.boots !== null && !isId(d.boots)) why.push('boots');
    if (d.sources !== undefined && (!Array.isArray(d.sources) || !d.sources.every((s) => typeof s === 'string'))) why.push('sources');
    return why;
  },
};
