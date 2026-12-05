/**
 * Код доски смотра → кадр (069-Р3): ссылка `#/f/Э5.43` ищет фикстуру по полю `codes`, а не по реестру
 * `docs/mockups/accepted.json` — его в открытом `main` нет. Индекс `tests/fixtures/codes.json` пишет `tools/accepted/states.mjs` (Vite из
 * 285 фикстур поле `codes` не выделяет — стенд тащил бы все данные разом; тест К1 сверяет индекс с фикстурами). Подключает один `FrameStand` — только под `NEXT_TOOLS`.
 */
import { indexCodes, type CodeIndex, type FrameRef } from './frameIndex';

import fixtureCodes from '../../../tests/fixtures/codes.json';

export const CODES: CodeIndex = indexCodes(fixtureCodes);

/** Параметр адреса → кадр: сначала код доски, затем id; ни то ни другое — id как есть (стенд сам напишет `no fixture`). */
export function frameOf(param: string, index: CodeIndex = CODES): FrameRef {
  const hit = index.byCode.get(param);
  if (!hit) return { id: param };
  if (index.repeats.includes(param)) console.warn(`frame code ${param} is in several fixtures, using ${hit.id}`);
  return hit;
}
