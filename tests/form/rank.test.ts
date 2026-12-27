/**
 * Форма клавиш (К1, ТЗ-2.10): пороги рангов, подтверждение высоких рангов итогами подряд, «не падает», раздел `form`.
 */
import { describe, expect, it } from 'vitest';
import cfg from '../../src/content/match.json';
import { albumDef } from '../../src/engine/album/section';
import { emptyCoach } from '../../src/engine/coach/section';
import { applyPresses, emptyForm, fingerOf, rank, type FormState } from '../../src/engine/form/rank';
import { formDef } from '../../src/engine/form/section';
import { stadiumDef } from '../../src/engine/home/section';
import { finishMinute } from '../../src/engine/match/finish';
import type { Press } from '../../src/engine/match/types';
import { walletDef } from '../../src/engine/rewards/section';
import { schoolDef } from '../../src/engine/school/section';
import { ru } from '../../src/i18n/ru';

/** `n` нажатий клавиши «ф» (палец lp), из них `bad` неверных — неверные в конце. */
const presses = (n: number, bad: number, ch = 'ф'): Press[] => Array.from({ length: n }, (_, i) => ({ ch, ok: i < n - bad }));

describe('К1: форма клавиш', () => {
  it('К1: палец — по основной клавише; чужая клавиша и неизвестный палец — без падения, ранг 0', () => {
    expect(fingerOf('Ф')).toBe('lp');
    expect(fingerOf('а')).toBe('li');
    expect(fingerOf('q')).toBeNull();
    expect(rank(emptyForm(), 'lp')).toBe(0);
    expect(rank(emptyForm(), 'нет')).toBe(0);
  });

  it('К1: до 50 нажатий ранга нет; 50 при 90 % — «запас» (1), 95 % — «основа» (2)', () => {
    // Ловит: ранг по малому окну выше «основы», порог 90/95 сдвинут.
    expect(rank(applyPresses(emptyForm(), presses(49, 0)).form, 'lp')).toBe(0);
    expect(rank(applyPresses(emptyForm(), presses(50, 5)).form, 'lp')).toBe(1);
    expect(rank(applyPresses(emptyForm(), presses(50, 4)).form, 'lp')).toBe(1);
    expect(rank(applyPresses(emptyForm(), presses(100, 5)).form, 'lp')).toBe(2);
    expect(rank(applyPresses(emptyForm(), presses(50, 6)).form, 'lp')).toBe(0);
  });

  it('К1: «сборная» и «звезда» — только полное окно 300 и два итога подряд; растёт и дальше не падает', () => {
    // Ловит: «звезду» с первого итога или по неполному окну (замер критика 017 §8), падение ранга.
    let f: FormState = applyPresses(emptyForm(), presses(300, 0)).form;
    expect(rank(f, 'lp')).toBe(2);
    f = applyPresses(f, presses(10, 0)).form;
    expect(rank(f, 'lp')).toBe(4);
    const half = applyPresses(emptyForm(), presses(150, 0)).form;
    expect(rank(half, 'lp')).toBe(2);
    const dropped = applyPresses(f, presses(300, 150)).form;
    expect(rank(dropped, 'lp')).toBe(4);
  });

  it('К1: рост сообщается строкой {палец, было, стало}; чужая клавиша окно не трогает', () => {
    const out = applyPresses(emptyForm(), [...presses(60, 0), ...presses(5, 5, 'q')]);
    expect(out.grew).toEqual([{ finger: 'lp', from: 0, to: 2 }]);
    expect(Object.keys(out.form.fingers)).toEqual(['lp']);
  });

  it('К1: раздел form — пустое годно, битые окно и ранг отвергаются', () => {
    expect(formDef.check(formDef.empty())).toEqual([]);
    expect(formDef.check({ fingers: { lp: { w: '10x', max: 0, cand: { rank: 0, n: 0 } } } })).toEqual(['finger:w']);
    expect(formDef.check({ fingers: { lp: { w: '1', max: 5, cand: { rank: 0, n: 0 } } } })).toEqual(['finger:max']);
    expect(formDef.check(applyPresses(emptyForm(), presses(80, 2)).form)).toEqual([]);
  });
});

