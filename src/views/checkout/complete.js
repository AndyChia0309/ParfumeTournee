/* 訂單成立（需先載入 shared.js） */
(() => {
  'use strict';

  const { escapeHtml,
    KEYS, SS, getOrders, displayDate, showContent, showEmpty, renderItems, renderTotals,
    renderDetail
  } = PT.checkout;

  const initComplete = () => {
    let id = null;
    try { id = SS.getItem(KEYS.complete); } catch (e) { id = null; } // eslint-disable-line no-restricted-properties -- 訂單編號存純字串，不是 JSON
    const order = id && getOrders().find((o) => o && o.id === id);
    if (!order) {
      showEmpty({
        title: '找不到剛成立的訂單',
        text: '這個頁面只會在付款完成後顯示訂單內容。你可以到會員中心查看所有訂單紀錄。',
        actions: [{ href: PT.page('account', '#orders'), label: '查看我的訂單', primary: true }, { href: PT.page('home'), label: '返回首頁' }],
      });
      return;
    }
    const items = Array.isArray(order.items) ? order.items : [];
    renderItems(items);
    renderTotals({
      subtotal: order.subtotal != null ? order.subtotal : items.reduce((s, it) => s + it.price * it.qty, 0),
      shippingFee: order.shippingFee || 0,
      discount: order.discount || 0,
      giftWrap: Boolean(order.giftWrap),
      total: order.total,
    }, 'store');
    const first = items[0] ? items[0].name : '香水夢遊';
    const qty = items.reduce((n, it) => n + Number(it.qty || 0), 0);
    // 手機版（Figma 1171:3127）省略「付款已確認，」並在「一段…」前換行
    const extra = (t) => `<span class="checkout-intro__extra">${t}</span>`;
    document.querySelector('[data-complete-intro]').innerHTML =
      `感謝你選擇《${escapeHtml(first)}》${items.length > 1 ? ` 等 ${qty} 件商品` : ''}${extra('，')}<br class="checkout-intro__break">一段充滿香氣的旅程就此展開。`;
    const email = order.shipping && order.shipping.email;
    renderDetail([
      { label: '訂單編號', value: order.id, cls: 'order-detail__row--id' },
      { label: '訂單日期', value: displayDate(order.date) },
      { label: '配送方式', value: order.shipping ? order.shipping.method : '' },
      { label: '付款狀態', value: order.paymentStatus || '已付款', cls: 'order-detail__row--strong' },
    ], email
      ? `訂單已建立，聯絡信箱：${email}（示意展示，不會實際寄送確認信）。`
      : '也可在「會員中心 → 訂單紀錄」追蹤出貨進度。');
    showContent();
  };

  initComplete();
})();
