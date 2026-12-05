/** Отчёт для разбора (069 Т3, К7): полный состав, изоляция отказов частей и имя локального файла. */
import { describe, expect, it } from 'vitest';
import { buildReport, reportFileName, type ReportMeta } from '../../src/engine/report/build';
import { collectReport, type CollectDeps } from '../../src/app/report/collect';

const meta: ReportMeta = {
  made: '2026-11-24T01:23:45.000Z',
  app: '2.0.0',
  channel: 'next',
  base: '/keykick/next/',
  route: '#/parent',
  browser: { ua: 'Browser', lang: 'ru', window: [1024, 640], screen: [1920, 1080], dpr: 2 },
};

function deps(): CollectDeps {
  return {
    meta,
    save: () => '{"kind":"keykick-save"}',
    matches: () => [{ matchId: 'm1', seed: 7, events: [], at: 1 }],
    events: () => [{ t: 2, kind: 'error', text: 'boom' }],
  };
}

describe('отчёт (К7)', () => {
  // Ловит: из отчёта пропала часть сохранения, журналов, версии, браузера или окна — разбор становится неполным.
  it('К7 содержит сохранение, оба журнала, версию, канал, адрес, браузер и окно', () => {
    const report = buildReport(meta, {
      save: 'save-text',
      matches: [{ matchId: 'm1' }],
      events: [{ t: 2, kind: 'error', text: 'boom' }],
    });
    expect(report).toEqual({
      kind: 'keykick-report',
      fmt: 1,
      ...meta,
      save: 'save-text',
      matches: [{ matchId: 'm1' }],
      events: [{ t: 2, kind: 'error', text: 'boom' }],
    });
  });

  // Ловит: отказ IndexedDB или экспорта роняет весь отчёт вместо пометки только неработавшей части.
  it.each(['save', 'matches', 'events'] as const)('К7 сбой части %s → unavailable, остальные части сохраняются, броска нет', async (part) => {
    const input = deps();
    input[part] = () => {
      throw new Error(`no ${part}`);
    };
    const report = await collectReport(input);
    expect(report[part]).toEqual({ unavailable: `no ${part}` });
    for (const other of ['save', 'matches', 'events'] as const) {
      if (other !== part) expect(report[other]).not.toHaveProperty('unavailable');
    }
    expect(report.app).toBe('2.0.0');
    expect(report.browser.window).toEqual([1024, 640]);
  });

  // Ловит: отсутствие базы превращается в пустой журнал, неотличимый от «ошибок не было».
  it('К7 отказ чтения базы не подменяется пустым журналом', async () => {
    const input = deps();
    input.matches = () => Promise.reject(new Error('denied'));
    input.events = () => Promise.reject(new Error('denied'));
    const report = await collectReport(input);
    expect(report.matches).toEqual({ unavailable: 'denied' });
    expect(report.events).toEqual({ unavailable: 'denied' });
    expect(report.save).toBe('{"kind":"keykick-save"}');
  });

  // Ловит: имя файла не соответствует общему формату или меняется от локали браузера.
  it('К7 имя keykick-report-ГГГГ-ММ-ДД-ЧЧММ.json строится из ISO без локали', () => {
    expect(reportFileName(meta.made)).toBe('keykick-report-2026-11-24-0123.json');
  });
});
