/* =========================================================
   香水夢遊 Parfum Tournée — 確認訂單
   pages/checkout/confirm.html；需先載入 shared.js
   ========================================================= */
(() => {
  'use strict';

  const {
    KEYS, SHIPPING, readJSON, writeJSON, SS, getCart, getUser, getOrders, todayISO, calcTotals,
    showContent, showEmpty, renderItems, renderTotals, renderDetail, recipientText, destinationRow
  } = PT.checkout;

  /* =========================================================
     confirm.html：確認訂單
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
      window.location.href = PT.page('checkoutPayment');
    });
  };

  initConfirm();
})();
