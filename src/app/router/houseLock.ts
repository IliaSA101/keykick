/**
 * Замок здания по прямому адресу (071 Т11, ТЗ-1.9): `#/school`, `#/museum`, `#/base` не открывают то, что на Доме
 * закрыто табличкой. Правило — то же `houseState`, что у ярлыка; вход собирает `homeInputOfData`, пакет — только факты Двора.
 * `/coach` под замком не стоит: «Минуту тренера» открывает и итог матча после 2-го провала (ТЗ-2.9, 071-Р19).
 */
import { houseState, type HomeInput, type HouseId } from '../../engine/home';
import { factsOf, type PackFacts } from '../home/input';
import { homeInputOfData, type SectionReader } from '../home/fromData';
import { fetchPack } from '../packs/usePack';
import type { PlayerState } from '../save/session';

/** Здание, чей замок стережёт адрес; нет — адрес свободен (Раздевалка, Лавка, Минута тренера и прочие замка не имеют). */
export function houseOfPath(path: string): HouseId | null {
  if (path === '/school' || path.startsWith('/school/')) return 'school';
  if (path === '/base' || path.startsWith('/base/')) return 'base';
  if (path === '/museum') return 'museum';
  return null;
}

/** Экран здания, куда ведёт его ярлык на Доме (071 Т6): правило открытия то же — `houseState`, а адрес охраняет `houseOfPath`. */
export const pathOfHouse = (id: HouseId): string => `/${id}`;

/** Закрыт ли адрес при этом входе Дома. */
export const pathLocked = (path: string, input: HomeInput): boolean => {
  const id = houseOfPath(path);
  return id !== null && houseState(id, input).lock !== null;
};

/** Факты пакета Двора по сети; пакет не открылся — пусто (охрана тогда пускает). */
export async function yardFacts(): Promise<PackFacts> {
  const got = await fetchPack('ru.yard').catch(() => ({ err: 'bad' as const }));
  return 'ok' in got ? factsOf(got.pack) : { order: [], friendly: new Set() };
}

/** Охрана адреса для роутера: читает раздел игрока и факты пакета; не смогла прочесть — пускает (экран сам решит). */
export async function lockedByAddress(path: string, data: SectionReader | null, pid: string, today: string, facts: () => Promise<PackFacts> = yardFacts): Promise<boolean> {
  if (houseOfPath(path) === null || data === null) return false;
  const f = await facts();
  if (f.order.length === 0) return false;
  return pathLocked(path, homeInputOfData(data, pid, f, today));
}

/** Охрана адреса по состоянию игрока сеанса: игрока нет — адрес свободен; читатель раздела — из конверта игрока. */
export function houseLockedOf(player: PlayerState, today: string, facts?: () => Promise<PackFacts>): (path: string) => Promise<boolean> {
  return (path) => {
    if (player.kind !== 'ok') return Promise.resolve(false);
    const read: SectionReader = <T>(name: string, empty: T): T => (player.env.sections[name]?.data as T | undefined) ?? empty;
    return lockedByAddress(path, read, player.pid, today, facts);
  };
}
