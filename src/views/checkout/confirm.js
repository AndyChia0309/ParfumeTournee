/* 確認訂單（需先載入 shared.js） */
(() => {
  'use strict';

  const {
    KEYS, SHIPPING, readJSON, writeJSON, SS, getCart, getUser, getOrders, todayISO, calcTotals,
    showContent, showMissingSelection, renderItems, renderTotals, renderDetail, recipientText, destinationRow
  } = PT.checkout;

  const makeOrderId = (date) => {
    const prefix = `PT${date.replace(/-/g, '')}-`;
    const used = new Set(getOrders().map((o) => o && o.id));
    let seq = getOrders().filter((o) => o && String(o.id || '').startsWith(prefix)).length + 1;
    while (used.has(`${prefix}${String(seq).padStart(3, '0')}`)) seq += 1;
    return `${prefix}${String(seq).padStart(3, '0')}`;
  };

  const initConfirm = () => {
    const cart = getCart();
    if (!cart.length) { showMissingSelection(); return; }
    if (!getUser()) { window.location.replace(PT.page('checkoutLogin')); return; }
    const info = readJSON(SS, KEYS.info, null);
    if (!info || !info.valid) { window.location.replace(PT.page('checkout')); return; }

    renderItems(cart);
    const totals = calcTotals(cart, info.shipping, info.coupon);
    renderTotals(totals, info.shipping);
    renderDetail([
      { label: '訂單編號', value: '提交訂單後產生', cls: 'order-detail__row--id' },
      { label: '聯絡信箱', value: info.email },
      { label: '收件人', value: recipientText(info) },
      { label: '配送方式', value: SHIPPING[info.shipping].label },
      { label: '付款方式', value: '線上付款' },
      destinationRow(info),
    ], info.shipping === 'home'
      ? '收件地址依上一頁填寫資訊帶入；如有誤請返回修改。'
      : '取貨門市依上一頁選擇資訊帶入；如有誤請返回修改。');
    showContent();

    const submitBtn = document.getElementById('submit-order');
    const notice = document.querySelector('[data-pay-notice]');
    // 已送出、尚未付款（取消或付款失敗）時：按鈕改為「繼續付款」並顯示保留提示
    const showPending = (order) => {
      submitBtn.textContent = '繼續付款';
      const idCell = document.querySelector('.order-detail__row--id dd');
      if (idCell) idCell.textContent = order.id;
      notice.querySelector('[data-pay-notice-id]').textContent = order.id;
      notice.hidden = false;
    };
    let pending = readJSON(SS, KEYS.order, null);
    if (pending && pending.id && getOrders().some((o) => o && o.id === pending.id && o.status === '待付款')) showPending(pending);

    submitBtn.addEventListener('click', () => {
      const existing = readJSON(SS, KEYS.order, null);
      // 舊確認頁可能仍保有已在另一頁完成付款的訂單。
      const id = pending?.id || existing?.id;
      const latest = id && getOrders().find((item) => item?.id === id);
      if (latest && (latest.paymentStatus === '已付款' || latest.paidAt)) {
        notice.querySelector('.checkout-notice__title').textContent = '這筆訂單已付款';
        notice.querySelector('.checkout-notice__desc').textContent = `訂單編號 ${id} 已完成付款，無需重複送出。`;
        notice.hidden = false;
        submitBtn.textContent = '已付款';
        submitBtn.disabled = true;
        notice.focus();
        return;
      }
      if (pending?.id !== existing?.id || JSON.stringify(getCart()) !== JSON.stringify(cart)) {
        window.location.reload();
        return;
      }
      const date = todayISO();
      const order = {
        id: existing && existing.id ? existing.id : makeOrderId(date),
        date,
        items: cart,
        subtotal: totals.subtotal,
        shippingFee: totals.shippingFee,
        discount: totals.discount,
        giftWrap: totals.giftWrap,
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
      // 送出即建立訂單：寫入訂單紀錄（待付款），同一張結帳單再次送出時沿用同一個訂單編號
      if (existing && existing.paymentStatus === '付款未完成') order.paymentStatus = '付款未完成';
      pending = order;
      writeJSON(SS, KEYS.order, order);
      PT.paymentDialog.upsertOrder(order);
      // 直接開啟付款彈窗
      PT.paymentDialog.open(order, {
        fromCheckout: true,
        onClose: (reason, o) => {
          if (reason !== 'cancel') return;
          showPending(o);
          notice.focus();
        },
      });
    });
  };

  initConfirm();
})();
