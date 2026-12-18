/* 量測結帳動作列與進度列的高度，寫成 --checkout-dock-height、--checkout-fixed-height */
(() => {
  'use strict';
  // 一頁可以有多個動作列（例如購物車「有商品」與「空購物車」各一個），只量目前顯示中的那個
  const docks = [...document.querySelectorAll('.checkout-dock')];
  if (!docks.length) return;
  const progress = document.querySelector('.checkout-progress, nav.checkout-steps');
  const root = document.documentElement;

  const isFixed = (el) => el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).position === 'fixed';
  const update = () => {
    const dockH = Math.max(0, ...docks.map((d) => (isFixed(d) ? d.offsetHeight : 0)));
    const progressH = isFixed(progress) ? progress.offsetHeight : 0;
    root.style.setProperty('--checkout-dock-height', `${dockH}px`);
    // 進度列的底色延伸到動作列後面，所以固定區塊總高＝兩者中較高的那個
    root.style.setProperty('--checkout-fixed-height', `${Math.max(dockH, progressH)}px`);
  };

  const ro = new ResizeObserver(update);
  docks.forEach((d) => ro.observe(d));
  if (progress) ro.observe(progress);
  // 動作列（或它所在的區塊）由頁面腳本切換 hidden（例如資料載入後才顯示、購物車清空）
  const mo = new MutationObserver(update);
  docks.forEach((d) => {
    for (let el = d; el && el !== document.body; el = el.parentElement) mo.observe(el, { attributes: true, attributeFilter: ['hidden'] });
  });
  window.matchMedia('(max-width: 1023px)').addEventListener('change', update);
  update();
})();
