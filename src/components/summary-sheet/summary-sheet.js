/* 結帳底部步驟列的訂單摘要（< 1024px）：點擊後從步驟列上方展開 [data-summary-sheet]
   需在 checkout/shared.js 之後、各頁腳本之前載入。 */
(() => {
  'use strict';
  const sheet = document.querySelector('[data-summary-sheet]');
  const progress = document.querySelector('.checkout-progress');
  if (!sheet || !progress) return;

  const html = document.documentElement;
  const mobile = window.matchMedia('(max-width: 1023px)');

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'checkout-summary-trigger';
  trigger.setAttribute('aria-controls', sheet.id);
  trigger.setAttribute('aria-expanded', 'false');
  trigger.innerHTML = '<span class="checkout-summary-trigger__label">訂單摘要</span>'
    + '<span class="visually-hidden">，共 <span data-item-count>0</span> 件，總計</span>'
    + '<span class="checkout-summary-trigger__total" data-total>NT$ 0</span>'
    + '<svg class="checkout-summary-trigger__icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false"><path d="M5 12.5l5-5 5 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  progress.append(trigger);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'summary-sheet__close';
  close.setAttribute('aria-label', '收起訂單摘要');
  close.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  sheet.prepend(close);
  sheet.setAttribute('tabindex', '-1');

  const backdrop = document.createElement('div');
  backdrop.className = 'summary-sheet-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  document.body.append(backdrop);

  const isOpen = () => html.classList.contains('summary-sheet-open');
  const setOpen = (open, { restoreFocus = true } = {}) => {
    if (open === isOpen()) return;
    if (open) html.style.setProperty('--scrollbar-compensation', `${window.innerWidth - html.clientWidth}px`);
    else html.style.removeProperty('--scrollbar-compensation');
    html.classList.toggle('summary-sheet-open', open);
    trigger.setAttribute('aria-expanded', String(open));
    // 展開後按鈕只剩箭頭，補上可讀的名稱
    if (open) trigger.setAttribute('aria-label', '收起訂單摘要'); else trigger.removeAttribute('aria-label');
    if (open) sheet.focus({ preventScroll: true });
    else if (restoreFocus) trigger.focus({ preventScroll: true });
  };

  trigger.addEventListener('click', () => setOpen(!isOpen()));
  close.addEventListener('click', () => setOpen(false));
  backdrop.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) { e.preventDefault(); setOpen(false); }
  });
  // 換到桌機寬度時收起（桌機的訂單摘要在頁面右側）
  mobile.addEventListener('change', () => { if (!mobile.matches) setOpen(false, { restoreFocus: false }); });
  // 捕獲階段先解鎖，讓付款彈窗量到原本的捲軸寬度
  document.addEventListener('click', (e) => {
    if (isOpen() && e.target.closest('.checkout-dock button, .checkout-dock a')) setOpen(false, { restoreFocus: false });
  }, true);
})();
