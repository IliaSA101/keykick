/**
 * Вход правил Дома из «читателя раздела» (`data(имя, пустое)`): одна сборка для экранов (`useHomeInput`) и для охраны
 * адреса (`router/houseLock`, 071 Т11) — чтобы замок здания по адресу считался теми же числами, что ярлык на Доме.
 */
import type { HomeInput } from '../../engine/home';
import { cupDef, seedOf, type Cup } from '../../engine/cup';
import { storyDef, type Story } from '../../engine/story';
import { albumDef, type Album } from '../../engine/album/section';
import { shopDef, type Shop } from '../../engine/shop/section';
import { emptyDay, type Day } from '../../engine/day/section';
import { emptySchool, type School } from '../../engine/school/section';
import type { CourseProgress } from '../../engine/course/reconcile';
import type { Stadium } from '../../engine/home/section';
import type { Wallet } from '../../engine/rewards/section';
import { learnDef, type Learn } from '../../engine/learn/section';
import { trainersDone } from '../../engine/school/order';
import { schoolExtras } from '../school/journal';
import { homeInputOf, type PackFacts } from './input';
import { providedExtras } from './provide';

export type SectionReader = <T>(name: string, empty: T) => T;

/** Виды с взятым тренажёром (учебная игра вида не ниже бронзы, 067-Р203): «Тур ждёт» и ожидание тренажёра их учитывают. */
export const trainersOfData = (data: SectionReader): string[] => trainersDone(data<Learn>(learnDef.name, learnDef.empty()).games);

export function homeInputOfData(data: SectionReader, pid: string, facts: PackFacts, today: string): HomeInput {
  const trainers = trainersOfData(data);
  const course = data<CourseProgress>('course:ru', { current: facts.order[0] ?? '', lessons: {}, archive: {}, leaguesDone: {} });
  const day = data<Day>('day', emptyDay());
  const wallet = data<Wallet>('wallet', { coins: 0, rest: 0, paid: [] });
  const stadium = data<Stadium>('stadium', { fans: 0, goals: 0 });
  const shop = data<Shop>(shopDef.name, shopDef.empty());
  const album = data<Album>(albumDef.name, albumDef.empty());
  const cup = data<Cup>(cupDef.name, cupDef.empty());
  const story = data<Story>(storyDef.name, storyDef.empty());
  const seed = seedOf(pid);
  return homeInputOf({ course, day, wallet, stadium, shop, album, cup, story, seed }, facts, { ...providedExtras(), ...schoolExtras(data<School>('school', emptySchool()), day, today, trainers) }, today);
}
