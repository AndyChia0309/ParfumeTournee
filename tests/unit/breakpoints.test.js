import { globSync, readFileSync } from 'node:fs';
import { test, expect } from 'vitest';
// 斷點不能寫成 CSS 變數，改由這裡把關。可用的值與用途見 src/styles/tokens.css。
const MIN_WIDTHS = [375, 568, 768, 1024, 1280, 1440];
const LANDSCAPE =
  '(min-width: 568px) and (max-width: 1023px) and (max-height: 540px)';
// 會員、購物車與結帳還沒整理成手機優先；整理完一個檔案就從這裡刪掉。
const PENDING = [
  'src/components/checkout-dock/checkout-dock.css',
  'src/components/summary-sheet/summary-sheet.css',
  'src/views/checkout/info.css',
  'src/views/checkout/login.css',
  'src/views/checkout/review.css',
  'src/views/checkout/shared.css',
  'src/views/checkout/store-picker.css',
  'src/views/member/account.css',
  'src/views/member/auth.css',
  'src/views/shop/cart.css',
];
const queries = (file) =>
  [
    ...readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .matchAll(/@media\s+([^{]+)\{/g),
  ].map((m) => m[1].trim().replace(/\s+/g, ' '));
const files = globSync('src/**/*.css').map((f) => f.replaceAll('\\', '/'));
test('寬度斷點只用約定的值', () => {
  for (const file of files)
    for (const query of queries(file))
      for (const [, value] of query.matchAll(/min-width:\s*([^)]+)\)/g))
        expect(
          MIN_WIDTHS.map((n) => n + 'px'),
          file + ' ' + query,
        ).toContain(value);
});
test('已整理的檔案不用 max-width，手機橫式除外', () => {
  for (const file of files.filter((f) => !PENDING.includes(f)))
    for (const query of queries(file))
      if (query.includes('max-width')) expect(query, file).toBe(LANDSCAPE);
});
test('待整理清單沒有過期', () => {
  for (const file of PENDING)
    expect(
      queries(file).some((q) => q.includes('max-width')),
      file,
    ).toBe(true);
});
test('購買彈窗的雙欄條件在 CSS 與 JS 相同', () => {
  const [, query] = readFileSync('src/views/shop/purchase.js', 'utf8').match(
    /twoColumn = matchMedia\('([^']+)'\)/,
  );
  expect(queries('src/views/shop/purchase.css')).toContain(query);
});
