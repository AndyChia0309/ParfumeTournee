/* 購物車資料：商品清單與 localStorage 讀寫（需在 site.js 之後載入）
   - pt-cart：[{ id, name, variant, price, qty, image }]
   - pt-cart-unselected：購物車頁未勾選的商品 id
   - pt-cart-later：舊版暫存的未勾選商品，回到購物頁時合併回 pt-cart
   - pt-gift-wrap："1" 表示勾選禮物包裝 */
(() => {
  'use strict';

  const CART_KEY = 'pt-cart';
  const UNSELECTED_KEY = 'pt-cart-unselected';
  const LATER_KEY = 'pt-cart-later';
  const THUMB = 'assets/images/shop/lazy-day-thumb.webp';

  const PRODUCTS = {
    __proto__: null, // 購物車資料的 id 來自 storage，不可對到 constructor 等內建屬性
    'lazy-day-50ml': {
      id: 'lazy-day-50ml',
      name: '白日慵懶',
      nameEn: 'Lazy in the day time',
      variant: '50 ml',
      price: 999,
      stock: 10,
      image: THUMB,
    },
    'lazy-day-100ml': {
      id: 'lazy-day-100ml',
      name: '白日慵懶',
      nameEn: 'Lazy in the day time',
      variant: '100 ml',
      price: 1599,
      stock: 10,
      image: THUMB,
    },
  };
  const DEFAULT_STOCK = 10;

  const { formatPrice } = PT;
  const stockOf = (id) => (PRODUCTS[id] ? PRODUCTS[id].stock : DEFAULT_STOCK);

  /* ---------- 儲存工具（site.js 的 PT.store） ---------- */
  const readJSON = (key, fallback) => PT.store.get(key, fallback);
  const writeJSON = (key, value) => PT.store.set(key, value);
  const removeKey = (key) => PT.store.remove(key);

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
        // 價格以目錄為準（storage 可能是調價前的舊值）；目錄沒有的商品沿用 storage 值，不擅自刪除使用者的購物車
        price: known ? known.price : Math.max(0, parseInt(raw.price, 10) || 0),
        qty,
        image: String(raw.image || (known && known.image) || THUMB),
      };
      if (map.has(item.id)) map.get(item.id).qty += qty;
      else map.set(item.id, item);
    });
    return [...map.values()];
  };

  const readCart = () => normalize(readJSON(CART_KEY, []));
  const writeCart = (items, { preserveCheckout = false } = {}) => {
    const cart = normalize(items);
    const ok = writeJSON(CART_KEY, cart);
    if (ok && !preserveCheckout) {
      // 僅本分頁主動變更商品時失效，其他分頁的 storage 事件不會清除選品。
      try { sessionStorage.removeItem('pt-checkout-items'); } catch (err) { /* 儲存已停用 */ } // eslint-disable-line no-restricted-properties -- 既有寫法，待改用 PT.store
    }
    // 存不進去時徽章維持原本的數量
    updateBadge(ok ? cart : readCart());
    return ok;
  };
  const readUnselected = () => {
    const list = readJSON(UNSELECTED_KEY, []);
    return new Set(
      Array.isArray(list) ? list.filter((id) => typeof id === 'string') : [],
    );
  };
  const writeUnselected = (set) => {
    if (set.size) writeJSON(UNSELECTED_KEY, [...set]);
    else removeKey(UNSELECTED_KEY);
  };

  /** 前往結帳時暫存的「未勾選商品」合併回購物車 */
  const restoreLater = () => {
    const later = normalize(readJSON(LATER_KEY, []));
    if (!later.length) {
      removeKey(LATER_KEY);
      return;
    }
    const cart = readCart();
    later.forEach((item) => {
      const found = cart.find((c) => c.id === item.id);
      if (found) found.qty += item.qty;
      else cart.push(item);
    });
    writeCart(cart, { preserveCheckout: true });
    removeKey(LATER_KEY);
  };

  /* ---------- 頁首購物車徽章 ---------- */
  function updateBadge(cart = readCart()) {
    // 徽章顯示「幾項商品」：同一容量不論幾瓶都算 1 項（50 ml × 2 → 1；再加 100 ml × 2 → 2）
    const count = cart.filter((item) => item.qty > 0).length;
    document.querySelectorAll('[data-cart-badge]').forEach((badge) => {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
    });
    document.querySelectorAll('[data-cart-link]').forEach((link) => {
      link.setAttribute(
        'aria-label',
        count ? `購物車（${count} 項商品）` : '購物車（目前沒有商品）',
      );
    });
  }

  const startCheckout = (items) => {
    try {
      if (!items.length || !PT.store.set('pt-checkout-items', items, sessionStorage)) return false;
      // 新選品不沿用上一筆待付款訂單的編號。
      sessionStorage.removeItem('pt-checkout-order'); // eslint-disable-line no-restricted-properties -- 清除失敗要中止結帳，PT.store.remove 不回報結果
      return true;
    } catch (err) { return false; }
  };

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
    startCheckout,
    updateBadge,
  };
})();
