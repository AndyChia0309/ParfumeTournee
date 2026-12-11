/* =========================================================
   香水夢遊 Parfum Tournée — 結帳共用｜結帳流程互動（checkout 組）
   ---------------------------------------------------------
   流程（依 Figma 04｜使用者流程 Flow 03／06）：
   shop/cart.html → checkout/checkout.html（未登入 → checkout/login.html → 回 checkout.html）
   → confirm.html →「送出訂單」→ payment.html（示意金流）
   → 付款成功 → complete.html；付款失敗 → 停在付款頁（付款未完成，可重新付款）

   資料約定：
   - localStorage  pt-cart    ：購物車（shop 組寫入），本檔只讀取；訂單成立後清空為 []
   - localStorage  pt-user    ：登入狀態 { name, email }（member 組寫入；checkout/login.html 也會寫入，不存密碼）
   - localStorage  pt-orders  ：訂單陣列；付款成功寫入 status「處理中」，付款失敗寫入 status「待付款」
   - sessionStorage pt-checkout-info     ：結帳資料草稿（聯絡、配送、收件人、門市、付款方式、優惠碼）
   - sessionStorage pt-checkout-order    ：已送出、待付款的訂單
   - sessionStorage pt-checkout-complete ：剛完成的訂單編號（完成頁顯示用）
   - 信用卡卡號／有效期限／安全碼只存在於欄位與記憶體，絕不寫入任何 storage
   ========================================================= */
