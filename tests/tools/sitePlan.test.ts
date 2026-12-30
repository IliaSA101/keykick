// План сборки сайта по site.json (спека 013, 078 М14): чистая функция `sitePlan` и поддержка «HEAD».
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sitePlan } from '../../tools/site-plan.mjs';

describe('sitePlan — план сборки сайта и «HEAD» (078 М14)', () => {
  it('К13 М14: текущий site.json задаёт root: v2 с v1=v0.10.1 и v2=HEAD → 4 сборки (next, v1, v2, root)', () => {
    // Ловит: откат site.json к root: v1 или неверные каналы/ref при сборке «HEAD».
    const site = JSON.parse(readFileSync(new URL('../../site.json', import.meta.url), 'utf8')) as {
      root: string;
      versions: Record<string, string>;
    };
    expect(site).toEqual({ root: 'v2', versions: { v1: 'v0.10.1', v2: 'HEAD' } });
    expect(sitePlan(site)).toEqual([
      { name: 'next', ref: null, base: '/keykick/next/', dir: 'next', channel: 'next' },
      { name: 'v1', ref: 'v0.10.1', base: '/keykick/v1/', dir: 'v1', channel: null },
      { name: 'v2', ref: null, base: '/keykick/v2/', dir: 'v2', channel: 'release' },
      { name: 'root', ref: null, base: '/keykick/', dir: '', channel: 'release' },
    ]);
  });

  it('К13 М14: явная метка v2.0.2 для v2 тоже работает и даёт ref: v2.0.2 с каналом release', () => {
    // Ловит: поломку сборки по аннотированной метке после добавления режима «HEAD».
    expect(sitePlan({ root: 'v2', versions: { v1: 'v0.10.1', v2: 'v2.0.2' } })).toEqual([
      { name: 'next', ref: null, base: '/keykick/next/', dir: 'next', channel: 'next' },
      { name: 'v1', ref: 'v0.10.1', base: '/keykick/v1/', dir: 'v1', channel: null },
      { name: 'v2', ref: 'v2.0.2', base: '/keykick/v2/', dir: 'v2', channel: 'release' },
      { name: 'root', ref: 'v2.0.2', base: '/keykick/', dir: '', channel: 'release' },
    ]);
  });

  it('К13 М14: строгий запрет «HEAD» и чужих меток для замороженной v1, чужого мажора и битого root', () => {
    // Ловит: случайную разморозку v1 на HEAD, путаницу мажоров v2→v3.0.0 или отсутствующий root.
    expect(() => sitePlan({ root: 'v1', versions: { v1: 'HEAD' } })).toThrow(/заморожена/);
    expect(() => sitePlan({ root: 'v1', versions: { v1: 'v0.10.2' } })).toThrow(/заморожена/);
    expect(() => sitePlan({ root: 'v2', versions: { v1: 'v0.10.1', v2: 'v3.0.0' } })).toThrow(/v2\.x\.x/);
    expect(() => sitePlan({ root: 'v2', versions: { v1: 'v0.10.1', v2: 'main' } })).toThrow(/vA\.B\.C/);
    expect(() => sitePlan({ root: 'v3', versions: { v1: 'v0.10.1', v2: 'HEAD' } })).toThrow(/root/);
    expect(() => sitePlan({ root: 'v2', versions: {} })).toThrow(/нет versions/);
  });
});
