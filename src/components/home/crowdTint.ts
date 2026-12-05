/**
 * Перекрашенные картинки Дома (065 Т7в, Р80; 071 Т10): картинка → canvas → байты → чистая перекраска движка → адрес картинки в памяти.
 * Одна перекраска на пару «способ, файл»: люди — `recolorCrowd` по оттенку формы, убранство — `repaintDecor` по виду убранства.
 * Без печи и новых файлов в `public/art`.
 */
import { recolorCrowd } from '../../engine/club/crowd';
import { lookKey, repaintDecor, type DecorLook } from '../../engine/club/decor';

const cache = new Map<string, Promise<string>>();

/** Адрес перекрашенной картинки; `key` — способ перекраски (для кэша); не вышло (нет canvas, картинка не загрузилась) — исходный адрес. */
export function repaintedSprite(src: string, key: string, paint: (data: Uint8ClampedArray) => void): Promise<string> {
  const id = `${key}|${src}`;
  let p = cache.get(id);
  if (!p) {
    p = new Promise<string>((done) => {
      const img = new Image();
      img.onload = (): void => {
        const cv = document.createElement('canvas');
        cv.width = img.naturalWidth;
        cv.height = img.naturalHeight;
        const cx = cv.getContext('2d');
        if (!cx) return done(src);
        cx.drawImage(img, 0, 0);
        const px = cx.getImageData(0, 0, cv.width, cv.height);
        paint(px.data);
        cx.putImageData(px, 0, 0);
        done(cv.toDataURL('image/png'));
      };
      img.onerror = (): void => done(src);
      img.src = src;
    });
    cache.set(id, p);
  }
  return p;
}

/** Болельщик, команда, щит: оттенок формы. */
export const tintedSprite = (src: string, hue: number): Promise<string> => repaintedSprite(src, `h${hue}`, (d) => recolorCrowd(d, hue));

/** Убранство: зелёное → оттенок клуба, золото → серебро у синего семейства. */
export const decorSprite = (src: string, look: DecorLook): Promise<string> => repaintedSprite(src, `d${lookKey(look)}`, (d) => repaintDecor(d, look));
