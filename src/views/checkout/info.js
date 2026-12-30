/* 結帳資料頁（需先載入 shared.js） */
(() => {
  'use strict';

  const {
    KEYS, COUPONS, CITIES, readJSON, writeJSON, SS, getCart, getUser, escapeHtml, normalizePhone,
    calcTotals, showContent, showMissingSelection, renderItems, renderTotals, setFieldError, validateEmail
  } = PT.checkout;

  const initCheckout = () => {
    const cart = getCart();
    if (!cart.length) { showMissingSelection(); return; }
    const user = getUser();
    if (!user) { window.location.replace(PT.page('checkoutLogin')); return; }

    const form = document.getElementById('checkout-form');
    const alertBox = form.querySelector('[data-form-alert]');
    const info = Object.assign({ shipping: 'store', payment: '', coupon: '' }, readJSON(SS, KEYS.info, {}));
    if (!info.email) info.email = user.email;
    const save = () => { info.valid = false; writeJSON(SS, KEYS.info, info); };

    // 縣市選單
    const cityOptions = CITIES.map((c) => `<option>${c}</option>`).join('');
    document.getElementById('co-city').insertAdjacentHTML('beforeend', cityOptions);
    document.getElementById('sp-city').insertAdjacentHTML('beforeend', cityOptions);

    const fields = {
      email: document.getElementById('co-email'),
      lastName: document.getElementById('co-last-name'),
      firstName: document.getElementById('co-first-name'),
      phone: document.getElementById('co-phone'),
      city: document.getElementById('co-city'),
      address: document.getElementById('co-address'),
    };
    // 帶入暫存資料
    ['email', 'lastName', 'firstName', 'phone', 'city', 'address'].forEach((name) => {
      if (info[name]) fields[name].value = info[name];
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
      const phone = fields.phone;
      phone.placeholder = isHome ? '請輸入手機號碼' : '請輸入取貨聯絡手機';
      fields.city.required = isHome;
      fields.address.required = isHome;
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
      if (!s) return `請輸入${label}`;
      if (!/^[\p{L}\s·.'-]+$/u.test(s)) return `${label}只能輸入文字`;
      return '';
    };
    const rules = {
      email: validateEmail,
      lastName: nameRule('姓氏'),
      firstName: nameRule('名字'),
      phone: (v) => {
        const s = normalizePhone(v);
        if (!s) return '請輸入手機號碼';
        if (!/^09\d{8}$/.test(s)) return '手機號碼格式不正確';
        return '';
      },
      city: (v) => (info.shipping === 'home' && !v ? '請選擇縣市' : ''),
      address: (v) => {
        if (info.shipping !== 'home') return '';
        const s = v.trim();
        if (!s) return '請輸入詳細地址';
        if (s.length < 6 || !/\d/.test(s)) return '請輸入完整地址（含門牌號碼）';
        return '';
      },
    };

    const validateField = (name) => {
      const control = fields[name];
      const msg = rules[name](control.value);
      setFieldError(control, msg);
      return !msg;
    };
    // 錯誤摘要：全部修正後自動清除
    const refreshAlert = () => {
      if (alertBox.textContent && !form.querySelector('[aria-invalid="true"]') && !storeBox.classList.contains('is-invalid')) alertBox.textContent = '';
    };
    const validateStore = () => {
      const msg = info.shipping === 'store' && !info.store ? '請選擇取貨門市' : '';
      document.getElementById('store-error').textContent = msg;
      storeBox.classList.toggle('is-invalid', !!msg);
      refreshAlert();
      return !msg;
    };
    const validatePayment = () => {
      const msg = info.payment ? '' : '請選擇付款方式';
      document.getElementById('payment-error').textContent = msg;
      form.querySelector('input[name="payment"][value="online"]').toggleAttribute('aria-invalid', !!msg);
      refreshAlert();
      return !msg;
    };

    // 即時驗證：離開欄位時檢查；已顯示錯誤的欄位在輸入時即時更新（修正後立即移除錯誤）
    Object.keys(rules).forEach((name) => {
      const control = fields[name];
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
        ['city', 'address'].forEach((n) => { if (info.shipping !== 'home') setFieldError(fields[n], ''); });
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
      const invalid = results.filter((r) => !r.ok).map((r) => fields[r.name]);
      if (!storeOk) invalid.push(storeButton);
      if (!payOk) invalid.push(form.querySelector('input[name="payment"][value="online"]'));
      if (invalid.length) {
        alertBox.textContent = `還有 ${invalid.length} 個欄位需要修正`;
        // 依畫面上的順序找第一個錯誤（取貨門市在取貨人資料上方）
        invalid.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
        const first = invalid[0];
        const target = first.closest('.form-field, .store-selection, fieldset') || first;
        target.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        // 觸控裝置：不直接聚焦輸入框，避免跳出鍵盤蓋住底部的進度列與結帳按鈕；改由錯誤提示朗讀，使用者點欄位再輸入
        const isTouch = window.matchMedia('(pointer: coarse)').matches;
        const isTextInput = first.matches('input:not([type="radio"]):not([type="checkbox"]), select, textarea');
        if (isTouch && isTextInput) {
          alertBox.setAttribute('tabindex', '-1');
          alertBox.focus({ preventScroll: true });
        } else {
          first.focus({ preventScroll: true });
        }
        return;
      }
      alertBox.textContent = '';
      ['email', 'lastName', 'firstName', 'phone', 'city', 'address'].forEach((n) => { info[n] = fields[n].value.trim(); });
      info.phone = normalizePhone(info.phone);
      info.valid = true;
      writeJSON(SS, KEYS.info, info);
      window.location.href = PT.page('checkoutConfirm');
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
      if (!code) { setCouponMsg('請輸入優惠代碼', 'error'); couponInput.focus(); return; }
      if (!COUPONS[code]) { setCouponMsg('優惠代碼無效', 'error'); couponInput.focus(); return; }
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
        <p class="store-results__foot">共 ${results.length} 間門市。門市均為模擬資料。</p>`;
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
      const chainMsg = chainSel.value ? '' : '請選擇取貨通路';
      const cityMsg = citySel.value ? '' : '請選擇縣市';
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

  initCheckout();
})();
