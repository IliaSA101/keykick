// @ts-check
/**
 * Линтер как правила проекта: проверки по типам для TS и Vue, ноль предупреждений.
 * Правило, которое здесь выключено, выключено с причиной рядом.
 */
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import pluginVue from 'eslint-plugin-vue';

export default tseslint.config(
  // Служебные папки с точкой и файлы описаний типов tools/*.d.mts (их проверяет vue-tsc) в игноре; tools/**/*.mjs проверяются базовым JS-линтом (Ц4.0b).
  {
    ignores: ['dist/**', 'node_modules/**', 'art-src/**', 'art-work/**', 'docs/mockups/**/png/**', 'shots/**', 'test-results/**', 'seeloop-view/**', 'tools/**/*.d.mts', '.*/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.ts', '**/*.vue'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
      },
    },
    rules: {
      // Подчёркивание в начале имени — наш способ сказать «аргумент не нужен».
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // Экраны называются одним словом осмысленно (Home, Locker): префикс Screen есть в имени файла.
      'vue/multi-word-component-names': 'off',
    },
  },
  {
    // Порог вложенности кода в исходниках продукта (Архитектурный замок v2, Ц4.0b).
    files: ['src/**/*.ts', 'src/**/*.vue'],
    rules: {
      'max-depth': ['error', 4],
    },
  },
  {
    // Сам конфиг на JS: проверки по типам ему негде взять проект.
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    // Базовый безтиповый JS-линт для оснастки tools/**/*.mjs (Ц4.0b).
    files: ['tools/**/*.mjs'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        Buffer: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        fetch: 'readonly',
        performance: 'readonly',
        structuredClone: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        AbortController: 'readonly',
        globalThis: 'readonly',
        window: 'readonly',
        document: 'readonly',
        localStorage: 'readonly',
        sessionStorage: 'readonly',
        location: 'readonly',
        innerWidth: 'readonly',
        innerHeight: 'readonly',
        scrollX: 'readonly',
        scrollY: 'readonly',
        getComputedStyle: 'readonly',
        requestAnimationFrame: 'readonly',
        NodeFilter: 'readonly',
        SVGElement: 'readonly',
        HTMLElement: 'readonly',
        Element: 'readonly',
        Node: 'readonly',
        Image: 'readonly',
        Blob: 'readonly',
        btoa: 'readonly',
        atob: 'readonly',
        createImageBitmap: 'readonly',
        OffscreenCanvas: 'readonly',
        ImageData: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      'no-unused-vars': 'off',
      'no-useless-assignment': 'off',
      'no-useless-escape': 'off',
      'no-irregular-whitespace': 'off',
      'preserve-caught-error': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
);
