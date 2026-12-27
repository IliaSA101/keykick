/**
 * «Совет на сегодня» по щелчку на тренера Дома (071 Т6, Р13, Г.33): клавиши — те же две, что берёт «Минута тренера» (`minuteOf`).
 * Трудные клавиши из раздела `coach` и открытая База — совет с отсылкой к Минуте на Базе; трудных нет или База закрыта (урок 1) —
 * совет по свежим клавишам урока, без отсылки на закрытую дверь. Клавиш нет совсем (урока нет) — пустая строка: пузырь молчит.
 */
import { emptyCoach, type CoachKeys } from '../../engine/coach/section';
import type { FormState } from '../../engine/form/rank';
import type { CourseLesson } from '../../engine/plan/lesson';
import { keymap } from '../../engine/typing/layouts';
import { ru } from '../../i18n/ru';
import { fill } from '../home/texts';
import { keysText, minuteOf } from './run';

/** Текст совета; `baseOpen` — замок Базы снят (`systemOpen('base', input)`), `lesson` — урок минуты (`minuteLesson`). */
export function tipText(coach: CoachKeys, form: FormState, lesson: CourseLesson | null, baseOpen: boolean): string {
  // База закрыта — трудные клавиши не показываем: Минуты нет, совет по свежим клавишам урока (пустой раздел → `minuteOf` берёт свежие)
  const setup = minuteOf(baseOpen ? coach : emptyCoach(), form, keymap, lesson);
  if (setup.keys === '') return '';
  const t = ru.home.coach;
  return fill(!setup.fresh && baseOpen ? t.tip : t.tipLesson, { keys: keysText(setup.keys) });
}
