/**
 * Звук (071 Т12): настройки из `device.sound`, запись в устройство, синтез. Двойники — хранилище в памяти и записывающий
 * контекст; часов и случайности нет. У каждого теста строка «Ловит:».
 */
import { describe, expect, it } from 'vitest';
import { createFilePlayer, createPlayer, createSfxPlayer, STUDIO_SFX, type AudioLike, type StudioSfxName } from '../../src/app/sound/play';
import { createBackground } from '../../src/app/sound/music';
import { matchCues } from '../../src/app/sound/match';
import { createSoundPrefs } from '../../src/app/sound/prefs';
import { matchSoundScene } from '../../src/screens/match/soundScene';
import { openPenalty, submitPenalty, typeInto } from '../../src/app/match/penaltyFlow';
import { tasks } from '../../src/app/school/tasks';
import { correctInput } from '../../src/engine/school/answers';
import { RECIPES, render, type CtxLike, type SynthName } from '../../src/app/sound/synth';
import { newDevice } from '../../src/app/save/store';
import { duckTarget, initialDuck, onDuckSurge, onDuckTyping, STANDS_DUCK, standsVolume, stepDuck } from '../../src/engine/sound/ducking';
import { DEFAULT_LEVELS, DEFAULT_SOUND, allows, levelOf, setChannelLevel, shownLevel, soundFrom, toggleChannel, withSound } from '../../src/engine/sound/settings';
import { setup } from '../fixtures/storageKit';

const withPlayers = () => ({ ...newDevice(), players: [{ pid: 'p1', order: 0 }] });

/** Записывающий контекст: сколько тонов поставлено и с какой пиковой громкостью. */
function spyCtx() {
  const calls = { osc: 0, peaks: [] as number[] };
  const param = (peak?: boolean) => ({
    setValueAtTime: () => undefined,
    linearRampToValueAtTime: (v: number) => {
      if (peak && v > 0) calls.peaks.push(v);
    },
  });
  const ctx: CtxLike = {
    currentTime: 0,
    destination: {},
    createOscillator: () => {
      calls.osc++;
      return { type: '', frequency: param(), connect: () => undefined, start: () => undefined, stop: () => undefined };
    },
    createGain: () => ({ gain: param(true), connect: () => undefined }),
  };
  return { ctx, calls };
}

