<script setup lang="ts">
/**
 * Компактный подвал страницы родителя со свёрнутым `<details>` (074-Р7, Момент 2).
 * Показывает версию игры, канал `/next/`, ссылку на старую версию и историю изменений.
 */
import { ru } from '../../i18n/ru';

defineProps<{
  version: string;
  next: boolean;
  oldUrl: string;
  history: readonly { readonly version: string; readonly parent: readonly string[] }[];
}>();

const p = ru.parent;
</script>

<template>
  <details class="pa-foot">
    <summary>
      {{ p.versions.details }} · <b>{{ version }}</b><template v-if="next">
        · {{ p.versions.next }}
      </template>
    </summary>
    <div class="pa-foot-body">
      <p>
        {{ p.versions.now }} <b>{{ version }}</b><template v-if="next">
          · {{ p.versions.next }}
        </template>
        ·
        <a
          :href="oldUrl"
          class="pa-link"
        >{{ ru.frame.footer.oldVersion }}</a>
      </p>
      <h3>{{ p.versions.parentNews }}</h3>
      <ul class="pa-news">
        <li
          v-for="n in history"
          :key="n.version"
        >
          <b>{{ n.version }}</b> — {{ [...n.parent].join(' ') }}
        </li>
      </ul>
    </div>
  </details>
</template>
