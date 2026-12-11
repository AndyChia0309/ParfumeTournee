/* =========================================================
   香水夢遊 Parfum Tournée — shop 組（product-lazy-day.html / cart.html）

   【商品資料（shop 組定義，其他組請以此為準）】
   ┌──────────────────┬──────────┬─────────┬────────┬────────────────────────────────────────┐
   │ id               │ name     │ variant │ price  │ image（可直接用於 <img src>）           │
   ├──────────────────┼──────────┼─────────┼────────┼────────────────────────────────────────┤
   │ lazy-day-50ml    │ 白日慵懶 │ 50 ml   │ 999    │ assets/images/shop/lazy-day-thumb.webp │
   │ lazy-day-100ml   │ 白日慵懶 │ 100 ml  │ 1599   │ assets/images/shop/lazy-day-thumb.webp │
   └──────────────────┴──────────┴─────────┴────────┴────────────────────────────────────────┘
   價格為新台幣整數，取自 Figma「白日慵懶」商品頁（50 ml NT$ 999／100 ml NT$ 1,599）。

   【localStorage】（全部以 try/catch 包起來）
   - pt-cart              共用約定：[{ id, name, variant, price, qty, image }]
   - pt-cart-unselected   shop 組自用：購物車頁「未勾選」的商品 id 陣列
   - pt-cart-later        shop 組自用：前往結帳時，未勾選的商品暫存在這裡，
                          pt-cart 只留下勾選的商品；回到 shop 頁面時會合併回 pt-cart。
   - pt-gift-wrap         shop 組自用："1" 表示勾選「加購禮物包裝」（免費），checkout 組可選擇性讀取。
   ========================================================= */
