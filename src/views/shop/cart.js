/* 購物車頁：勾選、數量、禮物包裝、小計、前往結帳 */
(() => {
  'use strict';

  const {
    CART_KEY, formatPrice, stockOf, readCart, writeCart,
    readUnselected, writeUnselected, restoreLater, updateBadge
  } = PT.cart;
  const { createStepper } = PT;
  const GIFT_KEY = 'pt-gift-wrap';

  const initCartPage = () => {
    const filled = document.querySelector('[data-cart-filled]');
    const empty = document.querySelector('[data-cart-empty]');
    const list = document.querySelector('[data-cart-list]');
    const selectAll = document.querySelector('[data-select-all]');
    const gift = document.querySelector('[data-gift-wrap]');
    const selectedCount = document.querySelector('[data-selected-count]');
    const subtotalEl = document.querySelector('[data-subtotal]');
    const totalEl = document.querySelector('[data-total]');
    const checkout = document.querySelector('[data-checkout]');
    const checkoutError = document.querySelector('[data-checkout-error]');
    const announcer = document.querySelector('[data-cart-announcer]');
    if (!list) return;

    try { gift.checked = localStorage.getItem(GIFT_KEY) === '1'; } catch (err) { /* 略過 */ } // eslint-disable-line no-restricted-properties -- 值是純字串 1／0，不是 JSON
    gift.addEventListener('change', () => {
      try { localStorage.setItem(GIFT_KEY, gift.checked ? '1' : '0'); } catch (err) { /* 略過 */ } // eslint-disable-line no-restricted-properties -- 值是純字串 1／0，不是 JSON
      announce(gift.checked ? '已加購禮物包裝（免費）' : '已取消禮物包裝');
    });

    const announce = (text) => {
      announcer.textContent = '';
      // 換一個 tick 再寫入，讓螢幕閱讀器確實播報
      setTimeout(() => { announcer.textContent = text; }, 30);
    };

    const el = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text != null) node.textContent = text;
      return node;
    };

    /** 依 pt-cart 重新繪製列表 */
    const render = (focusId, focusSelector) => {
      const cart = readCart();
      const unselected = readUnselected();
      filled.hidden = cart.length === 0;
      empty.hidden = cart.length !== 0;
      list.textContent = '';

      cart.forEach((item) => {
        const stock = stockOf(item.id);
        const label = `${item.name} ${item.variant}`.trim();
        const errorId = `cart-error-${item.id}`;

        const li = el('li', 'cart-item');
        li.dataset.id = item.id;

        const check = el('label', 'checkbox cart-item__check');
        const input = el('input');
        input.type = 'checkbox';
        input.checked = !unselected.has(item.id);
        input.dataset.selectItem = item.id;
        input.setAttribute('aria-label', `選取 ${label}`);
        const box = el('span', 'checkbox__box');
        box.setAttribute('aria-hidden', 'true');
        check.append(input, box);

        const info = el('div', 'cart-item__info');
        const figure = el('div', 'cart-item__image');
        const img = el('img');
        img.src = PT.url(item.image);
        img.alt = '';
        img.width = 360;
        img.height = 504;
        img.decoding = 'async';
        figure.append(img);
        const copy = el('div', 'cart-item__copy');
        copy.append(
          el('h3', 'cart-item__name', item.name),
          el('p', 'cart-item__meta'),
        );
        // 桌機、手機一致：容量 · 數量
        copy.lastChild.textContent = `${item.variant} · 數量 ${item.qty}`;
        const remove = el('button', 'cart-item__remove', '移除');
        remove.type = 'button';
        remove.dataset.remove = item.id;
        remove.setAttribute('aria-label', `移除 ${label}`);
        copy.append(remove);
        info.append(figure, copy);

        const price = el('p', 'cart-item__price');
        price.append(el('span', 'cart-item__price-label', '單價 '), document.createTextNode(formatPrice(item.price)));

        const stepperWrap = el('div', 'cart-item__qty');
        stepperWrap.append(el('span', 'cart-item__qty-label', '數量'));
        const stepper = el('div', 'quantity-stepper');
        stepper.setAttribute('role', 'group');
        stepper.setAttribute('aria-label', `${label} 數量`);
        const minus = el('button', 'quantity-stepper__btn', '−');
        minus.type = 'button';
        minus.dataset.step = '-1';
        minus.setAttribute('aria-label', `減少 ${label} 數量`);
        const output = el('output', 'quantity-stepper__value', String(item.qty));
        output.dataset.qty = '';
        output.setAttribute('aria-live', 'polite');
        const plus = el('button', 'quantity-stepper__btn', '+');
        plus.type = 'button';
        plus.dataset.step = '1';
        plus.setAttribute('aria-label', `增加 ${label} 數量`);
        stepper.append(minus, output, plus);
        stepperWrap.append(stepper);

        const error = el('p', 'cart-item__error');
        error.id = errorId;
        error.hidden = item.qty <= stock;
        if (item.qty > stock) {
          error.textContent = `目前庫存僅剩 ${stock} 件，請將數量減少至 ${stock} 件以內再結帳。`;
          stepper.setAttribute('aria-describedby', errorId);
        }

        li.append(check, info, price, stepperWrap, error);
        list.append(li);

        createStepper(stepper, {
          value: item.qty,
          max: Math.max(stock, item.qty),
          onChange: (value, step) => {
            const current = readCart();
            const target = current.find((c) => c.id === item.id);
            if (!target) return;
            target.qty = value;
            writeCart(current);
            render(item.id, `[data-step="${step}"]`);
            announce(`${label} 數量更新為 ${value}，商品小計 ${formatPrice(totals().subtotal)}`);
          },
          onLimit: (max) => {
            error.hidden = false;
            error.textContent = `庫存不足：${label} 目前最多可購買 ${max} 件。`;
            stepper.setAttribute('aria-describedby', errorId);
          },
        });
      });

      updateSummary();
      fitList();

      if (focusId) {
        const row = list.querySelector(`[data-id="${CSS.escape(focusId)}"]`);
        const target = row && (focusSelector ? row.querySelector(focusSelector) : null);
        if (target) target.focus();
      }
    };

    /* 桌機：商品清單在區塊內垂直捲動，訂單摘要留在原位。
       清單最高＝視窗底部扣掉清單上緣與下方留白；至少保留兩列商品的高度 */
    const desktop = window.matchMedia('(min-width: 1024px)');
    const fitList = () => {
      list.style.maxHeight = '';
      list.classList.remove('is-scrollable');
      list.removeAttribute('tabindex');
      list.removeAttribute('aria-label');
      if (!desktop.matches || filled.hidden) return;
      const rows = list.children;
      if (!rows.length) return;
      const top = list.getBoundingClientRect().top + window.scrollY;
      const section = list.closest('.cart-items');
      const below = parseFloat(getComputedStyle(section).paddingBottom) + parseFloat(getComputedStyle(document.querySelector('.cart-main')).paddingBottom);
      const twoRows = [...rows].slice(0, 2).reduce((h, r) => h + r.offsetHeight, 0);
      const max = Math.max(twoRows, Math.floor(window.innerHeight - top - below));
      if (list.scrollHeight <= max + 1) return;
      list.style.maxHeight = `${max}px`;
      list.classList.add('is-scrollable');
      // 可捲動區要能用鍵盤捲動
      list.tabIndex = 0;
      list.setAttribute('aria-label', '購物車商品清單（可捲動）');
    };
    let fitFrame = 0;
    const scheduleFit = () => { cancelAnimationFrame(fitFrame); fitFrame = requestAnimationFrame(fitList); };
    window.addEventListener('resize', scheduleFit);
    desktop.addEventListener('change', scheduleFit);
    // 字型載入後列高會變，再量一次
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleFit);

    const totals = () => {
      const cart = readCart();
      const unselected = readUnselected();
      const selected = cart.filter((i) => !unselected.has(i.id));
      const subtotal = selected.reduce((s, i) => s + i.price * i.qty, 0);
      const overStock = selected.some((i) => i.qty > stockOf(i.id));
      return { cart, selected, subtotal, overStock };
    };

    const updateSummary = () => {
      const { cart, selected, subtotal, overStock } = totals();
      selectedCount.textContent = String(selected.length);
      subtotalEl.textContent = formatPrice(subtotal);
      totalEl.textContent = formatPrice(subtotal);
      selectAll.checked = cart.length > 0 && selected.length === cart.length;
      selectAll.indeterminate = selected.length > 0 && selected.length < cart.length;

      let reason = '';
      if (!selected.length) reason = '請至少勾選一項商品再結帳';
      else if (overStock) reason = '請先調整商品數量';
      checkout.classList.toggle('is-disabled', Boolean(reason));
      checkout.setAttribute('aria-disabled', String(Boolean(reason)));
      checkout.textContent = reason && overStock ? '請先調整商品數量' : '前往結帳';
      checkoutError.hidden = !reason;
      checkoutError.textContent = reason ? `${reason}。` : '';
    };

    /* 勾選 */
    list.addEventListener('change', (e) => {
      const id = e.target.dataset.selectItem;
      if (!id) return;
      const set = readUnselected();
      if (e.target.checked) set.delete(id); else set.add(id);
      writeUnselected(set);
      updateSummary();
    });
    selectAll.addEventListener('change', () => {
      const set = selectAll.checked ? new Set() : new Set(readCart().map((i) => i.id));
      writeUnselected(set);
      list.querySelectorAll('[data-select-item]').forEach((box) => { box.checked = selectAll.checked; });
      updateSummary();
    });

    /* 移除 */
    list.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove]');
      if (!btn) return;
      const id = btn.dataset.remove;
      const cart = readCart();
      const index = cart.findIndex((i) => i.id === id);
      if (index < 0) return;
      const [removed] = cart.splice(index, 1);
      writeCart(cart);
      const set = readUnselected();
      set.delete(id);
      writeUnselected(set);
      const nextItem = cart[index] || cart[index - 1];
      render(nextItem ? nextItem.id : null, nextItem ? '[data-remove]' : null);
      announce(`已移除 ${removed.name} ${removed.variant}${cart.length ? '' : '，購物車目前沒有商品'}`);
      if (!nextItem) {
        const title = document.getElementById('cart-empty-title');
        title.setAttribute('tabindex', '-1');
        title.focus();
      }
    });

    // 保留共用購物車，只在本分頁保存本次結帳選品。
    checkout.addEventListener('click', (e) => {
      const { selected, overStock } = totals();
      if (!selected.length || overStock) {
        e.preventDefault();
        updateSummary();
        return;
      }
      if (PT.cart.startCheckout(selected)) return;
      e.preventDefault();
      checkoutError.hidden = false;
      checkoutError.textContent = '無法儲存結帳商品，請允許瀏覽器儲存資料後再試。';
    });

    const clearSelection = () => {
      try { sessionStorage.removeItem('pt-checkout-items'); } catch (err) { /* 儲存已停用 */ } // eslint-disable-line no-restricted-properties -- 既有寫法，待改用 PT.store
    };
    clearSelection();

    // 從結帳頁返回（bfcache）時重新整理
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) { clearSelection(); restoreLater(); render(); }
    });

    render();
  };

  /* ---------- 啟動 ---------- */
  restoreLater();
  updateBadge();
  window.addEventListener('storage', (e) => { if (e.key === CART_KEY) updateBadge(); });
  initCartPage();
})();
