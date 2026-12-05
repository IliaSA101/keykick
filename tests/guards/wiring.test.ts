/**
 * Страж связей шаблонов (070 Т1, К1; развилка 070-Р1): кнопка без действия и событие компонента, которое место
 * использования не слушает. Нынешние нарушения — в `wiring-baseline.json` (каждое с пунктом списка работ или «Г.N»),
 * исключения — в `wiring-allow.json` (с причиной). Храповик: новое нарушение — красное; запись базы, которой нет в коде, —
 * красное «уберите из базы». Разбор — `wiring-scan.ts`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { codeFiles, root } from '../guards/lib';
import { type Finding, scanFiles, scanSources } from './wiring-scan';

interface BaseEntry { key: string; why: string }
/**
 * Исключение: все заданные поля должны совпасть с нарушением. `dir` — начало пути; `attr`/`value` — атрибут места (camelCase)
 * и его значение (статическое — как есть, привязанное — `:выражение`); `without` — атрибута у места нет.
 */
interface AllowEntry { file?: string; dir?: string; tag?: string; event?: string; attr?: string; value?: string; without?: string; why: string }

const load = <T>(name: string): T => JSON.parse(readFileSync(join(import.meta.dirname, name), 'utf8')) as T;
const baseline = load<BaseEntry[]>('wiring-baseline.json');
const allow = load<AllowEntry[]>('wiring-allow.json');

const allowed = (f: Finding, a: AllowEntry): boolean =>
  (a.file === undefined || a.file === f.file) &&
  (a.dir === undefined || f.file.startsWith(a.dir)) &&
  (a.without === undefined || !(a.without in f.attrs)) &&
  (a.tag === undefined || a.tag === f.tag) &&
  (a.event === undefined || a.event === f.event) &&
  (a.attr === undefined || (a.attr in f.attrs && (a.value === undefined || f.attrs[a.attr] === a.value)));

const where = (f: Finding): string => `${f.file}:${f.line} · ${f.tag} · ${f.event}`;
const apply = (list: Finding[], al: AllowEntry[]): Finding[] => list.filter((f) => !al.some((a) => allowed(f, a)));
const keys = (list: Finding[]): string[] => list.map((f) => f.key);

describe('страж связей шаблонов — сам страж видит нарушение, обработчик и исключение (070 Т1)', () => {
  const wrap = (tpl: string, script = ''): string => `<script setup lang="ts">${script}</script><template>${tpl}</template>`;
  const KIT = `<script setup lang="ts">defineEmits<{ click: []; pick: [n: number] }>();</script><template><button @click="$emit('click')" /></template>`;
  const GATED = `<script setup lang="ts">defineProps<{ go?: boolean }>();defineEmits<{ click: [] }>();</script><template><component :is="go ? 'button' : 'div'" @click="go && $emit('click')" /></template>`;
  const imp = (n: string): string => `import ${n} from './${n}.vue';`;

  it('видит кнопку без обработчика, role=button и tabindex', () => {
    // Ловит: молчащую кнопку, которая выглядит живой, а ребёнок жмёт впустую (Г.37, Г.48).
    const r = scanSources({ 'a/P.vue': wrap('<button>х</button><div role="button">х</div><div tabindex="0">х</div><div tabindex="-1">х</div>') });
    expect(r.map((f) => f.tag)).toEqual(['button', 'div[role=button]', 'div[tabindex]']);
  });

  it('видит обработчик: click, keydown, v-on, ссылку и submit формы', () => {
    // Ловит: ложную тревогу на кнопке, у которой действие есть.
    const tpl = '<button @click="a">а</button><div role="button" @keydown.enter="a">б</div><button v-on="h">в</button><button to="/x">г</button><form @submit.prevent="a"><button>д</button><button type="button">е</button></form>';
    expect(scanSources({ 'a/P.vue': wrap(tpl) }).map((f) => f.tag)).toEqual(['button']);
  });

  it('компонент-кнопка без @click — нарушение, с @click — нет', () => {
    // Ловит: KeyButton без обработчика (Г.48) — клик отдаётся выше, а выше его не слушают.
    const src = { 'a/KeyButton.vue': KIT, 'a/P.vue': wrap('<KeyButton /><KeyButton @click="a" @pick="b" /><key-button @pick="b" />', imp('KeyButton')) };
    expect(keys(scanSources(src))).toEqual([
      'a/P.vue#KeyButton@click#0',
      'a/P.vue#KeyButton@click#1',
      'a/P.vue#KeyButton@pick#0',
    ]);
  });

  it('событие, которое не слушают, — нарушение; v-model слушает update:modelValue', () => {
    // Ловит: CoachBubble без @again (Г.43) и ScreenHead без @coins (1.0) — событие есть, слушателя нет.
    const emitter = `<script setup lang="ts">defineEmits(['again', 'update:modelValue']);</script><template><i /></template>`;
    const src = { 'a/B.vue': emitter, 'a/P.vue': wrap('<B @again="x" v-model="m" /><B />', imp('B')) };
    expect(keys(scanSources(src))).toEqual(['a/P.vue#B@again#0', 'a/P.vue#B@update:modelValue#0']);
  });

  it('корень-кнопка без обработчика отдаёт клик родителю: проверяем место использования', () => {
    // Ловит: карточку-кнопку (CoachCard) без @click у родителя — внутри файла обработчика нет и быть не должно, а снаружи его забыли.
    const card = wrap('<button type="button" class="c"><slot /></button>');
    const src = { 'a/Card.vue': card, 'a/P.vue': wrap('<Card /><Card @click="a" /><Card @keydown.enter="a" />', imp('Card')) };
    expect(keys(scanSources(src))).toEqual(['a/P.vue#Card@click#0']);
  });

  it('условный клик (PlaceTag): метка без go — не кнопка, с go или kind="home" — кнопка', () => {
    // Ловит: «Наш двор» на Карте (Г.45) — PlaceTag kind="home" без @click, и не трогает обычные метки.
    const src = { 'a/PlaceTag.vue': GATED, 'a/P.vue': wrap('<PlaceTag kind="ref" /><PlaceTag go /><PlaceTag kind="home" /><PlaceTag kind="home" @click="a" />', imp('PlaceTag')) };
    expect(scanSources(src).map((f) => f.key)).toEqual(['a/P.vue#PlaceTag@click#0', 'a/P.vue#PlaceTag@click#1']);
  });

  it('исключение по файлу, тегу и атрибуту снимает нарушение, чужое — нет', () => {
    // Ловит: исключение, которое по ошибке глушит больше задуманного (чужой файл, другой вид места).
    const chip = `<script setup lang="ts">defineEmits<{ click: [] }>();</script><template><button @click="$emit('click')" /></template>`;
    const src = { 'a/KitChip.vue': chip, 'a/P.vue': wrap('<KitChip tip="x" /><KitChip />', imp('KitChip')) };
    const list = scanSources(src);
    expect(list).toHaveLength(2);
    expect(apply(list, [{ tag: 'KitChip', attr: 'tip', why: 'метка, не кнопка' }])).toHaveLength(1);
    expect(apply(list, [{ file: 'a/Другой.vue', why: 'х' }])).toHaveLength(2);
    expect(apply(list, [{ file: 'a/P.vue', event: 'click', why: 'х' }])).toHaveLength(0);
    expect(apply(list, [{ dir: 'a/', without: 'tip', why: 'х' }])).toHaveLength(1);
    expect(apply(list, [{ dir: 'b/', why: 'х' }])).toHaveLength(2);
  });
});

