/**
 * Цепочка после итога матча (067 Т12, К-Б, ТЗ-10.11): ведёт по звеньям `afterResult` — пак → праздник → «Тур ждёт» или «штрафные».
 * Чистые функции: звенья считает движок (`engine/day/chain.ts`) от сохранения, здесь — какое звено следующее и куда ведёт.
 * Звено не теряется: пак живёт в `album.shown` (пока «Дальше» не нажато, пак показывается снова), остальные считаются заново от
 * сохранения; Esc на звене — Дом без записи, следующий заход начинает с того же звена. «Тур ждёт» — пока тур дня не взят (Р73).
 * Цепочка ведёт только по звеньям из `READY_STEPS` (067-Р70): с 071 Т7 готовы все четыре, включая праздник `celebrate`.
 * Праздник (071 Т7, 068-Р15): факты итог передал Дому через `setFestival`, звено — Дом (М4 и метки «новое»); тур и штрафные после него Дом показывает табличкой Школы.
 * Цель цепочки — обычная переменная модуля: не реактивна, живёт до перезагрузки вкладки (после неё цель — Дом).
 */
import type { Album } from '../../engine/album/section';
import { afterResult, type ChainSave, type Step } from '../../engine/day/chain';
import type { Day } from '../../engine/day/section';
import { systemOpen, type HomeInput } from '../../engine/home';
import type { School } from '../../engine/school/section';
import { festivalPending } from '../home/celebrate';
import { storePrefix } from '../save/session';
import { browserSession, createKeyValue, cupPackKey, tabKey, type KeyValue } from '../save/storage';
import { tourWaits } from '../school/journal';
import type { ResultGo } from './card';

/** Адрес звена. Праздник — Дом: ступень растёт на стадионе (М4), остальное — метки «новое» (071 Т7, 068-Р15), окон нет. */
export const STEP_PATH: Record<Step, string> = { pack: '/pack', celebrate: '/home', tourWaits: '/school/waits', kicks: '/school/kicks' };
const ORDER: readonly Step[] = ['pack', 'celebrate', 'tourWaits', 'kicks'];
/** Звенья с готовым экраном (067-Р70); `celebrate` — Дом с праздником (071 Т7). */
export const READY_STEPS: readonly Step[] = ['pack', 'celebrate', 'tourWaits', 'kicks'];
/** Куда ведёт цепочка, когда звенья кончились. */
export const GO_PATH: Record<ResultGo, string> = { map: '/map', home: '/home', replay: '/match', cup: '/cup?tab=bracket' };

/** Следующее звено после `after` (`null` — с начала): первое из `steps` позже него по порядку цепочки. */
export function nextStep(steps: readonly Step[], after: Step | null): Step | null {
  const from = after === null ? -1 : ORDER.indexOf(after);
  return ORDER.find((s, i) => i > from && steps.includes(s)) ?? null;
}

/** Сохранение для цепочки из разделов: пак, день и «тур дня не взят» (Р73, `done` — взятые тренажёры, Р203) — один источник для итога матча и пака. */
export const chainSave = (album: Album, day: Day, school: School, today: string, done: readonly string[]): ChainSave => ({ album, day, tourWaits: tourWaits(school, day, today, done) });

/** Школа открыта для звена «Тур ждёт»/«штрафные» (замок ТЗ-1.9): Дом ещё не собран — закрыта. */
export const schoolOpenOf = (input: HomeInput | null): boolean => input !== null && systemOpen('school', input);

/** Ключ pending-пака текущего игрока этой вкладки; канал и мажор уже входят в `storePrefix`. */
function cupSession(): { kv: KeyValue; key: string } | null {
  const kv = createKeyValue(browserSession());
  const p = storePrefix();
  const pid = kv.read(tabKey(p));
  return pid.ok ? { kv, key: cupPackKey(p, pid.value) } : null;
}

/** Номер ещё не показанного кубкового пака; битый и уже показанный хвост стирается, сохранение игрока не меняется. */
function pendingCupPack(save: ChainSave): number | null {
  const s = cupSession();
  if (s === null) return null;
  const got = s.kv.read(s.key);
  if (!got.ok) return null;
  const k = Number(got.value);
  if (Number.isInteger(k) && k > save.album.shown && k <= save.album.packs) return k;
  s.kv.remove(s.key);
  return null;
}

/** Запомнить источник непоказанного пака перед выходом по Esc; F5 в этой вкладке его сохранит, другой pid не увидит. */
export function rememberCupPack(k: number): void {
  const s = cupSession();
  if (s !== null && Number.isInteger(k) && k > 0) s.kv.write(s.key, String(k));
}

/** Пак действительно открыли: его временный источник больше не нужен; другой pid использует свой ключ. */
export function cupPackShown(k: number): void {
  const s = cupSession();
  if (s === null) return;
  const got = s.kv.read(s.key);
  if (got.ok && Number(got.value) === k) s.kv.remove(s.key);
}

/**
 * Куда идти после звена `after` (`null` — с итога): адрес следующего звена или `null` — звенья кончились.
 * Звенья считаются от сохранения каждый раз заново: пак, нажатый «Дальше», уже не в списке; звенья без готового экрана пропускаются.
 * У итога `cup` новый пак — только при `cup.view.pack`; он последний в `album.packs`. Его номер передаётся в query через старшие
 * накопленные паки и переживает перезагрузку; кубковую подпись получает только он, формат сохранения не меняется.
 * После Esc номер берётся из `pendingCupPack`, пока этот пак не показан; обычный итог и повтор Кубка без пака источник не теряют.
 */
export function chainNext(save: ChainSave, schoolOpen: boolean, after: Step | null, now: number, ready: readonly Step[] = READY_STEPS, cup: { view: { pack: boolean } } | null = null): { step: Step; path: string } | null {
  const pending = pendingCupPack(save);
  const step = nextStep(afterResult(save, { schoolOpen, celebrate: festivalPending() }, now).filter((s) => ready.includes(s)), after);
  if (step === null || step !== 'pack') return step === null ? null : { step, path: STEP_PATH[step] };
  const k = cup?.view.pack === true ? save.album.packs : pending;
  if (k === null) return { step, path: STEP_PATH[step] };
  // Без накопленных паков сохраняется прежний адрес; иначе номер цели доходит до её показа после обычных паков.
  const query = save.album.shown + 1 === k ? 'source=cup' : `cupPack=${k}`;
  return { step, path: `${STEP_PATH[step]}?${query}` };
}

/** Куда вернуться, когда звенья кончатся: Карта или Дом; перезагрузка посреди — Дом. */
let target: ResultGo = 'home';
export const setChainTarget = (go: ResultGo): void => void (target = go);
/** Конец цепочки: адрес цели; цель сбрасывается — следующая цепочка начнёт с итога. */
export function endChain(): string {
  const path = GO_PATH[target];
  target = 'home';
  return path;
}
/** Esc на звене: Дом, цель забыта; сохранение не тронуто — звено вернётся в следующий заход. */
export function escChain(): string {
  dropChain();
  return GO_PATH.home;
}
/** Цепочка кончилась не на цели (ребёнок ушёл в тур): цель забыта, итог тура ведёт в журнал (Р79). */
export function dropChain(): void {
  target = 'home';
}
