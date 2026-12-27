/**
 * Праздник после матча на Доме (071 Т7, 068-Р15): слепок сохранения для сравнения «до и после», праздник, который итог
 * передаёт Дому, и метки «новое» на зданиях. Окон у праздников нет: ступень растёт на стадионе (М4), остальное — метка.
 * Праздник живёт в памяти вкладки от итога до ухода с Дома; перезагрузка его не повторяет (факты считаются один раз, на свистке).
 */
import { shallowRef } from 'vue';
import type { Album } from '../../engine/album/section';
import { cupMilestones, type Cup } from '../../engine/cup';
import type { Day } from '../../engine/day/section';
import type { FormState } from '../../engine/form/rank';
import type { CourseProgress } from '../../engine/course/reconcile';
import { stadiumView, type HouseId } from '../../engine/home';
import type { MatchSave } from '../../engine/match';
import type { Stadium } from '../../engine/home/section';
import type { Wallet } from '../../engine/rewards/section';
import { celebration, celebrateFacts, entryCelebrations, type CelebrateFacts, type CelebrateSnap, type Celebration } from '../../engine/story';
import { homeInputOf, type PackFacts } from './input';

/** Разделы, по которым считается слепок: те же, что у матча, плюс Кубок (вехи); нет Кубка — вех нет. */
export interface SnapSections {
  course: CourseProgress;
  day: Day;
  wallet: Wallet;
  stadium: Stadium;
  form: FormState;
  album: Album;
  cup?: Cup;
}

/** Слепок для `celebrateFacts`: ступень, золото — из входа Дома (одни правила с экраном), ранги, формы и вехи — из разделов. */
export function celebrateSnap(s: SnapSections, facts: PackFacts, today: string): CelebrateSnap {
  const st = stadiumView(homeInputOf(s, facts, {}, today));
  const m = s.cup === undefined ? null : cupMilestones(s.cup);
  return {
    built: st.built,
    golds: st.golds.length,
    milestones: m === null ? 0 : [m.first, m.group, m.semi, m.final !== null].filter(Boolean).length,
    prizes: s.album.prize.length,
    ranks: Object.values(s.form.fingers).reduce((a, f) => a + f.max, 0),
  };
}

/** Праздник матча для свистка (`FinishDeps.celebrate`): слепки разделов до и после записи. */
export const celebrateOf = (facts: PackFacts, today: string) => (before: MatchSave, after: MatchSave): CelebrateFacts =>
  celebrateFacts(celebrateSnap(before, facts, today), celebrateSnap(after, facts, today));

/** Какое здание метит «новое» (ступень, золото и «Стадион засиял» видны на самом стадионе — метки у них нет). */
const HOUSE_OF: Partial<Record<Celebration, HouseId>> = { milestone: 'museum', kit: 'locker', rank: 'locker' };

/** Праздник, переданный итогом Дому. Реактивен: метки «новое» читает вход Дома. */
const festival = shallowRef<CelebrateFacts>({});
export const setFestival = (f: CelebrateFacts | undefined): void => void (festival.value = f ?? {});
export const clearFestival = (): void => void (festival.value = {});
/** Призовые формы, выданные при открытии игрока (071 Т14): праздник «форма» на входе Дома; праздник итога не затирается. */
export const festivalOnEntry = (granted: readonly string[]): void => {
  if (granted.length > 0 && !festivalPending()) setFestival({ kit: true });
};
/** Что показать на входе: `show` — не больше двух (`ENTRY_LIMIT`), остальные — `news` метками. */
export const festivalNow = (): { show: Celebration[]; news: Celebration[] } => entryCelebrations(festival.value);

/** Здания с меткой «новое» от праздников сверх лимита входа; один раз на здание. */
export const freshHouses = (news: readonly Celebration[]): HouseId[] => [...new Set(news.flatMap((c) => HOUSE_OF[c] ?? []))];
/** Метки «новое» для входа Дома: читается в `providedExtras`, поэтому пересчёт входа видит смену праздника. */
export const festivalFresh = (): HouseId[] => freshHouses(festivalNow().news);
/** Ступень выросла — Дом играет М4 (рост) на входе, если праздник «ступень» среди показанных. */
export const stageFestival = (): boolean => festivalNow().show.includes('stage');
/** Есть праздник к показу: звено `celebrate` цепочки итога (`afterResult`, не больше одного после итога). */
export const festivalPending = (): boolean => celebration(festival.value) !== null;
