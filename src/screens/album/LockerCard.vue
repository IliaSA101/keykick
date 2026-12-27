<script setup lang="ts">
/**
 * Карточка стенда Раздевалки (067 Т13; 074 Т3, Момент 3; Э2К.11–18): форма с шортами и гетрами (у призовой — одна футболка), имя («???», пока ничего не собрано),
 * подпись состояния. В фокусе на ненадетой собранной (`wearable`) в поток `.foot` встаёт однострочная кнопка «Надеть ↵» (`24 px`), а в левом верхнем углу —
 * круглая лупа «Рассмотреть» (`22×22 px`); на надетой (`worn`) в фокусе — тёмный чип `KitChip sm` «Крупно ›» (`Enter` открывает `KitView`).
 */
import ShirtView from '../../components/club/ShirtView.vue';
import KeyButton from '../../components/kit/KeyButton.vue';
import KitChip from '../../components/kit/KitChip.vue';
import KitTag from '../../components/kit/KitTag.vue';
import StarText from '../../components/kit/StarText.vue';
import type { KitDeco } from '../../engine/club/paint';
import type { ClubKit } from '../../engine/club/section';
import { ru } from '../../i18n/ru';

const props = defineProps<{
  kit: ClubKit;
  /** Имя для читалки экрана; видимое имя — `title`. */
  label: string;
  title: string;
  /** Призовая: одна футболка и строка «За …» (`why`). */
  prize?: boolean;
  why?: string | null;
  /** Какие части выданы; у карточки клуба и призовой — все. */
  have: boolean[];
  foil?: boolean;
  /** Подпись состояния для неактивной карточки. */
  foot: string;
  /** Дополнительная строка у карточки в фокусе (сколько ещё до сборки). */
  more?: string;
  state: 'worn' | 'wearable' | 'locked';
  focus: boolean;
  /** «Рассмотреть» есть: форма собрана и в списке просмотра. */
  canView: boolean;
  /** Отделка формы на полке (вехи 10 ★ / 20 ★, `sheen`, звёзды призовой; 076-Р4b). */
  deco?: KitDeco;
  /** Фамилия и номер для миниатюры со спины (например, «Звёздная II», 076-Р4b). */
  back?: { name: string; number: number } | null;
  editable: boolean;
}>();
const emit = defineEmits<{ pick: []; wear: []; view: [] }>();
const t = ru.album.locker;
const ghost = (on: boolean | undefined): { ghost: boolean } => ({ ghost: !on });
/** Единая болванка для несобранных частей под `.ghost` (`brightness(0)`): все силуэты делят общий кэш перекраски. */
const GHOST_KIT: ClubKit = { body: '#1a1a1a', sleeves: '#1a1a1a', trim: '#1a1a1a', pattern: 'solid' };
const kitOf = (kit: ClubKit, on: boolean | undefined): ClubKit => (on ? kit : GHOST_KIT);

function onEnter(): void {
  if (props.state === 'wearable' && props.editable) emit('wear');
  else if (props.state === 'worn' && props.canView) emit('view');
}
</script>

<template>
  <li
    class="kc"
    :class="{ prize, focus, foil: foil && have.some(Boolean), locked: state === 'locked', full: have.some(Boolean), none: !have.some(Boolean) }"
    tabindex="0"
    @focusin="$emit('pick')"
    @click="$emit('pick')"
    @keydown.enter.self.prevent="onEnter"
  >
    <button
      v-if="focus && state === 'wearable' && canView"
      type="button"
      class="zoom"
      :aria-label="t.view"
      :title="t.view"
      @click.stop="$emit('view')"
    >
      <span aria-hidden="true">🔍</span>
    </button>
    <i
      v-if="foil && have.some(Boolean)"
      class="foilt"
    >{{ t.foil }}</i>
    <span
      v-if="prize"
      class="pic"
      :class="ghost(have[0])"
    >
      <ShirtView
        :kit="kitOf(kit, have[0])"
        :deco="have[0] && deco ? deco : {}"
        :back="have[0] ? (back ?? null) : null"
        :label="label"
        crop
      />
    </span>
    <span
      v-else
      class="set"
    >
      <span
        class="big"
        :class="ghost(have[0])"
      >
        <ShirtView
          :kit="kitOf(kit, have[0])"
          :deco="have[0] && deco ? deco : {}"
          :label="label"
          crop
        />
      </span>
      <span class="side">
        <span
          class="sh"
          :class="ghost(have[1])"
        >
          <ShirtView
            :kit="kitOf(kit, have[1])"
            part="shorts"
            :label="ru.album.pack.partName.shorts"
            crop
          />
        </span>
        <span
          class="so"
          :class="ghost(have[2])"
        >
          <ShirtView
            :kit="kitOf(kit, have[2])"
            part="socks"
            :label="ru.album.pack.partName.socks"
            crop
          />
        </span>
      </span>
    </span>
    <b>{{ have.some(Boolean) || prize ? title : t.unknown }}</b>
    <small v-if="why"><StarText
      :text="why"
      :size="13"
    /></small>
    <span
      v-if="focus && state === 'worn' && canView"
      class="foot"
    >
      <KitChip
        sm
        class="view-chip"
        @click.stop="$emit('view')"
      >{{ t.viewShort }}</KitChip>
    </span>
    <KitTag
      v-else-if="state === 'worn'"
      kind="ok"
    >
      {{ t.worn }}
    </KitTag>
    <span
      v-else-if="focus && state === 'wearable'"
      class="foot"
    >
      <KeyButton
        md
        class="wear-btn"
        :aria-label="t.wearAria"
        :state="editable ? undefined : 'off'"
        @click.stop="$emit('wear')"
      >
        {{ t.wearShort }}
      </KeyButton>
    </span>
    <span
      v-else
      class="foot"
      :class="{ ok: state !== 'locked', muted: focus && state === 'locked' && Boolean(more) }"
    >{{ focus && state === 'locked' && more ? more : foot }}</span>
  </li>