describe('sound: настройки устройства', () => {
  it('старое устройство без полей звука (sound: {}) — по умолчанию, молча', () => {
    // Ловит: устройство из версии до 071 (sound пуст) роняет игру или даёт звук «выкл» вместо «вкл».
    expect(soundFrom({})).toEqual(DEFAULT_SOUND);
    expect(soundFrom(undefined)).toEqual(DEFAULT_SOUND);
  });

  it('Ц2.3b: щелчок клавиш выключен по умолчанию и читается из device.sound', () => {
    // Ловит: синтетический щелчок клавиш включён по умолчанию или не сохраняется/не читается из device.sound.
    expect(DEFAULT_SOUND.keyClick).toBe(false);
    expect(soundFrom({}).keyClick).toBe(false);
    expect(soundFrom({ keyClick: true }).keyClick).toBe(true);
    expect(soundFrom({ keyClick: 'да' }).keyClick).toBe(false);
  });

  it('кривой device.sound не роняет игру: негодное поле — по умолчанию, годное остаётся', () => {
    // Ловит: кривой `device.sound` роняет игру (строка вместо объекта, NaN, число в булевом поле, голденовый music: 0.5).
    for (const bad of [null, 'x', 7, [], [1], { on: 'нет', vol: NaN, music: 0.5 }]) expect(soundFrom(bad)).toEqual(DEFAULT_SOUND);
    expect(soundFrom({ on: false, vol: 9 })).toEqual({ ...DEFAULT_SOUND, on: false, vol: 1 });
    expect(soundFrom({ vol: -1 }).vol).toBe(0);
  });

  it('«без звука» гасит все виды, раздельные выключатели — каждый свой', () => {
    // Ловит: «Без звука» не гасит музыку или голос; выключатель звуков гасит чужой вид.
    const off = { ...DEFAULT_SOUND, on: false };
    expect(['sfx', 'music', 'voice'].map((k) => allows(off, k as 'sfx'))).toEqual([false, false, false]);
    expect(allows({ ...DEFAULT_SOUND, music: false }, 'music')).toBe(false);
    expect(allows({ ...DEFAULT_SOUND, music: false }, 'sfx')).toBe(true);
    expect(levelOf({ ...DEFAULT_SOUND, vol: 0.4 }, 'sfx')).toBe(0.4);
    expect(levelOf(off, 'sfx')).toBe(0);
  });

  it('громкость и выключенный звук переживают F5: запись в устройство и чтение новым хранилищем', () => {
    // Ловит: громкость сбрасывается после F5 (настройка живёт только в памяти вкладки).
    const { mem, open, store } = setup();
    expect(store.saveDevice(withPlayers(), null).ok).toBe(true);
    const prefs = createSoundPrefs(store);
    prefs.set({ on: false, vol: 0.25 });
    const after = createSoundPrefs(open()); // «F5»: новое хранилище на тех же ключах
    expect(after.settings.value).toEqual({ ...DEFAULT_SOUND, on: false, vol: 0.25 });
    const dev = open().loadDevice();
    expect(dev.kind === 'ok' && dev.device.rev).toBe(1);
    expect(mem.map.size).toBeGreaterThan(0);
  });

  it('запись звука не стирает чужие поля устройства и прибавляет rev', () => {
    // Ловит: запись настроек затирает игроков или замок родителя; rev не растёт и вторая вкладка не видит конфликта.
    const d = { ...withPlayers(), sound: { keep: 'да' }, parent: { gate: 'pin' } };
    const out = withSound(d, DEFAULT_SOUND);
    expect(out.rev).toBe(d.rev + 1);
    expect(out.players).toEqual(d.players);
    expect(out.parent).toEqual(d.parent);
    expect(out.sound).toMatchObject({ keep: 'да', on: true });
  });

  it('две вкладки: поле, записанное одной, не затирается патчем другой', () => {
    // Ловит: set кладёт патч на память вкладки и пишет её целиком — настройка из второй вкладки пропадает с диска.
    const { open, store } = setup();
    store.saveDevice(withPlayers(), null);
    const a = createSoundPrefs(open());
    const b = createSoundPrefs(open());
    a.set({ music: false });
    b.set({ vol: 0.2 });
    const dev = open().loadDevice();
    expect(dev.kind === 'ok' && soundFrom(dev.device.sound)).toEqual({ ...DEFAULT_SOUND, music: false, vol: 0.2 });
  });

  it('устройства нет или диск отказал — настройка в памяти, ошибки нет', () => {
    // Ловит: до первого игрока (устройства нет) или при полном хранилище переключатель звука бросает или не работает.
    const none = createSoundPrefs(setup().store);
    none.set({ on: false });
    expect(none.settings.value.on).toBe(false);
    const { mem, store } = setup();
    store.saveDevice(withPlayers(), null);
    const p = createSoundPrefs(store);
    mem.failWrite = 'QuotaExceededError';
    expect(() => p.set({ vol: 0.1 })).not.toThrow();
    expect(p.settings.value.vol).toBe(0.1);
    expect(createSoundPrefs(undefined).settings.value).toEqual(DEFAULT_SOUND);
  });
});

