/// <reference types="vite/client" />

// Без этого объявления TypeScript не знает, что импорт *.vue — компонент.
declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

/** Оснастка проверки включена (069-Р2): подставляет `vite.config.ts` литералом; в выпуске — `false`. Читают `NEXT_TOOLS` и места с `import()`. */
declare const __NEXT_TOOLS__: boolean;

interface ImportMetaEnv {
  /** Канал сборки: release — выпуск меток v2+ (задаёт tools/build-site.mjs); нет или иное — next. */
  readonly VITE_KK_CHANNEL?: string;
}
