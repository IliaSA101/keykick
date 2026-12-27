/**
 * Перекрашенные картинки Дома и игроков (065 Т7в, Р80; 071 Т10; 06.12): картинка → canvas → байты → чистая перекраска движка → адрес картинки в памяти.
 * Одна перекраска на пару «способ, файл»: болельщики — `recolorCrowd`, команда/игроки/Саша — `recolorSprite`, убранство — `repaintDecor`.
 * Без печи и новых файлов в `public/art`.
 */
import { computed, ref, watch } from 'vue';
import { kitTint, recolorCrowd, recolorSprite, tintKey, type SpriteSource, type SpriteTint } from '../../engine/club/crowd';
import { decorOf, lookKey, needsRepaint, repaintDecor, repaintGoldLayer, repaintSceneThumb, type DecorLook } from '../../engine/club/decor';
import type { ClubKit } from '../../engine/club/section';

const cache = new Map<string, Promise<string>>();

/** Адрес перекрашенной картинки; `key` — способ перекраски (для кэша); не вышло (нет canvas, картинка не загрузилась) — исходный адрес. */
export function repaintedSprite(src: string, key: string, paint: (data: Uint8ClampedArray, w: number, h: number) => void): Promise<string> {
  if (typeof Image === 'undefined' || typeof document === 'undefined') return Promise.resolve(src);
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
        paint(px.data, cv.width, cv.height);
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

/** Болельщик, щит: оттенок формы клуба. */
export const tintedSprite = (src: string, hue: number): Promise<string> => repaintedSprite(src, `h${hue}`, (d) => recolorCrowd(d, hue));

/** Убранство: зелёное → оттенок клуба, золото → серебро у синего семейства. */
export const decorSprite = (src: string, look: DecorLook): Promise<string> => repaintedSprite(src, `d${lookKey(look)}`, (d) => repaintDecor(d, look));

/** Непрозрачная сцена стадиона (`shopYardWhole*`, `awardFullStand*`, 076 Т4a, R1): формы и флажки без газона и сетки-рабицы; у `yard-whole` сохраняет баннер `★★★` зелёным (071-Р93). */
export const sceneThumbSprite = (src: string, look: DecorLook): Promise<string> => {
  const skipBanner = src.includes('yard-whole');
  return repaintedSprite(src, `s${skipBanner ? 'b' : ''}${lookKey(look)}`, (d, w, h) => repaintSceneThumb(d, look, w, h, skipBanner));
};

/** Звезда на флаге (`gold-*-8.webp`) у синих клубов (`195..255°`): сплошное холодное серебро (Момент 21; Момент 8, 17.12). */
export const goldSilverSprite = (src: string): Promise<string> => repaintedSprite(src, 'gold-silver', (d) => repaintGoldLayer(d));

const byTint = (src: string, source: SpriteSource, tint: SpriteTint): Promise<string> =>
  repaintedSprite(src, `${source[0]}${tintKey(tint)}`, (d) => recolorSprite(d, source, tint));

/** Команда на газоне Дома (`team-k*`, `team-p*`, синий исходник) → надетая форма `wornLook.kit`. */
export function teamSprite(src: string, kit: ClubKit | null | undefined): Promise<string> {
  const t = kitTint(kit, 'blue');
  return t === null ? Promise.resolve(src) : byTint(src, 'blue', t);
}

/** Фигуры игроков (`albumPlayer01..08`) и позы Саши (`baseSasha*`, зелёный исходник) → надетая форма `wornLook.kit`. */
export function greenKitSprite(src: string, kit: ClubKit | null | undefined): Promise<string> {
  const t = kitTint(kit, 'green');
  return t === null ? Promise.resolve(src) : byTint(src, 'green', t);
}

/**
 * Реактивная перекраска набора спрайтов (зелёный или синий исходник) в `kit`:
 * возвращает `src → готовый URL` (пока перекрашивается — исходный адрес, без дублирования `watch` + `ref` по экранам).
 */
export function useKitSprites(
  sources: () => readonly string[],
  kit: () => ClubKit | null | undefined,
  source: SpriteSource = 'green',
): (src: string) => string {
  const map = ref<Record<string, string>>({});
  const tint = computed(() => kitTint(kit(), source));
  const prefix = source[0]!;
  watch(() => [sources(), tint.value] as const, ([list, t]) => {
    if (t === null) return;
    const k = `${prefix}${tintKey(t)}`;
    const paint = source === 'blue' ? teamSprite : greenKitSprite;
    const current = kit();
    for (const src of new Set(list)) {
      const id = `${k}|${src}`;
      if (map.value[id] !== undefined) continue;
      void paint(src, current).then((url) => {
        map.value = { ...map.value, [id]: url };
      });
    }
  }, { immediate: true });
  return (src: string): string => {
    const t = tint.value;
    if (t === null) return src;
    return map.value[`${prefix}${tintKey(t)}|${src}`] ?? src;
  };
}

/**
 * Реактивная перекраска одного превью убранства (`decorSprite`) или непрозрачной сцены стадиона (`sceneThumbSprite`) в цвета клуба `kit`:
 * возвращает `ComputedRef<string>` с перекрашенным адресом (пока перекрашивается или при сбое — исходный `src`).
 */
export function useDecorSprite(
  src: () => string,
  kit: () => ClubKit | null | undefined,
  enabled: () => boolean,
  mode: 'decor' | 'scene' | (() => 'decor' | 'scene') = 'decor',
) {
  const look = computed(() => decorOf(kit()));
  const painted = ref<Record<string, string>>({});
  const modeOf = (): 'decor' | 'scene' => (typeof mode === 'function' ? mode() : mode);
  watch(
    () => [src(), enabled(), lookKey(look.value), modeOf()] as const,
    ([url, on, lk, m]) => {
      if (!url || !on || !needsRepaint(look.value)) return;
      const cacheKey = `${m}|${lk}|${url}`;
      if (painted.value[cacheKey] !== undefined) return;
      const snapshot = look.value;
      const run = m === 'scene' ? sceneThumbSprite : decorSprite;
      void run(url, snapshot)
        .then((out) => {
          painted.value = { ...painted.value, [cacheKey]: out };
        })
        .catch(() => undefined);
    },
    { immediate: true },
  );
  return computed(() => {
    const url = src();
    if (!url || !enabled() || !needsRepaint(look.value)) return url;
    return painted.value[`${modeOf()}|${lookKey(look.value)}|${url}`] ?? url;
  });
}