describe('sound: синтез', () => {
  const names = Object.keys(RECIPES) as SynthName[];

  it('каждый звук — свой непустой рецепт с положительными частотами и длинами', () => {
    // Ловит: звук из ТЗ-11.22/11.24 пропал или рецепт с нулевой частотой / длиной (тишина или исключение Web Audio).
    expect(names).toEqual(expect.arrayContaining(['key', 'click', 'boom', 'coin', 'star', 'window', 'fanfare', 'open', 'fog', 'decor', 'step', 'right', 'wrong']));
    for (const n of names) {
      expect(RECIPES[n].length).toBeGreaterThan(0);
      for (const tone of RECIPES[n]) expect([tone.from, tone.to ?? 1, tone.len, tone.gain].every((x) => x > 0)).toBe(true);
    }
  });

  it('громкость умножает пик; нулевая — ни одного тона', () => {
    // Ловит: общая громкость не доходит до синтеза или при нуле звук всё равно играет.
    const a = spyCtx();
    render(a.ctx, 'coin', 1);
    const b = spyCtx();
    render(b.ctx, 'coin', 0.5);
    expect(b.calls.peaks[0]).toBeCloseTo(a.calls.peaks[0]! / 2);
    const z = spyCtx();
    render(z.ctx, 'coin', 0);
    expect(z.calls.osc).toBe(0);
  });

  it('Ц2.3b: рецепт key — мягкий низкий щелчок без высокочастотного писка ≥ 1000 Гц', () => {
    // Ловит: возврат резкого электронного писка (1800 Гц) на обычное нажатие клавиши.
    for (const tone of RECIPES.key) {
      expect(tone.from).toBeLessThan(1000);
      expect(tone.to ?? tone.from).toBeLessThan(1000);
    }
  });

  it('играет только при on и sfx; «без звука» — ни одного тона и контекст не создаётся', () => {
    // Ловит: при `on=false` (или выключенных звуках) всё же звучит синтез или создаётся AudioContext.
    const s = spyCtx();
    let made = 0;
    let cfg = { ...DEFAULT_SOUND, keyClick: true, on: false };
    const play = createPlayer(() => cfg, () => (made++, s.ctx));
    play('key');
    expect([s.calls.osc, made]).toEqual([0, 0]);
    cfg = { ...DEFAULT_SOUND, keyClick: true, sfx: false };
    play('key');
    expect(s.calls.osc).toBe(0);
    cfg = { ...DEFAULT_SOUND, keyClick: true };
    play('key');
    play('boom');
    expect(s.calls.osc).toBe(RECIPES.key.length + RECIPES.boom.length);
    expect(made).toBe(1);
  });

  it('Ц2.3b: createPlayer глушит key при keyClick=false, но играет запасной сейв (click) и игровые звуки; при keyClick=true key зависит от sfx', () => {
    // Ловит: key звучит при выключенном keyClick, либо keyClick=false глушит запасной сейв (click) или игровые SFX (boom/coin), либо key звучит при sfx=false.
    const s = spyCtx();
    let made = 0;
    let cfg = { ...DEFAULT_SOUND, sfx: true, keyClick: false };
    const play = createPlayer(() => cfg, () => (made++, s.ctx));
    play('key');
    expect([s.calls.osc, made]).toEqual([0, 0]);
    play('click');
    play('boom');
    play('coin');
    const afterGameSfx = RECIPES.click.length + RECIPES.boom.length + RECIPES.coin.length;
    expect([s.calls.osc, made]).toEqual([afterGameSfx, 1]);
    cfg = { ...DEFAULT_SOUND, sfx: true, keyClick: true };
    play('key');
    expect(s.calls.osc).toBe(afterGameSfx + RECIPES.key.length);
    cfg = { ...DEFAULT_SOUND, sfx: false, keyClick: true };
    play('key');
    expect(s.calls.osc).toBe(afterGameSfx + RECIPES.key.length);
  });

  it('нет AudioContext или он бросает — тихо, без исключения', () => {
    // Ловит: в браузере без Web Audio (или после сбоя) первый звук роняет матч.
    expect(() => createPlayer(() => DEFAULT_SOUND, () => undefined)('boom')).not.toThrow();
    const boom = createPlayer(() => DEFAULT_SOUND, () => {
      throw new Error('нет');
    });
    expect(() => {
      boom('click');
      boom('boom');
    }).not.toThrow();
  });
});

