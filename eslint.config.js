import globals from 'globals';
import js from '@eslint/js';
// 規則的理由與豁免寫法見 CONTRIBUTING.md「程式風格」。
// 儲存與計時器用 properties／globals，no-restricted-syntax 留給 innerHTML：同一條規則只能有一種嚴重度。
const storage = '請改用 PT.store（sessionStorage 傳給 area 參數）';
const interval = '不用輪詢同步狀態，請改用事件；必要的循環需註明理由與清除時機';
export default [
  {
    ignores: ['src/views/shop/viewer.js', 'dist/**', '.local/**', 'vendors/**'],
  },
  {
    languageOptions: { globals: { ...globals.browser, PT: 'readonly' } },
    rules: {
      ...js.configs.recommended.rules,

      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: ['error', 'smart'],
      'no-alert': 'error',
    },
  },
  {
    files: ['scripts/**', 'tests/**', '*.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/**/*.js'],
    // 以一般 script 載入；寫 import／export 會直接報語法錯誤
    languageOptions: { sourceType: 'script' },
    rules: {
      'no-console': 'error',
      'no-implicit-globals': 'error',
      'no-restricted-globals': [
        'error',
        { name: 'setInterval', message: interval },
      ],
      // 不限制物件名稱，才擋得到別名與 window.localStorage；把 sessionStorage 傳給 PT.store 不受影響
      'no-restricted-properties': [
        'error',
        ...['getItem', 'setItem', 'removeItem'].map((property) => ({
          property,
          message: storage,
        })),
        { object: 'localStorage', message: storage },
        { object: 'sessionStorage', message: storage },
        { property: 'setInterval', message: interval },
      ],
      'no-restricted-syntax': [
        'warn',
        {
          selector:
            "AssignmentExpression[left.property.name=/^(inner|outer)HTML$/]:not([right.type='Literal']):not([right.type='TemplateLiteral'][right.expressions.length=0])",
          message: '純文字請用 textContent；樣板裡的動態資料都要經 PT.esc',
        },
        {
          selector:
            "CallExpression[callee.property.name='insertAdjacentHTML']:not([arguments.1.type='Literal'])",
          message: '動態資料都要經 PT.esc，或改用 DOM API',
        },
      ],
    },
  },
  {
    files: ['tests/e2e/**/*.js'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          property: 'waitForTimeout',
          message: '等條件用 expect／expect.poll，等時間用 page.clock',
        },
      ],
    },
  },
];
