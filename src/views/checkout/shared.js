/* 結帳流程共用
   流程：購物車 → checkout.html（未登入先到 login.html）→ confirm.html → 付款彈窗 → complete.html
   localStorage：pt-user、pt-orders
   sessionStorage：pt-checkout-items 本分頁選品、pt-checkout-info 結帳草稿、pt-checkout-order 待付款訂單、pt-checkout-complete 剛完成的訂單編號 */
(() => {
  'use strict';

  const KEYS = {
    items: 'pt-checkout-items',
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

  /* ---------- storage（site.js 的 PT.store，第一個參數指定 localStorage／sessionStorage） ---------- */
  const readJSON = (storage, key, fallback) => PT.store.get(key, fallback, storage);
  const writeJSON = (storage, key, value) => PT.store.set(key, value, storage);
  const removeKey = (storage, key) => PT.store.remove(key, storage);
  const LS = window.localStorage;
  const SS = window.sessionStorage;

  // 價格以 cart-store.js 的商品目錄為準（需在本檔之前載入），storage 裡可能是調價前的舊值
  const catalogPrice = (id) => {
    const known = PT.cart && PT.cart.PRODUCTS[id];
    return known ? known.price : undefined;
  };
  const getCart = () => {
    const raw = readJSON(SS, KEYS.items, []);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item) => item && typeof item === 'object' && Number(item.qty) > 0
        && Number.isFinite(Number(catalogPrice(item.id) ?? item.price)))
      .map((item) => ({
        id: String(item.id || ''),
        name: String(item.name || '商品'),
        variant: item.variant ? String(item.variant) : '',
        price: Math.max(0, Math.round(Number(catalogPrice(item.id) ?? item.price))),
        qty: Math.max(1, Math.floor(Number(item.qty))),
        image: item.image ? String(item.image) : '',
      }));
  };
  const { getUser, getOrders } = PT;

  /* ---------- 格式化 ---------- */
  const { formatPrice, esc: escapeHtml } = PT;
  const pad = (n) => String(n).padStart(2, '0');
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const displayDate = (iso) => String(iso || '').replace(/-/g, '/');
  const normalizePhone = (v) => String(v || '').replace(/[\s-]/g, '');

  // 購物車頁勾選的「加購禮物包裝」（免費），存在 localStorage pt-gift-wrap
  const getGiftWrap = () => { try { return LS.getItem('pt-gift-wrap') === '1'; } catch (e) { return false; } };

  const calcTotals = (items, shippingKey, couponCode) => {
    const subtotal = items.reduce((sum, it) => sum + it.price * it.qty, 0);
    const shippingFee = (SHIPPING[shippingKey] || SHIPPING.store).fee;
    const coupon = couponCode && COUPONS[couponCode];
    const discount = coupon ? Math.min(coupon.amount, subtotal) : 0;
    return { subtotal, shippingFee, discount, giftWrap: getGiftWrap(), total: subtotal + shippingFee - discount };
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

  const showMissingSelection = () => {
    if (!PT.cart.readCart().length) { showEmpty(); return; }
    showEmpty({
      title: '請先選擇要結帳的商品',
      text: '請回到購物車勾選商品後再前往結帳。',
      actions: [{ label: '回到購物車', href: PT.page('cart'), primary: true }],
    });
  };

  if (page === 'checkout' || page === 'confirm') {
    const snapshot = JSON.stringify(getCart());
    window.addEventListener('pageshow', (event) => {
      if (event.persisted && JSON.stringify(getCart()) !== snapshot) window.location.reload();
    });
  }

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
    set('[data-gift]', totals.giftWrap ? '免費' : '未加購');
    set('[data-total]', formatPrice(totals.total));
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
    if (!v) return '請輸入電子郵件';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return '電子郵件格式不正確';
    return '';
  };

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
    getGiftWrap,
    calcTotals,
    showContent,
    showEmpty,
    showMissingSelection,
    renderItems,
    renderTotals,
    renderDetail,
    recipientText,
    destinationRow,
    setFieldError,
    validateEmail,
  };
})();
