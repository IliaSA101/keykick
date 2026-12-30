/** Строка низа: чистые куски — урезание имени и адрес старой версии. */

/** Имя в строке низа: длиннее `max` знаков — урезаем по знакам с многоточием (css-многоточие рубило после пробела). */
export function clipName(name: string, max = 20): string {
  return name.length > max ? `${name.slice(0, max).trimEnd()}…` : name;
}

/**
 * Адрес старой версии от адреса сборки: `/keykick/`, `/keykick/next/` и `/keykick/v2/` → `/keykick/v1/`; корень (dev) → `/v1/`
 * (v1 заморожена в своей папке, 059-В2: хранилище то же, достижения целы). При переданном `playerName` добавляет
 * `?player=<имя>` для сохранения контекста игрока при переходе v2 ↔ v1.
 */
export function oldVersionUrl(base: string, playerName?: string): string {
  const url = `${base.replace(/(?:(?:next|v\d+)\/)?$/, '')}v1/`;
  const trimmed = playerName?.trim() ?? '';
  return trimmed ? `${url}?player=${encodeURIComponent(trimmed)}` : url;
}