</template>

<style scoped>
/* числа — единицы макета Э2К (collection-e.css, .ce-fc): плитка #1a1c45, зелёная кайма у собранной, белое кольцо фокуса (049-Р47: золотое легло бы на синюю плитку) */
.kc { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 2px; min-width: 0; min-height: 0; height: 100%; box-sizing: border-box; padding: 4px 3px 3px; border-radius: 10px; background: #1a1c45; border: 1.5px solid #2b2f72; font-size: 11px; line-height: 1.15; text-align: center; position: relative; }
.kc.full { border-color: #5fae7d; }
.kc.focus { outline: 3px solid #fff; outline-offset: 1px; z-index: 3; }
.kc:focus-visible { outline: 3px solid #fff; outline-offset: 1px; z-index: 3; }
.kc b { flex: none; display: flex; align-items: center; justify-content: center; min-height: 1.15em; max-width: 100%; font-size: 11px; line-height: 1.15; text-wrap: balance; }
.kc.none b { color: #9a9cab; }
.kc.prize { padding-inline: 1px; }
.kc.prize b { min-height: 2.3em; letter-spacing: -0.03em; color: var(--text); }
.kc.prize.none b { color: #b4b6c4; }
.kc small { color: var(--text-muted); }
.kc.prize small { flex: none; display: flex; align-items: flex-start; justify-content: center; min-height: 2.3em; max-width: 100%; font-size: 11px; color: var(--text); text-wrap: balance; }
/* фольга (049-Р21, collection-e-locker.css): ярлык на верхней кромке — шорты и плечо не закрывает; у собранной — серебряный кант и отлив фона; серебро, не золото (ТАБУ) */
.kc.foil.full { box-shadow: inset 0 0 0 2px #dfe5f3; background: linear-gradient(135deg, #262964, #1a1c45 38%, #1a1c45 62%, #3a4090); }
.foilt { position: absolute; top: -8px; right: 6px; z-index: 2; padding: 0 5px; border-radius: 6px; border: 1px solid #dfe5f3; background: #11132d; color: #dfe5f3; font-size: 12px; font-style: normal; font-weight: 700; line-height: 15px; }
.set, .pic { flex: none; display: flex; align-items: center; justify-content: center; }
.set { height: 52px; gap: 2px; }
.pic { height: 50px; }
.side { display: flex; flex-direction: column; align-items: center; gap: 1px; }
.big :deep(.shirt) { height: 50px; width: auto; }
.sh :deep(.shirt) { height: 27px; width: auto; }
.so :deep(.shirt) { height: 29px; width: auto; }
.pic :deep(.shirt) { height: 50px; width: auto; }
.kc.prize .pic, .kc.prize .pic :deep(.shirt) { height: 46px; }
/* нет части — тёмный силуэт без рисунка (Э2К.11: «???» ничего не выдаёт) */
.ghost { filter: brightness(0) invert(0.27) sepia(1) hue-rotate(190deg) saturate(2.2); }
/* впотоковая нижняя строка .foot (Момент 3): 24 px высота, 0 px перекрытия и 0 px скачка сетки */
.foot { flex: none; margin-top: auto; box-sizing: border-box; display: flex; align-items: center; justify-content: center; width: 100%; height: 24px; min-height: 24px; font-size: 11px; font-weight: 800; color: #e8e6fa; }
.foot.ok { color: #7fdca2; }
.foot.muted { font-size: 10px; font-weight: 700; color: var(--text-muted); }
/* вес селектора выше .key-btn.md:not(.primary) — компактная однострочная кнопка-клавиша «Надеть ↵» в потоке */
.kc .foot :deep(.key-btn.wear-btn.md) { flex-direction: row; width: 100%; min-width: 0; height: 24px; min-height: 24px; padding: 0 5px; border-radius: 7px; font-size: 11px; line-height: 1; white-space: nowrap; box-shadow: 0 2px 0 #9fb58a, 0 3px 6px rgb(0 0 0 / 0.25); }
.kc .foot :deep(.kb-chip.view-chip.sm) { height: 22px; padding: 0 8px; font-size: 11px; line-height: 1; }
/* круглая кнопка-лупа 22×22 px в левом верхнем углу выбранной ненадетой карточки (Момент 3) */
.zoom { position: absolute; top: 3px; left: 3px; z-index: 4; width: 22px; height: 22px; padding: 0; border-radius: 50%; border: 1.5px solid rgb(184 202 246 / 0.65); background: rgb(17 19 45 / 0.92); color: #fff; font-size: 11px; line-height: 1; display: grid; place-items: center; cursor: pointer; transition: background-color 120ms ease, border-color 120ms ease, box-shadow 120ms ease; }
@media (hover: hover) {
  .zoom:hover { background: rgb(42 46 112 / 0.96); border-color: #fff; box-shadow: 0 0 10px 1px rgb(255 246 224 / 0.35); }
}
.zoom:focus-visible { outline: 2px solid #fff; outline-offset: 1px; }
.kc :deep(.kb-tag) { align-self: center; margin-top: auto; margin-bottom: 4px; }
</style>
