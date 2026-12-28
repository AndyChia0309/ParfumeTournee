import { expect, test, vi } from 'vitest';
import { pages, render } from '../../scripts/render.mjs';

const page = vi.hoisted(() => ({ html: '' }));
const home = 'index.html';
const cart = 'pages/shop/cart.html';
vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal();
  return {
    ...fs,
    // 模擬 Windows：globSync 回傳反斜線路徑，讀檔則兩種斜線都接受
    globSync: (...args) =>
      fs.globSync(...args).map((path) => path.replaceAll('/', '\\')),
    readFileSync: (path, ...args) => {
      const file = path.replaceAll('\\', '/');
      return [home, cart].includes(file)
        ? page.html
        : fs.readFileSync(file, ...args);
    },
  };
});

function output(path, meta, title = '<title>首頁</title>') {
  page.html = `${title}${meta}<!-- @head -->`;
  return render(path);
}

function verify(html, value) {
  const active = html.replace(/<!--[\s\S]*?-->/g, '');
  const tags = active.match(/<meta\s(?:[^>"']|"[^"]*"|'[^']*')*>/gi);
  for (const key of ['description', 'og:description', 'twitter:description']) {
    const matches = tags.filter((tag) =>
      new RegExp(`\\s(?:name|property)\\s*=\\s*["']${key}["']`, 'i').test(tag),
    );
    expect(matches).toHaveLength(1);
    expect(matches[0]).toContain(` content="${value}"`);
  }
}

for (const path of [home, cart]) {
  test.each([
    ['single line', 'name="description" content="甲 乙"'],
    ['spaces', 'name="description"   content="甲 乙"'],
    ['LF', 'name="description"\n  content="甲 乙"'],
    ['CRLF', 'name="description"\r\n  content="甲 乙"'],
    ['tab', 'name="description"\tcontent="甲 乙"'],
    ['single quotes', "name='description' content='甲 乙'"],
    ['equals', 'name = "description" content = "甲 乙"'],
    ['reverse', 'content="甲 乙" name="description"'],
    ['extra', 'name="description" data-content="舊 > 值" content="甲 乙"'],
    ['case', 'NAME="DESCRIPTION" CONTENT="甲 乙"'],
  ])(`${path} attributes %s`, (_, attrs) => {
    verify(output(path, `<META ${attrs}/>`), '甲 乙');
  });

  test.each(['甲\n乙', '甲\r\n乙', '甲\t乙', '甲   乙', ' 甲 乙 '])(
    `${path} normalize %j`,
    (value) => {
      verify(
        output(path, `<meta name="description" content="${value}">`),
        '甲 乙',
      );
    },
  );

  test.each([
    '<meta name="description" content="未結束"',
    '<meta name="description" content="未結束><meta content="其他">',
    '<meta name="description">',
    '<meta name="description" content="">',
    '<meta name="description" content=" \r\n\t ">',
    '<meta name="description" data-content="其他">',
    '<meta name="description"><meta content="其他">',
  ])(`${path} rejects %s`, (meta) => {
    expect(() => output(path, meta)).toThrow(path);
  });
}

test('ignore old comments and unrelated attributes', () => {
  const html = output(
    home,
    `<!-- <meta name="description" content="舊"> -->
    <meta data-name="description" content="其他">
    <meta name="description" content="新">`,
  );
  verify(html, '新');
  expect(html).toContain('<!-- <meta name="description" content="舊"> -->');
});

test('escape literal quotes once and preserve entities', () => {
  verify(
    output(home, `<meta name='description' content='甲 > "乙" &amp; &quot;'>`),
    '甲 > &quot;乙&quot; &amp; &quot;',
  );
});

test('missing description without fallback', () => {
  expect(() => output(home, '')).toThrow(home);
});
test('cart fallback only when absent', () => {
  verify(
    output(cart, '<!-- <meta name="description" content="舊"> -->'),
    '查看已選香水、調整數量與禮物包裝。',
  );
});
test('multiline title', () => {
  const html = output(cart, '', '<title> 甲\r\n "乙" </title>');
  verify(html, '查看已選香水、調整數量與禮物包裝。');
  expect(html).toContain('property="og:title" content="甲 &quot;乙&quot;"');
  expect(html).toContain('name="twitter:title" content="甲 &quot;乙&quot;"');
});
test.each(['', '<title>  </title>'])('missing title %s', (title) => {
  expect(() => output(cart, '', title)).toThrow(cart);
});

test.each([
  [home, '<meta name="description" content="甲 < 乙">'],
  [cart, '<meta name="keywords" content="a<b">'],
])('%s reports how to escape < in %s', (path, meta) => {
  expect(() => output(path, meta)).toThrow(
    `${path}: meta 標籤不完整，或屬性值裡的 < 沒有寫成 &lt;`,
  );
});

test('preserve &lt; once in all three descriptions', () => {
  verify(
    output(home, '<meta name="description" content="甲 &lt; 乙">'),
    '甲 &lt; 乙',
  );
});

test('preserve &lt; in keywords alongside the cart description', () => {
  const keywords = '<meta name="keywords" content="a&lt;b">';
  const html = output(cart, keywords);
  expect(html).toContain(keywords);
  verify(html, '查看已選香水、調整數量與禮物包裝。');
});

test('Windows 的 globSync 結果統一成 /', () => {
  expect(pages).toHaveLength(15);
  expect(pages).toContain(cart);
  expect(pages.filter((path) => path.includes('\\'))).toEqual([]);
});

test('反斜線路徑的購物車頁與 / 相同', () => {
  page.html = '<title>購物車</title><!-- @head --><!-- @header -->';
  const html = render('pages\\shop\\cart.html');
  verify(html, '查看已選香水、調整數量與禮物包裝。');
  expect(html).toContain(
    'href="https://andychia0309.github.io/ParfumeTournee/pages/shop/cart.html"',
  );
  expect(html).toContain(
    'class="is-section-active" href="../../pages/shop/product-lazy-day.html"',
  );
  expect(html).toContain(
    'href="../../pages/shop/cart.html" aria-current="page"',
  );
  expect(html).toBe(render(cart));
});

// 分別涵蓋結帳步驟 step、會員 authEn 與故事章節 number
test.each([
  'pages/checkout/checkout.html',
  'pages/member/login.html',
  'pages/story/chapter-1.html',
])('反斜線路徑的 %s 與 / 相同', (path) => {
  expect(render(path.replaceAll('/', '\\'))).toBe(render(path));
});
