import { readFileSync, globSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import assert from 'node:assert/strict';
import {
  pages,
  partials,
  generated,
  marker,
  isTemplate,
  toPosix,
} from './render.mjs';
assert.equal(pages.length, 15);
// 只允許原本 15 頁出現在 dist，模板 HTML 不得被複製出去
assert.deepEqual(
  globSync('dist/**/*.html')
    .map((p) => toPosix(p).slice(5))
    .sort(),
  [...pages].sort(),
);
for (const [name, file] of Object.entries(partials)) {
  assert(existsSync(file), '@' + name + ' ' + file);
  assert(isTemplate(file), '@' + name + ' 不在排除範圍 ' + file);
}
for (const page of pages)
  for (const [, name] of readFileSync(page, 'utf8').matchAll(marker))
    assert(
      Object.hasOwn(partials, name) || generated.includes(name),
      page + ' 未登記的標記 @' + name,
    );
let refs = 0,
  files = 0;
for (const dir of ['assets', 'src', 'vendors']) {
  // globSync 的 exclude 回呼對檔案只給檔名，無法判斷路徑，改在結果上過濾
  for (const path of globSync(dir + '/**/*').filter(
    (p) => /\.[a-z0-9]+$/i.test(p) && !isTemplate(p),
  )) {
    const alias = toPosix(path).replace(
      'member/colleen-portrait',
      'brand-story-illustration',
    );
    assert(readFileSync(path).equals(readFileSync('dist/' + alias)), path);
    files++;
  }
}
for (const file of [
  ...pages.map((p) => 'dist/' + p),
  ...globSync('dist/src/**/*.css'),
]) {
  const html = readFileSync(file, 'utf8');
  if (file.endsWith('.html')) {
    assert(!/<!-- @|{{|claude:search/.test(html), file);
    for (const key of [
      'canonical',
      'og:title',
      'twitter:card',
      'name="description"',
    ])
      assert(html.includes(key), file + key);
    if (html.includes('class="site-header"'))
      assert.equal(html.match(/data-cart-badge/g)?.length, 1);
  }
  for (const [, ref] of html.matchAll(
    /(?:\b(?:src|href|srcset|data-webm|data-hevc|data-viewer-src)="|url\(["']?)([^"')\s]+)/g,
  )) {
    if (/^(https?:|data:|mailto:|tel:|#)/.test(ref)) continue;
    assert(
      existsSync(resolve(dirname(file), ref.split(/[?#]/)[0])),
      file + ' ' + ref,
    );
    refs++;
  }
}
console.log({ files, refs, pages: pages.length });
