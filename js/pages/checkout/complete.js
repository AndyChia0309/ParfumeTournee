/* =========================================================
   香水夢遊 Parfum Tournée — 訂單成立
   pages/checkout/complete.html；需先載入 shared.js
   ========================================================= */
(() => {
  'use strict';

  const {
    KEYS, SS, getOrders, displayDate, showContent, showEmpty, renderItems, renderTotals,
    renderDetail
  } = PT.checkout;

  /* =========================================================
     complete.html：訂單成立
     ========================================================= */
  const initComplete = () => {
    let id = null;
    try { id = SS.getItem(KEYS.complete); } catch (e) { id = null; }
    const order = id && getOrders().find((o) => o && o.id === id);
    if (!order) {
      showEmpty({
        title: '找不到剛成立的訂單',
        text: '這個頁面只會在付款完成後顯示訂單內容。你可以到會員中心查看所有訂單紀錄。',
        actions: [{ href: PT.page('account'), label: '查看我的訂單', primary: true }, { href: PT.page('home'), label: '返回首頁' }],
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

  initComplete();
})();
