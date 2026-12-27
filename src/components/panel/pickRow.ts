/** Строка выбора: состояние — пройден (`done`), «за звёздами» (`ring`), текущий (`cur`); `sel` — выбрана стрелками (белая рамка). */
export interface PickRow {
  /** Ключ строки для событий `pick` и `play` (номер урока); не задан — номер строки в списке. */
  n?: number;
  name: string;
  sub: string;
  stars: string;
  state: 'done' | 'ring' | 'cur';
  sel?: boolean;
  /** Метка рядом с подписью («товарищеский»). */
  tag?: string;
  /** Подпись режима («режим: за звёздами») в подзаголовке строки. */
  mode?: string;
  /** Ярлык «сегодня» в подзаголовке строки. */
  today?: string;
  /** Подпись кнопки «играть» в подвале карточки (значок ▶ ставит компонент). */
  play?: string;
}

/** Выбранная строка списка и её ключ (`n ?? индекс`) для стабильной кнопки запуска в подвале `PickCard`. */
export function selectedPickRow(rows: readonly PickRow[]): { row: PickRow; key: number } | null {
  const idx = rows.findIndex((r) => r.sel);
  if (idx >= 0) {
    const row = rows[idx]!;
    return { row, key: row.n ?? idx };
  }
  const withPlay = rows.findIndex((r) => Boolean(r.play));
  if (withPlay >= 0) {
    const row = rows[withPlay]!;
    return { row, key: row.n ?? withPlay };
  }
  return null;
}
