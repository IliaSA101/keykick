// Ворота сборки сайта (069 К2, спека 069-next-tools): оснастка проверки живёт только в канале /next/.
// Чистая функция по именам файлов сборки: в выпуске (`release`) и в сборках без канала (метки линии v1) нет чанков оснастки,
// в `next` чанк стенда кадра есть (иначе ссылка на кадр из карточки смотра мертва). Файлы и git не трогает — читает вызывающий.

/** Модули оснастки: у каждого свой чанк (динамический импорт под `NEXT_TOOLS`), имя файла — `<Имя>-<хэш>.js|css`. */
export const TOOL_CHUNKS = ['FrameStand', 'frameSession', 'ProbeBlock', 'ProbeReport', 'ProbeSchoolInspector', 'ProbeCleanup', 'ProbeManualCard'];

const chunkOf = (name) => TOOL_CHUNKS.find((chunk) => (name.split('/').pop() ?? '').startsWith(`${chunk}-`));

/**
 * @param {'release' | 'next' | null} channel значение VITE_KK_CHANNEL сборки (null — не передавалась)
 * @param {string[]} fileNames имена файлов сборки (`assets/FrameStand-x.js` или просто `FrameStand-x.js`)
 * @returns {string[]} ошибки по-русски; пусто — сборка прошла ворота
 */
export function siteGate(channel, fileNames) {
  if (channel === 'next') {
    return fileNames.some((f) => chunkOf(f) === 'FrameStand') ? [] : ['нет чанка FrameStand — ссылка #/f/<код> не откроет кадр'];
  }
  const found = [...new Set(fileNames.map(chunkOf).filter((c) => c !== undefined))];
  return found.map((chunk) => `в выпуске (${channel ?? 'без канала'}) чанк оснастки ${chunk}: NEXT_TOOLS не свернулась`);
}
