import js from '@eslint/js';
import vue from 'eslint-plugin-vue';
import { vueTsConfigs, withVueTs } from '@vue/eslint-config-typescript';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default withVueTs(
  // keep the no-unsafe-* rules everywhere, see the exceptions below
  { allowComponentTypeUnsafety: false },
  { ignores: ['dist/', 'dev-dist/', 'src/assets/'] },
  js.configs.recommended,
  vue.configs['flat/recommended'],
  vueTsConfigs.strictTypeChecked,
  vueTsConfigs.stylisticTypeChecked,
  prettier,
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        // defined in vite.config.ts
        __TEAM__: 'readonly',
        __STAGING__: 'readonly',
        __VERSION__: 'readonly',
      },
    },
    rules: {
      eqeqeq: 'error',
      camelcase: ['warn', { properties: 'never' }],
      complexity: ['warn', { max: 30 }],
      'no-warning-comments': 'warn',
      'vue/valid-v-slot': 'off', // false positives for vuetify
      // the same exceptions as in server/
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true },
      ],
      // `||` on strings deliberately treats '' as missing
      '@typescript-eslint/prefer-nullish-coalescing': [
        'error',
        { ignorePrimitives: { string: true } },
      ],
      '@typescript-eslint/no-confusing-void-expression': [
        'error',
        { ignoreArrowShorthand: true },
      ],
      // plans and lectures are saved as objects keyed by label or id
      '@typescript-eslint/no-dynamic-delete': 'off',
    },
  },
  {
    // these files run in Node.js, not in the browser
    files: ['*.config.ts', 'server.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // ESLint has no types for .vue components imported into .ts files
    files: ['src/main.ts', 'src/router.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
    },
  },
  {
    // pages are named after their URL
    files: ['src/pages/*.vue'],
    rules: { 'vue/multi-word-component-names': 'off' },
  },
);
