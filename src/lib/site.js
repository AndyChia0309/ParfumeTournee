/* 全站共用工具：網站路徑（PT.url、PT.page）、storage、格式化
   JS 產生的連結與圖片一律從網站根目錄計算。本檔必須最先載入。 */
(() => {
  // 本檔位於 src/lib/，往上兩層就是網站根目錄（本機、GitHub Pages 子路徑都適用）
  const ROOT = new URL('../../', document.currentScript.src);

  const PAGES = {
    home: 'index.html',
    chapter1: 'pages/story/chapter-1.html',
    chapter2: 'pages/story/chapter-2.html',
    chapter3: 'pages/story/chapter-3.html',
    product: 'pages/shop/product-lazy-day.html',
    cart: 'pages/shop/cart.html',
    checkout: 'pages/checkout/checkout.html',
    checkoutLogin: 'pages/checkout/login.html',
    checkoutConfirm: 'pages/checkout/confirm.html',
    checkoutComplete: 'pages/checkout/complete.html',
    login: 'pages/member/login.html',
    register: 'pages/member/register.html',
    resetPassword: 'pages/member/reset-password.html',
    account: 'pages/member/account.html',
  };

  /** 站內路徑（以網站根目錄為準，例如 'assets/images/x.webp'）→ 完整網址；外部網址原樣回傳 */
  const url = (path) => (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(path) ? path : new URL(path, ROOT).href);

  /** 頁面代號 → 完整網址，可附加 ?query 或 #hash */
  const page = (name, suffix = '') => url(PAGES[name]) + suffix;

  /** 目前頁面是否就是這個網址（忽略 ?query 與 #hash） */
  const isCurrent = (href) => new URL(href, location.href).pathname === location.pathname;

  /* ---------- storage：JSON 讀寫，全部 try/catch（無痕模式或容量已滿時不中斷頁面）----------
     area 省略時用 localStorage；結帳草稿傳入 sessionStorage */
  const store = { /* eslint-disable no-restricted-properties -- PT.store 封裝本身 */
    get(key, fallback, area) {
      try {
        const raw = (area || window.localStorage).getItem(key);
        if (!raw) return fallback;
        return JSON.parse(raw) ?? fallback;
      } catch (err) {
        return fallback;
      }
    },
    set(key, value, area) {
      try {
        const storage = area || window.localStorage;
        const raw = JSON.stringify(value);
        const notify = key === 'pt-user' && storage === window.localStorage && storage.getItem(key) !== raw;
        storage.setItem(key, raw);
        if (notify) window.dispatchEvent(new Event('pt:userchange'));
        return true;
      } catch (err) {
        return false;
      }
    },
    remove(key, area) {
      try {
        const storage = area || window.localStorage;
        const notify = key === 'pt-user' && storage === window.localStorage && storage.getItem(key) !== null;
        storage.removeItem(key);
        if (notify) window.dispatchEvent(new Event('pt:userchange'));
      } catch (err) { /* 無法存取時略過 */ }
    },
  }; /* eslint-enable no-restricted-properties */

  const signInError = '瀏覽器無法儲存登入狀態（可能關閉了網站資料儲存），請允許後再試一次。';
  const signIn = (input) => {
    const email = input.trim().toLowerCase();
    const name = store.get('pt-members', {})?.[email]?.name || email.split('@')[0];
    return store.set('pt-user', { name, email });
  };

  // unshift 新增訂單，同日用穩定排序保留原順序
  const sortOrders = (orders) => [...orders].sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || '')));

  /** 登入狀態 pt-user：{ name, email }；未登入回傳 null */
  const getUser = () => {
    const user = store.get('pt-user', null);
    return user && typeof user === 'object' && user.email ? user : null;
  };
  /** 訂單 pt-orders：一律回傳陣列 */
  const getOrders = () => {
    const orders = store.get('pt-orders', []);
    return Array.isArray(orders) ? orders : [];
  };

  /** 新台幣金額，例如 NT$ 1,599 */
  const formatPrice = (n) => `NT$ ${Number(n || 0).toLocaleString('en-US')}`;
  // 靜態頁與結帳共用。示意優惠代碼正式上線時應由後端驗證。
  const SHIPPING = {
    store: { label: '超商取貨', fee: 60 },
    home: { label: '宅配到府', fee: 100 },
  };
  const couponCode = 'DREAM100';
  const amount = 100;
  const COUPONS = {
    [couponCode]: { amount, text: `折抵 ${formatPrice(amount)}` },
  };
  const mainNav = [
    { zh: '品牌故事', en: 'Our Story', hash: '#brand-story' },
    { zh: '線上互動', en: 'Interactive Story', path: PAGES.chapter1, section: 'interactive-story' },
    { zh: '選購香水', en: 'Lazy in the day time', path: PAGES.product, section: 'fragrance' },
    { zh: '關於我們', en: 'About us', hash: '#about-us' },
  ];
  const social = [
    ['Instagram', 'https://www.instagram.com/parfum_tournee/'],
    ['YouTube', 'https://www.youtube.com/@%E9%A6%99%E6%B0%B4%E5%A4%A2%E9%81%8A'],
  ];

  /** 跳脫 HTML，把資料當文字插入 innerHTML */
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

  /** 彈窗或抽屜剛打開時先不收點擊：連點的第二下會落在同位置新出現的按鈕或遮罩上。
      500ms 是系統預設的連點間隔。鍵盤操作不受影響。 */
  const guardOpening = (el) => {
    el.classList.add('is-opening');
    setTimeout(() => el.classList.remove('is-opening'), 500);
  };

  /** 在 host 最底層放一張光塵畫布，回傳切換函式（true 開始、false 停止）。
      dust.js 第一次開啟才下載，各處共用同一個 script；載入期間若已關閉，等下次開啟再建畫布。 */
  let dustScript = null;
  const dustLayer = (host, className) => {
    let active = false;
    let sync;
    const start = () => {
      if (!active || !PT.createDust) return;
      if (!sync) {
        const canvas = document.createElement('canvas');
        canvas.className = className;
        canvas.setAttribute('aria-hidden', 'true');
        host.prepend(canvas);
        sync = PT.createDust(canvas, true);
      }
      sync(true);
    };
    return (open) => {
      active = open;
      if (!open) {
        sync?.(false);
        return;
      }
      if (PT.createDust) {
        start();
        return;
      }
      if (!dustScript) {
        dustScript = document.createElement('script');
        dustScript.src = url('src/views/home/dust.js');
        // 下載失敗時移除，下次開啟再試
        dustScript.onerror = () => {
          dustScript.remove();
          dustScript = null;
        };
        document.head.append(dustScript);
      }
      dustScript.addEventListener('load', start);
    };
  };

  window.PT = Object.assign(window.PT || {}, { SHIPPING, COUPONS, couponCode, mainNav, social, url, page, isCurrent, PAGES, store, signIn, signInError, sortOrders, getUser, getOrders, formatPrice, esc, guardOpening, dustLayer });
})();
