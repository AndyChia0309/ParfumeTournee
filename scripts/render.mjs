import { readFileSync, globSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
// Windows 的 globSync 與 cpSync 給反斜線路徑；檔名解析、網址與路徑比對都以 / 為準
export const toPosix = (path) => path.replaceAll('\\', '/');
export const pages = [
  'index.html',
  ...globSync('pages/**/*.html').map(toPosix),
];
// 頁面標記名稱沿用搬移前的寫法，15 頁不必跟著改；未列出的標記一律視為錯誤
export const partials = {
  head: 'src/layouts/head.html',
  base: 'src/layouts/base.html',
  skip: 'src/layouts/skip.html',
  header: 'src/components/site-header/site-header.html',
  footer: 'src/components/site-footer/site-footer.html',
  dock: 'src/components/checkout-dock/checkout-dock.html',
  back: 'src/views/checkout/partials/back.html',
  steps: 'src/views/checkout/partials/steps.html',
  empty: 'src/views/checkout/partials/empty.html',
  summary: 'src/views/checkout/partials/summary.html',
  'order-totals': 'src/views/checkout/partials/order-totals.html',
  'member-back': 'src/views/member/partials/back.html',
  'auth-heading': 'src/views/member/partials/auth-heading.html',
  'chapter-back': 'src/views/story/partials/chapter-back.html',
  'chapter-heading': 'src/views/story/partials/chapter-heading.html',
};
// 由程式產生、不讀檔的標記
export const generated = ['cart-steps'];
export const marker = /<!-- @(\w[\w-]*)(?: ([^>]*?))? -->/g;
// 模板只在建置時讀取，不能隨 src 複製到 dist；vite.config.js 與 check.mjs 共用這個判斷
export const isTemplate = (path) =>
  /^src\/(components\/[^/]+|views\/[^/]+\/partials|layouts)\/[^/]+\.html$/.test(
    toPosix(path),
  );
const site = 'https://andychia0309.github.io/ParfumeTournee/';
const labels = ['購物車', '結帳資料', '確認訂單', '完成'];
function progress(step) {
  return labels
    .map((label, i) => {
      const n = i + 1,
        done = n < step,
        active = n === step;
      let body = `<span class="checkout-step__dot" aria-hidden="true">${n}</span><span class="checkout-step__label">${label}<span class="visually-hidden">${done ? '（已完成）' : active ? '（目前步驟）' : ''}</span></span>`;
      if (done && step < 4)
        body = `<a href="${i ? 'checkout.html' : '../shop/cart.html'}">${body}</a>`;
      return `<li class="checkout-step ${done ? 'is-complete' : active ? 'is-active' : ''}"${active ? ' aria-current="step"' : ''}>${body}</li>`;
    })
    .join('\n');
}
// 價格只在 cart-store.js 的商品目錄維護；HTML 寫 {{price:商品 id}}，輸出時代入同一份目錄與 PT.formatPrice。
// 每次重新讀檔，dev 改價格後重新整理即可看到
function catalog() {
  const ctx = {
    document: { currentScript: { src: 'file:///src/lib/site.js' } },
    URL,
  };
  ctx.window = ctx;
  for (const file of ['src/lib/site.js', 'src/stores/cart-store.js'])
    runInNewContext(readFileSync(file, 'utf8'), ctx);
  return ctx.PT;
}
function metaValue(value, path, field) {
  const text = value.replace(/\s+/g, ' ').trim();
  if (!text) throw Error(`${path}: missing ${field}`);
  return text.replaceAll('"', '&quot;');
}

// 逐一讀取完整標籤，保留模板註解與引號中的 >，不跨越下一個標籤。
const headToken =
  /<!--[\s\S]*?-->|<title\s*>([\s\S]*?)<\/title\s*>|<[a-z](?:[^<>"']|"[^"<]*"|'[^'<]*')*>|<meta\s/gi;
const attribute =
  /\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

function metadata(html, path, fallback) {
  let title, description;
  html = html.replace(headToken, (tag, heading) => {
    if (heading !== undefined) {
      title ??= metaValue(heading, path, 'title');
      return tag;
    }
    if (!/^<meta\s/i.test(tag)) return tag;
    if (!tag.endsWith('>'))
      throw Error(`${path}: meta 標籤不完整，或屬性值裡的 < 沒有寫成 &lt;`);
    const attrs = new Map();
    for (const match of tag.matchAll(attribute)) {
      const [, key, double, single, bare] = match;
      attrs.set(key.toLowerCase(), {
        value: double ?? single ?? bare ?? '',
        match,
      });
    }
    if (attrs.get('name')?.value.toLowerCase() !== 'description') return tag;
    const content = attrs.get('content');
    const value = metaValue(content?.value ?? '', path, 'description');
    description ??= value;
    const { index, 0: original } = content.match;
    return (
      tag.slice(0, index) +
      ` content="${description}"` +
      tag.slice(index + original.length)
    );
  });
  if (!title) throw Error(`${path}: missing title`);
  if (description === undefined) {
    description = metaValue(fallback ?? '', path, 'description');
    html = html.replace(headToken, (tag, heading) =>
      heading === undefined
        ? tag
        : `${tag}\n  <meta name="description" content="${description}">`,
    );
  }
  return { html, title, description };
}

export function render(path) {
  path = toPosix(path);
  const PT = catalog();
  let html = readFileSync(path, 'utf8').replace(
    /{{price:([\w-]+)}}/g,
    (_, id) => {
      const product = PT.cart.PRODUCTS[id];
      if (!product) throw Error(id);
      return PT.formatPrice(product.price);
    },
  );
  const top = path === 'index.html',
    root = top ? '' : '../../',
    file = path.split('/').pop().split('.')[0];
  const step = { checkout: 2, confirm: 3, complete: 4 }[file],
    confirm = step === 3;
  const metadataResult = metadata(
    html,
    path,
    {
      cart: '查看已選香水、調整數量與禮物包裝。',
      checkout: '填寫聯絡資料並選擇配送與付款方式。',
      confirm: '核對香水品項、收件資訊與訂單金額。',
      complete: '查看訂單成立資訊與付款狀態。',
      login: '登入會員以繼續香水夢遊結帳流程。',
    }[file],
  );
  html = metadataResult.html;
  const { title, description } = metadataResult;
  const index = top ? '' : root + PT.PAGES.home;
  const storeFee = PT.formatPrice(PT.SHIPPING.store.fee);
  const mainNav = PT.mainNav
    .map(({ zh, path, hash, section }) => {
      const href = hash ? index + hash : root + path;
      return `<li><a href="${href}"${section ? ` data-section="${section}"` : ''}>${zh}</a></li>`;
    })
    .join('\n        ');
  const socialLinks = PT.social
    .map(
      ([name, href]) =>
        `<li>
            <a href="${href}" target="_blank" rel="noopener noreferrer" aria-label="${name}">
              <span class="footer-social-icon"><img src="${root}assets/icons/${name.toLowerCase()}.svg" alt="" width="48" height="48"></span>
              ${name}
            </a>
          </li>`,
    )
    .join('\n          ');
  html = html
    .replaceAll('{{storeFee}}', storeFee)
    .replaceAll('{{homeFee}}', PT.formatPrice(PT.SHIPPING.home.fee))
    .replaceAll('{{couponCode}}', PT.couponCode);
  return html.replace(marker, (_, name, arg) => {
    const desktop = arg === 'desktop';
    if (name === 'cart-steps')
      return labels
        .map(
          (label, i) =>
            `<li class="checkout-step${i ? '' : ' is-current'}"${i ? '' : ' aria-current="step"'}><span class="checkout-step__index">${i + 1}</span><span class="checkout-step__label">${label}</span></li>`,
        )
        .join('\n');
    const data = {
      root,
      home: root + PT.PAGES.home,
      login: root + PT.PAGES.login,
      register: root + PT.PAGES.register,
      account: root + PT.PAGES.account,
      cart: root + PT.PAGES.cart,
      mainNav,
      socialLinks,
      storeFee,
      title,
      description,
      url: site + (top ? '' : path),
      image: site + 'assets/images/hero-logo.png',
      number: file.at(-1),
      heading: arg,
      file,
      authEn: file === 'login' ? 'Member Access' : 'Create an Account',
      authZh: file === 'login' ? '會員登入' : '建立帳戶',
      step,
      label: labels[step - 1],
      items: progress(step),
      dockClass: step > 2 ? 'checkout-actions ' : '',
      hidden: step > 2 ? ' data-checkout-content hidden' : '',
      tag: step === 4 ? 'a' : 'button',
      action:
        step === 4
          ? 'href="../member/account.html#orders"'
          : confirm
            ? 'type="button" id="submit-order"'
            : 'type="submit" form="checkout-form"',
      cta:
        step === 4 ? '查看我的訂單' : confirm ? '送出訂單' : '檢查並確認訂單',
      secondary:
        step === 4
          ? '<a class="checkout-button checkout-button--secondary" href="../../index.html">返回首頁</a>'
          : confirm
            ? '<a class="checkout-button checkout-button--secondary" href="checkout.html">返回修改</a>'
            : '',
      totals: desktop ? 'summary-totals' : 'summary-sheet__totals',
      row: desktop ? 'summary-row' : 'summary-sheet__row',
      shipping: desktop ? ' summary-row--shipping' : '',
      discount: desktop ? ' summary-row--discount' : '',
    };
    if (!Object.hasOwn(partials, name))
      throw Error(`${path} 未登記的標記 @${name}（請登記到 partials）`);
    let part = readFileSync(partials[name], 'utf8')
      .trim()
      .replace(/{{(\w+)}}/g, (_, key) => {
        if (data[key] == null) throw Error(key);
        return data[key];
      });
    if (name === 'header') {
      if (!top) part = part.replaceAll(/ data-section="[^"]+"/g, '');
      const target = {
        cart: PT.PAGES.cart,
        account: PT.PAGES.login,
        'product-lazy-day': PT.PAGES.product,
      }[file];
      if (file === 'cart')
        part = part.replace(
          `href="${root}${PT.PAGES.product}"`,
          'class="is-section-active" $&',
        );
      if (target)
        part = part.replaceAll(
          `href="${root}${target}"`,
          '$& aria-current="page"',
        );
    }
    return part;
  });
}
