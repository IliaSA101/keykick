/**
 * Геометрический E2E-хелпер `assertNoOverlap` (075 Т1, Орг-момент п. 2, 075-Р1 п. 2):
 * 1) проверяет `0 px` пересечения плавающих `CoachBubble` (портрет `.ava` и пузырь `.kb-bub`) и плашек событий
 *    с интерактивными карточками экрана;
 * 2) проверяет отсутствие переноса кнопок строки на 2-ю строку и однострочность подписей `.key-btn` на `1920` и `1024`.
 */
import { expect, type Page } from '@playwright/test';

export interface RectBox {
  id: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ButtonRowSample {
  rowId: string;
  buttons: RectBox[];
  labels?: readonly RectBox[] | undefined;
}

export interface WrappedButtonSample {
  id: string;
  lineTops: number[];
  overflowX: number;
}

export interface AssertNoOverlapOptions {
  /** Метка экрана/состояния для понятного сообщения об ошибке. */
  label?: string | undefined;
  /** Селекторы плавающих элементов (`CoachBubble`, плашки событий, карточка стенгазеты). */
  floatings?: readonly string[] | undefined;
  /** Селекторы интерактивных карточек и панелей, которые нельзя перекрывать. */
  cards?: readonly string[] | undefined;
  /** Селекторы горизонтальных строк кнопок, где запрещён перенос кнопки на 2-ю строку. */
  buttonRows?: readonly string[] | undefined;
  /** Селекторы кнопок, чья основная подпись обязана помещаться в 1 строку без переноса и обрезки. */
  buttons?: readonly string[] | undefined;
  /** Допуск субпиксельного округления `zoom` (по умолчанию `0.5 px`; реальный наезд `>= 1 px` всегда падает). */
  tolerancePx?: number | undefined;
}

export const DEFAULT_FLOATING_SELECTORS: readonly string[] = [
  '.kb-coach .ava',
  '.kb-coach .kb-bub',
  '.kb-event',
  '.stand-card',
];

export const DEFAULT_CARD_SELECTORS: readonly string[] = [
  '.gocard',
  '.kb-cupcard',
  '.homerow > *',
  '.lc',
  '[data-coach-panel]',
  '[data-fun]',
  '.pickwin',
  '.pa-remind',
];

export const DEFAULT_BUTTON_ROW_SELECTORS: readonly string[] = [
  '#pa-copies li',
  '.pa-row',
  '.homerow',
  '[data-btn-row]',
];

export const DEFAULT_SINGLE_LINE_BUTTON_SELECTORS: readonly string[] = [
  '.key-btn',
  'button.pa-subtab',
];

/** Возвращает размеры пересечения двух прямоугольников `{ dx, dy }` (`0`, если не пересекаются). */
export function rectOverlapSize(a: RectBox, b: RectBox): { dx: number; dy: number } {
  const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  if (dx <= 0 || dy <= 0) return { dx: 0, dy: 0 };
  return { dx, dy };
}

/** Находит все пары пересекающихся плавающих элементов и интерактивных карточек сверх допуска `tolerancePx`. */
export function findRectOverlaps(
  floatings: readonly RectBox[],
  cards: readonly RectBox[],
  tolerancePx = 0.5,
): string[] {
  const issues: string[] = [];
  for (const fl of floatings) {
    for (const card of cards) {
      const { dx, dy } = rectOverlapSize(fl, card);
      if (dx > tolerancePx && dy > tolerancePx) {
        issues.push(
          `пересечение ${dx.toFixed(1)}×${dy.toFixed(1)} px: «${fl.id}» [${Math.round(fl.left)},${Math.round(fl.top)}..${Math.round(fl.right)},${Math.round(fl.bottom)}] поверх «${card.id}» [${Math.round(card.left)},${Math.round(card.top)}..${Math.round(card.right)},${Math.round(card.bottom)}]`,
        );
      }
    }
  }
  return issues;
}

/** Находит строки кнопок, где хотя бы одна кнопка (или вся группа кнопок под подписью span/em) перенеслась на 2-ю строку. */
export function findWrappedButtonRows(rows: readonly ButtonRowSample[]): string[] {
  const issues: string[] = [];
  for (const row of rows) {
    if (row.buttons.length === 0) continue;
    let wrappedBetweenButtons = false;
    if (row.buttons.length >= 2) {
      const centers = row.buttons.map((b) => b.top + b.height / 2);
      const heights = row.buttons.map((b) => b.height);
      const minCenter = Math.min(...centers);
      const maxCenter = Math.max(...centers);
      const minHeight = Math.min(...heights);
      const maxSpread = Math.max(6, minHeight * 0.45);
      if (maxCenter - minCenter > maxSpread) {
        const coords = row.buttons.map((b) => `«${b.id}»(y=${Math.round(b.top)},h=${Math.round(b.height)})`).join(', ');
        issues.push(`перенос кнопок на 2-ю строку в «${row.rowId}»: ${coords}`);
        wrappedBetweenButtons = true;
      }
    }
    if (!wrappedBetweenButtons && row.labels && row.labels.length > 0) {
      const topLabel = row.labels.reduce((best, cur) => (cur.top < best.top ? cur : best), row.labels[0]!);
      const dropped = row.buttons.some(
        (b) => b.top >= topLabel.bottom - 2 || b.top - topLabel.top > Math.max(12, topLabel.height * 0.75),
      );
      if (dropped) {
        const coords = row.buttons.map((b) => `«${b.id}»(y=${Math.round(b.top)},h=${Math.round(b.height)})`).join(', ');
        issues.push(
          `перенос кнопок на 2-ю строку под подписью в «${row.rowId}»: подпись «${topLabel.id}»(y=${Math.round(topLabel.top)},h=${Math.round(topLabel.height)}), кнопки ${coords}`,
        );
      }
    }
  }
  return issues;
}

/** Находит кнопки, чья основная подпись перенеслась на 2+ строки или обрезана по ширине. */
export function findMultilineOrClippedButtons(samples: readonly WrappedButtonSample[]): string[] {
  const issues: string[] = [];
  for (const s of samples) {
    if (s.lineTops.length >= 2) {
      const minTop = Math.min(...s.lineTops);
      const maxTop = Math.max(...s.lineTops);
      if (maxTop - minTop > 4) {
        issues.push(`текст кнопки в 2+ строки: «${s.id}» (разброс строк ${(maxTop - minTop).toFixed(1)} px)`);
      }
    }
    if (s.overflowX > 2) {
      issues.push(`горизонтальное переполнение кнопки: «${s.id}» (+${s.overflowX.toFixed(1)} px)`);
    }
  }
  return issues;
}

/** Дожидается готовности шрифтов и двух кадров `requestAnimationFrame`, затем проверяет геометрию экрана. */
export async function assertNoOverlap(page: Page, options: AssertNoOverlapOptions = {}): Promise<void> {
  const floatSelectors = [...(options.floatings ?? DEFAULT_FLOATING_SELECTORS)];
  const cardSelectors = [...(options.cards ?? DEFAULT_CARD_SELECTORS)];
  const rowSelectors = [...(options.buttonRows ?? DEFAULT_BUTTON_ROW_SELECTORS)];
  const buttonSelectors = [...(options.buttons ?? DEFAULT_SINGLE_LINE_BUTTON_SELECTORS)];
  const tolerancePx = options.tolerancePx ?? 0.5;
  const prefix = options.label ? `[${options.label}] ` : '';

  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
  });

  const snapshot = await page.evaluate(
    ({ floatSel, cardSel, rowSel, btnSel }) => {
      const isVisible = (el: Element): el is HTMLElement => {
        if (!(el instanceof HTMLElement)) return false;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity) <= 0.01) {
          return false;
        }
        const r = el.getBoundingClientRect();
        return r.width > 0.5 && r.height > 0.5;
      };

      const labelOf = (el: HTMLElement, fallback: string): string => {
        const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 42);
        const tag = el.tagName.toLowerCase();
        const cls = el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
        return text ? `${tag}${cls}(${text})` : `${tag}${cls || fallback}`;
      };

      const toBox = (el: HTMLElement, fallback: string): RectBox => {
        const r = el.getBoundingClientRect();
        return {
          id: labelOf(el, fallback),
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
      };

      const collectElements = (selectors: string[]): HTMLElement[] => {
        const seen = new Set<HTMLElement>();
        for (const sel of selectors) {
          for (const node of document.querySelectorAll(sel)) {
            if (isVisible(node)) seen.add(node);
          }
        }
        return [...seen];
      };

      const floatEls = collectElements(floatSel);
      const cardEls = collectElements(cardSel);

      const pairsFloatings: RectBox[] = floatEls.map((el, i) => toBox(el, `#float-${i}`));
      const pairsCards: { box: RectBox; relatedTo: number[] }[] = cardEls.map((cardEl, j) => {
        const relatedTo: number[] = [];
        floatEls.forEach((flEl, i) => {
          if (flEl.contains(cardEl) || cardEl.contains(flEl)) relatedTo.push(i);
        });
        return { box: toBox(cardEl, `#card-${j}`), relatedTo };
      });

      const rowEls = collectElements(rowSel);
      const rows: ButtonRowSample[] = rowEls.map((rowEl, idx) => {
        const inNestedDialog = (node: HTMLElement): boolean => {
          const flow = node.closest('.pa-flow, [role="alertdialog"]');
          return Boolean(flow && flow !== rowEl && rowEl.contains(flow));
        };
        const btns = [...rowEl.querySelectorAll('button, .key-btn')].filter((b): b is HTMLElement => {
          if (!isVisible(b)) return false;
          // Исключаем кнопки внутри раскрытого на новую полосу диалога подтверждения .pa-flow (flex-basis: 100%).
          return !inNestedDialog(b);
        });
        const lbls = [...rowEl.querySelectorAll('span, em')].filter((el): el is HTMLElement => {
          if (!isVisible(el)) return false;
          if (el.closest('button, .key-btn, label.pa-fld')) return false;
          if (inNestedDialog(el)) return false;
          return (el.textContent ?? '').trim().length > 0;
        });
        return {
          rowId: labelOf(rowEl, `#row-${idx}`),
          buttons: btns.map((b, bi) => toBox(b, `#btn-${bi}`)),
          labels: lbls.map((l, li) => toBox(l, `#lbl-${li}`)),
        };
      });

      const btnEls = collectElements(btnSel);
      const buttons: WrappedButtonSample[] = btnEls.map((btn, idx) => {
        const lineTops: number[] = [];
        const walker = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            // Штатный подстрочник клавиши (<small>Enter</small>) в KeyButton.vue — отдельный этаж по дизайну ЭБ.
            if (parent.closest('small')) return NodeFilter.FILTER_REJECT;
            return (node.nodeValue ?? '').trim().length > 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
          },
        });
        let textNode = walker.nextNode();
        while (textNode) {
          const range = document.createRange();
          range.selectNodeContents(textNode);
          for (const rect of range.getClientRects()) {
            if (rect.width > 0.5 && rect.height > 0.5) lineTops.push(rect.top);
          }
          textNode = walker.nextNode();
        }
        return {
          id: labelOf(btn, `#button-${idx}`),
          lineTops,
          overflowX: btn.scrollWidth - btn.clientWidth,
        };
      });

      return { pairsFloatings, pairsCards, rows, buttons };
    },
    {
      floatSel: floatSelectors,
      cardSel: cardSelectors,
      rowSel: rowSelectors,
      btnSel: buttonSelectors,
    },
  );

  const overlapIssues: string[] = [];
  snapshot.pairsFloatings.forEach((fl, fi) => {
    const unrelatedCards = snapshot.pairsCards.filter((c) => !c.relatedTo.includes(fi)).map((c) => c.box);
    overlapIssues.push(...findRectOverlaps([fl], unrelatedCards, tolerancePx));
  });

  const allIssues = [
    ...overlapIssues,
    ...findWrappedButtonRows(snapshot.rows),
    ...findMultilineOrClippedButtons(snapshot.buttons),
  ].map((msg) => `${prefix}${msg}`);

  expect(allIssues).toEqual([]);
}
