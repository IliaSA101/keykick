/** Передача итога Кубка из фикстуры в экран без потери полей (Г11): счёт, награды и исходные метрики печати. */
import type { CupResultFrame } from '../../app/cup/frame';
import type { FrameFixture } from './frameSession';

/** Не итог Кубка (матч или обычный результат) — `null`; поля не переписываем по одному, чтобы новые не терялись. */
export function cupResultProps(fx: Pick<FrameFixture, 'cupFrame'>): CupResultFrame | null {
  return fx.cupFrame?.score === undefined ? null : fx.cupFrame as CupResultFrame;
}
