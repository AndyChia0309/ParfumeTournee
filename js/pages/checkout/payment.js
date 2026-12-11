/* =========================================================
   香水夢遊 Parfum Tournée — 付款（示意金流）
   pages/checkout/payment.html；需先載入 shared.js
   ========================================================= */
(() => {
  'use strict';

  const {
    KEYS, SHIPPING, readJSON, writeJSON, removeKey, LS, SS, getOrders, formatPrice, displayDate,
    showContent, showEmpty, renderItems, renderTotals, renderDetail, setFieldError
  } = PT.checkout;

  /* =========================================================
     payment.html：付款（示意金流）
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
        actions: [{ href: PT.page('checkout'), label: '回到結帳資料', primary: true }, { href: PT.page('account'), label: '查看我的訂單' }],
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
      window.location.href = PT.page('checkoutComplete');
    });

    document.getElementById('payment-title').setAttribute('tabindex', '-1');
  };

  initPayment();
})();
