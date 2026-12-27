<script lang="ts">
// Первый opener общий для сменяющих друг друга окон: у промежуточного окна activeElement уже может быть body.
let chainLength = 0;
let chainOpener: Element | null = null;
</script>

<script setup lang="ts">
/**
 * Модалка по центру — `modal` из kit.mjs: затемнение `.dim` и `.card.panel.kb-modal`.
 * Клавиши: при открытии фокус уходит внутрь (на главную кнопку, иначе на первый элемент), Tab и Shift+Tab ходят по кругу
 * (`cycleIndex`), Esc — `close`, при закрытии последнего окна цепочки фокус возвращается к первому opener. Enter жмёт кнопку в фокусе сам.
 * `enterDelay` > 0 — окно цепочки: Enter не засчитывается, пока не прошла пауза после открытия и пока клавишу держат
 * (быстрый двойной Enter на кнопке прошлого окна не жмёт кнопку этого).
 * Слоты: `head` — справа в строке заголовка (кнопка «Закрыть Esc», `.mhead`), по умолчанию — тело, `buttons` — строка кнопок, `after` — ниже всего. Окно-вопрос — по центру, окно-список (`left`) — слева.
 */
import { nextTick, onBeforeUnmount, onMounted, onUnmounted, ref, useId } from 'vue';
import { cycleFocus, enterAllowed, FOCUSABLE } from './focusCycle';
import { uiLayers } from './layerStack';

const props = withDefaults(
  defineProps<{
    title: string;
    lead?: string;
    note?: string;
    left?: boolean;
    width?: number;
    top?: number;
    /** Esc закрывает окно; false — окно держит Esc само. */
    escClose?: boolean;
    /** Надстройка того же слоя (комикс): её клавиши до общих Enter/Esc/Tab. */
    keyHandler?: ((e: KeyboardEvent) => void) | undefined;
    role?: 'dialog' | 'alertdialog';
    /** Цвет затемнения, если нужно плотнее обычного (окно сбоя). */
    dimColor?: string;
    /** Пауза после открытия, мс, в которую Enter не засчитывается; 0 — без защиты. */
    enterDelay?: number;
    /** Первый запуск: видимая кнопка звука входит в круг Tab; у обычных окон ловушка фокуса прежняя. */
    soundFocus?: boolean;
    /** Цепочка окон: цель вычисляется при закрытии; null — промежуточное окно фокус наружу не возвращает. */
    focusOnClose?: (() => HTMLElement | null) | undefined;
  }>(),
  { lead: '', note: '', width: 500, top: 168, escClose: true, role: 'dialog', dimColor: '', enterDelay: 0, keyHandler: undefined, soundFocus: false, focusOnClose: undefined },
);
const emit = defineEmits<{ close: [] }>();

const card = ref<HTMLElement | null>(null);
const layer = {};
const titleId = useId(); // читалка экрана называет окно по заголовку, а не по копии строки
const soundRootId = 'kb-sound-settings';
let before: Element | null = null;
const openedAt = globalThis.performance.now();

const soundButton = (): HTMLElement[] => {
  const el = props.soundFocus ? globalThis.document.querySelector<HTMLElement>('.kb-top .kb-snd') : null;
  // Только opt-in: весь звуковой виджет входит в AX-дерево диалога через aria-owns, DOM остаётся в шапке.
  if (el) el.closest<HTMLElement>('.kb-sound')!.id = soundRootId;
  return el ? [el] : [];
};
const items = (): HTMLElement[] => [...(card.value ? [...card.value.querySelectorAll<HTMLElement>(FOCUSABLE)] : []), ...soundButton()];

function onLayerKey(e: KeyboardEvent): void {
  // Окно-надстройка (комикс) использует тот же слой: его Esc/Enter обрабатываются здесь, Tab продолжает общий цикл.
  props.keyHandler?.(e);
  if (e.defaultPrevented) return;
  if (e.key === 'Enter' && props.enterDelay > 0 && !enterAllowed({ repeat: e.repeat, openedAt, now: e.timeStamp, delay: props.enterDelay })) {
    e.preventDefault(); // и кнопка, и поле формы Enter не получают
    e.stopPropagation();
    return;
  }
  if (e.key === 'Escape' && props.escClose) {
    e.preventDefault();
    e.stopPropagation();
    emit('close');
    return;
  }
  if (e.key !== 'Tab') return;
  e.preventDefault();
  cycleFocus(card.value, e, soundButton());
}
function onKey(e: KeyboardEvent): void {
  uiLayers.handle(layer, e, onLayerKey);
}

onMounted(() => {
  uiLayers.claim(layer);
  before = globalThis.document.activeElement;
  if (chainOpener === null) chainOpener = before;
  chainLength += 1;
  const list = items();
  // «Закрыть» в заголовке (слот `head`) — не стартовый фокус: двойной Enter не должен закрывать окно
  (list.find((el) => el.classList.contains('primary')) ?? list.find((el) => !el.closest('.mhead')) ?? list[0] ?? card.value)?.focus();
  globalThis.addEventListener('keydown', onKey, true);
});
onBeforeUnmount(() => {
  chainLength -= 1;
  uiLayers.release(layer);
  globalThis.removeEventListener('keydown', onKey, true);
});
onUnmounted(() => {
  // Под окном экран мог быть скрыт: фокус возвращаем после того, как Vue снова покажет его кнопку или поле (017-Р44).
  void nextTick(() => {
    // При замене окна верхний слой уже принадлежит следующему: его стартовый фокус не перетягиваем назад.
    if (uiLayers.hasAbove(layer)) return;
    // Замена окна может сначала размонтировать старое: ждём nextTick, чтобы не оборвать цепочку между окнами.
    const closesChain = chainLength === 0;
    const target = props.focusOnClose === undefined ? (closesChain ? chainOpener : before) : props.focusOnClose();
    if (closesChain) chainOpener = null;
    if (target instanceof HTMLElement && target.isConnected) target.focus();
  });
});
</script>

<template>
  <div class="kb-layer">
    <div
      class="dim"
      :style="dimColor ? { background: dimColor } : undefined"
    />
    <div
      ref="card"
      class="card panel kb-modal"
      :class="{ left }"
      :style="{ marginLeft: `-${width / 2}px`, width: `${width}px`, top: `${top}px` }"
      :role="role"
      :aria-labelledby="titleId"
      :aria-owns="soundFocus ? soundRootId : undefined"
      aria-modal="true"
      tabindex="-1"
    >
      <div
        v-if="$slots.head"
        class="mhead"
      >
        <h2 :id="titleId">
          {{ title }}
        </h2>
        <slot name="head" />
      </div>
      <h2
        v-else
        :id="titleId"
      >
        {{ title }}
      </h2>
      <p
        v-if="$slots.lead || lead"
        class="lead"
      >
        <slot name="lead">
          {{ lead }}
        </slot>
      </p>
      <slot />
      <div
        v-if="$slots.buttons"
        class="btns"
        :style="left ? { justifyContent: 'space-between' } : undefined"
      >
        <slot name="buttons" />
      </div>
      <p
        v-if="note"
        class="note"
      >
        {{ note }}
      </p>
      <slot name="after" />
    </div>
  </div>
</template>

<style scoped>
.kb-layer {
  position: absolute;
  inset: 0;
}
.kb-modal:focus {
  outline: none;
}
.btns {
  margin-top: 4px;
}
</style>
