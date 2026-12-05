import { describe, expect, it } from 'vitest';
import coverage from '../e2e/frame-coverage.json';

const frames = coverage.frames.map((frame) => ({ ...frame, existing: frame.existing as string[] }));
const scoped = (code: string) => frames.find((frame) => frame.code === code);

describe('К13 071-Т67: независимый страж пакетной рисковой сверки 20 кадров 4.2', () => {
  it('К13 071-Т67 Э6.47 и Э6.50 закрепляют все 7 восстановленных блоков М1.4, а Э6.85/.89/.91/.93/.95 — напоминание и корзину', () => {
    // Ловит: откат родительских кадров в contract, пропажу любого блока М1.4 и смешение состояний корзины.
    const m14Blocks = [
      'Поставить урок', 'Трудные клавиши', 'Время игры: Саша', 'Правило атаки: Саша',
      'Перерыв по таймеру (общий для всех игроков)', 'Копии сохранений', 'Игроки',
    ];
    for (const [code, id] of [['Э6.47', 'parent.main'], ['Э6.50', 'parent.attack']] as const) {
      const frame = scoped(code);
      expect(frame, code).toMatchObject({ id, width: 1920, type: 'scoped', runner: 'smoke', area: `[data-frame="${id}"] main.pa` });
      expect(frame?.requiredTexts, code).toEqual(expect.arrayContaining(m14Blocks));
      expect(frame?.requiredActions, code).toHaveLength(14);
    }
    expect(scoped('Э6.47')?.requiredTexts).toContain('Урок 17 из 32: Слова длиннее');
    expect(scoped('Э6.50')?.requiredTexts).toEqual(expect.arrayContaining(['Гол — до', 'Гол соперника — с', '1–2 ошибки — вратарь отбил']));

    const parentStates: Record<string, { id: string; text: string; action: string; actions: number; forbidden: string }> = {
      'Э6.85': { id: 'parent.remind-old', text: 'Сохраните клуб в файл — браузер может стереть сохранения. Последний раз: 29 дней назад.', action: 'Сохранить файл', actions: 14, forbidden: 'Последний раз: 19 дней назад.' },
      'Э6.89': { id: 'parent.bin-ask', text: 'Удалить игрока Миша?', action: 'Скачать файл: Миша', actions: 17, forbidden: 'Очистить корзину' },
      'Э6.91': { id: 'parent.bin-after', text: 'Миша — 18.11', action: 'Очистить корзину', actions: 15, forbidden: 'Удалить игрока Миша?' },
      'Э6.93': { id: 'parent.bin-clear', text: 'Очистить корзину: Миша', action: 'Отмена', actions: 17, forbidden: 'Удалить игрока Миша?' },
      'Э6.95': { id: 'parent.bin-back', text: 'Миша вернулся из корзины: он снова во вкладках, клуб и уроки на месте.', action: 'Начать заново: Миша', actions: 14, forbidden: 'Корзина:' },
    };
    for (const [code, wanted] of Object.entries(parentStates)) {
      const frame = scoped(code);
      expect(frame, code).toMatchObject({ id: wanted.id, width: 1920, type: 'scoped', runner: 'smoke', area: `[data-frame="${wanted.id}"] main.pa` });
      expect(frame?.requiredTexts, code).toContain(wanted.text);
      expect(frame?.requiredActions, code).toContain(wanted.action);
      expect(frame?.requiredActions, code).toHaveLength(wanted.actions);
      expect(frame?.forbidden, code).toContain(wanted.forbidden);
    }
  });

  it('К13 071-Т67 13 игровых рисковых кадров Э2/Э2К/Э4/Э5/Э8 сохраняют точные области, тексты, картинки и действия', () => {
    // Ловит: возврат в contract, потерю ожидания загрузки карты, пропажу карточек игроков, наград или пяти учебных игр.
    const expected: Record<string, { id: string; area: string; text: string; images: number; asset?: string; actions: number }> = {
      'Э2.42': { id: 'map.bus', area: '[data-frame="map.bus"] main.mapscreen:not(.wait)', text: 'Урок 17 · в гостях', images: 13, asset: 'young-face.webp', actions: 10 },
      'Э2К.01': { id: 'shop.17', area: '[data-frame="shop.17"] main.shop', text: 'Лавка двора · «Прогресс»', images: 16, asset: 'banner.webp', actions: 1 },
      'Э2К.22': { id: 'kitview.kit-view', area: '[data-frame="kitview.kit-view"] .kb-modal', text: '5 из 5 собранных · ← →', images: 1, asset: 'boots-yard.webp', actions: 4 },
      'Э2К.25': { id: 'kitview.players-ranks', area: '[data-frame="kitview.players-ranks"] main.locker', text: 'Карточки игроков · «Прогресс»', images: 10, asset: 'player-08.webp', actions: 2 },
      'Э4.29': { id: 'game-keepy.end', area: '[data-frame="game-keepy.end"] main.keepy', text: '33 удара подряд', images: 1, asset: 'sasha-joy.webp', actions: 2 },
      'Э4.32': { id: 'game-memo.play', area: '[data-frame="game-memo.play"] main.memo', text: 'Тренировочная база · Мемори формы', images: 0, actions: 1 },
      'Э5.34': { id: 'cup-match.series-win', area: '[data-frame="cup-match.series-win"] main.result', text: 'Серия наша! 2 чистых из 3', images: 11, asset: 'keeper-sad.webp', actions: 3 },
      'Э5.41': { id: 'cup-awards.r-silver', area: '[data-frame="cup-awards.r-silver"] .kb-modal', text: 'Финал: серебро', images: 1, asset: 'medal.webp', actions: 2 },
      'Э8.02': { id: 'learn-arrows.play', area: '[data-frame="learn-arrows.play"] [role="dialog"]', text: 'Пас стрелками', images: 1, asset: 'icon-pass-arrows.webp', actions: 0 },
      'Э8.11': { id: 'learn-puzzle.play', area: '[data-frame="learn-puzzle.play"] [role="dialog"]', text: 'Собери клавиатуру', images: 1, asset: 'icon-keyboard-build.webp', actions: 0 },
      'Э8.14': { id: 'learn-pick.play', area: '[data-frame="learn-pick.play"] [role="dialog"]', text: 'Отбор в состав', images: 2, asset: 'icon-squad-pick.webp', actions: 5 },
      'Э8.17': { id: 'learn-board.play', area: '[data-frame="learn-board.play"] [role="dialog"]', text: 'Табло: минута и счёт в одной строке.', images: 3, asset: 'arena-scoreboard.webp', actions: 1 },
      'Э8.21': { id: 'learn-sheet.play', area: '[data-frame="learn-sheet.play"] [role="dialog"]', text: 'Заявка на матч', images: 3, asset: 'arena-sheet-board.webp', actions: 1 },
    };
    for (const [code, wanted] of Object.entries(expected)) {
      const frame = scoped(code);
      expect(frame, code).toMatchObject({ id: wanted.id, width: 1920, type: 'scoped', runner: 'smoke', area: wanted.area });
      expect(frame?.requiredTexts, code).toContain(wanted.text);
      expect(frame?.requiredImages, code).toHaveLength(wanted.images);
      if (wanted.asset) expect(frame?.requiredImages, code).toContain(wanted.asset);
      expect(frame?.requiredActions, code).toHaveLength(wanted.actions);
    }
    expect(scoped('Э2.42')?.forbidden).toContain('Загружаем карту…');
    expect(scoped('Э5.41')?.forbidden).toContain('Кубок наш!');
  });

  it('К13 071-Т67 пакет содержит ровно 20 кадров; итоговая сводка — scoped 87, contract 64, smoke 150', () => {
    // Ловит: неполный перевод пакета Т67 и рассинхрон счётчиков frame-coverage.json.
    const codes = [
      'Э6.47', 'Э6.50', 'Э6.85', 'Э6.89', 'Э6.91', 'Э6.93', 'Э6.95',
      'Э2.42', 'Э2К.01', 'Э2К.22', 'Э2К.25', 'Э4.29', 'Э4.32',
      'Э5.34', 'Э5.41', 'Э8.02', 'Э8.11', 'Э8.14', 'Э8.17', 'Э8.21',
    ];
    expect(codes).toHaveLength(20);
    expect(frames.filter((frame) => codes.includes(frame.code) && frame.type === 'scoped')).toHaveLength(20);
    expect(coverage.counts).toMatchObject({ frames: 156, byType: { contract: 64, scoped: 87 }, byRunner: { smoke: 150 } });
  });
});