(() => {
  'use strict';

  const viewer = document.querySelector('.product-hero-bottle iframe');
  if (viewer) {
    function showViewer(event) {
      if (event.source !== viewer.contentWindow || event.origin !== location.origin ||
          event.data !== 'parfum-viewer-ready') return;
      viewer.removeAttribute('inert');
      viewer.previousElementSibling.hidden = true;
      window.removeEventListener('message', showViewer);
    }
    window.addEventListener('message', showViewer);

    // 3D 檢視器約 730KB：等首屏內容載完、瀏覽器空閒時在背景載入，不和首屏搶頻寬；
    // 若使用者在那之前就捲近展示區，立刻開始載入。載入完成前先顯示靜態瓶身圖。
    let viewerObserver;
    const loadViewer = () => {
      if (viewerObserver) viewerObserver.disconnect();
      if (!viewer.src) viewer.src = viewer.dataset.viewerSrc;
    };
    const loadWhenIdle = () => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(loadViewer, { timeout: 2000 });
      else window.setTimeout(loadViewer, 200);
    };
    if (document.readyState === 'complete') loadWhenIdle();
    else window.addEventListener('load', loadWhenIdle, { once: true });
    if ('IntersectionObserver' in window) {
      viewerObserver = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadViewer();
      }, { rootMargin: '100% 0px' });
      viewerObserver.observe(viewer);
    }
  }

  const CART_KEY = 'pt-cart';
  const UNSELECTED_KEY = 'pt-cart-unselected';
  const LATER_KEY = 'pt-cart-later';
  const GIFT_KEY = 'pt-gift-wrap';
  const THUMB = 'assets/images/shop/lazy-day-thumb.webp';

  const PRODUCTS = {
    'lazy-day-50ml': { id: 'lazy-day-50ml', name: '白日慵懶', nameEn: 'Lazy in the Day time', variant: '50 ml', price: 999, stock: 10, image: THUMB },
    'lazy-day-100ml': { id: 'lazy-day-100ml', name: '白日慵懶', nameEn: 'Lazy in the Day time', variant: '100 ml', price: 1599, stock: 10, image: THUMB },
  };
  const VARIANT_TO_ID = { '50ml': 'lazy-day-50ml', '100ml': 'lazy-day-100ml' };
  const DEFAULT_STOCK = 10;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const formatPrice = (n) => `NT$ ${Number(n || 0).toLocaleString('en-US')}`;
  const stockOf = (id) => (PRODUCTS[id] ? PRODUCTS[id].stock : DEFAULT_STOCK);

  /* ---------- 儲存工具 ---------- */
  const readJSON = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const value = JSON.parse(raw);
      return value ?? fallback;
    } catch (err) {
      return fallback;
    }
  };
  const writeJSON = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  };
  const removeKey = (key) => {
    try { localStorage.removeItem(key); } catch (err) { /* 無法存取時略過 */ }
  };

  /** 整理購物車資料：過濾格式錯誤的項目、合併重複 id、數量至少 1 */
  const normalize = (list) => {
    if (!Array.isArray(list)) return [];
    const map = new Map();
    list.forEach((raw) => {
      if (!raw || typeof raw.id !== 'string') return;
      const known = PRODUCTS[raw.id];
      const qty = Math.max(1, parseInt(raw.qty, 10) || 1);
      const item = {
        id: raw.id,
        name: String(raw.name || (known && known.name) || '商品'),
        variant: String(raw.variant || (known && known.variant) || ''),
        price: Math.max(0, parseInt(raw.price, 10) || (known && known.price) || 0),
        qty,
        image: String(raw.image || (known && known.image) || THUMB),
      };
      if (map.has(item.id)) map.get(item.id).qty += qty;
      else map.set(item.id, item);
    });
    return [...map.values()];
  };

  const readCart = () => normalize(readJSON(CART_KEY, []));
  const writeCart = (items) => {
    const ok = writeJSON(CART_KEY, normalize(items));
    updateBadge();
    return ok;
  };
  const readUnselected = () => {
    const list = readJSON(UNSELECTED_KEY, []);
    return new Set(Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []);
  };
  const writeUnselected = (set) => {
    if (set.size) writeJSON(UNSELECTED_KEY, [...set]);
    else removeKey(UNSELECTED_KEY);
  };

  /** 前往結帳時暫存的「未勾選商品」合併回購物車 */
  const restoreLater = () => {
    const later = normalize(readJSON(LATER_KEY, []));
    if (!later.length) { removeKey(LATER_KEY); return; }
    const cart = readCart();
    later.forEach((item) => {
      const found = cart.find((c) => c.id === item.id);
      if (found) found.qty += item.qty;
      else cart.push(item);
    });
    writeCart(cart);
    removeKey(LATER_KEY);
  };

  /* ---------- 頁首購物車徽章 ---------- */
  function updateBadge() {
    // 徽章顯示「幾項商品」：同一容量不論幾瓶都算 1 項（50 ml × 2 → 1；再加 100 ml × 2 → 2）
    const count = readCart().filter((item) => item.qty > 0).length;
    document.querySelectorAll('[data-cart-badge]').forEach((badge) => {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
    });
    document.querySelectorAll('[data-cart-link]').forEach((link) => {
      link.setAttribute('aria-label', count ? `購物車（${count} 項商品）` : '購物車（目前沒有商品）');
    });
  }

  /* ---------- 數量選擇器（Shop / QuantityStepper） ---------- */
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

  /* =========================================================
     商品頁
     ========================================================= */
  let drawerRefresh = () => {};
  const initProductPage = () => {
    /* 圖庫：點縮圖切換大圖 */
    const gallery = document.querySelector('[data-gallery]');
    if (gallery) {
      const mainImg = gallery.querySelector('[data-gallery-main]');
      const mainSource = gallery.querySelector('[data-gallery-main-source]');
      const thumbs = [...gallery.querySelectorAll('[data-gallery-thumb]')];
      const select = (thumb) => {
        thumbs.forEach((t) => {
          const current = t === thumb;
          t.classList.toggle('is-current', current);
          t.setAttribute('aria-current', String(current));
        });
        mainSource.srcset = thumb.dataset.avif;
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
    }

    /* 選購表單：容量、數量、加入購物車 */
    const form = document.querySelector('[data-product-form]');
    if (form) {
      const hint = form.querySelector('[data-qty-hint]');
      const amount = form.querySelector('[data-product-amount]');
      const currentId = () => VARIANT_TO_ID[form.querySelector('input[name="variant"]:checked').value];
      const refreshPrice = () => {
        const product = PRODUCTS[currentId()];
        amount.textContent = formatPrice(product.price);
      };
      const inCart = (id) => (readCart().find((i) => i.id === id) || { qty: 0 }).qty;
      const remaining = (id) => Math.max(0, stockOf(id) - inCart(id));
      const setHint = (text) => {
        hint.textContent = text;
        hint.classList.toggle('is-visible', Boolean(text));
      };
      const stepper = createStepper(form.querySelector('[data-stepper]'), {
        value: 1,
        max: Math.max(1, remaining(currentId())),
        onChange: () => setHint(''),
        onLimit: (max) => setHint(`庫存不足：此容量目前最多可再加入 ${max} 件。`),
      });
      const refreshLimit = () => {
        const left = remaining(currentId());
        stepper.setMax(Math.max(1, left));
        setHint(left === 0 ? '此容量已達購物車上限（每項最多 10 件），可到購物車調整數量。' : '');
      };
      form.addEventListener('change', (e) => {
        if (e.target.name !== 'variant') return;
        refreshPrice();
        refreshLimit();
      });
      refreshPrice();
      refreshLimit();
      window.addEventListener('pageshow', (e) => {
        if (e.persisted) refreshPrice();
      });
      drawerRefresh = refreshLimit;

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const id = currentId();
        const product = PRODUCTS[id];
        const left = remaining(id);
        if (left === 0) {
          setHint('此容量已達購物車上限（每項最多 10 件），可到購物車調整數量。');
          return;
        }
        const qty = Math.min(stepper.value, left);
        const cart = readCart();
        const found = cart.find((i) => i.id === id);
        if (found) found.qty += qty;
        else cart.push({ id, name: product.name, variant: product.variant, price: product.price, qty, image: product.image });
        if (!writeCart(cart)) {
          setHint('目前無法儲存購物車（瀏覽器可能封鎖了儲存空間），請稍後再試。');
          return;
        }
        stepper.set(1);
        refreshLimit();
        drawer.open(form.querySelector('.add-to-cart'), `已加入 ${product.name} ${product.variant} × ${qty}`);
      });
    }

    drawer.onChange = () => drawerRefresh();
    initAccordion();
    initTimeline();
    initReviews();
  };

  /* ---------- 側邊購物車：共用元件在 js/cart-drawer.js（需先於本檔載入） ---------- */
  const drawer = window.PTCartDrawer || { onChange: null, open() {} };

  /* ---------- 手風琴（Product / Accordion） ---------- */
  const initAccordion = () => {
    document.querySelectorAll('[data-accordion] .accordion-trigger').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const panel = document.getElementById(trigger.getAttribute('aria-controls'));
        const open = trigger.getAttribute('aria-expanded') !== 'true';
        trigger.setAttribute('aria-expanded', String(open));
        panel.hidden = !open;
      });
    });
  };

  /* ---------- 香調時間軸：捲動淡入＋中央線延伸 ---------- */
  const initTimeline = () => {
    const root = document.querySelector('[data-scent-timeline]');
    if (!root) return;
    const items = [...root.querySelectorAll('[data-scent-item]')];
    const progress = root.querySelector('[data-timeline-progress]');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      items.forEach((item) => item.classList.add('is-visible'));
      if (progress) progress.style.transform = 'scaleY(1)';
      return;
    }
    root.classList.add('is-animated');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target); // 已出現的不再隱藏
        }
      });
    }, { threshold: 0.6 });
    items.forEach((item) => io.observe(item));

    const body = root.querySelector('.scent-timeline-body');
    let ticking = false;
    const update = () => {
      ticking = false;
      const rect = body.getBoundingClientRect();
      const anchor = window.innerHeight * 0.6;
      const ratio = Math.min(1, Math.max(0, (anchor - rect.top) / rect.height));
      progress.style.transform = `scaleY(${ratio.toFixed(3)})`;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  };

  /* ---------- 評論輪播 ---------- */
  const initReviews = () => {
    const track = document.querySelector('[data-review-track]');
    if (!track) return;
    const prev = document.querySelector('[data-review-prev]');
    const next = document.querySelector('[data-review-next]');
    const thumb = document.querySelector('[data-review-thumb]');
    const step = () => {
      const card = track.querySelector('li');
      const gap = parseFloat(getComputedStyle(track).columnGap) || 24;
      return card ? card.getBoundingClientRect().width + gap : 300;
    };
    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      const pos = track.scrollLeft;
      if (prev) prev.disabled = pos <= 2;
      if (next) next.disabled = pos >= max - 2;
      if (thumb) {
        const visible = track.clientWidth / track.scrollWidth;
        thumb.style.width = `${Math.min(100, visible * 100)}%`;
        thumb.style.transform = `translateX(${max > 0 ? (pos / max) * ((1 / visible) - 1) * 100 : 0}%)`;
      }
    };
    const behavior = reduceMotion ? 'auto' : 'smooth';
    if (prev) prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior }));
    if (next) next.addEventListener('click', () => track.scrollBy({ left: step(), behavior }));
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  };

  /* =========================================================
     購物車頁
     ========================================================= */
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

    try { gift.checked = localStorage.getItem(GIFT_KEY) === '1'; } catch (err) { /* 略過 */ }
    gift.addEventListener('change', () => {
      try { localStorage.setItem(GIFT_KEY, gift.checked ? '1' : '0'); } catch (err) { /* 略過 */ }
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
        const known = PRODUCTS[item.id];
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
        img.src = item.image;
        img.alt = '';
        img.width = 360;
        img.height = 504;
        img.decoding = 'async';
        figure.append(img);
        const copy = el('div', 'cart-item__copy');
        copy.append(
          el('h3', 'cart-item__name', item.name),
          el('p', 'cart-item__meta', `${known ? known.nameEn + ' · ' : ''}${item.variant}`),
        );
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

      if (focusId) {
        const row = list.querySelector(`[data-id="${CSS.escape(focusId)}"]`);
        const target = row && (focusSelector ? row.querySelector(focusSelector) : null);
        if (target) target.focus();
      }
    };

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

    /* 前往結帳：只帶走勾選的商品，未勾選的先暫存 */
    checkout.addEventListener('click', (e) => {
      const { cart, selected } = totals();
      if (checkout.getAttribute('aria-disabled') === 'true') {
        e.preventDefault();
        checkoutError.hidden = false;
        return;
      }
      const later = cart.filter((i) => !selected.includes(i));
      if (later.length) {
        writeJSON(LATER_KEY, later);
        writeCart(selected);
        writeUnselected(new Set(later.map((i) => i.id)));
      }
    });

    // 從結帳頁返回（bfcache）時重新整理
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) { restoreLater(); render(); }
    });

    render();
  };

  /* ---------- 啟動 ---------- */
  restoreLater();
  updateBadge();
  window.addEventListener('storage', (e) => { if (e.key === CART_KEY) updateBadge(); });

  const page = document.body.dataset.shopPage;
  if (page === 'product') initProductPage();
  if (page === 'cart') initCartPage();
})();

