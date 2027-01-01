import { globSync, readFileSync } from 'node:fs';
import { test, expect } from 'vitest';
// 沒有模組匯入，相依關係只能靠檔頭說明。以下是還沒補檔頭的舊檔，補好就從這裡刪掉。
const PENDING = ['src/styles/login-notice.css', 'src/views/home/intro.js'];
const files = globSync('src/**/*.{js,css}').map((f) => f.replaceAll('\\', '/'));
// eslint-disable 這類指令不算檔頭，所以要求註解裡有中文
const hasHeader = (file) =>
  /^\/[*/](?! *eslint-).*\p{Script=Han}/u.test(readFileSync(file, 'utf8'));
test('src 的 JS 與 CSS 第一行是中文檔頭註解', () => {
  expect(files.length).toBeGreaterThan(0);
  expect(
    files.filter((f) => !PENDING.includes(f) && !hasHeader(f)),
    '缺少檔頭註解',
  ).toEqual([]);
});
test('待補檔頭清單沒有過期', () => {
  expect(PENDING.filter((f) => !files.includes(f) || hasHeader(f))).toEqual([]);
});
