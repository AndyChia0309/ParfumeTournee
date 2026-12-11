/* =========================================================
   香水夢遊 Parfum Tournée — 數量選擇器（Shop / QuantityStepper）
   商品頁、購物車頁、側邊購物車共用。需先載入 js/core/cart-store.js。
   ========================================================= */
(() => {
  'use strict';

  const { DEFAULT_STOCK } = PT.cart;

  /**
   * @param {HTMLElement} root  .quantity-stepper
   * @param {object} opts { value, max, onChange(value), onLimit(), hint }
   */
  const createStepper = (root, opts) => {
    const minus = root.querySelector('[data-step="-1"]');
    const plus = root.querySelector('[data-step="1"]');
    const output = root.querySelector('[data-qty]');
    let value = opts.value || 1;
    let max = opts.max || DEFAULT_STOCK;
    const render = () => {
      output.textContent = String(value);
      output.value = String(value);
      minus.setAttribute('aria-disabled', String(value <= 1));
      minus.classList.toggle('is-limit', value <= 1);
      plus.setAttribute('aria-disabled', String(value >= max));
      plus.classList.toggle('is-limit', value >= max);
    };
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-step]');
      if (!btn) return;
      const step = Number(btn.dataset.step);
      if (step < 0 && value <= 1) return;
      if (step > 0 && value >= max) {
        if (opts.onLimit) opts.onLimit(max);
        return;
      }
      value = Math.min(max, Math.max(1, value + step));
      render();
      if (opts.onChange) opts.onChange(value, step);
    });
    render();
    return {
      get value() { return value; },
      set(v) { value = Math.min(max, Math.max(1, v)); render(); },
      setMax(m) { max = m; if (value > max) value = Math.max(1, max); render(); },
    };
  };

  window.PT.createStepper = createStepper;
})();
