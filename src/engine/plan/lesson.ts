/**
 * Курс: урок и словарь в том виде, на котором строится план (060-Т9а). Урок собирает `parseLessons.ts` из файла уроков
 * пакета (`lessons.json`) и его текстов; словарь — `dictionary.ts` из `content/dictionary.json`.
 */
import type { PackLessonRecipe } from '../../content/schema/pack';
import type { Layout } from '../typing/keymap';
import type { Material } from './lessonModel';

export interface CourseLesson {
  id: string;
  league: string;
  /** Номер в лиге, с 1. */
  n: number;
  stage: number;
  name: string;
  friendly: boolean;
  control: boolean;
  keys: string;
  newKeys: string;
  focus: string;
  focusWeak: number;
  material: Material;
  wordLen?: [number, number];
  trap: boolean;
  noWords: boolean;
  chants: boolean;
  attacks: number[];
  rows: number;
  g: number;
  c: number;
  warmup: number;
  tips: string[];
  /** Id раскладки курса (`jcuken-win`), на которой написан урок. */
  layout: Layout;
  /** Ширина строки атаки в знаках (из файла уроков пакета). */
  rowWidth: number;
  /** Лесенка материала урока: `ladders[material]`, по одной ступени на атаку. */
  ladder: Material[];
  /** Режиссёрский рецепт урока из `recipes.json` (если пакет его содержит, 073 Т1). */
  recipe?: PackLessonRecipe;
  /** Авторский рецепт матча Кубка для этого урока-якоря (`<курс>.<лига>.cup-<N>`, Методика v2.5, 074 Т1а). */
  cupRecipe?: PackLessonRecipe;
  /** Слабые клавиши формы игрока для адаптивного выбора дублёров в Кубке (строчные буквы). */
  cupWeak?: string;
  /** Номер попытки урока (`LessonMark.tries`, 0 — первый заход: канон `[0]`; > 0 — переигровка с дублёрами). */
  attempt?: number;
}

export interface Dictionary {
  words: string[];
  phrases: string[];
  chants: string[];
}
