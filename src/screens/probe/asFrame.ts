/**
 * «Как на кадре» (069 Т2б): код доски смотра → фикстура кадра → её разделы своему игроку. Имя и клуб остаются свои (`keep`), остальное
 * ставится как в фикстуре. Код → кадр — тем же `frameOf`, что и ссылка `#/f/<код>`; загрузка и запись — снаружи (проверяется без Vite и сеанса).
 */
import type { Transfer, SetResult } from '../../app/save/transfer';
import { frameOf } from '../frame/frameCode';
import type { FrameFixture } from '../frame/frameSession';

/** Разделы, которые остаются прежними: клуб (имя, город, форма, тренер) — свой. */
export const KEEP = ['club'] as const;

/** `unknown` — такого кадра нет (код или id не найдены среди фикстур). */
export type AsFrameResult = SetResult | { ok: false; why: 'unknown' };

export async function asFrame(
  code: string,
  pid: string,
  deps: { load: (id: string) => Promise<FrameFixture | null>; transfer: Pick<Transfer, 'setSections'> },
  keep: readonly string[] = KEEP,
): Promise<AsFrameResult> {
  const param = code.trim();
  if (param === '') return { ok: false, why: 'unknown' };
  const fx = await deps.load(frameOf(param).id);
  if (!fx) return { ok: false, why: 'unknown' };
  // `setSections` кладёт `sections` поверх оставленных: клуб кадра убираем сами, иначе он затёр бы клуб игрока
  const own = Object.fromEntries(Object.entries(fx.sections).filter(([name]) => !keep.includes(name)));
  return deps.transfer.setSections(pid, own, keep);
}