describe('sound: файлы и события матча (071 Т13)', () => {
  it('К1 071 Т13: верная клавиша — щелчок key, ошибка — «бум», гол и сейв — файлы с запасным синтезом', () => {
    // Ловит: события `key` и `miss` остаются тихими; сейв теряет запасной `click` или делит синт с `key`.
    expect(matchCues([
      { kind: 'sound', sound: 'key' },
      { kind: 'sound', sound: 'miss' },
      { kind: 'sound', sound: 'goal' },
      { kind: 'sound', sound: 'save' },
    ])).toEqual([
      { synth: 'key' },
      { synth: 'boom' },
      { file: 'goal.mp3', fallback: 'fanfare' },
      { file: 'kick.mp3', fallback: 'click' },
    ]);
    expect(matchCues([{ kind: 'goal', side: 'me', phase: 'half1', index: 0 }])).toEqual([]);
  });

  it('К1 071 Т13: файл получает общую громкость; при сбое play играет запасной синтез', async () => {
    // Ловит: файлы матча идут мимо настроек `sfx`/`vol`, а rejected play остаётся без запасного звука.
    let cfg = { ...DEFAULT_SOUND, vol: 0.4 };
    const made: { file: string; audio: AudioLike }[] = [];
    const fallback: string[] = [];
    const play = createFilePlayer(() => cfg, (file) => {
      const audio: AudioLike = { volume: 1, loop: false, pause: () => undefined, play: () => Promise.reject(new Error('нет файла')) };
      made.push({ file, audio });
      return audio;
    }, (name) => fallback.push(name));
    play('goal.mp3', 'fanfare');
    expect(made[0]?.audio.volume).toBe(0.4);
    await Promise.resolve();
    await Promise.resolve();
    expect(fallback).toEqual(['fanfare']);
    cfg = { ...cfg, on: false };
    play('goal.mp3', 'fanfare');
    expect(made).toHaveLength(1);
  });
});

describe('sound: фон вне печати (071 Т13)', () => {
  function bench(initial = DEFAULT_SOUND) {
    let cfg = initial;
    const made: { file: string; audio: AudioLike; plays: number; pauses: number }[] = [];
    const bg = createBackground(() => cfg, (file) => {
      const row = { file, audio: { volume: 1, loop: false, pause: () => row.pauses++, play: () => (row.plays++, Promise.resolve()) }, plays: 0, pauses: 0 };
      made.push(row);
      return row.audio;
    });
    return { bg, made, set: (next: typeof cfg) => (cfg = next) };
  }

  it('К1 071 Т13: до первого жеста тишина; меню и перерыв — музыка, печать — только петля трибун', () => {
    // Ловит: автоплей при входе, музыка под печатью или отсутствие купленной петли трибун.
    const { bg, made } = bench();
    bg.sync('menu');
    expect(made).toHaveLength(0);
    bg.unlock();
    expect(made.map((x) => x.file)).toEqual(['home-a.ogg']);
    expect(made[0]).toMatchObject({ plays: 1 });
    expect(made[0]?.audio.loop).toBe(true);
    bg.sync('match');
    expect(made[0]?.pauses).toBe(1);
    expect(made.map((x) => x.file)).toEqual(['home-a.ogg', 'stands-loop.ogg']);
    expect(made[1]).toMatchObject({ plays: 1 });
    bg.sync('break');
    expect(made[1]?.pauses).toBe(1);
    expect(made.map((x) => x.file)).toEqual(['home-a.ogg', 'stands-loop.ogg', 'match-a.ogg']);
    bg.sync('victory');
    expect(made.at(-1)?.file).toBe('title-a.ogg');
    expect(made.at(-1)?.audio.loop).toBe(false);
  });

  it('К1 071 Т13: общий выключатель и раздельные музыка/звуки гасят фон сразу; повтор сцены не запускает копию', () => {
    // Ловит: `on=false` останавливает только эффекты, `music=false` гасит трибуны, повторный sync создаёт второй Audio.
    const { bg, made, set } = bench();
    bg.sync('match');
    bg.unlock();
    bg.sync('match');
    expect(made).toHaveLength(1);
    expect(made[0]?.plays).toBe(1);
    set({ ...DEFAULT_SOUND, on: false });
    bg.refresh();
    expect(made[0]?.pauses).toBe(1);
    set({ ...DEFAULT_SOUND, music: false });
    bg.sync('match');
    expect(made[0]?.plays).toBe(2);
    bg.sync('menu');
    expect(made).toHaveLength(1);
    expect(made[0]?.pauses).toBe(2);
    set({ ...DEFAULT_SOUND, sfx: false });
    bg.sync('match');
    expect(made).toHaveLength(1);
    set(DEFAULT_SOUND);
    bg.sync('match');
    expect(made[0]?.plays).toBe(3);
    bg.stop();
    expect(made[0]?.pauses).toBe(3);
  });
});


