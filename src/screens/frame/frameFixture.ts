/**
 * Загрузка фикстуры кадра по id (`tests/fixtures/accepted/<id>.json`): одно место для стенда кадров (`FrameStand`) и блока «Проверка»
 * («Как на кадре», 069 Т2б). Файлы подгружаются лениво, по одному; подключают только модули оснастки под `__NEXT_TOOLS__`.
 * Патч из `tests/fixtures/dev/` меняет только стенд, не переписывая accepted-источник, производный реестр и постановку игроку (071 Т50).
 */
import type { FrameFixture } from './frameSession';

type FrameFixturePatch = Partial<Omit<FrameFixture, 'sections'>> & { sections?: Record<string, unknown> };

const files = import.meta.glob<FrameFixture>('../../../tests/fixtures/accepted/*.json', { import: 'default' });
const patches = import.meta.glob<FrameFixturePatch>('../../../tests/fixtures/dev/*.json', { import: 'default' });

/** Исходная accepted-фикстура по id или `null`, если такой нет; без DEV-состояний стенда. */
export async function loadFixture(id: string): Promise<FrameFixture | null> {
  const load = files[`../../../tests/fixtures/accepted/${id}.json`];
  return load ? load() : null;
}

/** Фикстура стенда: DEV-патч накладывается на верхний уровень и разделы сохранения. */
export async function loadStandFixture(id: string): Promise<FrameFixture | null> {
  const base = await loadFixture(id);
  if (!base) return null;
  const patch = patches[`../../../tests/fixtures/dev/${id}.json`];
  if (!patch) return base;
  const extra = await patch();
  return { ...base, ...extra, sections: { ...base.sections, ...extra.sections } };
}
