export const TOOL_CHUNKS: string[];
/** Ошибки ворот по именам файлов сборки; пусто — прошла. */
export function siteGate(channel: 'release' | 'next' | null, fileNames: string[]): string[];
