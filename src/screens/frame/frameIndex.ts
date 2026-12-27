/**
 * Код доски смотра → кадр (069-Р3): индекс по полю `codes` фикстур (`{ ширина: код }`). Чистая функция без Vite: её зовут и стенд
 * (`frameCode.ts`), и `tools/accepted/next-link.mjs` (Node читает этот файл напрямую) — правило «код → кадр» одно.
 */

export interface FrameRef {
  /** Id фикстуры (`cup-awards.r-replay-end`). */
  id: string;
  /** Ширина кадра на доске, px; у кадров без листа (`Р65`) — нет. */
  width?: number;
}

export interface CodeIndex {
  byCode: Map<string, FrameRef>;
  /** Коды, которые есть в нескольких фикстурах: берётся первая по id (список повторов закреплён тестом). */
  repeats: string[];
}

/** Код доски — одно слово без пробелов; у кадров, которых на листе нет, в `codes` стоит фраза. */
const isCode = (code: string): boolean => code !== '' && !/\s/.test(code);

/** Индекс по полю `codes` каждой фикстуры; порядок обхода не важен — при повторе побеждает меньший id. */
export function indexCodes(codes: Record<string, Record<string, string>>): CodeIndex {
  const byCode = new Map<string, FrameRef>();
  const repeats = new Set<string>();
  for (const id of Object.keys(codes).sort()) {
    for (const [width, code] of Object.entries(codes[id] ?? {})) {
      if (!isCode(code)) continue;
      const known = byCode.get(code);
      if (known) {
        if (known.id !== id) repeats.add(code);
        continue;
      }
      byCode.set(code, /^\d+$/.test(width) ? { id, width: Number(width) } : { id });
    }
  }
  return { byCode, repeats: [...repeats].sort() };
}
