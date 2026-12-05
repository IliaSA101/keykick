/** Подсказка шкалы и строка П11 собираются из одного `pathTip` и одних текстов: состояние лиги не расходится. */
import { fill } from '../home/texts';
import { pathTip, type PathView } from '../../engine/path';
import type { League } from '../../engine/nav';
import { plural } from '../../i18n/plural';
import { ru } from '../../i18n/ru';

const t = ru.path;

/** Одна строка состояния лиги без её имени — для ярлыка уровня C ≠ L и метки «Следующее». */
export function pathStatus(v: PathView, league: League): string | null {
  const tp = pathTip(v, league);
  if (!tp) return null;
  if (tp.kind === 'lessons') return fill(t.levelLessons, { n: tp.n, lessons: plural(tp.n, t.lessonForms) });
  if (tp.kind === 'gate') return tp.open ? t.gate.open : t.gate.building;
  return fill(t.tipAfter, { prev: ru.league.after[tp.prev as keyof typeof ru.league.after] });
}

/** Та же строка с именем лиги — подсказка у деления шкалы. */
export function pathTipText(v: PathView, league: League): string | null {
  const tp = pathTip(v, league);
  const name = ru.league.names[league];
  if (!tp) return null;
  if (tp.kind === 'lessons') return fill(t.tipLessons, { name, n: tp.n, lessons: plural(tp.n, t.lessonForms) });
  if (tp.kind === 'gate') return fill(t.tipGate, { name, state: tp.open ? t.gate.open : t.gate.building });
  return `${name} · ${fill(t.tipAfter, { prev: ru.league.after[tp.prev as keyof typeof ru.league.after] })}`;
}
