<script setup lang="ts">
/**
 * Меню игрока в шапке (068-Р82, владелец 19.11): кнопка «Саша ▾» рядом со звуком, по нажатию — «Сменить игрока», «Что нового · v2.0 Бета»
 * (строка без действия, 063-Р67), «Старая версия», разделитель и «Взрослым: отзыв ↗ · форма ↗». Заменяет нижнюю строку «Игрок: …» и
 * ссылки Дома. Открывается мышью и с клавиатуры (Tab, Enter/Пробел), Esc и клик мимо закрывают; буквы набора кнопку не трогают
 * (в матче меню нет вовсе). Пока меню открыто, Esc гасится здесь и до окон экрана не доходит. Цвет — белый, фокус — белая обводка (ТАБУ).
 */
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useSession } from '../../app/save/session';
import { openWhatsNew } from '../../app/versions/whatsNew';
import cfg from '../../content/support.json';
import { playerMenu, type ParentLinkKind } from '../../engine/support';
import { APP_VERSION } from '../../engine/save/envelope';
import { shortVersionOf } from '../../engine/versions/news';
import { ru } from '../../i18n/ru';
import { clipName, oldVersionUrl } from './footer';
import { usePopover } from '../kit/usePopover';

const session = useSession();
const route = useRoute();
const name = computed(() => (session.player.value.kind === 'ok' ? session.player.value.env.name : ''));
const whoHref = computed(() => {
  const from = route?.fullPath ?? '';
  return from.startsWith('/') && from !== '/who' ? `#/who?from=${encodeURIComponent(from)}` : '#/who';
});
const menu = computed(() => playerMenu({ telegram: ru.system.telegram.url, form: ru.system.form.url, donate: cfg.donate.url }));
const label = (k: ParentLinkKind): string => (k === 'telegram' ? ru.support.feedback : k === 'form' ? ru.support.form : ru.support.donate);
const versionLabel = ru.system.versionLabel.replace('{ver}', shortVersionOf(APP_VERSION));
const oldUrl = computed(() => oldVersionUrl(import.meta.env.BASE_URL, name.value || undefined));

const root = ref<HTMLElement | null>(null);
const button = ref<HTMLButtonElement | null>(null);
const { open, close, onFocusOut } = usePopover(root, button);

function onNews(): void {
  close();
  openWhatsNew();
}
</script>

<template>
  <div
    v-if="name !== ''"
    ref="root"
    class="kb-who"
    @focusout="onFocusOut"
  >
    <button
      ref="button"
      type="button"
      class="kb-who-btn"
      :title="name"
      :aria-label="`${ru.frame.playerMenu.open}: ${name}`"
      aria-haspopup="true"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span class="nm">{{ clipName(name, 12) }}</span><span
        class="ar"
        aria-hidden="true"
      >▾</span>
    </button>
    <div
      v-if="open"
      class="kb-who-panel"
    >
      <template
        v-for="a in menu.actions"
        :key="a"
      >
        <a
          v-if="a === 'change'"
          :href="whoHref"
          @click="close()"
        >{{ ru.frame.playerMenu.change }}</a>
        <button
          v-else-if="a === 'news'"
          type="button"
          class="kb-who-item"
          @click="onNews"
        >
          {{ ru.frame.footer.news }} · {{ versionLabel }}
        </button>
        <a
          v-else
          :href="oldUrl"
          @click="close()"
        >{{ ru.frame.footer.oldVersion }}</a>
      </template>
      <template v-if="menu.adults.length > 0">
        <hr>
        <p class="adults">
          {{ ru.support.adults }}
        </p>
        <a
          v-for="l in menu.adults"
          :key="l.kind"
          :href="l.url"
          target="_blank"
          rel="noopener"
          @click="close()"
        >{{ label(l.kind) }} ↗</a>
      </template>
    </div>
  </div>
</template>

<style scoped>
.kb-who {
  position: relative;
}
.kb-who-btn {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  box-sizing: border-box;
  padding: 0 10px;
  border-radius: 15px;
  background: rgb(21 20 58 / 0.85);
  border: 1.5px solid rgb(184 202 246 / 0.52);
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 120ms ease, border-color 120ms ease, box-shadow 120ms ease;
}
@media (hover: hover) {
  .kb-who-btn:hover {
    background: rgb(42 46 112 / 0.94);
    border-color: #fff;
    box-shadow: 0 0 12px 2px rgb(255 246 224 / 0.3);
  }
}
.kb-who-btn:focus-visible,
.kb-who-panel a:focus-visible,
.kb-who-panel .kb-who-item:focus-visible {
  outline: 3px solid var(--text);
  outline-offset: 2px;
}
.kb-who-panel {
  position: absolute;
  z-index: 30;
  top: 36px;
  right: 0;
  min-width: 190px;
  box-sizing: border-box;
  padding: 6px;
  display: grid;
  gap: 2px;
  border-radius: 10px;
  background: rgb(21 20 58 / 0.97);
  border: 1.5px solid var(--border);
  box-shadow: 0 6px 16px rgb(0 0 0 / 0.45);
  font-size: 13px;
  white-space: nowrap;
}
.kb-who-panel a,
.kb-who-panel .kb-who-item {
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 6px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text);
  font-family: inherit;
  font-size: inherit;
  text-align: left;
  text-decoration: none;
  font-weight: 700;
  cursor: pointer;
}
@media (hover: hover) {
  .kb-who-panel a:hover,
  .kb-who-panel .kb-who-item:hover {
    background: rgb(255 255 255 / 0.12);
  }
}
.kb-who-panel p {
  margin: 0;
  padding: 6px 10px;
  color: var(--text-muted);
}
.kb-who-panel hr {
  width: 100%;
  margin: 4px 0;
  border: 0;
  border-top: 1px solid var(--border);
}
.kb-who-panel .adults {
  padding-bottom: 0;
  font-size: 12px;
}
</style>
