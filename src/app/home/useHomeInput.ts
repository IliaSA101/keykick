/**
 * Вход правил из разделов сеанса для экранов Дома и Карты (065 Т8, 066 Т6): одно место, где из сеанса, пакета Двора
 * и часов стенда собирается `HomeInput`. Дом и Карта не считают своего — оба берут отсюда. Vue — только `computed`.
 */
import { computed, inject } from 'vue';
import type { HomeInput } from '../../engine/home';
import { usePack } from '../packs/usePack';
import { useSession } from '../save/session';
import { factsOf, type PackFacts } from './input';
import { homeInputOfData, trainersOfData } from './fromData';

/**
 * `over` — подмена полей входа стендом кадров (065-Р64); в игре её нет.
 * Возвращает всё, что экранам нужно рядом со входом: сеанс, пакет, игрока, чтение раздела, факты пакета, название урока по номеру и игровой день (часы стенда `kk-home-clock`).
 */
export function useHomeInput(over?: Partial<HomeInput>) {
  const session = useSession();
  const pack = usePack('ru.yard');
  const clock = inject<(() => { now: number; day: string }) | null>('kk-home-clock', null);
  const player = computed(() => (session.player.value.kind === 'ok' ? session.player.value : null));
  const data = <T>(name: string, empty: T): T => (player.value?.env.sections[name]?.data as T | undefined) ?? empty;
  const today = (): string => clock?.().day ?? new Date().toLocaleDateString('sv-SE');
  const trainers = (): string[] => trainersOfData(data);
  const facts = computed<PackFacts | null>(() => {
    const p = pack.pack.value;
    return p ? factsOf(p) : null;
  });
  const input = computed<HomeInput | null>(() => {
    if (!facts.value || !player.value) return null;
    return { ...homeInputOfData(data, player.value.pid, facts.value, today()), ...over };
  });
  const lessonName = (n: number): string => {
    const id = pack.pack.value?.lessons.order[n - 1];
    return id === undefined ? '' : (pack.pack.value?.text.ru?.lessons[id]?.name ?? '');
  };
  return { session, pack, player, data, facts, input, lessonName, today, trainers };
}
