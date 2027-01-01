/* 付款彈窗（示意金流）：確認訂單頁與會員中心共用
   PT.paymentDialog.open(order, { fromCheckout, onClose(reason) })
   - 成功：訂單改為已付款，會員補付關窗，結帳扣除所購數量後前往訂單成立頁
   - 失敗：訂單維持待付款，彈窗顯示錯誤可重試；取消：呼叫 onClose('cancel')
   - 卡號、有效期限、安全碼絕不寫入 storage */
(() => {
  'use strict';

  const KEYS = { orders: 'pt-orders', info: 'pt-checkout-info', order: 'pt-checkout-order', complete: 'pt-checkout-complete' };
  const { formatPrice, getOrders: readOrders } = PT;

  /** 新增或更新一筆訂單（同訂單編號只保留一筆） */
  const upsertOrder = (order) => {
    const orders = readOrders().filter(Boolean);
    const index = orders.findIndex((item) => item.id === order.id);
    if (index < 0) orders.unshift(order);
    else {
      if (orders[index].paymentStatus === '已付款' && order.status === '待付款') return false;
      orders[index] = order;
    }
    return PT.store.set(KEYS.orders, orders);
  };

  // 付款期限：下單隔日 23:59（會員中心訂單明細也用這個）
  const payDeadline = (d) => {
    const t = new Date(`${String(d || '').slice(0, 10).replace(/\//g, '-')}T00:00:00`);
    if (Number.isNaN(t.getTime())) return '';
    t.setDate(t.getDate() + 1);
    return `${t.getFullYear()}/${String(t.getMonth() + 1).padStart(2, '0')}/${String(t.getDate()).padStart(2, '0')} 23:59`;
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

  const TEMPLATE = `
    <form method="dialog" class="pay-dialog__inner" novalidate autocomplete="off">
      <div class="pay-dialog__head">
        <p class="pay-dialog__eyebrow" lang="en" data-pay-eyebrow>Payment</p>
        <h2 class="pay-dialog__title" id="pay-dialog-title" tabindex="-1" data-pay-title>訂單已建立，請完成付款</h2>
        <p class="pay-dialog__desc" id="pay-dialog-desc">此為示意金流，不會實際扣款；卡號與安全碼只用於格式檢查，不會被儲存或傳送。</p>
        <button class="pay-dialog__close" type="button" data-pay-close aria-label="關閉付款視窗">×</button>
      </div>
      <dl class="pay-dialog__order">
        <div><dt>訂單編號</dt><dd data-pay-id></dd></div>
        <div><dt>付款期限</dt><dd data-pay-deadline></dd></div>
        <div class="pay-dialog__order-total"><dt>總計</dt><dd data-pay-amount></dd></div>
      </dl>
      <div class="pay-dialog__alert" role="alert" data-pay-alert></div>
      <div class="pay-dialog__grid">
        <div class="pay-field pay-field--full">
          <label class="pay-field__label" for="pay-card">信用卡卡號<span class="pay-field__required" aria-hidden="true">*</span></label>
          <input class="pay-field__control" id="pay-card" type="text" inputmode="numeric" autocomplete="off" placeholder="0000 0000 0000 0000" maxlength="19" aria-describedby="pay-card-hint pay-card-error">
          <p class="pay-field__hint" id="pay-card-hint">16 位數字，系統會自動每 4 碼分隔；離開欄位後只顯示末 4 碼。</p>
          <p class="pay-field__error" id="pay-card-error" aria-live="polite"></p>
        </div>
        <div class="pay-field">
          <label class="pay-field__label" for="pay-exp">有效期限<span class="pay-field__required" aria-hidden="true">*</span></label>
          <input class="pay-field__control" id="pay-exp" type="text" inputmode="numeric" autocomplete="off" placeholder="MM/YY" maxlength="5" aria-describedby="pay-exp-hint pay-exp-error">
          <p class="pay-field__hint" id="pay-exp-hint">格式：月份／年份，例如 08/28</p>
          <p class="pay-field__error" id="pay-exp-error" aria-live="polite"></p>
        </div>
        <div class="pay-field">
          <label class="pay-field__label" for="pay-cvc">安全碼<span class="pay-field__required" aria-hidden="true">*</span></label>
          <input class="pay-field__control" id="pay-cvc" type="password" inputmode="numeric" autocomplete="off" placeholder="卡片背面 3 碼" maxlength="3" aria-describedby="pay-cvc-hint pay-cvc-error">
          <p class="pay-field__hint" id="pay-cvc-hint">卡片背面末 3 碼，輸入時會以圓點遮蔽</p>
          <p class="pay-field__error" id="pay-cvc-error" aria-live="polite"></p>
        </div>
      </div>
      <p class="pay-dialog__test">測試用卡號：4242 4242 4242 4242（付款成功）；4000 0000 0000 0002（模擬付款失敗）。</p>
      <div class="pay-dialog__actions">
        <button class="pay-button pay-button--secondary" type="button" data-pay-cancel>取消付款</button>
        <button class="pay-button pay-button--primary" type="submit" data-pay-submit>確認付款</button>
      </div>
    </form>`;

  let dialog = null;
  let state = null; // { order, opts, closedBy }

  const build = () => {
    dialog = document.createElement('dialog');
    dialog.className = 'pay-dialog';
    dialog.id = 'payment-dialog';
    dialog.setAttribute('aria-labelledby', 'pay-dialog-title');
    dialog.setAttribute('aria-describedby', 'pay-dialog-desc');
    dialog.innerHTML = TEMPLATE;
    document.body.appendChild(dialog);

    const form = dialog.querySelector('form');
    const alertBox = dialog.querySelector('[data-pay-alert]');
    const cardInput = dialog.querySelector('#pay-card');
    const expInput = dialog.querySelector('#pay-exp');
    const cvcInput = dialog.querySelector('#pay-cvc');
    let cardDigits = ''; // 只存在記憶體

    const setFieldError = (control, message) => {
      const errorId = (control.getAttribute('aria-describedby') || '').split(' ').find((id) => id.endsWith('-error'));
      if (message) control.setAttribute('aria-invalid', 'true'); else control.removeAttribute('aria-invalid');
      const el = errorId && dialog.querySelector(`#${errorId}`);
      if (el) el.textContent = message || '';
    };
    const resetCard = () => {
      cardDigits = '';
      form.reset();
      delete cardInput.dataset.masked;
      [cardInput, expInput, cvcInput].forEach((c) => setFieldError(c, ''));
    };
    const groupCard = (d) => d.replace(/(\d{4})(?=\d)/g, '$1 ');
    const maskCard = (d) => `•••• •••• •••• ${d.slice(-4)}`;

    const cardRule = () => {
      if (!cardDigits) return '請輸入信用卡卡號';
      if (cardDigits.length !== 16) return '卡號需為 16 位數字';
      if (!luhn(cardDigits)) return '卡號不正確';
      return '';
    };
    const expRule = () => {
      const v = expInput.value.trim();
      if (!v) return '請輸入有效期限';
      const m = v.match(/^(\d{2})\/(\d{2})$/);
      if (!m) return '有效期限格式不正確';
      const month = Number(m[1]);
      const year = 2000 + Number(m[2]);
      if (month < 1 || month > 12) return '有效期限格式不正確';
      const now = new Date();
      if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) return '這張卡已過期';
      return '';
    };
    const cvcRule = () => {
      if (!cvcInput.value) return '請輸入安全碼';
      if (!/^\d{3}$/.test(cvcInput.value)) return '安全碼需為 3 位數字';
      return '';
    };
    const fields = [[cardInput, cardRule], [expInput, expRule], [cvcInput, cvcRule]];
    const check = (input, rule) => { const msg = rule(); setFieldError(input, msg); return !msg; };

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

    const cancel = () => { resetCard(); state.closedBy = 'cancel'; dialog.close(); };
    dialog.querySelectorAll('[data-pay-close], [data-pay-cancel]').forEach((b) => b.addEventListener('click', cancel));
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); cancel(); });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) cancel(); });
    dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('pay-dialog-open');
      document.documentElement.style.removeProperty('--scrollbar-compensation');
      const s = state; state = null;
      if (s && s.opts.onClose) s.opts.onClose(s.closedBy || 'cancel', s.order);
    });

    const showFailure = () => {
      dialog.classList.add('is-failed');
      dialog.querySelector('[data-pay-eyebrow]').textContent = 'Payment incomplete';
      dialog.querySelector('[data-pay-title]').textContent = '付款尚未完成';
      dialog.querySelector('[data-pay-submit]').textContent = '重新付款';
      alertBox.textContent = '發卡銀行未核准這筆交易，訂單已保留為「待付款」。請確認卡片資料或改用其他卡片，再按「重新付款」。';
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const invalid = fields.filter(([input, rule]) => !check(input, rule)).map(([input]) => input);
      if (invalid.length) {
        alertBox.textContent = `還有 ${invalid.length} 個欄位需要修正`;
        invalid[0].focus();
        return;
      }
      const { order, opts } = state;
      const declined = cardDigits.endsWith('0002'); // 示意：以 0002 結尾的測試卡號模擬付款失敗
      resetCard();

      if (declined) {
        order.status = '待付款';
        order.paymentStatus = '付款未完成';
        upsertOrder(order);
        if (opts.fromCheckout) { try { sessionStorage.setItem(KEYS.order, JSON.stringify(order)); } catch (err) { /* 略過 */ } } // eslint-disable-line no-restricted-properties -- 既有寫法，待改用 PT.store
        showFailure();
        cardInput.focus();
        return;
      }

      // 付款成功
      order.status = '處理中';
      order.paymentStatus = '已付款';
      order.paidAt = new Date().toISOString();
      upsertOrder(order);
      state.closedBy = 'paid';
      let matchesDraft = false;
      try {
        matchesDraft = PT.store.get(KEYS.order, null, sessionStorage)?.id === order.id;
        if (matchesDraft) {
          sessionStorage.removeItem(KEYS.order); // eslint-disable-line no-restricted-properties -- 既有寫法，待改用 PT.store
          sessionStorage.removeItem('pt-checkout-items'); // eslint-disable-line no-restricted-properties -- 既有寫法，待改用 PT.store
          sessionStorage.removeItem(KEYS.info); // eslint-disable-line no-restricted-properties -- 既有寫法，待改用 PT.store
        }
      } catch (err) { /* 無法確認草稿時保留購物車 */ }
      if (matchesDraft) {
        const remaining = PT.cart.readCart().map((item) => {
          const purchased = order.items.find((line) => line.id === item.id);
          return { ...item, qty: item.qty - (purchased?.qty || 0) };
        }).filter((item) => item.qty > 0);
        PT.cart.writeCart(remaining);
      }
      if (!opts.fromCheckout) {
        dialog.close();
        return;
      }
      try {
        sessionStorage.setItem(KEYS.complete, order.id); // eslint-disable-line no-restricted-properties -- 訂單編號存純字串，不是 JSON
      } catch (err) { /* 略過 */ }
      window.location.href = PT.page('checkoutComplete');
    });

    dialog._reset = () => {
      resetCard();
      alertBox.textContent = '';
      dialog.classList.remove('is-failed');
      dialog.querySelector('[data-pay-eyebrow]').textContent = 'Payment';
      dialog.querySelector('[data-pay-title]').textContent = '訂單已建立，請完成付款';
      dialog.querySelector('[data-pay-submit]').textContent = '確認付款';
    };
  };

  const open = (order, opts = {}) => {
    if (!order || !order.id) return;
    if (!dialog) build();
    dialog._reset();
    state = { order, opts, closedBy: null };
    dialog.querySelector('[data-pay-id]').textContent = order.id;
    dialog.querySelector('[data-pay-deadline]').textContent = payDeadline(order.date);
    dialog.querySelector('[data-pay-amount]').textContent = formatPrice(order.total);
    // 會員中心的待付款訂單：不是剛建立，標題改為「完成訂單付款」
    if (!opts.fromCheckout) dialog.querySelector('[data-pay-title]').textContent = '完成訂單付款';
    // 會員中心補付款（Figma 1439:7525／1439:7663）的提示框字級與結帳頁不同，用 class 區分
    dialog.classList.toggle('pay-dialog--member', !opts.fromCheckout);
    // 曾付款失敗的訂單（例如從會員中心重新付款）直接顯示失敗狀態的標題
    if (order.paymentStatus === '付款未完成') {
      dialog.querySelector('[data-pay-eyebrow]').textContent = 'Payment incomplete';
      dialog.querySelector('[data-pay-title]').textContent = '付款尚未完成';
      dialog.querySelector('[data-pay-submit]').textContent = '重新付款';
    }
    const html = document.documentElement;
    html.style.setProperty('--scrollbar-compensation', `${window.innerWidth - html.clientWidth}px`);
    html.classList.add('pay-dialog-open');
    dialog.showModal();
    dialog.querySelector('#pay-card').focus();
  };

  window.PT = Object.assign(window.PT || {}, { paymentDialog: { open, upsertOrder, payDeadline } });
})();
