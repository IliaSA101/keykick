/**
 * Общая чистая модель карточек игроков для заставки `#/` (П17) и экрана «Кто играет?» `#/who` (П16, 072-Р5).
 * Без Vue, DOM и хранилища: строит список здоровых профилей в порядке `device.players`, подтягивает надетую форму
 * `wornLook`, данные спины (`backName`, `backNumber`), тренера (`coachOf`), номер урока Двора и звёзды.
 */
import { wornLook, type Look } from '../album/locker';
import { coachOf } from '../coach/who';
import type { ArtKey } from '../../art/assets';
import yard from '../../content/yard.json';
import { starsTotal } from '../../engine/album/prizes';
import { albumDef, type Album } from '../../engine/album/section';
import { clubDef, type Club } from '../../engine/club/section';
import { ruCourseDef } from '../../engine/course/section';
import { resolveLastPlayer, type Device } from '../../engine/save/device';
import type { Envelope } from '../../engine/save/envelope';

export interface PlayerCard {
  pid: string;
  name: string;
  clubName: string;
  back: { name: string; number: number };
  coachName: string;
  coachAvatar: ArtKey;
  lessonNo: number;
  stars: number;
  maxStars: number;
  look: Look;
}

const DEFAULT_CLUB = clubDef.empty();
const DEFAULT_ALBUM = albumDef.empty();
const MAX_YARD_LESSONS = 32;

interface CourseLite {
  current?: string;
  lessons: Record<string, { stars: number; done?: string }>;
  leaguesDone?: Record<string, string>;
}

/** Номер текущего урока Двора (1…32): по порядку из пакета `order`, а пока пакет не загружен — по числу пройденных уроков. */
export function lessonNumberOf(course: CourseLite, order: readonly string[] = []): number {
  if (order.length > 0) {
    if (course.current !== undefined) {
      const idx = order.indexOf(course.current);
      if (idx >= 0) return idx + 1;
    }
    if (course.leaguesDone?.yard !== undefined) return order.length;
  }
  const done = Object.values(course.lessons).filter((m) => m.done !== undefined || m.stars > 0).length;
  return Math.min(order.length > 0 ? order.length : MAX_YARD_LESSONS, done + 1);
}

/** Строит карточки здоровых игроков устройства в порядке `device.players` (или порядке массива). */
export function buildPlayerCards(
  device: Device | null,
  envelopes: readonly Envelope[],
  order: readonly string[] = [],
): PlayerCard[] {
  const byPid = new Map(envelopes.map((e) => [e.pid, e]));
  const ordered =
    device === null
      ? [...envelopes]
      : [...device.players]
          .sort((a, b) => a.order - b.order)
          .map((p) => byPid.get(p.pid))
          .filter((e): e is Envelope => e !== undefined);

  return ordered.map((env) => {
    const club = (env.sections[clubDef.name]?.data as Club | undefined) ?? DEFAULT_CLUB;
    const album = (env.sections[albumDef.name]?.data as Album | undefined) ?? DEFAULT_ALBUM;
    const course = (env.sections[ruCourseDef.name]?.data as CourseLite | undefined) ?? { lessons: {} };
    const stars = starsTotal(course);
    const coach = coachOf(club);
    return {
      pid: env.pid,
      name: env.name,
      clubName: club.name,
      back: { name: club.backName || env.name, number: club.backNumber },
      coachName: coach.name,
      coachAvatar: coach.face,
      lessonNo: lessonNumberOf(course, order),
      stars,
      maxStars: yard.gold.maxStars,
      look: wornLook(album, club.kit, stars),
    };
  });
}

/**
 * Кого считать активным игроком:
 * 1) явно выбранного (`overridePid`), если он в списке;
 * 2) последнего игравшего на устройстве (`resolveLastPlayer(device, healthyPids)`);
 * 3) первого здорового игрока;
 * 4) `null` — устройство чистое.
 */
export function pickActivePlayer(
  device: Device | null,
  cards: readonly PlayerCard[],
  overridePid?: string,
): PlayerCard | null {
  if (cards.length === 0) return null;
  if (overridePid !== undefined) {
    const picked = cards.find((c) => c.pid === overridePid);
    if (picked !== undefined) return picked;
  }
  if (device !== null) {
    const last = resolveLastPlayer(
      device,
      cards.map((c) => c.pid),
    );
    if (last !== null) {
      const found = cards.find((c) => c.pid === last);
      if (found !== undefined) return found;
    }
  }
  return cards[0] ?? null;
}

/**
 * Безопасный адрес возврата с `#/who` по кнопке `Назад · Esc`:
 * - если передан внутренний путь `from` (начинается с `/`, не `//`, не `/who`, не `/parent`), возвращаем его;
 * - иначе если в сеансе выбран игрок (`hasPlayer`), ведём в `/home`;
 * - иначе — на заставку `/`.
 */
export function safeBackPath(from: unknown, hasPlayer: boolean): string {
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) {
    const path = from.split('?')[0] ?? '';
    if (path !== '/who' && !path.startsWith('/parent')) return from;
  }
  return hasPlayer ? '/home' : '/';
}

/** Склонение слова «место» (1 место, 2–4 места, 5–16 мест) из тройки `[one, few, many]`. */
export function pluralRu(n: number, forms: readonly [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last === 1) return forms[0];
  if (last >= 2 && last <= 4) return forms[1];
  return forms[2];
}
