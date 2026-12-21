import globals from 'globals';
import js from '@eslint/js';
export default [
  {
    ignores: ['src/views/shop/viewer.js', 'dist/**', '.local/**', 'vendors/**'],
  },
  {
    languageOptions: { globals: { ...globals.browser, PT: 'readonly' } },
    rules: {
      ...js.configs.recommended.rules,

      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
    },
  },
  {
    files: ['scripts/**', 'tests/**', '*.js'],
    languageOptions: { globals: globals.node },
  },
];