describe('К3 (076-Р3): динамический fingerOf по раскладке, Shift и Пробел th', () => {
  it('К3: fingerOf(ch, jcuken-win) эквивалентен cfg.squad на всех русских клавишах Двора и знает верхний/нижний ряды', () => {
    // Ловит: расхождение с прежним cfg.squad на основном ряду и пропуск клавиш будущих лиг (верхний/нижний ряды).
    for (const row of cfg.squad) {
      for (const ch of [...row.keys]) {
        expect(fingerOf(ch, 'jcuken-win'), ch).toBe(row.finger);
        expect(fingerOf(ch.toUpperCase(), 'jcuken-win'), ch.toUpperCase()).toBe(row.finger);
      }
    }
    expect(fingerOf('й', 'jcuken-win')).toBe('lp');
    expect(fingerOf('я', 'jcuken-win')).toBe('lp');
    expect(fingerOf('з', 'jcuken-win')).toBe('rp');
    expect(fingerOf('.', 'jcuken-win')).toBe('rp');
    expect(fingerOf('€', 'jcuken-win')).toBeNull();
    expect(fingerOf('ф', 'unknown')).toBeNull();
  });

  it('К3: qwerty-win — точка с запятой на правом мизинце rp; ShiftLeft на lp, ShiftRight на rp', () => {
    // Ловит: потерю `;` в английской раскладке и отсутствие привязки ShiftLeft/ShiftRight к мизинцам.
    expect(fingerOf(';', 'qwerty-win')).toBe('rp');
    expect(fingerOf(':', 'qwerty-win')).toBe('rp');
    expect(fingerOf('f', 'qwerty-win')).toBe('li');
    expect(fingerOf('j', 'qwerty-win')).toBe('ri');
    expect(fingerOf('ф', 'qwerty-win')).toBeNull();
    expect(fingerOf('ShiftLeft', 'jcuken-win')).toBe('lp');
    expect(fingerOf('ShiftRight', 'jcuken-win')).toBe('rp');
    expect(fingerOf('ShiftLeft', 'qwerty-win')).toBe('lp');
    expect(fingerOf('ShiftRight', 'qwerty-win')).toBe('rp');
  });

  it('К3: Пробел копится в form.fingers.th без смены версии form v:1, а ru.match.status.fingers.th задан', () => {
    // Ловит: потерю Пробела в applyPresses, смену версии сохранения или печать «Th — запас» на итоге матча.
    expect(formDef.v).toBe(1);
    expect(fingerOf(' ', 'jcuken-win')).toBe('th');
    expect(fingerOf(' ', 'qwerty-win')).toBe('th');
    expect(fingerOf('Space')).toBe('th');
    const out = applyPresses(emptyForm(), presses(60, 2, ' '));
    expect(out.form.fingers.th?.w).toHaveLength(60);
    expect(rank(out.form, 'th')).toBe(2);
    expect(out.grew).toEqual([{ finger: 'th', from: 0, to: 2 }]);
    expect(formDef.check(out.form)).toEqual([]);
    expect(ru.match.status.fingers.th).toBe('большие пальцы');
  });

  it('К3: латинские нажатия с qwerty-win дают рост lp и rp в applyPresses и при пробросе layout в finishMinute', () => {
    // Ловит: потерю раскладки при обновлении формы и плиток минуты тренера (английские нажатия уходят в пустоту).
    const latin = [...presses(60, 0, 'q'), ...presses(50, 5, ';')];
    const direct = applyPresses(emptyForm(), latin, cfg.form, 'qwerty-win');
    expect(direct.grew).toEqual([
      { finger: 'lp', from: 0, to: 2 },
      { finger: 'rp', from: 0, to: 1 },
    ]);
    expect(rank(direct.form, 'lp')).toBe(2);
    expect(rank(direct.form, 'rp')).toBe(1);

    const save = {
      wallet: walletDef.empty(),
      school: schoolDef.empty(),
      form: emptyForm(),
      coach: emptyCoach(),
      stadium: stadiumDef.empty(),
      album: albumDef.empty(),
    };
    const done = finishMinute(save, { presses: latin.length, correct: 105, list: latin }, { matchId: 'en-min-1', keys: 'q;', layout: 'qwerty-win' });
    expect(done.view?.grew).toEqual([
      { finger: 'lp', from: 0, to: 2 },
      { finger: 'rp', from: 0, to: 1 },
    ]);
    expect(done.view?.keys.map((k) => [k.before.ch, k.before.finger, k.after.rank])).toEqual([
      ['q', 'lp', 2],
      [';', 'rp', 1],
    ]);
  });
});
