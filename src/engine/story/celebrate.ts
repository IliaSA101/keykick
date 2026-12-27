/**
 * Праздник после итога и на входе в Дом (068 Т3, звено `celebrate` цепочки 067 К-Б, ТЗ-10.11, 068-Р15): по старшинству
 * титул → эмблема 10/10 → «Стадион засиял» → ступень → золото ступени → веха → форма → ранг. После итога — не больше одного,
 * на входе — не больше двух; остальные — метка «новое» на здании (окон у них нет, кроме титула).
 */
export const CELEBRATIONS = ['title', 'emblem', 'stadium', 'stage', 'gold', 'milestone', 'kit', 'rank'] as const;
export type Celebration = (typeof CELEBRATIONS)[number];

/** Какие праздники накопились (поставщики — разделы подсистем; здесь только «есть или нет»). */
export type CelebrateFacts = Partial<Record<Celebration, boolean>>;

/** Сколько праздников подряд на входе в Дом (023-Р11). */
export const ENTRY_LIMIT = 2;

const pending = (f: CelebrateFacts): Celebration[] => CELEBRATIONS.filter((c) => f[c] === true);

/** Праздник после итога матча: самый старший, один; нет — `null` (звено цепочки пропускается). */
export const celebration = (f: CelebrateFacts): Celebration | null => pending(f)[0] ?? null;

/** Вход в Дом: `show` — окна (≤ 2, по старшинству), `news` — остальные, меткой «новое». */
export function entryCelebrations(f: CelebrateFacts): { show: Celebration[]; news: Celebration[] } {
  const all = pending(f);
  return { show: all.slice(0, ENTRY_LIMIT), news: all.slice(ENTRY_LIMIT) };
}

/**
 * Слепок сохранения для праздника (071 Т7): только числа, по которым видно «выросло». Собирает слепок `app/home/celebrate.ts`
 * (ему доступны вход Дома и пакет); здесь — сравнение двух слепков, чистая функция.
 */
export interface CelebrateSnap {
  /** Построено ступеней стадиона. */
  built: number;
  /** Золотых ступеней, видимых на стадионе (золото включается с порога ★ лиги). */
  golds: number;
  /** Вех Кубка достигнуто (первый матч, группа, полуфинал). */
  milestones: number;
  /** Призов (форм) в альбоме. */
  prizes: number;
  /** Сумма рангов пальцев. */
  ranks: number;
}

/**
 * Праздники по разнице сохранения до и после матча (071 Т7, 068-Р15): ступень выросла, золотых больше, «Стадион засиял»
 * (золото только что включилось), веха, новая форма, ранг пальца. Титул и эмблема 10/10 — не отсюда (у них свои окна).
 * Факты считаются от двух слепков, а не от памяти вкладки: тот же матч не даст праздник дважды.
 */
export function celebrateFacts(before: CelebrateSnap, after: CelebrateSnap): CelebrateFacts {
  return {
    stadium: before.golds === 0 && after.golds > 0,
    stage: after.built > before.built,
    gold: after.golds > before.golds,
    milestone: after.milestones > before.milestones,
    kit: after.prizes > before.prizes,
    rank: after.ranks > before.ranks,
  };
}
