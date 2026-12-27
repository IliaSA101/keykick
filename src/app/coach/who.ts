/**
 * Тренер клуба — одна вещь на всех экранах (071 Т2, 1.2): имя, короткое имя для реплик, круглое лицо и фигура в рост.
 * Раньше пузырь и строка тренера брали «Тренер Макс» и его лицо по умолчанию, а имя из сохранения передавали только два экрана.
 * `coachOf` — чистая функция (тест без Vue), `useCoach` — подключение к сохранению игрока.
 * Нет id, id неизвестен или картинки нет — тренер по умолчанию из `content/coach.json` (старое сохранение, ТЗ-11.23).
 */
import { computed, type ComputedRef } from 'vue';
import coach from '../../content/coach.json';
import type { ArtKey } from '../../art/assets';
import { useSession } from '../save/session';

export interface CoachWho {
  id: string;
  /** Полное имя для подписи реплики: «Тренер Вера». */
  name: string;
  /** Короткое имя для текста («Я Вера»). */
  short: string;
  /** Круглое лицо 160×160 — пузырь, строка итога, тур. */
  face: ArtKey;
  /** Фигура в рост — «Минута тренера». */
  full: ArtKey;
}

/** Картинки по id из `coach.json`; новый тренер без записи здесь показывается лицом и фигурой тренера по умолчанию. */
const ART: Record<string, { face: ArtKey; full: ArtKey }> = {
  young: { face: 'coachFace', full: 'baseCoachYoungFull' },
  veteran: { face: 'coachFaceVeteran', full: 'baseCoachVeteranFull' },
  ponytail: { face: 'coachFacePonytail', full: 'baseCoachPonytailFull' },
  bigbeard: { face: 'coachFaceBigbeard', full: 'baseCoachBigbeardFull' },
};

/** Тренер клуба по полю `coach` раздела `club`; клуба или id нет — тренер по умолчанию. */
export function coachOf(club: { coach?: string } | undefined): CoachWho {
  const list = coach.coaches;
  const found = list.find((c) => c.id === club?.coach) ?? list.find((c) => c.id === coach.default) ?? list[0];
  const id = found?.id ?? coach.default;
  return { id, name: found?.name ?? '', short: found?.short ?? '', ...(ART[id] ?? ART[coach.default]!) };
}

/** Тренер текущего игрока вкладки; игрока нет — по умолчанию. */
export function useCoach(): ComputedRef<CoachWho> {
  const session = useSession();
  return computed(() => {
    const p = session.player.value;
    return coachOf(p.kind === 'ok' ? (p.env.sections.club?.data as { coach?: string } | undefined) : undefined);
  });
}
