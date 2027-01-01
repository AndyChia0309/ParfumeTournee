import { readFileSync, globSync, existsSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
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
const icon = 'dist/favicon.ico';
assert(existsSync(icon), icon + ' 不存在');
assert(
  readFileSync(icon).equals(readFileSync('favicon.ico')),
  icon + ' 與 favicon.ico 內容不同',
);
let refs = 0,
  files = 1;

// 逐標籤讀取，略過註解及行內程式、樣式的內容。
function* readTags(html) {
  const body = html.replace(
    /<!--[\s\S]*?-->|(<(script|style)\b[^>]*>)[\s\S]*?<\/\2>/gi,
    '$1',
  );
  for (const [tag, name] of body.matchAll(
    /<([a-z][\w-]*)(?:[^<>"']|"[^"]*"|'[^']*')*>/gi,
  )) {
    const attrs = new Map();
    for (const [, name, double, single, bare] of tag.matchAll(
      /\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g,
    )) {
      const key = name.toLowerCase();
      if (!attrs.has(key)) attrs.set(key, double ?? single ?? bare ?? '');
    }
    yield { tag, name: name.toLowerCase(), attrs };
  }
}

// 只接受可隨部署子路徑移動的相對網址。
function checkIcon(html, file) {
  const expected = toPosix(relative(dirname(file), icon));
  let found = false;
  for (const { name, attrs } of readTags(html)) {
    if (name === 'body') break;
    if (name !== 'link' || attrs.get('rel')?.toLowerCase() !== 'icon') continue;
    found = true;
    assert.equal(
      attrs.get('href'),
      expected,
      file + ' icon href 應為 ' + expected,
    );
  }
  assert(found, file + ' 缺少 link rel="icon"');
}

// 首屏腳本不使用 PT，可以早於 site.js；開場兩張滿版圖由 CSS 定尺寸，不寫寬高。
const beforeSite = [
  'index.html src/views/home/intro.js',
  'index.html src/components/text-reveal/text-reveal.js',
];
const unsizedImages = [
  'index.html assets/videos/home-intro-poster.jpg',
  'index.html assets/images/home-intro-card-logo.svg',
];
// 只有要互斥的固定選項可以有 name；其他欄位加了 name，送出時就可能把個資帶進網址。
const radioNames = ['shipping', 'payment', 'variant'];

// 只看輸出的 HTML；由 JS 產生的欄位與圖片仍要靠 E2E 和審查。
function checkMarkup(html, page) {
  const scripts = [];
  for (const { tag, name, attrs } of readTags(html)) {
    const where = page + ' ' + tag;
    const src = attrs.get('src') ?? '';
    if (name === 'script') {
      // 獨立 3D 檢視器是唯一的 ES module，也不使用 site.js
      if (page === 'pages/shop/viewer.html') continue;
      assert(attrs.get('type') !== 'module', where + ' 不可用 ES module');
      const path = src.replace(/^(\.\.\/)+/, '');
      if (!path.startsWith('src/')) continue;
      assert(!attrs.has('async'), where + ' 不可用 async，會打亂載入順序');
      scripts.push({ path, defer: attrs.has('defer') });
    }
    if (name === 'form')
      assert.equal(
        attrs.get('method')?.toLowerCase(),
        'dialog',
        where + ' 要寫 method="dialog"',
      );
    if (/^(input|select|textarea|button)$/.test(name) && attrs.has('name'))
      assert(
        attrs.get('type') === 'radio' && radioNames.includes(attrs.get('name')),
        where + ' 的 name 不在白名單',
      );
    if (name === 'img') {
      assert(attrs.has('alt'), where + ' 缺少 alt');
      if (!unsizedImages.includes(page + ' ' + src))
        for (const key of ['width', 'height'])
          assert(/^\d+$/.test(attrs.get(key)), where + ' 缺少 ' + key);
    }
  }
  if (!scripts.length) return;
  // defer 的腳本排在一般腳本之後執行
  const order = [
    ...scripts.filter((s) => !s.defer),
    ...scripts.filter((s) => s.defer),
  ].map((s) => s.path);
  const site = order.indexOf('src/lib/site.js');
  assert(site >= 0, page + ' 沒有載入 site.js');
  for (const path of order.slice(0, site))
    assert(
      beforeSite.includes(page + ' ' + path),
      page + ' ' + path + ' 早於 site.js 執行',
    );
}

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
    checkIcon(html, file);
    checkMarkup(html, toPosix(file).slice(5));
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
