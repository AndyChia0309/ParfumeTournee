/* 商品選購對話框：圖庫、容量與購物車。需先載入 cart-store、quantity-stepper、cart-drawer。 */
(() => {
  'use strict';

  const {
    CART_KEY, PRODUCTS, formatPrice, stockOf, readCart, writeCart, updateBadge
  } = PT.cart;
  const VARIANT_TO_ID = { '50ml': 'lazy-day-50ml', '100ml': 'lazy-day-100ml' };
  const dialog = document.querySelector('.purchase-dialog');
  const trigger = document.querySelector('.purchase-trigger');
  const drawer = PT.cartDrawer;

  // 名稱與價格各只留一份，讓閱讀順序跟著版面切換：平板與桌機在右欄，手機在標題列與操作區。
  // 條件須與 purchase.css 的雙欄斷點一致。
  const twoColumn = matchMedia('(min-width: 1024px), (min-width: 768px) and (min-height: 541px)');
  const heading = dialog.querySelector('.product-heading');
  const price = dialog.querySelector('.product-price');
  const placeDetails = () => {
    dialog.querySelector(twoColumn.matches ? '.product-details' : '.purchase-header').prepend(heading);
    dialog.querySelector(twoColumn.matches ? '.product-description' : '.product-size').before(price);
  };
  placeDetails();
  twoColumn.addEventListener('change', placeDetails);

  /* 圖庫：點縮圖或按方向鍵切換大圖 */
  const mainImg = dialog.querySelector('[data-gallery-main]');
  const mainSource = dialog.querySelector('[data-gallery-main-source]');
  const thumbs = [...dialog.querySelectorAll('[data-gallery-thumb]')];
  const select = (thumb) => {
    thumbs.forEach((t) => {
      const current = t === thumb;
      t.classList.toggle('is-current', current);
      t.setAttribute('aria-current', String(current));
    });
    if (thumb.dataset.avif) mainSource.srcset = thumb.dataset.avif;
    else mainSource.removeAttribute('srcset');
    mainImg.src = thumb.dataset.src;
    mainImg.alt = thumb.dataset.alt;
  };
  thumbs.forEach((thumb, i) => {
    thumb.addEventListener('click', () => select(thumb));
    thumb.addEventListener('keydown', (e) => {
      const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      const next = thumbs[(i + dir + thumbs.length) % thumbs.length];
      next.focus();
      select(next);
    });
  });

  /* 選購表單：容量、數量、加入購物車 */
  const form = dialog.querySelector('[data-product-form]');
  const hint = form.querySelector('[data-qty-hint]');
  const amount = form.querySelector('[data-product-amount]');
  const currentId = () => VARIANT_TO_ID[form.querySelector('input[name="variant"]:checked').value];
  const remaining = (id) => {
    const inCart = readCart().find((item) => item.id === id)?.qty || 0;
    return Math.max(0, stockOf(id) - inCart);
  };
  const setHint = (text) => { hint.textContent = text; };
  const limitMessage = () => `此容量已達購物車上限（每項最多 ${stockOf(currentId())} 件），可到購物車調整數量。`;
  const stepper = PT.createStepper(form.querySelector('[data-stepper]'), {
    value: 1,
    onChange: () => setHint(''),
    onLimit: (max) => setHint(!remaining(currentId()) ? limitMessage() : `庫存不足：此容量目前最多可再加入 ${max} 件。`),
  });
  const refresh = () => {
    const id = currentId();
    const left = remaining(id);
    amount.textContent = formatPrice(PRODUCTS[id].price);
    stepper.setMax(Math.max(1, left));
    setHint(left ? '' : limitMessage());
  };
  form.addEventListener('change', (e) => {
    if (e.target.name === 'variant') refresh();
  });
  // 從上一頁返回時，瀏覽器可能還原先前勾選的容量
  window.addEventListener('pageshow', () => { refresh(); updateBadge(); });
  window.addEventListener('storage', (e) => {
    if (e.key === CART_KEY || e.key === null) { refresh(); updateBadge(); }
  });
  drawer.onChange = refresh;
  refresh();
  updateBadge();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = currentId();
    const product = PRODUCTS[id];
    const left = remaining(id);
    if (!left) {
      setHint(limitMessage());
      return;
    }
    const qty = Math.min(stepper.value, left);
    const cart = readCart();
    const found = cart.find((item) => item.id === id);
    if (found) found.qty += qty;
    else cart.push({ id, name: product.name, variant: product.variant, price: product.price, qty, image: product.image });
    if (!writeCart(cart)) {
      setHint('目前無法儲存購物車（瀏覽器可能封鎖了儲存空間），請稍後再試。');
      return;
    }
    stepper.set(1);
    refresh();
    dialog.close();
    drawer.open(trigger, `已加入 ${product.name} ${product.variant} × ${qty}`);
  });

  /* 開關 */
  const closeButton = dialog.querySelector('.purchase-close');
  const submit = dialog.querySelector('.add-to-cart');
  const open = () => {
    if (dialog.open) return;
    refresh();
    // 對話框關閉時會把焦點還給開啟前的元素；Safari 點按鈕不會自動取得焦點
    trigger.focus({ preventScroll: true });
    // 鎖捲動前先量捲軸寬度，交給 CSS 補回
    const html = document.documentElement;
    html.style.setProperty('--scrollbar-compensation', `${window.innerWidth - html.clientWidth}px`);
    dialog.showModal();
    PT.guardOpening(dialog);
    dialog.querySelector('.purchase-scroll').scrollTop = 0;
    dialog.querySelector('.purchase-story').scrollTop = 0;
    closeButton.focus();
  };
  trigger.addEventListener('click', open);
  // 其他頁的空購物車以 #purchase 直接前往選購；用完即清掉，重新整理不再自動開啟
  const openFromHash = () => {
    if (location.hash !== '#purchase') return;
    history.replaceState(history.state, '', location.pathname + location.search);
    open();
  };
  openFromHash();
  window.addEventListener('hashchange', openFromHash);

  closeButton.addEventListener('click', () => dialog.close());
  // close 事件晚於 dialog.close()：加入購物車後抽屜已經開啟，補償值要留給它用
  dialog.addEventListener('close', () => {
    const html = document.documentElement;
    if (dialog.open || html.matches('.has-cart-drawer, .has-mobile-menu')) return;
    html.style.removeProperty('--scrollbar-compensation');
  });
  const onBackdrop = (e) => {
    if (e.target !== dialog || dialog.classList.contains('is-opening')) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom;
  };
  // 按下與放開都在遮罩才關閉：從彈窗內拖曳選字到外面放開不算
  let pressedBackdrop = false;
  dialog.addEventListener('pointerdown', (e) => { pressedBackdrop = onBackdrop(e); });
  dialog.addEventListener('click', (e) => {
    if (pressedBackdrop && onBackdrop(e)) dialog.close();
  });
  dialog.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || e.target !== (e.shiftKey ? closeButton : submit)) return;
    e.preventDefault();
    (e.shiftKey ? submit : closeButton).focus();
  });
})();