describe('страж связей шаблонов — по исходникам игры (070 Т1, К1)', () => {
  const found = scanFiles(codeFiles('src')).filter((f) => f.file.endsWith('.vue'));
  const live = apply(found, allow);
  const inBase = new Set(baseline.map((b) => b.key));
  const hint = 'Новое нарушение связей: подпишите обработчик в месте использования (кнопка без действия — обман ребёнка). Если действия не должно быть — wiring-allow.json с причиной; чужое старое — не в базу.';

  it('страж видит файлы и места использования', () => {
    expect(found.length).toBeGreaterThan(20);
    expect(found.some((f) => f.kind === 'silent')).toBe(true);
    expect(found.some((f) => f.kind === 'unheard')).toBe(true);
  });

  it('новых нарушений нет — только база и исключения', () => {
    expect(live.filter((f) => !inBase.has(f.key)).map(where), hint).toEqual([]);
  });

  it('в базе нет записей без нарушения — «уберите из базы»', () => {
    const liveKeys = new Set(keys(live));
    expect(baseline.filter((b) => !liveKeys.has(b.key)).map((b) => b.key), 'Нарушение исправлено, а в wiring-baseline.json осталось — уберите запись из базы (храповик только убывает).').toEqual([]);
  });

  it('у каждой записи базы — пункт списка работ или «Г.N»; у исключений — причина; без повторов', () => {
    const items = new Set((JSON.parse(readFileSync(join(root, 'docs/progress/worklist.json'), 'utf8')) as { items: { id: string }[] }).items.map((i) => i.id));
    expect(baseline.filter((b) => !(/^Г\.\d+$/.test(b.why) || items.has(b.why))).map((b) => `${b.key} → «${b.why}»`)).toEqual([]);
    expect(allow.filter((a) => a.why.trim().length < 8)).toEqual([]);
    expect(new Set(baseline.map((b) => b.key)).size).toBe(baseline.length);
  });

  it('каждое исключение что-то снимает (не копится мёртвое)', () => {
    expect(allow.filter((a) => !found.some((f) => allowed(f, a)))).toEqual([]);
  });

  it('в базе есть ещё не починенные 2.3 и 2.4 (газета «ещё», окно учебной игры Базы)', () => {
    // Г.37, @coins (071 Т1), Г.43 (Т2), Г.45 и Г.48 (Т4) починены и ушли из базы — ворота закрыты.
    // Ловит: слепоту стража — если он перестал видеть известные поломки, эти строки пропадут из базы и тест покраснеет.
    const has = (re: RegExp, why: string): boolean => baseline.some((b) => re.test(b.key) && b.why === why);
    expect(has(/HomeScreen\.vue#NewsWindow@more/, '2.3')).toBe(true);
    expect(has(/BaseScreen\.vue#LearnWindow@done/, '2.4')).toBe(true);
  });
});
