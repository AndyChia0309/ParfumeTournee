/* =========================================================
   香水夢遊 Parfum Tournée — 側邊購物車（Cart / Drawer），全站共用
   - 點頁首購物車圖示：先由右側展開面板；「查看完整購物車」才進入購物車頁（pages/shop/cart.html）。
     （新分頁、按住 Cmd／Ctrl 等修飾鍵點擊仍直接開購物車頁）
   - 購物車頁與結帳流程（pages/checkout/）不載入本檔，圖示維持一般連結。
   - 商品頁加入購物車後由 js/pages/shop/product.js 呼叫 window.PTCartDrawer.open() 開啟。
   - 資料：localStorage pt-cart（格式見 js/core/cart-store.js 開頭說明）。
   搭配 css/components/cart-drawer.css；需先載入 js/core/cart-store.js、js/components/quantity-stepper.js。
   ========================================================= */
(() => {
  'use strict';
  if (window.PTCartDrawer) return;

  const {
    CART_KEY, PRODUCTS, formatPrice, stockOf, readCart, writeCart, writeUnselected, restoreLater
  } = PT.cart;
  const { createStepper } = PT;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 面板標記：各頁不必手寫，缺少時自動補在 <body> 最後 ---------- */
  const MARKUP = `
  <div class="cart-drawer-root" data-cart-drawer hidden>
    <div class="cart-drawer-backdrop" data-cart-drawer-close></div>
    <aside class="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title">
      <div class="cart-drawer__header">
        <hgroup class="cart-drawer__heading">
          <p class="cart-drawer__overline" lang="en">SHOPPING CART</p>
          <h2 class="cart-drawer__title" id="cart-drawer-title">購物車</h2>
        </hgroup>
        <button class="cart-drawer__close" type="button" data-cart-drawer-close aria-label="關閉購物車"><svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M4.5 4.5l11 11M15.5 4.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
      </div>
      <hr class="cart-drawer__rule">
      <p class="visually-hidden" data-drawer-announcer role="status" aria-live="polite"></p>

      <div class="cart-drawer__main" data-drawer-filled>
        <div class="cart-drawer__body">
          <ul class="cart-drawer__list" data-drawer-list></ul>
        </div>
        <div class="cart-drawer__footer">
          <hr class="cart-drawer__rule">
          <div class="cart-drawer__shipping">
            <p class="cart-drawer__shipping-note">配送方式與運費將於結帳時確認</p>
            <p class="cart-drawer__count" data-drawer-count></p>
          </div>
          <p class="cart-drawer__subtotal"><span>商品小計</span><span class="cart-drawer__subtotal-amount" data-drawer-subtotal></span></p>
          <p class="cart-drawer__error" data-drawer-error role="alert" hidden></p>
          <a class="button button--primary button--lg cart-drawer__checkout" href="${PT.page('checkout')}" data-drawer-checkout>前往結帳</a>
          <a class="cart-drawer__view-cart" href="${PT.page('cart')}">查看完整購物車</a>
        </div>
      </div>

      <div class="cart-drawer__empty" data-drawer-empty hidden>
        <h3 class="cart-drawer__empty-title" id="cart-drawer-empty-title" tabindex="-1">購物車目前沒有商品</h3>
        <p class="cart-drawer__empty-text">從《白日慵懶》開始，尋找你的日常香氣。</p>
        <a class="button button--primary button--lg cart-drawer__shop" href="${PT.page('product', '#buy')}" data-drawer-shop>前往選購香水</a>
      </div>
    </aside>
  </div>`;
  const ensureMarkup = () => {
    let root = document.querySelector('[data-cart-drawer]');
    if (!root) {
      document.body.insertAdjacentHTML('beforeend', MARKUP);
      root = document.querySelector('[data-cart-drawer]');
    }
    return root;
  };

  /* ---------- 側邊購物車（Cart / Drawer） ----------
     加入購物車、或點頁首購物車圖示時開啟。
     role="dialog" aria-modal：開啟時焦點移入、Tab 不會跑出面板、Esc／遮罩／× 關閉，
     關閉後焦點回到開啟它的按鈕；開啟期間背景不可捲動。 */
  const drawer = (() => {
    const root = ensureMarkup();
    const api = { onChange: null, open() {}, init() {} };
    const panel = root.querySelector('.cart-drawer');
    const list = root.querySelector('[data-drawer-list]');
    const filled = root.querySelector('[data-drawer-filled]');
    const empty = root.querySelector('[data-drawer-empty]');
    const countEl = root.querySelector('[data-drawer-count]');
    const subtotalEl = root.querySelector('[data-drawer-subtotal]');
    const errorEl = root.querySelector('[data-drawer-error]');
    const checkout = root.querySelector('[data-drawer-checkout]');
    const announcer = root.querySelector('[data-drawer-announcer]');
    let opener = null;
    let closeTimer;

    const announce = (text) => {
      announcer.textContent = '';
      setTimeout(() => { announcer.textContent = text; }, 30);
    };
    const el = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text != null) node.textContent = text;
      return node;
    };
    const changed = () => { if (api.onChange) api.onChange(); };

    /** 改變某一項：fn 收到購物車陣列與該項，回傳說明文字 */
    const update = (id, fn, focusSelector) => {
      const cart = readCart();
      const item = cart.find((c) => c.id === id);
      if (!item) return;
      const message = fn(cart, item);
      writeCart(cart.filter((c) => c.qty > 0));
      render(focusSelector);
      changed();
      if (message) announce(message);
    };

    const render = (focus) => {
      const cart = readCart();
      filled.hidden = cart.length === 0;
      empty.hidden = cart.length !== 0;
      list.textContent = '';
      let overStock = false;

      cart.forEach((item) => {
        const known = PRODUCTS[item.id];
        const stock = stockOf(item.id);
        const label = `${item.name} ${item.variant}`.trim();
        const li = el('li', 'drawer-item');
        li.dataset.id = item.id;

        const main = el('div', 'drawer-item__main');
        const img = el('img', 'drawer-item__image');
        img.src = PT.url(item.image); img.alt = ''; img.width = 116; img.height = 116; img.decoding = 'async';
        const info = el('div', 'drawer-item__info');
        info.append(
          el('h3', 'drawer-item__name', item.name),
          el('p', 'drawer-item__meta', `${known ? known.nameEn + ' · ' : ''}${item.variant}`),
          el('p', 'drawer-item__price', formatPrice(item.price * item.qty)),
        );
        const remove = el('button', 'drawer-item__remove', '移除');
        remove.type = 'button';
        remove.dataset.remove = '';
        remove.setAttribute('aria-label', `移除 ${label}`);
        main.append(img, info, remove);

        const options = el('div', 'drawer-item__options');
        // 容量：只有已知商品（50 ml／100 ml）可以在面板內切換
        if (known) {
          const size = el('fieldset', 'drawer-item__size');
          size.append(el('legend', 'drawer-item__label', '容量'));
          const group = el('div', 'size-options');
          Object.values(PRODUCTS).forEach((p) => {
            const option = el('label', 'size-option');
            const radio = el('input');
            radio.type = 'radio';
            radio.name = `drawer-size-${item.id}`;
            radio.value = p.id;
            radio.checked = p.id === item.id;
            radio.dataset.size = '';
            option.append(radio, el('span', null, p.variant));
            group.append(option);
          });
          size.append(group);
          options.append(size);
        }
        const qty = el('div', 'drawer-item__qty');
        const qtyLabelId = `drawer-qty-${item.id}`;
        const qtyLabel = el('span', 'drawer-item__label', '數量');
        qtyLabel.id = qtyLabelId;
        const stepper = el('div', 'quantity-stepper');
        stepper.setAttribute('role', 'group');
        stepper.setAttribute('aria-labelledby', qtyLabelId);
        const minus = el('button', 'quantity-stepper__btn', '−');
        minus.type = 'button'; minus.dataset.step = '-1';
        minus.setAttribute('aria-label', `減少 ${label} 數量`);
        const output = el('output', 'quantity-stepper__value', String(item.qty));
        output.dataset.qty = '';
        output.setAttribute('aria-live', 'polite');
        const plus = el('button', 'quantity-stepper__btn', '+');
        plus.type = 'button'; plus.dataset.step = '1';
        plus.setAttribute('aria-label', `增加 ${label} 數量`);
        stepper.append(minus, output, plus);
        qty.append(qtyLabel, stepper);
        options.append(qty);

        const error = el('p', 'drawer-item__error');
        error.id = `drawer-error-${item.id}`;
        error.hidden = item.qty <= stock;
        if (item.qty > stock) {
          overStock = true;
          error.textContent = `目前庫存僅剩 ${stock} 件，請將數量減少至 ${stock} 件以內再結帳。`;
          stepper.setAttribute('aria-describedby', error.id);
        }

        li.append(main, options, error);
        list.append(li);

        createStepper(stepper, {
          value: item.qty,
          max: Math.max(stock, item.qty),
          onChange: (value, step) => update(item.id, (c, target) => {
            target.qty = value;
            return `${label} 數量更新為 ${value}`;
          }, `[data-id="${CSS.escape(item.id)}"] [data-step="${step}"]`),
          onLimit: (max) => {
            error.hidden = false;
            error.textContent = `庫存不足：${label} 目前最多可購買 ${max} 件。`;
            stepper.setAttribute('aria-describedby', error.id);
          },
        });
      });

      const totalQty = cart.reduce((s, i) => s + i.qty, 0);
      countEl.textContent = `共 ${totalQty} 件商品`;
      subtotalEl.textContent = formatPrice(cart.reduce((s, i) => s + i.price * i.qty, 0));
      checkout.setAttribute('aria-disabled', String(overStock));
      checkout.classList.toggle('is-disabled', overStock);
      errorEl.hidden = !overStock;
      errorEl.textContent = overStock ? '請先調整超過庫存的商品數量，再前往結帳。' : '';

      if (focus) {
        const target = root.querySelector(focus);
        if (target) target.focus();
        else if (!cart.length) root.querySelector('#cart-drawer-empty-title').focus();
        else { const first = list.querySelector('[data-remove]'); if (first) first.focus(); }
      }
    };

    /* 移除、切換容量 */
    list.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove]');
      if (!btn) return;
      const id = btn.closest('[data-id]').dataset.id;
      const index = readCart().findIndex((c) => c.id === id);
      update(id, (c, target) => {
        target.qty = 0;
        return `已移除 ${target.name} ${target.variant}`;
      }, null);
      // 焦點移到下一項的「移除」，沒有商品時移到空狀態標題
      const rows = list.querySelectorAll('[data-remove]');
      const next = rows[Math.min(index, rows.length - 1)];
      if (next) next.focus(); else root.querySelector('#cart-drawer-empty-title').focus();
    });
    list.addEventListener('change', (e) => {
      if (!e.target.matches('[data-size]')) return;
      const fromId = e.target.closest('[data-id]').dataset.id;
      const toId = e.target.value;
      update(fromId, (cart, target) => {
        const to = PRODUCTS[toId];
        const existing = cart.find((c) => c.id === toId);
        if (existing) {
          // 另一個容量已在購物車：合併數量（不超過庫存）
          const merged = Math.min(stockOf(toId), existing.qty + target.qty);
          const capped = existing.qty + target.qty > merged;
          existing.qty = merged;
          target.qty = 0;
          return `已改為 ${to.variant}，與購物車內的 ${to.variant} 合併為 ${merged} 件${capped ? '（已達庫存上限）' : ''}`;
        }
        Object.assign(target, { id: to.id, variant: to.variant, price: to.price, image: to.image });
        return `已改為 ${to.variant}`;
      }, `[data-id="${CSS.escape(toId)}"] input[value="${CSS.escape(toId)}"]`);
    });

    /* 前往結帳：面板內的商品全部結帳 */
    checkout.addEventListener('click', (e) => {
      if (checkout.getAttribute('aria-disabled') === 'true') {
        e.preventDefault();
        errorEl.hidden = false;
        return;
      }
      writeUnselected(new Set());
    });

    /* 開關 */
    const focusables = () => [...panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex="-1"]#cart-drawer-empty-title')]
      .filter((n) => n.offsetParent !== null && n.tabIndex >= 0);
    const onKeydown = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!panel.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    };
    const open = (from, message) => {
      opener = from || document.activeElement;
      clearTimeout(closeTimer);
      render();
      root.hidden = false;
      // 鎖捲動前先量捲軸寬度，交給 CSS 補回，避免整頁變寬閃一下
      const html = document.documentElement;
      if (!html.classList.contains('has-cart-drawer')) {
        html.style.setProperty('--scrollbar-compensation', `${window.innerWidth - html.clientWidth}px`);
        html.classList.add('has-cart-drawer');
      }
      document.addEventListener('keydown', onKeydown);
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-open')));
      root.querySelector('.cart-drawer__close').focus();
      if (message) announce(`${message}，購物車共 ${readCart().length} 項商品`);
    };
    const close = () => {
      if (root.hidden) return;
      root.classList.remove('is-open');
      document.removeEventListener('keydown', onKeydown);
      document.documentElement.classList.remove('has-cart-drawer');
      if (!document.documentElement.classList.contains('has-mobile-menu')) document.documentElement.style.removeProperty('--scrollbar-compensation');
      closeTimer = setTimeout(() => { root.hidden = true; }, reduceMotion ? 0 : 300);
      if (opener && document.contains(opener)) opener.focus();
    };
    root.querySelectorAll('[data-cart-drawer-close]').forEach((n) => n.addEventListener('click', close));
    root.querySelector('[data-drawer-shop]').addEventListener('click', (e) => {
      // 已在商品頁：關閉面板並移到選購區；其他頁面照連結前往商品頁選購區
      const buy = document.getElementById('buy');
      if (!buy) return;
      e.preventDefault();
      opener = buy.querySelector('input[name="variant"]:checked');
      close();
      buy.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });

    api.open = open;
    api.init = () => {
      // 頁首購物車圖示：一般點擊開啟面板（新分頁、按住修飾鍵等仍走購物車頁）
      document.querySelectorAll('.site-header [data-cart-link]').forEach((link) => {
        link.addEventListener('click', (e) => {
          if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          open(link);
        });
        link.setAttribute('aria-haspopup', 'dialog');
      });
      // 其他分頁改了購物車時同步
      window.addEventListener('storage', (e) => { if (e.key === CART_KEY && !root.hidden) render(); });
      window.addEventListener('pageshow', (e) => { if (e.persisted && !root.hidden) render(); });
    };
    return api;
  })();

  /* ---------- 啟動 ---------- */
  restoreLater();
  drawer.init();
  window.PTCartDrawer = drawer;
})();