(() => {
  'use strict';

  const KEYS = {
    cart: 'pt-cart',
    user: 'pt-user',
    orders: 'pt-orders',
    info: 'pt-checkout-info',
    order: 'pt-checkout-order',
    complete: 'pt-checkout-complete',
  };

  const SHIPPING = {
    store: { label: '超商取貨', fee: 60 },
    home: { label: '宅配到府', fee: 100 },
  };

  // 示意優惠代碼（前端假資料，正式環境應由後端驗證）
  const COUPONS = {
    DREAM100: { amount: 100, text: '折抵 NT$ 100' },
  };

  const CITIES = ['臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣',
    '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣'];

  const FALLBACK_IMAGE = 'assets/images/checkout/summary-product.webp';
  const page = document.body.dataset.checkoutPage;

  /* ---------- storage（全部 try/catch） ---------- */
  const readJSON = (storage, key, fallback) => {
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  };
  const writeJSON = (storage, key, value) => {
    try { storage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  };
  const removeKey = (storage, key) => { try { storage.removeItem(key); } catch (e) { /* 略過 */ } };
  const LS = window.localStorage;
  const SS = window.sessionStorage;

  const getCart = () => {
    const raw = readJSON(LS, KEYS.cart, []);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item) => item && typeof item === 'object' && Number(item.qty) > 0 && Number.isFinite(Number(item.price)))
      .map((item) => ({
        id: String(item.id || ''),
        name: String(item.name || '商品'),
        variant: item.variant ? String(item.variant) : '',
        price: Math.max(0, Math.round(Number(item.price))),
        qty: Math.max(1, Math.floor(Number(item.qty))),
        image: item.image ? String(item.image) : '',
      }));
  };
  const getUser = () => {
    const user = readJSON(LS, KEYS.user, null);
    return user && typeof user === 'object' && user.email ? user : null;
  };
  const getOrders = () => {
    const orders = readJSON(LS, KEYS.orders, []);
    return Array.isArray(orders) ? orders : [];
  };

  /* ---------- 格式化 ---------- */
  const formatPrice = (n) => `NT$ ${Number(n || 0).toLocaleString('en-US')}`;
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const displayDate = (iso) => String(iso || '').replace(/-/g, '/');
  const normalizePhone = (v) => String(v || '').replace(/[\s-]/g, '');

  const calcTotals = (items, shippingKey, couponCode) => {
    const subtotal = items.reduce((sum, it) => sum + it.price * it.qty, 0);
    const shippingFee = (SHIPPING[shippingKey] || SHIPPING.store).fee;
    const coupon = couponCode && COUPONS[couponCode];
    const discount = coupon ? Math.min(coupon.amount, subtotal) : 0;
    return { subtotal, shippingFee, discount, total: subtotal + shippingFee - discount };
  };

  /* ---------- 頁首：會員連結 ---------- */
  const initHeader = () => {
    // 手機選單統一由 js/components/site-header.js 處理
    // 已登入時，會員入口改連到會員中心
    if (getUser()) {
      document.querySelectorAll('[data-account-link]').forEach((a) => { a.href = PT.page('account'); });
    }
  };

  /* ---------- 共用渲染 ---------- */
  const showContent = () => {
    document.querySelectorAll('[data-checkout-content]').forEach((el) => { el.hidden = false; });
  };

  const showEmpty = (opts = {}) => {
    const box = document.querySelector('[data-empty-state]');
    if (!box) return;
    if (opts.title) box.querySelector('[data-empty-title]').textContent = opts.title;
    if (opts.text) box.querySelector('[data-empty-text]').textContent = opts.text;
    if (opts.actions) {
      box.querySelector('.checkout-actions').innerHTML = opts.actions
        .map((a) => `<a class="checkout-button checkout-button--${a.primary ? 'primary' : 'secondary'}" href="${a.href}">${escapeHtml(a.label)}</a>`)
        .join('');
    }
    box.hidden = false;
  };

  const renderItems = (items) => {
    const html = items.map((it) => {
      const meta = [it.variant, `數量 ${it.qty}`].filter(Boolean).join(' · ');
      const src = PT.url(it.image || FALLBACK_IMAGE);
      return `<li class="summary-item">
          <img class="summary-item__image" src="${escapeHtml(src)}" alt="" width="120" height="120" loading="lazy" decoding="async">
          <p class="summary-item__name">${escapeHtml(it.name)}</p>
          <p class="summary-item__meta">${escapeHtml(meta)}</p>
          <p class="summary-item__price"><span class="visually-hidden">小計 </span>${formatPrice(it.price * it.qty)}</p>
        </li>`;
    }).join('');
    document.querySelectorAll('[data-summary-items]').forEach((ul) => {
      ul.innerHTML = html;
      // 商品圖讀不到（例如 shop 組尚未放圖）時改用本組的備用圖
      ul.querySelectorAll('img').forEach((img) => {
        img.addEventListener('error', () => { if (!img.src.endsWith(FALLBACK_IMAGE)) img.src = FALLBACK_IMAGE; }, { once: true });
      });
    });
    const count = items.reduce((n, it) => n + it.qty, 0);
    document.querySelectorAll('[data-item-count]').forEach((el) => { el.textContent = count; });
  };

  const renderTotals = (totals, shippingKey) => {
    const set = (sel, text) => document.querySelectorAll(sel).forEach((el) => { el.textContent = text; });
    set('[data-subtotal]', formatPrice(totals.subtotal));
    set('[data-shipping-fee]', formatPrice(totals.shippingFee));
    set('[data-shipping-label]', (SHIPPING[shippingKey] || SHIPPING.store).label);
    set('[data-discount]', totals.discount ? `- ${formatPrice(totals.discount)}` : formatPrice(0));
    set('[data-total]', formatPrice(totals.total));
    document.querySelectorAll('[data-discount-row]').forEach((row) => { row.hidden = !totals.discount; });
  };

  const renderDetail = (rows, note) => {
    const dl = document.querySelector('[data-order-detail]');
    if (dl) {
      dl.innerHTML = rows.map((r) => `<div class="order-detail__row${r.cls ? ` ${r.cls}` : ''}"><dt>${escapeHtml(r.label)}</dt><dd>${escapeHtml(r.value)}</dd></div>`).join('');
    }
    const noteEl = document.querySelector('[data-detail-note]');
    if (noteEl) noteEl.textContent = note;
  };

  const recipientText = (info) => `${info.lastName || ''}${info.firstName || ''}・${normalizePhone(info.phone)}`;
  const destinationRow = (info) => (info.shipping === 'home'
    ? { label: '收件地址', value: `${info.city || ''}${info.address || ''}`, cls: 'order-detail__row--stack' }
    : { label: '取貨門市', value: info.store ? `${info.store.chain} ${info.store.name}（${info.store.address}）` : '尚未選擇', cls: 'order-detail__row--stack' });

  /* ---------- 欄位錯誤顯示 ---------- */
  const setFieldError = (control, message) => {
    const errorId = (control.getAttribute('aria-describedby') || '').split(' ').find((id) => id.endsWith('-error'));
    const errorEl = errorId && document.getElementById(errorId);
    if (message) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
    if (errorEl) errorEl.textContent = message || '';
  };

  const validateEmail = (value) => {
    const v = value.trim();
    if (!v) return '請輸入電子郵件，訂單確認信會寄到這個信箱。';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return '電子郵件格式不正確，請確認包含「@」與網域，例如 name@example.com。';
    return '';
  };

  initHeader();

  window.PT.checkout = {
    KEYS,
    SHIPPING,
    COUPONS,
    CITIES,
    FALLBACK_IMAGE,
    page,
    readJSON,
    writeJSON,
    removeKey,
    LS,
    SS,
    getCart,
    getUser,
    getOrders,
    formatPrice,
    escapeHtml,
    pad,
    todayISO,
    displayDate,
    normalizePhone,
    calcTotals,
    showContent,
    showEmpty,
    renderItems,
    renderTotals,
    renderDetail,
    recipientText,
    destinationRow,
    setFieldError,
    validateEmail,
  };
})();
