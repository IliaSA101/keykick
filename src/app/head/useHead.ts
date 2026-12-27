/**
 * Данные строки экрана («шапка из одного места», 071 Т1): звёзды, болельщики, монеты, мечта, имя клуба и город. Раньше каждый
 * из 12 экранов сам звал `homeView` и `dreamText` и передавал в `ScreenHead` 8–9 одинаковых свойств; теперь считает только это место.
 * `headOf` — чистая функция (тест без Vue), `useHead` — подключение к сеансу: клуб берётся из сохранения игрока.
 */
import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue';
import { homeView, type HomeInput } from '../../engine/home';
import type { HomeView } from '../../engine/home/view';
import { ru } from '../../i18n/ru';
import { dreamText } from '../home/texts';
import { useSession } from '../save/session';

/** Что строке нужно от раздела `club`: имя и город (оба могут быть пустыми — тогда запасные). */
export interface ClubFacts {
  name: string;
  city: string;
}
export const NO_CLUB: ClubFacts = { name: '', city: '' };

export interface HeadData {
  /** Вид Дома — экраны, которым он нужен для своего (сцена, стадион), берут его отсюда, а не считают заново. */
  view: HomeView;
  /** «n/всего» — звёзды Двора. */
  stars: string;
  fans: number;
  coins: number;
  dream: { text: string; pct: number; canBuy: boolean };
  /** Имя клуба без кавычек; нет — «Прогресс». */
  club: string;
  /** Город; нет — «Тверь» (одинаково на всех экранах). */
  city: string;
}

/** Строка из входа правил и раздела клуба; входа ещё нет — `null` (строку не рисуем). */
export function headOf(input: HomeInput, club: ClubFacts): HeadData;
export function headOf(input: HomeInput | null, club: ClubFacts): HeadData | null;
export function headOf(input: HomeInput | null, club: ClubFacts): HeadData | null {
  if (!input) return null;
  const view = homeView(input);
  return {
    view,
    stars: `${view.stars.n}/${view.stars.of}`,
    fans: view.fans.n,
    coins: view.coins,
    dream: dreamText(view),
    club: club.name || ru.home.defaultClub,
    city: club.city || ru.map.defaultCity,
  };
}

/** Раздел `club` игрока вкладки; игрока нет — пустой. */
export function useClubFacts(): ComputedRef<ClubFacts> {
  const session = useSession();
  return computed(() => {
    const p = session.player.value;
    const d = p.kind === 'ok' ? (p.env.sections.club?.data as Partial<ClubFacts> | undefined) : undefined;
    return { name: d?.name ?? '', city: d?.city ?? '' };
  });
}

/** Данные строки по входу экрана; `club` — своё (витрина), по умолчанию клуб игрока. */
export function useHead(input: MaybeRefOrGetter<HomeInput | null | undefined>, club?: MaybeRefOrGetter<ClubFacts | undefined>): ComputedRef<HeadData | null> {
  const own = useClubFacts();
  return computed(() => headOf(toValue(input) ?? null, toValue(club) ?? own.value));
}
