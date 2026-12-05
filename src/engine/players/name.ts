/** Единое имя игрока для создания и переименования: те же пробелы и предел, что у имени на спине. */
import { BACK_NAME_MAX } from '../club/section';
import { cleanText } from '../club/text';

/** Схлопнуть пробелы, убрать краевые и подрезать до `BACK_NAME_MAX`; пустое после очистки недопустимо. */
export function normalizePlayerName(name: string): string | null {
  return cleanText(name, BACK_NAME_MAX) || null;
}
