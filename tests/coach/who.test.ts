/**
 * Тренер — одна вещь на всех экранах (071 Т2, 1.2): имя, короткое имя, лицо и фигура берутся из выбора ребёнка, не из «Макса по умолчанию».
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import coach from '../../src/content/coach.json';
import { coachOf } from '../../src/app/coach/who';
import { artFiles } from '../../src/art/assets';
import { coachNameOf } from '../../src/engine/club/start';
import { ru } from '../../src/i18n/ru';

const ids = coach.coaches.map((c) => c.id);

describe('тренер клуба: имя, лицо и фигура (071 Т2)', () => {
  it('для каждого из четырёх id — своё имя, короткое имя, лицо и фигура', () => {
    // Ловит: экран показывает Макса при другом тренере — одно и то же лицо или имя у разных id.
    expect(ids).toHaveLength(4);
    for (const id of ids) {
      const w = coachOf({ coach: id });
      const row = coach.coaches.find((c) => c.id === id)!;
      expect(w.id).toBe(id);
      expect(w.name).toBe(row.name);
      expect(w.short).toBe(row.short);
      expect(w.name).toContain(w.short);
    }
    for (const field of ['name', 'short', 'face', 'full'] as const) {
      expect(new Set(ids.map((id) => coachOf({ coach: id })[field])).size, field).toBe(4);
    }
  });

  it('имя то же, что у подписей других мест (`coachNameOf`)', () => {
    // Ловит: две таблицы имён — «Клуб» подписывает одним тренером, пузырь — другим.
    for (const id of ids) expect(coachOf({ coach: id }).name).toBe(coachNameOf(id));
  });

  it('картинки каждого тренера лежат в `public/`', () => {
    // Ловит: ключ есть, файла нет — круг пустой или фигура не грузится у «Веры» и «Бородача».
    for (const id of ids) {
      const w = coachOf({ coach: id });
      for (const key of [w.face, w.full]) expect(existsSync(join(__dirname, '../../public', artFiles[key])), `${id}: ${key}`).toBe(true);
    }
  });

  it('старое сохранение: нет клуба, пустой или неизвестный id — тренер по умолчанию', () => {
    // Ловит: пустое `club.coach = ''` даёт пустое имя или пропавшее лицо (край спеки 1.2).
    const def = coachOf({ coach: coach.default });
    for (const club of [undefined, {}, { coach: '' }, { coach: 'нет-такого' }]) expect(coachOf(club)).toEqual(def);
    expect(def.name).not.toBe('');
  });

  it('текст приветствия подставляет короткое имя тренера', () => {
    // Ловит: «Я Макс» зашито в тексте — у Веры реплика звучит чужим голосом.
    expect(ru.kit.sheet.coachText).toContain('{name}');
    expect(ru.kit.sheet.coachText).not.toMatch(/Макс/);
  });
});