describe('sound: выбор сцены на экране матча (071 Т13, Момент 14)', () => {
  it('К1 071 Т13 / Момент 14: ввод пенальти и учебной игры — тишина (off), пауза и вердикт — музыка перерыва', () => {
    // Ловит: при чтении задачи пенальти или в учебной игре перерыва играет музыка перерыва или фоновый гул трибун.
    const task = tasks.find((x) => x.answer.kind === 'choice')!;
    const ask = openPenalty(task);
    const base = { started: true, phase: 'half2' as const, overlay: 'none' as const, learning: false, covered: false };
    expect(matchSoundScene({ ...base, penalty: ask.stage })).toBe('off');
    expect(matchSoundScene({ ...base, penalty: null, learning: true, phase: 'break' })).toBe('off');
    expect(matchSoundScene({ ...base, penalty: null })).toBe('match');
    const done = submitPenalty(typeInto(ask, correctInput(task.answer))).flow;
    expect(done.stage).toBe('done');
    expect(matchSoundScene({ ...base, penalty: done.stage })).toBe('break');
    expect(matchSoundScene({ ...base, penalty: ask.stage, overlay: 'pause' })).toBe('break');
    expect(matchSoundScene({ ...base, penalty: null, started: false })).toBe('break');
    expect(matchSoundScene({ ...base, penalty: null, phase: 'break' })).toBe('break');
  });
});


