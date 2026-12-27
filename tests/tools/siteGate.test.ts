// Ворота сборки сайта (069 К2): оснастка проверки — только в канале /next/ (tools/site-gate.mjs).
import { describe, expect, it } from 'vitest';
import { TOOL_CHUNKS, siteGate } from '../../tools/site-gate.mjs';

const base = ['index-abc.js', 'HomeScreen-def.js', 'FrameworkNote-x.js', 'index-abc.css'];

describe('К2: ворота оснастки', () => {
  it('К2 выпуск и сборка без канала: чанк любого модуля оснастки — ошибка с именем чанка', () => {
    // Ловит: несвёрнутый NEXT_TOOLS — оснастка уехала бы ребёнку в /keykick/ и /vN/.
    for (const chunk of TOOL_CHUNKS) {
      for (const channel of ['release', null] as const) {
        const errors = siteGate(channel, [...base, `assets/${chunk}-Hx12.js`]);
        expect(errors, `${channel} ${chunk}`).toHaveLength(1);
        expect(errors[0]).toContain(chunk);
      }
    }
  });

  it('К2 выпуск без оснастки проходит; похожее имя (FrameworkNote) не чанк оснастки', () => {
    expect(siteGate('release', base)).toEqual([]);
    expect(siteGate(null, [])).toEqual([]);
  });

  it('К2 css стенда в выпуске тоже ловится', () => {
    expect(siteGate('release', ['assets/FrameStand-aa.css'])).toHaveLength(1);
  });

  it('К2 next: стенд кадра обязан быть; без него — ошибка', () => {
    // Ловит: сборку next, где стенд кадра выпал (ссылка из карточки смотра открыла бы Дом).
    expect(siteGate('next', [...base, 'assets/FrameStand-Hx12.js', 'assets/ProbeBlock-q.js'])).toEqual([]);
    expect(siteGate('next', base)).toHaveLength(1);
  });

  it('К4 (077 Т4) TOOL_CHUNKS покрывает ProbeSchoolInspector и ProbeCleanup (0 байт в выпуске)', () => {
    // Ловит: утечку новых чанков инспектора Школы или уборки в выпускную сборку мимо ворот site-gate.mjs.
    expect(TOOL_CHUNKS).toEqual(expect.arrayContaining(['ProbeSchoolInspector', 'ProbeCleanup']));
    const errors = siteGate('release', [...base, 'assets/ProbeSchoolInspector-a1.js', 'assets/ProbeCleanup-b2.js']);
    expect(errors).toHaveLength(2);
    expect(errors.join('\n')).toContain('ProbeSchoolInspector');
    expect(errors.join('\n')).toContain('ProbeCleanup');
  });
});