/* ---------- 商品頁區塊導覽 ---------- */
(() => {
  const links = [...document.querySelectorAll('.section-nav-list a[href^="#"]')];
  if (!links.length) return;

  const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
  const descending = sections.slice().reverse();
  let activeSection;
  let frame = 0;

  const update = () => {
    frame = 0;
    const readingLine = window.innerHeight * 0.25;
    const section = descending.find((item) => item.getBoundingClientRect().top <= readingLine) ?? sections[0];
    if (section === activeSection) return;

    activeSection = section;
    links.forEach((link, index) => {
      const current = sections[index] === section;
      link.classList.toggle('is-active', current);
      if (current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };

  const scheduleUpdate = () => {
    if (!frame) frame = window.requestAnimationFrame(update);
  };

  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  update();
})();

/* ---------- 前往購買區（主視覺「立即選購」、手機版固定購買列） ---------- */
(() => {
  const buy = document.getElementById('buy');
  if (!buy) return;
  // 點擊後捲到購買區，並把焦點移到容量選項，方便接著選擇
  document.querySelectorAll('[data-buy-link]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      buy.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
      const first = buy.querySelector('input[name="variant"]:checked') || buy.querySelector('input, button');
      if (first) first.focus({ preventScroll: true });
      history.replaceState(null, '', '#buy');
    });
  });
})();

