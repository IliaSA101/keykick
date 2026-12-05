import { markFirst, seenDef, type Seen } from '../../engine/seen/section';

export const HANDS_HELP_FIRST = 'match-hands';

type Sections = Readonly<Record<string, { data: unknown } | undefined>> | undefined;

export function seeHandsHelp(sections: Sections, day: string): { seen: Seen } | null {
  const seen = (sections?.[seenDef.name]?.data as Seen | undefined) ?? seenDef.empty();
  const next = markFirst(seen, HANDS_HELP_FIRST, day);
  return next === null ? null : { seen: next };
}
