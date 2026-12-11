/* =========================================================
   全站共用：網站路徑
   頁面之後會放在不同層的資料夾，
   JS 裡的連結與圖片一律從「網站根目錄」計算，不受目前頁面位置影響。
   必須比其他 js 先載入。
   ========================================================= */
(() => {
  // 本檔位於 js/core/，往上兩層就是網站根目錄（本機、GitHub Pages 子路徑都適用）
  const ROOT = new URL('../../', document.currentScript.src);

  const PAGES = {
    home: 'index.html',
    product: 'product-lazy-day.html',
    cart: 'cart.html',
    checkout: 'checkout.html',
    checkoutLogin: 'checkout-login.html',
    checkoutConfirm: 'checkout-confirm.html',
    checkoutPayment: 'checkout-payment.html',
    checkoutComplete: 'checkout-complete.html',
    login: 'login.html',
    register: 'register.html',
    resetPassword: 'reset-password.html',
    account: 'account.html',
  };

  /** 站內路徑（以網站根目錄為準，例如 'assets/images/x.webp'）→ 完整網址；外部網址原樣回傳 */
  const url = (path) => (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(path) ? path : new URL(path, ROOT).href);

  /** 頁面代號 → 完整網址，可附加 ?query 或 #hash */
  const page = (name, suffix = '') => url(PAGES[name]) + suffix;

  /** 目前頁面是否就是這個網址（忽略 ?query 與 #hash） */
  const isCurrent = (href) => new URL(href, location.href).pathname === location.pathname;

  window.PT = Object.assign(window.PT || {}, { url, page, isCurrent, PAGES });
})();