describe('sound: живые вкладки и активные файлы (071 Т13, ревью)', () => {
  it('К1 071 Т13: storage- событие обновляет второй живой экземпляр, dispose снимает listener', () => {
    // Ловит: вторая вкладка видит device.sound только после собственной записи/F5; после dispose listener продолжает жить.
    const { open, store } = setup();
    store.saveDevice(withPlayers(), null);
    const listeners = new Set<() => void>();
    const events = {
      onStorage(listener: () => void): () => void {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    const a = createSoundPrefs(open(), events);
    const b = createSoundPrefs(open(), events);
    expect(listeners.size).toBe(2);
    a.set({ music: false, vol: 0.2 });
    for (const listener of listeners) listener();
    expect(b.settings.value).toMatchObject({ music: false, vol: 0.2 });
    b.dispose();
    expect(listeners.size).toBe(1);
    a.dispose();
    expect(listeners.size).toBe(0);
  });

  it('К1 071 Т13: on=false и нулевая громкость сразу останавливают активный Audio, ended и stop не оставляют ссылок', () => {
    // Ловит: файловый SFX догорает после выключения; refresh запускает копию; ended/listener удерживает завершённый Audio.
    let cfg = { ...DEFAULT_SOUND };
    const made: { audio: AudioLike; listeners: Set<() => void>; plays: number; pauses: number }[] = [];
    const play = createFilePlayer(() => cfg, () => {
      const listeners = new Set<() => void>();
      const row = {
        audio: {
          volume: 1,
          loop: false,
          pause: () => row.pauses++,
          play: () => (row.plays++, Promise.resolve()),
          addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
          removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
        },
        listeners,
        plays: 0,
        pauses: 0,
      };
      made.push(row);
      return row.audio;
    });
    play('goal.mp3', 'fanfare');
    expect(made[0]?.listeners.size).toBe(1);
    cfg = { ...cfg, on: false };
    play.refresh();
    expect(made[0]).toMatchObject({ plays: 1, pauses: 1 });
    expect(made[0]?.listeners.size).toBe(0);

    cfg = { ...DEFAULT_SOUND };
    play('goal.mp3', 'fanfare');
    play.refresh();
    expect(made).toHaveLength(2);
    expect(made[1]).toMatchObject({ plays: 1, pauses: 0 });
    cfg = { ...cfg, vol: 0 };
    play.refresh();
    expect(made[1]).toMatchObject({ plays: 1, pauses: 1 });
    expect(made[1]?.listeners.size).toBe(0);

    cfg = { ...DEFAULT_SOUND };
    play('goal.mp3', 'fanfare');
    for (const listener of [...(made[2]?.listeners ?? [])]) listener();
    expect(made[2]?.listeners.size).toBe(0);
    play.stop();
    expect(made[2]?.pauses).toBe(0);
  });
});

describe('sound: канал трибун, ползунки каналов и обратная совместимость (072 Т54, Момент 14)', () => {
  it('К-Ц4.3: старое сохранение device.sound без stands и levels читается 100 % совместимо', () => {
    // Ловит: старое сохранение из localStorage (без stands и levels) роняет soundFrom или гасит трибуны/каналы.
    const legacy = { on: true, sfx: false, keyClick: true, music: true, voice: false, vol: 0.6 };
    const got = soundFrom(legacy);
    expect(got).toEqual({
      on: true,
      sfx: false,
      stands: true,
      keyClick: true,
      music: true,
      voice: false,
      vol: 0.6,
      levels: DEFAULT_LEVELS,
    });
    expect(levelOf(got, 'stands')).toBeCloseTo(0.6);
    expect(levelOf(got, 'sfx')).toBe(0);
    // Кривые поля в levels не роняют чтение и сжимаются в 0…1.
    const dirty = soundFrom({ levels: { music: 2.5, stands: -0.4, sfx: NaN, keyClick: 'да', voice: 0.3 } });
    expect(dirty.levels).toEqual({ sfx: 1, stands: 0, music: 1, keyClick: 1, voice: 0.3 });
  });

  it('К-Ц4.3: выключение тумблера и увод ползунка в 0 запоминают прошлый уровень и возвращают его при включении', () => {
    // Ловит: выключение канала сбрасывает сохранённую громкость в 0, и повторное включение оставляет канал немым.
    let s = soundFrom({ vol: 0.8, levels: { music: 0.65, stands: 0.5 } });
    expect(shownLevel(s, 'music')).toBeCloseTo(0.65);

    // Выключили тумблер music: ползунок показывает 0, но levels.music = 0.65 запомнен.
    s = soundFrom({ ...s, ...toggleChannel(s, 'music') });
    expect(s.music).toBe(false);
    expect(s.levels.music).toBeCloseTo(0.65);
    expect(shownLevel(s, 'music')).toBe(0);
    expect(levelOf(s, 'music')).toBe(0);

    // Включили тумблер music обратно: вернулся прошлый уровень 0.65.
    s = soundFrom({ ...s, ...toggleChannel(s, 'music') });
    expect(s.music).toBe(true);
    expect(shownLevel(s, 'music')).toBeCloseTo(0.65);
    expect(levelOf(s, 'music')).toBeCloseTo(0.8 * 0.65);

    // Увели ползунок stands в 0: тумблер выключился, но levels.stands = 0.5 сохранился.
    s = soundFrom({ ...s, ...setChannelLevel(s, 'stands', 0) });
    expect(s.stands).toBe(false);
    expect(s.levels.stands).toBeCloseTo(0.5);
    // Обратное включение тумблера восстанавливает 0.5.
    s = soundFrom({ ...s, ...toggleChannel(s, 'stands') });
    expect(s.stands).toBe(true);
    expect(shownLevel(s, 'stands')).toBeCloseTo(0.5);

    // Движение ползунка выключенного канала включает его на новом уровне.
    s = soundFrom({ ...s, ...toggleChannel(s, 'voice') });
    expect(s.voice).toBe(false);
    const patch = setChannelLevel(s, 'voice', 0.4);
    s = soundFrom({ ...s, ...patch, levels: { ...s.levels, ...patch.levels } });
    expect(s.voice).toBe(true);
    expect(s.levels.voice).toBeCloseTo(0.4);

    // Если уровень был 0 в сохранении, включение тумблера восстанавливает значение по умолчанию.
    const zeroed = soundFrom({ on: false, vol: 0, stands: false, levels: { stands: 0 } });
    expect(toggleChannel(zeroed, 'on')).toEqual({ on: true, vol: DEFAULT_SOUND.vol });
    expect(toggleChannel(zeroed, 'stands')).toEqual({ stands: true, levels: { stands: DEFAULT_LEVELS.stands } });
  });

  it('К-Ц4.3: две вкладки не затирают уровни соседних каналов в device.sound через setChannelLevel', () => {
    // Ловит: патч `setChannelLevel` несёт полный `s.levels` и затирает уровень соседнего канала, изменённый в другой вкладке.
    const { open, store } = setup();
    store.saveDevice(withPlayers(), null);
    const a = createSoundPrefs(open());
    const b = createSoundPrefs(open());
    a.set(setChannelLevel(a.settings.value, 'music', 0.35));
    b.set(setChannelLevel(b.settings.value, 'stands', 0.45));
    const dev = open().loadDevice();
    expect(dev.kind === 'ok' && soundFrom(dev.device.sound).levels).toEqual({
      ...DEFAULT_LEVELS,
      music: 0.35,
      stands: 0.45,
    });
  });

  it('К-Ц4.3: все 8 студийных SFX проигрываются через play.ts и откатываются на synth.ts при сбое аудио', async () => {
    // Ловит: пропал студийный .mp3 из STUDIO_SFX или сбой Audio не вызывает запасной рецепт synth.ts.
    const names: StudioSfxName[] = ['coin', 'star', 'packOpen', 'fogReveal', 'keeperSave', 'recordBest', 'paper', 'flip'];
    expect(Object.keys(STUDIO_SFX).sort()).toEqual([...names].sort());
    const played: string[] = [];
    const fallbacks: SynthName[] = [];
    const filePlayer = createFilePlayer(
      () => DEFAULT_SOUND,
      (file) => {
        played.push(file);
        return { volume: 1, loop: false, pause: () => undefined, play: () => Promise.reject(new Error('нет аудио')) };
      },
      (synth) => fallbacks.push(synth),
    );
    const sfx = createSfxPlayer(filePlayer);
    for (const n of names) sfx(n);
    await Promise.resolve();
    await Promise.resolve();
    expect(played).toEqual(names.map((n) => STUDIO_SFX[n].file));
    expect(fallbacks).toEqual(names.map((n) => STUDIO_SFX[n].fallback));
  });
});

describe('sound: умный auto-ducking трибун (072 Т54, Момент 14)', () => {
  it('К-Ц4.3: чистая динамика ducking — база ~22 %, набор ~12 %, волна ~55 % на 1,5 с и плавный возврат', () => {
    // Ловит: трибуны звучат на 100 %, не приглушаются при наборе, волна не перекрывает набор или не длится 1,5 с.
    let d = initialDuck();
    expect(d.gain).toBeCloseTo(STANDS_DUCK.base);
    expect(duckTarget(d, 0)).toBeCloseTo(0.22);

    // Активный набор строки: цель 12 %, за половину rampMs (150 мс) плавно в пути, за 300 мс достигает 12 %.
    d = onDuckTyping(d, 1000);
    expect(duckTarget(d, 1000)).toBeCloseTo(0.12);
    d = stepDuck(d, 1150);
    expect(d.gain).toBeGreaterThan(0.12);
    expect(d.gain).toBeLessThan(0.22);
    d = stepDuck(d, 1300);
    expect(d.gain).toBeCloseTo(0.12);

    // Волна на голе/сейве/свистке перекрывает набор на 1,5 с до ~55 %.
    d = onDuckSurge(d, 1400);
    expect(duckTarget(d, 1400)).toBeCloseTo(0.55);
    expect(duckTarget(d, 2899)).toBeCloseTo(0.55);
    d = stepDuck(d, 1700);
    expect(d.gain).toBeCloseTo(0.55);

    // После окончания волны (1400 + 1500 = 2900 мс) и окна набора возврат к базе ~22 %.
    expect(duckTarget(d, 2900)).toBeCloseTo(0.22);
    d = stepDuck(d, 2900);
    d = stepDuck(d, 3200);
    expect(d.gain).toBeCloseTo(0.22);

    // Итоговая громкость учитывает канал `stands` и его ползунок отдельно от `sfx`.
    const cfg = soundFrom({ vol: 1, sfx: false, stands: true, levels: { stands: 0.5 } });
    expect(standsVolume(cfg, STANDS_DUCK.base)).toBeCloseTo(0.11);
    expect(standsVolume({ ...cfg, stands: false }, STANDS_DUCK.surge)).toBe(0);
  });

  it('К-Ц4.3: createBackground ведёт трибуны на канале stands с ducking, а сцена off гасит оба канала', () => {
    // Ловит: трибуны привязаны к sfx вместо stands, не реагируют на duckTyping/duckSurge или играют в сцене off.
    let cfg = soundFrom({ vol: 1, sfx: false, stands: true });
    let clock = 1000;
    const made: { file: string; audio: AudioLike; plays: number; pauses: number }[] = [];
    const bg = createBackground(
      () => cfg,
      (file) => {
        const row = { file, audio: { volume: 1, loop: false, pause: () => row.pauses++, play: () => (row.plays++, Promise.resolve()) }, plays: 0, pauses: 0 };
        made.push(row);
        return row.audio;
      },
      () => clock,
    );
    bg.sync('match');
    bg.unlock();
    expect(made).toHaveLength(1);
    expect(made[0]?.file).toBe('stands-loop.ogg');
    expect(made[0]?.audio.volume).toBeCloseTo(STANDS_DUCK.base);

    bg.duckTyping();
    clock += STANDS_DUCK.rampMs;
    bg.tick();
    expect(made[0]?.audio.volume).toBeCloseTo(STANDS_DUCK.typing);

    bg.duckSurge();
    clock += STANDS_DUCK.rampMs;
    bg.tick();
    expect(made[0]?.audio.volume).toBeCloseTo(STANDS_DUCK.surge);

    // Сцена `off` (пенальти / учебная игра перерыва) выключает гул трибун совсем.
    bg.sync('off');
    expect(made[0]?.pauses).toBe(1);

    // Выключение канала `stands` не даёт трибунам запуститься даже в сцене `match`.
    cfg = { ...cfg, stands: false };
    bg.sync('match');
    expect(made[0]?.plays).toBe(1);
    bg.stop();
  });
});
