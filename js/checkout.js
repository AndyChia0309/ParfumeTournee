/* =========================================================
   香水夢遊 Parfum Tournée — 結帳流程互動（checkout 組）
   ---------------------------------------------------------
   流程（依 Figma 04｜使用者流程 Flow 03／06）：
   cart.html → checkout.html（未登入 → checkout-login.html → 回 checkout.html）
   → checkout-confirm.html →「送出訂單」→ checkout-payment.html（示意金流）
   → 付款成功 → checkout-complete.html；付款失敗 → 停在付款頁（付款未完成，可重新付款）

   資料約定：
   - localStorage  pt-cart    ：購物車（shop 組寫入），本檔只讀取；訂單成立後清空為 []
   - localStorage  pt-user    ：登入狀態 { name, email }（member 組寫入；checkout-login.html 也會寫入，不存密碼）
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
    // 手機選單統一由 js/site-header.js 處理
    // 已登入時，會員入口改連到會員中心
    if (getUser()) {
      document.querySelectorAll('[data-account-link]').forEach((a) => { a.href = 'account.html'; });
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
      const src = it.image || FALLBACK_IMAGE;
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

  /* =========================================================
     checkout.html：結帳資料
     ========================================================= */
  const initCheckout = () => {
    const cart = getCart();
    if (!cart.length) { showEmpty(); return; }
    const user = getUser();
    if (!user) { window.location.replace('checkout-login.html'); return; }

    const form = document.getElementById('checkout-form');
    const alertBox = form.querySelector('[data-form-alert]');
    const info = Object.assign({ shipping: 'store', payment: '', coupon: '' }, readJSON(SS, KEYS.info, {}));
    if (!info.email) info.email = user.email;
    const save = () => { info.valid = false; writeJSON(SS, KEYS.info, info); };

    // 縣市選單
    const cityOptions = CITIES.map((c) => `<option>${c}</option>`).join('');
    document.getElementById('co-city').insertAdjacentHTML('beforeend', cityOptions);
    document.getElementById('sp-city').insertAdjacentHTML('beforeend', cityOptions);

    // 帶入暫存資料
    ['email', 'lastName', 'firstName', 'phone', 'city', 'address'].forEach((name) => {
      if (info[name]) form.elements[name].value = info[name];
    });
    const shippingRadio = form.querySelector(`input[name="shipping"][value="${info.shipping}"]`);
    if (shippingRadio) shippingRadio.checked = true;
    if (info.payment === 'online') form.querySelector('input[name="payment"][value="online"]').checked = true;

    renderItems(cart);
    showContent();

    const recalc = () => renderTotals(calcTotals(cart, info.shipping, info.coupon), info.shipping);

    /* 配送方式切換：超商取貨 ↔ 宅配到府 */
    const phoneField = form.querySelector('[data-phone-field]');
    const applyShipping = () => {
      const isHome = info.shipping === 'home';
      form.querySelector('[data-recipient-title]').textContent = isHome ? '宅配收件人資料' : '超商取貨人資料';
      form.querySelectorAll('[data-home-only]').forEach((el) => { el.hidden = !isHome; });
      form.querySelectorAll('[data-store-only]').forEach((el) => { el.hidden = isHome; });
      phoneField.classList.toggle('form-field--full', !isHome);
      const phone = form.elements.phone;
      phone.placeholder = isHome ? '請輸入手機號碼' : '請輸入取貨聯絡手機';
      form.elements.city.required = isHome;
      form.elements.address.required = isHome;
      recalc();
    };

    /* 門市顯示 */
    const storeBox = form.querySelector('[data-store-box]');
    const storeButton = document.getElementById('open-store-picker');
    const renderStore = () => {
      storeBox.querySelector('[data-store-name]').textContent = info.store ? `${info.store.chain} ${info.store.name}` : '尚未選擇取貨門市';
      storeBox.querySelector('[data-store-desc]').textContent = info.store ? info.store.address : '選擇方便領取商品的取貨門市';
      storeButton.textContent = info.store ? '更換門市' : '選擇門市';
    };

    /* 驗證規則 */
    const nameRule = (label) => (v) => {
      const s = v.trim();
      if (!s) return `請輸入${label}。`;
      if (!/^[\p{L}\s·.'-]+$/u.test(s)) return `${label}只能包含文字，請移除數字或特殊符號。`;
      return '';
    };
    const rules = {
      email: validateEmail,
      lastName: nameRule('姓氏'),
      firstName: nameRule('名字'),
      phone: (v) => {
        const s = normalizePhone(v);
        if (!s) return '請輸入手機號碼，方便物流通知取貨或配送。';
        if (!/^09\d{8}$/.test(s)) return '手機號碼需為 09 開頭的 10 位數字，例如 0912345678。';
        return '';
      },
      city: (v) => (info.shipping === 'home' && !v ? '請選擇收件縣市。' : ''),
      address: (v) => {
        if (info.shipping !== 'home') return '';
        const s = v.trim();
        if (!s) return '請輸入詳細地址（街道、門牌號碼與樓層）。';
        if (s.length < 6 || !/\d/.test(s)) return '地址似乎不完整，請包含街道與門牌號碼，例如：中山路 100 號 3 樓。';
        return '';
      },
    };

    const validateField = (name) => {
      const control = form.elements[name];
      const msg = rules[name](control.value);
      setFieldError(control, msg);
      return !msg;
    };
    // 錯誤摘要：全部修正後自動清除
    const refreshAlert = () => {
      if (alertBox.textContent && !form.querySelector('[aria-invalid="true"]') && !storeBox.classList.contains('is-invalid')) alertBox.textContent = '';
    };
    const validateStore = () => {
      const msg = info.shipping === 'store' && !info.store ? '請選擇取貨門市：按「選擇門市」挑選方便取貨的門市。' : '';
      document.getElementById('store-error').textContent = msg;
      storeBox.classList.toggle('is-invalid', !!msg);
      refreshAlert();
      return !msg;
    };
    const validatePayment = () => {
      const msg = info.payment ? '' : '請選擇付款方式。';
      document.getElementById('payment-error').textContent = msg;
      form.querySelector('input[name="payment"][value="online"]').toggleAttribute('aria-invalid', !!msg);
      refreshAlert();
      return !msg;
    };

    // 即時驗證：離開欄位時檢查；已顯示錯誤的欄位在輸入時即時更新（修正後立即移除錯誤）
    Object.keys(rules).forEach((name) => {
      const control = form.elements[name];
      const touch = () => { control.dataset.touched = 'true'; };
      control.addEventListener('blur', () => {
        if (control.value.trim() || control.dataset.touched) validateField(name);
        touch();
      });
      control.addEventListener(control.tagName === 'SELECT' ? 'change' : 'input', () => {
        info[name] = control.value;
        save();
        if (control.getAttribute('aria-invalid') === 'true' || control.tagName === 'SELECT') validateField(name);
        refreshAlert();
      });
    });

    form.querySelectorAll('input[name="shipping"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        info.shipping = radio.value;
        save();
        applyShipping();
        // 切換後清掉不相關欄位的錯誤
        ['city', 'address'].forEach((n) => { if (info.shipping !== 'home') setFieldError(form.elements[n], ''); });
        if (info.shipping === 'home') { document.getElementById('store-error').textContent = ''; storeBox.classList.remove('is-invalid'); }
      });
    });
    form.querySelectorAll('input[name="payment"]').forEach((radio) => {
      radio.addEventListener('change', () => { info.payment = radio.value; save(); validatePayment(); });
    });

    /* 送出：檢查並確認訂單 */
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const results = ['email', 'lastName', 'firstName', 'phone'].concat(info.shipping === 'home' ? ['city', 'address'] : [])
        .map((name) => ({ name, ok: validateField(name) }));
      const storeOk = validateStore();
      const payOk = validatePayment();
      const invalid = results.filter((r) => !r.ok).map((r) => form.elements[r.name]);
      if (!storeOk) invalid.push(storeButton);
      if (!payOk) invalid.push(form.querySelector('input[name="payment"][value="online"]'));
      if (invalid.length) {
        alertBox.textContent = `還有 ${invalid.length} 個項目需要修正，請依各欄位下方的提示修改後再送出。`;
        invalid[0].focus();
        return;
      }
      alertBox.textContent = '';
      ['email', 'lastName', 'firstName', 'phone', 'city', 'address'].forEach((n) => { info[n] = form.elements[n].value.trim(); });
      info.phone = normalizePhone(info.phone);
      info.valid = true;
      writeJSON(SS, KEYS.info, info);
      window.location.href = 'checkout-confirm.html';
    });

    /* 優惠代碼 */
    const couponInput = document.getElementById('co-coupon');
    const couponBtn = document.getElementById('apply-coupon');
    const couponMsg = document.getElementById('coupon-msg');
    const setCouponMsg = (text, type) => {
      couponMsg.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
      couponMsg.className = `discount-code__msg${type ? ` discount-code__msg--${type}` : ''}`;
      couponMsg.textContent = text;
      if (type === 'error') couponInput.setAttribute('aria-invalid', 'true');
      else couponInput.removeAttribute('aria-invalid');
    };
    const renderCoupon = () => {
      if (info.coupon && COUPONS[info.coupon]) {
        couponInput.value = info.coupon;
        couponInput.readOnly = true;
        couponBtn.textContent = '移除';
        setCouponMsg(`已套用「${info.coupon}」：${COUPONS[info.coupon].text}。`, 'ok');
      } else {
        couponInput.readOnly = false;
        couponBtn.textContent = '套用';
      }
    };
    couponBtn.addEventListener('click', () => {
      if (info.coupon) {
        info.coupon = '';
        couponInput.value = '';
        save();
        renderCoupon();
        setCouponMsg('已移除優惠代碼。', 'ok');
        recalc();
        couponInput.focus();
        return;
      }
      const code = couponInput.value.trim().toUpperCase();
      if (!code) { setCouponMsg('請先輸入優惠代碼。', 'error'); couponInput.focus(); return; }
      if (!COUPONS[code]) { setCouponMsg('此優惠代碼無效或已過期，請確認拼字後再試一次。', 'error'); couponInput.focus(); return; }
      info.coupon = code;
      save();
      renderCoupon();
      recalc();
    });
    couponInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); couponBtn.click(); }
    });
    couponInput.addEventListener('input', () => { if (couponInput.getAttribute('aria-invalid')) setCouponMsg('', ''); });

    /* 選擇取貨門市彈窗（門市資料為示意假資料） */
    const dialog = document.getElementById('store-picker');
    const chainSel = document.getElementById('sp-chain');
    const citySel = document.getElementById('sp-city');
    const keywordInput = document.getElementById('sp-keyword');
    const resultsBox = dialog.querySelector('[data-store-results]');
    const confirmBtn = document.getElementById('confirm-store');
    let results = [];

    const STORE_NAMES = ['光華', '中山', '民生', '復興', '和平', '仁愛'];
    const STREETS = ['中山路', '民生路', '復興路', '和平東路', '仁愛路', '光復路'];
    const mockStores = (chain, city, keyword) => {
      const list = STORE_NAMES.map((n, i) => ({
        chain,
        name: `${n}門市`,
        address: `${city}${STREETS[i]}${(i + 1) * 23}號`,
        city,
      }));
      if (!keyword) return list.slice(0, 3);
      return list.filter((s) => s.name.includes(keyword) || s.address.includes(keyword));
    };

    const setConfirm = (enabled) => {
      confirmBtn.disabled = !enabled;
      confirmBtn.textContent = enabled ? '確認取貨門市' : '先選擇門市';
    };

    const renderResults = () => {
      if (!results.length) {
        resultsBox.innerHTML = `<p class="store-results__empty">找不到符合「${escapeHtml(keywordInput.value.trim())}」的門市，<br>請換個關鍵字，或清除關鍵字後再搜尋。</p>`;
        setConfirm(false);
        return;
      }
      resultsBox.innerHTML = `<div class="store-results__list" role="radiogroup" aria-label="搜尋結果">${results.map((s, i) => `
          <label class="store-result">
            <input class="choice-radio" type="radio" name="store-result" value="${i}">
            <span><span class="store-result__name">${escapeHtml(s.chain)} ${escapeHtml(s.name)}</span><span class="store-result__addr">${escapeHtml(s.address)}</span></span>
          </label>`).join('')}</div>
        <p class="store-results__foot">共 ${results.length} 間門市。取貨門市資訊將由物流選店服務帶入。</p>`;
      resultsBox.querySelectorAll('input').forEach((r) => r.addEventListener('change', () => setConfirm(true)));
      setConfirm(false);
    };

    const openPicker = () => {
      if (info.store) {
        chainSel.value = info.store.chain;
        citySel.value = info.store.city || '';
      }
      [chainSel, citySel].forEach((c) => setFieldError(c, ''));
      dialog.showModal();
      chainSel.focus();
    };
    const closePicker = () => { dialog.close(); storeButton.focus(); };

    storeButton.addEventListener('click', openPicker);
    dialog.querySelectorAll('[data-close-dialog]').forEach((b) => b.addEventListener('click', closePicker));
    dialog.addEventListener('click', (e) => { if (e.target === dialog) closePicker(); });
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); closePicker(); });
    [chainSel, citySel].forEach((sel) => sel.addEventListener('change', () => {
      if (sel.value) setFieldError(sel, '');
    }));

    document.getElementById('search-stores').addEventListener('click', () => {
      const chainMsg = chainSel.value ? '' : '請選擇取貨通路。';
      const cityMsg = citySel.value ? '' : '請選擇縣市，才能查詢附近門市。';
      setFieldError(chainSel, chainMsg);
      setFieldError(citySel, cityMsg);
      if (chainMsg || cityMsg) { (chainMsg ? chainSel : citySel).focus(); return; }
      results = mockStores(chainSel.value, citySel.value, keywordInput.value.trim());
      renderResults();
      const first = resultsBox.querySelector('input');
      if (first) first.focus();
    });
    keywordInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); document.getElementById('search-stores').click(); }
    });
    confirmBtn.addEventListener('click', () => {
      const picked = resultsBox.querySelector('input:checked');
      if (!picked) return;
      info.store = results[Number(picked.value)];
      save();
      renderStore();
      validateStore();
      closePicker();
    });

    applyShipping();
    renderStore();
    renderCoupon();
  };

  /* =========================================================
     checkout-login.html：結帳・登入會員
     ========================================================= */
  const initLogin = () => {
    const status = document.querySelector('[data-login-status]');
    if (getUser()) {
      status.textContent = '你已登入，正在前往結帳頁…';
      window.location.replace('checkout.html');
      return;
    }
    const form = document.getElementById('checkout-login-form');
    const alertBox = form.querySelector('[data-form-alert]');
    const email = form.elements.email;
    const password = form.elements.password;
    const rules = {
      email: () => validateEmail(email.value),
      password: () => {
        if (!password.value) return '請輸入密碼。';
        if (password.value.length < 8) return '密碼至少需 8 個字元，請再確認一次。';
        return '';
      },
    };
    const check = (name) => {
      const msg = rules[name]();
      setFieldError(form.elements[name], msg);
      return !msg;
    };
    ['email', 'password'].forEach((name) => {
      const c = form.elements[name];
      c.addEventListener('blur', () => { if (c.value) check(name); });
      c.addEventListener('input', () => {
        if (c.getAttribute('aria-invalid') === 'true') check(name);
        if (!form.querySelector('[aria-invalid="true"]')) alertBox.textContent = '';
      });
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const okEmail = check('email');
      const okPass = check('password');
      if (!okEmail || !okPass) {
        alertBox.textContent = '登入資料有誤，請依欄位下方的提示修正。';
        (okEmail ? password : email).focus();
        return;
      }
      // 純前端示意：只記錄名稱與信箱，不儲存密碼
      const mail = email.value.trim();
      writeJSON(LS, KEYS.user, { name: mail.split('@')[0], email: mail });
      password.value = '';
      status.textContent = '登入成功，正在前往結帳頁…';
      window.location.href = 'checkout.html';
    });
  };

  /* =========================================================
     checkout-confirm.html：確認訂單
     ========================================================= */
  const makeOrderId = (date) => {
    const prefix = `PT${date.replace(/-/g, '')}-`;
    const used = new Set(getOrders().map((o) => o && o.id));
    let seq = getOrders().filter((o) => o && String(o.id || '').startsWith(prefix)).length + 1;
    while (used.has(`${prefix}${String(seq).padStart(3, '0')}`)) seq += 1;
    return `${prefix}${String(seq).padStart(3, '0')}`;
  };

  const initConfirm = () => {
    const cart = getCart();
    if (!cart.length) { showEmpty(); return; }
    if (!getUser()) { window.location.replace('checkout-login.html'); return; }
    const info = readJSON(SS, KEYS.info, null);
    if (!info || !info.valid) { window.location.replace('checkout.html'); return; }

    renderItems(cart);
    const totals = calcTotals(cart, info.shipping, info.coupon);
    renderTotals(totals, info.shipping);
    renderDetail([
      { label: '訂單編號', value: '提交訂單後產生', cls: 'order-detail__row--id' },
      { label: '聯絡信箱', value: info.email },
      { label: '收件人', value: recipientText(info) },
      { label: '配送方式', value: SHIPPING[info.shipping].label },
      { label: '付款方式', value: '線上付款', cls: 'order-detail__row--strong' },
      destinationRow(info),
    ], info.shipping === 'home'
      ? '收件地址依上一頁填寫資訊帶入；如有誤請返回修改。'
      : '取貨門市依上一頁選擇資訊帶入；如有誤請返回修改。');
    showContent();

    document.getElementById('submit-order').addEventListener('click', (e) => {
      e.currentTarget.disabled = true;
      const existing = readJSON(SS, KEYS.order, null);
      const date = todayISO();
      const order = {
        id: existing && existing.id ? existing.id : makeOrderId(date),
        date,
        items: cart,
        subtotal: totals.subtotal,
        shippingFee: totals.shippingFee,
        discount: totals.discount,
        coupon: info.coupon || '',
        total: totals.total,
        status: '待付款',
        paymentStatus: '待付款',
        shipping: {
          method: SHIPPING[info.shipping].label,
          fee: totals.shippingFee,
          name: `${info.lastName}${info.firstName}`,
          phone: info.phone,
          email: info.email,
          ...(info.shipping === 'home'
            ? { city: info.city, address: info.address }
            : { store: info.store }),
        },
        payment: '信用卡',
      };
      writeJSON(SS, KEYS.order, order);
      window.location.href = 'checkout-payment.html';
    });
  };

  /* =========================================================
     checkout-payment.html：付款（示意金流）
     ========================================================= */
  const upsertOrder = (order) => {
    const orders = getOrders().filter((o) => o && o.id !== order.id);
    orders.unshift(order);
    return writeJSON(LS, KEYS.orders, orders);
  };

  const luhn = (digits) => {
    let sum = 0;
    for (let i = 0; i < digits.length; i += 1) {
      let d = Number(digits[digits.length - 1 - i]);
      if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
      sum += d;
    }
    return sum % 10 === 0;
  };

  const initPayment = () => {
    const order = readJSON(SS, KEYS.order, null);
    if (!order || !order.id) {
      showEmpty({
        title: '找不到待付款的訂單',
        text: '付款資料已過期或尚未送出訂單，請回到結帳頁重新確認；已送出的訂單可到會員中心查看。',
        actions: [{ href: 'checkout.html', label: '回到結帳資料', primary: true }, { href: 'account.html', label: '查看我的訂單' }],
      });
      return;
    }

    renderItems(order.items || []);
    renderTotals({ subtotal: order.subtotal, shippingFee: order.shippingFee, discount: order.discount, total: order.total },
      order.shipping && order.shipping.method === SHIPPING.home.label ? 'home' : 'store');

    const payBtn = document.getElementById('open-payment');
    const renderState = () => {
      const failed = order.paymentStatus === '付款未完成';
      document.querySelector('[data-heading-en]').textContent = failed ? 'Payment incomplete' : 'Payment pending';
      document.getElementById('payment-title').textContent = failed ? '付款未完成' : '請前往付款';
      document.querySelector('[data-payment-intro]').textContent = failed
        ? '付款未完成，訂單已保留為待付款。你可以重新付款，或稍後到「會員中心 → 訂單紀錄」再完成付款。'
        : '訂單已建立，請前往付款頁面完成付款。付款完成後，會自動回到本站並顯示訂單成立。';
      payBtn.textContent = failed ? '重新付款' : '前往付款';
      document.querySelectorAll('[data-pending-only]').forEach((el) => { el.hidden = !failed; });
      renderDetail([
        { label: '訂單編號', value: order.id, cls: 'order-detail__row--id' },
        { label: '訂單日期', value: displayDate(order.date) },
        { label: '配送方式', value: order.shipping ? order.shipping.method : '' },
        { label: '付款狀態', value: failed ? '付款未完成（待付款）' : '待付款', cls: 'order-detail__row--strong' },
      ], '可至「會員中心 → 訂單紀錄」查看最新付款狀態；請勿重複提交付款。');
      if (failed) document.querySelector('.order-detail__row--strong dd').classList.add('payment-status-error');
    };
    renderState();
    showContent();

    /* 付款視窗 */
    const dialog = document.getElementById('payment-dialog');
    const form = document.getElementById('payment-form');
    const alertBox = form.querySelector('[data-form-alert]');
    const cardInput = document.getElementById('pay-card');
    const expInput = document.getElementById('pay-exp');
    const cvcInput = document.getElementById('pay-cvc');
    let cardDigits = ''; // 只存在記憶體，不寫入任何 storage
    dialog.querySelector('[data-pay-amount]').textContent = formatPrice(order.total);

    const groupCard = (d) => d.replace(/(\d{4})(?=\d)/g, '$1 ');
    const maskCard = (d) => `•••• •••• •••• ${d.slice(-4)}`;
    const resetCardForm = () => {
      cardDigits = '';
      form.reset();
      [cardInput, expInput, cvcInput].forEach((c) => setFieldError(c, ''));
      alertBox.textContent = '';
    };

    const cardRule = () => {
      if (!cardDigits) return '請輸入信用卡卡號。';
      if (cardDigits.length !== 16) return `卡號需為 16 位數字，目前輸入 ${cardDigits.length} 位。`;
      if (!luhn(cardDigits)) return '卡號檢查碼不正確，請再確認一次（測試可用 4242 4242 4242 4242）。';
      return '';
    };
    const expRule = () => {
      const v = expInput.value.trim();
      if (!v) return '請輸入有效期限，格式為 MM/YY。';
      const m = v.match(/^(\d{2})\/(\d{2})$/);
      if (!m) return '有效期限格式為 MM/YY，例如 08/28。';
      const month = Number(m[1]);
      const year = 2000 + Number(m[2]);
      if (month < 1 || month > 12) return '月份需介於 01 到 12 之間。';
      const now = new Date();
      if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) return '這張卡已過期，請確認有效期限或改用其他卡片。';
      return '';
    };
    const cvcRule = () => {
      if (!cvcInput.value) return '請輸入安全碼。';
      if (!/^\d{3}$/.test(cvcInput.value)) return '安全碼需為 3 位數字。';
      return '';
    };
    const fields = [[cardInput, cardRule], [expInput, expRule], [cvcInput, cvcRule]];
    const check = (input, rule) => { const msg = rule(); setFieldError(input, msg); return !msg; };

    // 卡號：只接受數字、每 4 碼自動分隔；離開欄位後遮罩，只顯示末 4 碼
    cardInput.addEventListener('focus', () => {
      if (cardInput.dataset.masked) { cardInput.value = groupCard(cardDigits); delete cardInput.dataset.masked; }
    });
    cardInput.addEventListener('input', () => {
      cardDigits = cardInput.value.replace(/\D/g, '').slice(0, 16);
      cardInput.value = groupCard(cardDigits);
      if (cardInput.getAttribute('aria-invalid') === 'true') check(cardInput, cardRule);
    });
    cardInput.addEventListener('blur', () => {
      if (cardDigits) check(cardInput, cardRule);
      if (cardDigits.length === 16) { cardInput.value = maskCard(cardDigits); cardInput.dataset.masked = 'true'; }
    });
    // 有效期限：自動補上斜線
    expInput.addEventListener('input', (e) => {
      let d = expInput.value.replace(/\D/g, '').slice(0, 4);
      if (d.length === 1 && Number(d) > 1) d = `0${d}`;
      const deleting = e.inputType && e.inputType.startsWith('delete');
      expInput.value = d.length > 2 || (d.length === 2 && !deleting) ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
      if (expInput.getAttribute('aria-invalid') === 'true') check(expInput, expRule);
    });
    expInput.addEventListener('blur', () => { if (expInput.value) check(expInput, expRule); });
    cvcInput.addEventListener('input', () => {
      cvcInput.value = cvcInput.value.replace(/\D/g, '').slice(0, 3);
      if (cvcInput.getAttribute('aria-invalid') === 'true') check(cvcInput, cvcRule);
    });
    cvcInput.addEventListener('blur', () => { if (cvcInput.value) check(cvcInput, cvcRule); });

    const closeDialog = () => { resetCardForm(); dialog.close(); payBtn.focus(); };
    payBtn.addEventListener('click', () => { resetCardForm(); dialog.showModal(); cardInput.focus(); });
    dialog.querySelectorAll('[data-close-dialog], [data-cancel-payment]').forEach((b) => b.addEventListener('click', closeDialog));
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(); });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) closeDialog(); });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const invalid = fields.filter(([input, rule]) => !check(input, rule)).map(([input]) => input);
      if (invalid.length) {
        alertBox.textContent = `還有 ${invalid.length} 個欄位需要修正，請依欄位下方的提示修改。`;
        invalid[0].focus();
        return;
      }
      const declined = cardDigits.endsWith('0002'); // 示意：以 0002 結尾的測試卡號模擬付款失敗
      resetCardForm();
      dialog.close();

      if (declined) {
        // Flow 06：付款未完成，訂單保留為待付款（可重新付款，或到訂單紀錄稍後付款）
        order.paymentStatus = '付款未完成';
        order.status = '待付款';
        writeJSON(SS, KEYS.order, order);
        upsertOrder(order);
        renderState();
        document.getElementById('payment-title').focus();
        return;
      }

      // 付款成功：寫入訂單、清空購物車、前往訂單成立頁
      order.status = '處理中';
      order.paymentStatus = '已付款';
      order.paidAt = new Date().toISOString();
      upsertOrder(order);
      writeJSON(LS, KEYS.cart, []);
      try { SS.setItem(KEYS.complete, order.id); } catch (err) { /* 略過 */ }
      removeKey(SS, KEYS.order);
      removeKey(SS, KEYS.info);
      window.location.href = 'checkout-complete.html';
    });

    document.getElementById('payment-title').setAttribute('tabindex', '-1');
  };

  /* =========================================================
     checkout-complete.html：訂單成立
     ========================================================= */
  const initComplete = () => {
    let id = null;
    try { id = SS.getItem(KEYS.complete); } catch (e) { id = null; }
    const order = id && getOrders().find((o) => o && o.id === id);
    if (!order) {
      showEmpty({
        title: '找不到剛成立的訂單',
        text: '這個頁面只會在付款完成後顯示訂單內容。你可以到會員中心查看所有訂單紀錄。',
        actions: [{ href: 'account.html', label: '查看我的訂單', primary: true }, { href: 'index.html', label: '返回首頁' }],
      });
      return;
    }
    const items = Array.isArray(order.items) ? order.items : [];
    renderItems(items);
    renderTotals({
      subtotal: order.subtotal != null ? order.subtotal : items.reduce((s, it) => s + it.price * it.qty, 0),
      shippingFee: order.shippingFee || 0,
      discount: order.discount || 0,
      total: order.total,
    }, 'store');
    const first = items[0] ? items[0].name : '香水夢遊';
    const qty = items.reduce((n, it) => n + Number(it.qty || 0), 0);
    document.querySelector('[data-complete-intro]').textContent = items.length > 1
      ? `付款已確認，感謝你選擇《${first}》等 ${qty} 件商品，一段充滿香氣的旅程就此展開。`
      : `付款已確認，感謝你選擇《${first}》，一段充滿香氣的旅程就此展開。`;
    const email = order.shipping && order.shipping.email;
    renderDetail([
      { label: '訂單編號', value: order.id, cls: 'order-detail__row--id' },
      { label: '訂單日期', value: displayDate(order.date) },
      { label: '配送方式', value: order.shipping ? order.shipping.method : '' },
      { label: '付款狀態', value: order.paymentStatus || '已付款', cls: 'order-detail__row--strong' },
    ], email
      ? `訂單確認信已寄至 ${email}，也可在「會員中心 → 訂單紀錄」追蹤出貨進度。`
      : '也可在「會員中心 → 訂單紀錄」追蹤出貨進度。');
    showContent();
  };

  initHeader();
  ({ checkout: initCheckout, login: initLogin, confirm: initConfirm, payment: initPayment, complete: initComplete }[page] || (() => {}))();
})();
