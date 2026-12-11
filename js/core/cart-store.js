/* =========================================================
   香水夢遊 Parfum Tournée — 購物車資料（核心）
   商品頁、購物車頁、側邊購物車共用的商品資料與 localStorage 讀寫。
   必須在 js/core/site.js 之後、其他購物相關 js 之前載入。

   【商品資料】
   ┌──────────────────┬──────────┬─────────┬────────┬────────────────────────────────────────┐
   │ id               │ name     │ variant │ price  │ image（站內路徑，顯示時用 PT.url() 轉換） │
   ├──────────────────┼──────────┼─────────┼────────┼────────────────────────────────────────┤
   │ lazy-day-50ml    │ 白日慵懶 │ 50 ml   │ 999    │ assets/images/shop/lazy-day-thumb.webp │
   │ lazy-day-100ml   │ 白日慵懶 │ 100 ml  │ 1599   │ assets/images/shop/lazy-day-thumb.webp │
   └──────────────────┴──────────┴─────────┴────────┴────────────────────────────────────────┘
   價格為新台幣整數，取自 Figma「白日慵懶」商品頁（50 ml NT$ 999／100 ml NT$ 1,599）。

   【localStorage】（全部以 try/catch 包起來）
   - pt-cart              共用約定：[{ id, name, variant, price, qty, image }]
   - pt-cart-unselected   購物車頁「未勾選」的商品 id 陣列
   - pt-cart-later        前往結帳時，未勾選的商品暫存在這裡，
                          pt-cart 只留下勾選的商品；回到購物頁面時會合併回 pt-cart。
   - pt-gift-wrap         "1" 表示勾選「加購禮物包裝」（免費），結帳流程可選擇性讀取。
   ========================================================= */
(() => {
  'use strict';

  const CART_KEY = 'pt-cart';
  const UNSELECTED_KEY = 'pt-cart-unselected';
  const LATER_KEY = 'pt-cart-later';
  const THUMB = 'assets/images/shop/lazy-day-thumb.webp';

  const PRODUCTS = {
    'lazy-day-50ml': { id: 'lazy-day-50ml', name: '白日慵懶', nameEn: 'Lazy in the Day time', variant: '50 ml', price: 999, stock: 10, image: THUMB },
    'lazy-day-100ml': { id: 'lazy-day-100ml', name: '白日慵懶', nameEn: 'Lazy in the Day time', variant: '100 ml', price: 1599, stock: 10, image: THUMB },
  };
  const DEFAULT_STOCK = 10;

  const formatPrice = (n) => `NT$ ${Number(n || 0).toLocaleString('en-US')}`;
  const stockOf = (id) => (PRODUCTS[id] ? PRODUCTS[id].stock : DEFAULT_STOCK);

  /* ---------- 儲存工具 ---------- */
  const readJSON = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const value = JSON.parse(raw);
      return value ?? fallback;
    } catch (err) {
      return fallback;
    }
  };
  const writeJSON = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  };
  const removeKey = (key) => {
    try { localStorage.removeItem(key); } catch (err) { /* 無法存取時略過 */ }
  };

  /** 整理購物車資料：過濾格式錯誤的項目、合併重複 id、數量至少 1 */
  const normalize = (list) => {
    if (!Array.isArray(list)) return [];
    const map = new Map();
    list.forEach((raw) => {
      if (!raw || typeof raw.id !== 'string') return;
      const known = PRODUCTS[raw.id];
      const qty = Math.max(1, parseInt(raw.qty, 10) || 1);
      const item = {
        id: raw.id,
        name: String(raw.name || (known && known.name) || '商品'),
        variant: String(raw.variant || (known && known.variant) || ''),
        price: Math.max(0, parseInt(raw.price, 10) || (known && known.price) || 0),
        qty,
        image: String(raw.image || (known && known.image) || THUMB),
      };
      if (map.has(item.id)) map.get(item.id).qty += qty;
      else map.set(item.id, item);
    });
    return [...map.values()];
  };

  const readCart = () => normalize(readJSON(CART_KEY, []));
  const writeCart = (items) => {
    const ok = writeJSON(CART_KEY, normalize(items));
    updateBadge();
    return ok;
  };
  const readUnselected = () => {
    const list = readJSON(UNSELECTED_KEY, []);
    return new Set(Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []);
  };
  const writeUnselected = (set) => {
    if (set.size) writeJSON(UNSELECTED_KEY, [...set]);
    else removeKey(UNSELECTED_KEY);
  };

  /** 前往結帳時暫存的「未勾選商品」合併回購物車 */
  const restoreLater = () => {
    const later = normalize(readJSON(LATER_KEY, []));
    if (!later.length) { removeKey(LATER_KEY); return; }
    const cart = readCart();
    later.forEach((item) => {
      const found = cart.find((c) => c.id === item.id);
      if (found) found.qty += item.qty;
      else cart.push(item);
    });
    writeCart(cart);
    removeKey(LATER_KEY);
  };

  /* ---------- 頁首購物車徽章 ---------- */
  function updateBadge() {
    // 徽章顯示「幾項商品」：同一容量不論幾瓶都算 1 項（50 ml × 2 → 1；再加 100 ml × 2 → 2）
    const count = readCart().filter((item) => item.qty > 0).length;
    document.querySelectorAll('[data-cart-badge]').forEach((badge) => {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
    });
    document.querySelectorAll('[data-cart-link]').forEach((link) => {
      link.setAttribute('aria-label', count ? `購物車（${count} 項商品）` : '購物車（目前沒有商品）');
    });
  }

  window.PT = window.PT || {};
  window.PT.cart = {
    CART_KEY,
    UNSELECTED_KEY,
    LATER_KEY,
    THUMB,
    PRODUCTS,
    DEFAULT_STOCK,
    formatPrice,
    stockOf,
    readJSON,
    writeJSON,
    removeKey,
    normalize,
    readCart,
    writeCart,
    readUnselected,
    writeUnselected,
    restoreLater,
    updateBadge,
  };
})();