/* ---------- 手機版固定購買列 ---------- */
(() => {
  const bar = document.querySelector('[data-buy-bar]');
  if (!bar || !('IntersectionObserver' in window)) return;
  const cta = bar.querySelector('[data-buy-bar-cta]');
  const watched = {
    hero: document.querySelector('.product-hero'),
    buy: document.getElementById('buy'),
    footer: document.querySelector('.site-footer'),
  };
  const inView = { hero: true, buy: false, footer: false };
  const update = () => {
    const show = !inView.hero && !inView.buy && !inView.footer;
    bar.classList.toggle('is-visible', show);
    bar.setAttribute('aria-hidden', show ? 'false' : 'true');
    cta.tabIndex = show ? 0 : -1;
  };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const key = Object.keys(watched).find((k) => watched[k] === entry.target);
      if (key) inView[key] = entry.isIntersecting;
    });
    update();
  });
  Object.values(watched).forEach((el) => el && io.observe(el));

  /* ---------- 品牌影片：關閉下載 ----------
     控制列的下載鈕由 controlslist="nodownload" 隱藏；這裡再關掉影片上的右鍵選單（另存影片） */
  const film = document.querySelector('.film-video');
  if (film) {
    film.addEventListener('contextmenu', (e) => e.preventDefault());
  }
})();
