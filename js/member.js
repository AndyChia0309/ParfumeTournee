/* =========================================================
   香水夢遊 Parfum Tournée — 會員頁互動（純前端示意）
   localStorage 約定：
   - pt-user：{ name, email }（登入狀態；登出即刪除；絕不存密碼）
   - pt-orders：訂單陣列（由 checkout 組寫入，本頁只讀取）
   - pt-members：{ [email]: { name, phone } }（member 組自用：記住註冊過的姓名與手機，不含密碼）
   - pt-addresses：{ [email]: [{ id, name, phone, city, zip, line, isDefault }] }（member 組自用）
   ========================================================= */
(() => {
  'use strict';

  /* ---------- localStorage 工具 ---------- */
  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (err) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (err) {
        return false;
      }
    },
    remove(key) {
      try { localStorage.removeItem(key); } catch (err) { /* 忽略 */ }
    },
  };

  const getUser = () => {
    const user = store.get('pt-user', null);
    return user && typeof user === 'object' && user.email ? user : null;
  };
  const setUser = (name, email) => store.set('pt-user', { name, email });
  const getMembers = () => {
    const m = store.get('pt-members', {});
    return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  };
  const saveMember = (email, data) => {
    const members = getMembers();
    members[email] = { ...(members[email] || {}), ...data };
    store.set('pt-members', members);
  };

  const page = document.body.dataset.memberPage;

  /* ---------- 會員中心：未登入先導向登入頁 ---------- */
  if (page === 'account' && !getUser()) {
    window.location.replace('login.html?next=account');
    return;
  }

  /* ---------- 共用：escape 文字，避免把資料當 HTML ---------- */
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

  /* 頁首手機選單：統一由 js/site-header.js 處理 */

  // 已登入時，頁首的會員圖示改連會員中心
  if (getUser()) {
    document.querySelectorAll('[data-member-link]').forEach((a) => a.setAttribute('href', 'account.html'));
  }

  /* =========================================================
     表單驗證
     ========================================================= */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHONE_RE = /^09\d{8}$/;
  const ZIP_RE = /^\d{3}(\d{2,3})?$/;
  const MIN_PASSWORD = 8;

  const rules = {
    name: (v) => (!v.trim() ? '請輸入姓名。' : v.trim().length > 40 ? '姓名最多 40 個字，請縮短後再送出。' : ''),
    email: (v) => {
      const s = v.trim();
      if (!s) return '請輸入電子郵件。';
      if (!EMAIL_RE.test(s)) return '電子郵件格式不正確，請輸入像 name@example.com 的格式（需包含 @ 與網域）。';
      return '';
    },
    loginPassword: (v) => (!v ? '請輸入密碼。' : ''),
    newPassword: (v) => {
      if (!v) return '請設定密碼。';
      if (v.length < MIN_PASSWORD) return `密碼至少需要 ${MIN_PASSWORD} 個字元，目前只有 ${v.length} 個，請再補上 ${MIN_PASSWORD - v.length} 個字元。`;
      if (/\s/.test(v)) return '密碼不能包含空白，請移除空白字元。';
      return '';
    },
    phoneOptional: (v) => {
      const s = v.replace(/[\s-]/g, '');
      if (!s) return '';
      return PHONE_RE.test(s) ? '' : '手機號碼格式不正確，請輸入 09 開頭的 10 位數字，例如 0912345678。';
    },
    phone: (v) => {
      const s = v.replace(/[\s-]/g, '');
      if (!s) return '請輸入手機號碼。';
      return PHONE_RE.test(s) ? '' : '手機號碼格式不正確，請輸入 09 開頭的 10 位數字，例如 0912345678。';
    },
    city: (v) => (!v.trim() ? '請輸入縣市與地區，例如「台北市大安區」。' : ''),
    zip: (v) => {
      const s = v.trim();
      if (!s) return '請輸入郵遞區號。';
      return ZIP_RE.test(s) ? '' : '郵遞區號請輸入 3、5 或 6 位數字，例如 106。';
    },
    line: (v) => (!v.trim() ? '請輸入街道、門牌與樓層等詳細地址。' : ''),
  };

  const fieldOf = (input) => input.closest('.form-field');
  const errorOf = (input) => document.getElementById(`${input.id}-error`);

  const showError = (input, message) => {
    const field = fieldOf(input);
    const error = errorOf(input);
    if (message) {
      input.setAttribute('aria-invalid', 'true');
      field.classList.add('form-field--error');
      error.textContent = message;
      error.hidden = false;
    } else {
      input.removeAttribute('aria-invalid');
      field.classList.remove('form-field--error');
      error.textContent = '';
      error.hidden = true;
    }
  };

  /**
   * 綁定表單驗證：config = { inputId: validatorFn(value, form) }
   * - 離開欄位（blur）且有輸入過才檢查；已顯示錯誤時，輸入即時重新檢查（修正後即時移除）
   * - 送出時全部檢查，焦點移到第一個錯誤欄位
   */
  const bindValidation = (form, config, onValid) => {
    const entries = Object.entries(config).map(([id, fn]) => [document.getElementById(id), fn]);
    const check = (input, fn) => {
      const message = fn(input.value, form);
      showError(input, message);
      return !message;
    };
    entries.forEach(([input, fn]) => {
      input.addEventListener('blur', () => { if (input.value !== '' || input.dataset.touched) check(input, fn); });
      input.addEventListener('input', () => {
        input.dataset.touched = '1';
        if (input.getAttribute('aria-invalid') === 'true') check(input, fn);
        // 確認密碼：主密碼變動時同步重新檢查
        if (input.dataset.pairs) {
          const other = document.getElementById(input.dataset.pairs);
          if (other && other.value) check(other, config[other.id]);
        }
      });
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let firstInvalid = null;
      entries.forEach(([input, fn]) => {
        if (!check(input, fn) && !firstInvalid) firstInvalid = input;
      });
      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }
      onValid();
    });
    form.addEventListener('reset', () => {
      entries.forEach(([input]) => { showError(input, ''); delete input.dataset.touched; });
    });
  };

  /* ---------- 密碼顯示 / 隱藏 ---------- */
  document.querySelectorAll('.password-toggle').forEach((btn) => {
    const input = document.getElementById(btn.getAttribute('aria-controls'));
    btn.addEventListener('click', () => {
      const show = btn.getAttribute('aria-pressed') !== 'true';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-pressed', String(show));
      btn.setAttribute('aria-label', show ? '隱藏密碼' : '顯示密碼');
      btn.textContent = show ? '隱藏' : '顯示';
    });
  });

  const nextUrl = () => {
    const next = new URLSearchParams(window.location.search).get('next');
    // 只允許站內固定頁面，避免開放式導向
    const allowed = { account: 'account.html', checkout: 'checkout.html', cart: 'cart.html' };
    return allowed[next] || 'account.html';
  };

  const showAlert = (el, message) => {
    if (!el) return;
    el.textContent = message;
    el.hidden = !message;
  };

  /* =========================================================
     登入
     ========================================================= */
  if (page === 'login') {
    const form = document.getElementById('login-form');
    const alertEl = document.getElementById('login-alert');
    const params = new URLSearchParams(window.location.search);
    if (params.get('next') === 'account') {
      showAlert(alertEl, '請先登入會員，才能查看會員中心。');
    } else if (params.get('loggedout') === '1') {
      alertEl.classList.add('form-alert--success');
      showAlert(alertEl, '你已成功登出。');
      alertEl.setAttribute('role', 'status');
    }
    bindValidation(form, {
      'login-email': rules.email,
      'login-password': rules.loginPassword,
    }, () => {
      const email = document.getElementById('login-email').value.trim().toLowerCase();
      const known = getMembers()[email];
      // 示意：沒有後端，不驗證密碼是否正確；姓名取自註冊資料，沒有就用信箱帳號名稱
      const name = (known && known.name) || email.split('@')[0];
      if (!setUser(name, email)) {
        alertEl.classList.remove('form-alert--success');
        showAlert(alertEl, '瀏覽器無法儲存登入狀態（可能關閉了網站資料儲存），請允許後再試一次。');
        return;
      }
      window.location.href = nextUrl();
    });
  }

  /* =========================================================
     建立帳戶
     ========================================================= */
  if (page === 'register') {
    const form = document.getElementById('register-form');
    const alertEl = document.getElementById('register-alert');
    const password = document.getElementById('register-password');
    password.dataset.pairs = 'register-confirm';
    bindValidation(form, {
      'register-name': rules.name,
      'register-email': (v) => {
        const base = rules.email(v);
        if (base) return base;
        return getMembers()[v.trim().toLowerCase()] ? '這個電子郵件已經註冊過，請直接登入，或改用其他電子郵件。' : '';
      },
      'register-password': rules.newPassword,
      'register-confirm': (v) => {
        if (!v) return '請再輸入一次密碼，以確認沒有打錯。';
        return v !== password.value ? '兩次輸入的密碼不一致，請重新輸入確認密碼。' : '';
      },
    }, () => {
      const name = document.getElementById('register-name').value.trim();
      const email = document.getElementById('register-email').value.trim().toLowerCase();
      saveMember(email, { name });
      // 只存姓名與 email，不存密碼
      if (!setUser(name, email)) {
        showAlert(alertEl, '瀏覽器無法儲存登入狀態（可能關閉了網站資料儲存），請允許後再試一次。');
        return;
      }
      window.location.href = 'account.html';
    });
  }

  /* =========================================================
     重設密碼（示意：不會真的寄信）
     ========================================================= */
  if (page === 'reset') {
    const form = document.getElementById('reset-form');
    const sent = document.getElementById('reset-sent');
    const section = document.getElementById('reset-section');
    const title = document.getElementById('reset-title');
    const titleEn = document.getElementById('reset-title-en');
    const back = document.getElementById('reset-back');
    const prefill = getUser();
    if (prefill) document.getElementById('reset-email').value = prefill.email;

    bindValidation(form, { 'reset-email': rules.email }, () => {
      const email = document.getElementById('reset-email').value.trim();
      form.hidden = true;
      section.classList.add('member-auth-content--sent');
      titleEn.textContent = 'Check Your Inbox';
      title.textContent = '已送出重設申請';
      sent.innerHTML = `<p class="reset-sent-text">已寄出重設信到 <strong>${esc(email)}</strong>。<br>請在 30 分鐘內點擊信中的連結設定新密碼；若沒有收到，請檢查垃圾郵件匣。</p>`;
      back.className = 'button button--primary button--block';
      title.focus();
    });
  }

  /* =========================================================
     會員中心
     ========================================================= */
  if (page === 'account') {
    const user = getUser();

    /* ---------- 分頁（tabs，可鍵盤操作） ---------- */
    const tabs = [...document.querySelectorAll('[role="tab"]')];
    const hashMap = { profile: 'tab-profile', orders: 'tab-orders', addresses: 'tab-addresses', payments: 'tab-payments' };

    const reduceMotionTabs = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const selectTab = (tab, { focusTab = false, focusHeading = false, updateHash = true } = {}) => {
      tabs.forEach((t) => {
        const selected = t === tab;
        t.setAttribute('aria-selected', String(selected));
        t.tabIndex = selected ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !selected;
      });
      // 手機版分頁為水平捲動列：把選到的分頁捲進可視範圍
      const list = tab.parentElement;
      if (list.scrollWidth > list.clientWidth) {
        const left = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
        list.scrollTo({ left, behavior: reduceMotionTabs ? 'auto' : 'smooth' });
      }
      // 桌機版內容區自己捲動：換分頁時回到最上方
      const panels = document.querySelector('.member-panels');
      if (panels) panels.scrollTop = 0;
      if (focusTab) tab.focus({ preventScroll: true });
      if (focusHeading) {
        const heading = document.getElementById(tab.getAttribute('aria-controls')).querySelector('.member-heading__zh');
        heading && heading.focus({ preventScroll: true });
      }
      if (updateHash) {
        const key = Object.keys(hashMap).find((k) => hashMap[k] === tab.id);
        history.replaceState(null, '', `#${key}`);
      }
    };

    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', (e) => {
        let target = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') target = tabs[(i + 1) % tabs.length];
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') target = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === 'Home') target = tabs[0];
        else if (e.key === 'End') target = tabs[tabs.length - 1];
        if (target) {
          e.preventDefault();
          selectTab(target, { focusTab: true });
        }
      });
    });

    const fromHash = () => {
      const id = hashMap[window.location.hash.slice(1)];
      if (id) selectTab(document.getElementById(id), { updateHash: false });
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);

    /* ---------- 登出 ---------- */
    document.getElementById('logout-button').addEventListener('click', () => {
      store.remove('pt-user');
      window.location.href = 'index.html';
    });

    // 手機版：登出移到頁面內容最下方；實際搬動 DOM，讓鍵盤與螢幕報讀的順序和畫面一致
    const logoutBlock = document.querySelector('.member-sidebar__footer');
    const sidebarInner = document.querySelector('.member-sidebar__inner');
    const accountLayout = document.querySelector('.member-account');
    const mobileQuery = window.matchMedia('(max-width: 1023px)');
    const placeLogout = () => {
      if (!logoutBlock || !sidebarInner || !accountLayout) return;
      if (mobileQuery.matches) accountLayout.append(logoutBlock);
      else sidebarInner.append(logoutBlock);
      logoutBlock.classList.toggle('member-sidebar__footer--bottom', mobileQuery.matches);
    };
    placeLogout();
    mobileQuery.addEventListener('change', placeLogout);

    /* ---------- 個人資料 ---------- */
    const profileForm = document.getElementById('profile-form');
    const profileStatus = document.getElementById('profile-status');
    const profileDefaultMsg = profileStatus.textContent;
    const nameInput = document.getElementById('profile-name');
    const phoneInput = document.getElementById('profile-phone');
    const emailInput = document.getElementById('profile-email');

    const fillProfile = () => {
      const current = getUser();
      const member = getMembers()[current.email] || {};
      nameInput.value = current.name || '';
      emailInput.value = current.email || '';
      phoneInput.value = member.phone || '';
    };
    fillProfile();
    profileForm.addEventListener('reset', (e) => {
      // reset 事件後再回填目前資料，等同「取消變更」
      setTimeout(() => {
        fillProfile();
        profileStatus.textContent = '已取消變更，資料恢復為上次儲存的內容。';
      }, 0);
    });
    bindValidation(profileForm, {
      'profile-name': rules.name,
      'profile-phone': rules.phoneOptional,
      'profile-email': rules.email,
    }, () => {
      const oldEmail = getUser().email;
      const name = nameInput.value.trim();
      const email = emailInput.value.trim().toLowerCase();
      const phone = phoneInput.value.replace(/[\s-]/g, '');
      const members = getMembers();
      if (email !== oldEmail && members[oldEmail]) {
        members[email] = members[oldEmail];
        delete members[oldEmail];
        store.set('pt-members', members);
        const addresses = store.get('pt-addresses', {});
        if (addresses && addresses[oldEmail]) {
          addresses[email] = addresses[oldEmail];
          delete addresses[oldEmail];
          store.set('pt-addresses', addresses);
        }
      }
      saveMember(email, { name, phone });
      setUser(name, email);
      profileStatus.textContent = '已儲存變更。';
      setTimeout(() => { if (profileStatus.textContent === '已儲存變更。') profileStatus.textContent = profileDefaultMsg; }, 6000);
    });

    /* ---------- 訂單紀錄 ---------- */
    const STATUS_CLASS = {
      待付款: 'unpaid',
      處理中: 'processing',
      已出貨: 'processing',
      配送中: 'processing',
      已取消: 'cancelled',
      已送達: 'delivered',
      已完成: 'delivered',
    };
    const FALLBACK_THUMB = 'assets/images/member/order-product-thumb.webp';
    const money = (n) => `NT$ ${Number(n || 0).toLocaleString('en-US')}`;
    const formatDate = (d) => String(d || '').slice(0, 10).replace(/-/g, '/');
    const safeImage = (src) => {
      // 只接受站內相對路徑，避免載入外部或 javascript: 網址
      if (typeof src !== 'string' || !src || /^[a-z]+:|^\/\//i.test(src)) return FALLBACK_THUMB;
      return src;
    };
    const shippingRows = (shipping) => {
      if (!shipping || typeof shipping !== 'object') return '';
      const labels = {
        name: '收件人', recipient: '收件人', phone: '手機', email: '電子郵件', method: '配送方式',
        city: '縣市', district: '地區', zip: '郵遞區號', address: '地址', store: '取貨門市', note: '備註',
      };
      return Object.entries(shipping)
        .filter(([, v]) => typeof v === 'string' || typeof v === 'number')
        .map(([k, v]) => `<dt>${esc(labels[k] || k)}</dt><dd>${esc(v)}</dd>`)
        .join('');
    };

    const historyEl = document.getElementById('order-history');
    const renderOrders = () => {
      let orders = store.get('pt-orders', []);
      if (!Array.isArray(orders)) orders = [];
      orders = orders.filter((o) => o && typeof o === 'object');

      if (!orders.length) {
        historyEl.innerHTML = `
          <div class="member-empty">
            <p class="member-empty__title">目前還沒有訂單</p>
            <p class="member-empty__text">完成結帳後，訂單會自動出現在這裡，<br>你可以隨時回來查看付款與配送進度。</p>
            <span class="member-empty__rule" aria-hidden="true"></span>
            <a class="button button--primary" href="product-lazy-day.html">選購白日慵懶</a>
          </div>`;
        return;
      }

      // 新的訂單排前面（依日期，相同日期保留後寫入者在前）
      const sorted = orders.map((o, i) => [o, i])
        .sort((a, b) => String(b[0].date || '').localeCompare(String(a[0].date || '')) || b[1] - a[1])
        .map(([o]) => o);

      const rows = sorted.map((order, idx) => {
        const items = Array.isArray(order.items) ? order.items : [];
        const first = items[0] || {};
        const totalQty = items.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
        const name = first.name ? `${first.name}${items.length > 1 ? ` 等 ${items.length} 項` : ''}` : '香水訂單';
        const status = order.status || '處理中';
        const statusClass = STATUS_CLASS[status] || 'processing';
        const total = order.total ?? items.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 0), 0);
        const detailId = `order-detail-${idx}`;
        const itemList = items.map((it) => `
                  <li><span>${esc(it.name || '商品')}${it.variant ? `｜${esc(it.variant)}` : ''} × ${esc(it.qty || 1)}</span><span>${money((Number(it.price) || 0) * (Number(it.qty) || 1))}</span></li>`).join('');
        const ship = shippingRows(order.shipping);
        return `
          <tr class="order-row">
            <td>
              <div class="order-product">
                <span class="order-thumb"><img src="${esc(safeImage(first.image))}" alt="${esc(first.name || '香水')}" width="56" height="56" loading="lazy" decoding="async"></span>
                <span class="order-product__info">
                  <span class="order-product__name">${esc(name)}</span>
                  <span class="order-product__id">${esc(order.id || '—')}</span>
                </span>
              </div>
            </td>
            <td data-label="訂購日期">${esc(formatDate(order.date) || '—')}</td>
            <td data-label="狀態"><span class="order-status order-status--${statusClass}">${esc(status)}</span></td>
            <td data-label="金額">${money(total)}</td>
            <td><button class="order-toggle" type="button" aria-expanded="false" aria-controls="${detailId}">查看明細<span class="visually-hidden">：訂單 ${esc(order.id || '')}</span></button></td>
          </tr>
          <tr class="order-detail-row" id="${detailId}" hidden>
            <td colspan="5">
              <div class="order-detail">
                <div>
                  <h3>購買內容（共 ${totalQty || items.length} 件）</h3>
                  <ul class="order-detail__items">${itemList || '<li><span>沒有商品資料</span></li>'}
                  </ul>
                  <p class="order-detail__total"><span>訂單金額</span><span>${money(total)}</span></p>
                </div>
                <div>
                  <h3>付款與配送</h3>
                  <dl>
                    <dt>付款方式</dt><dd>${esc(order.payment || '—')}</dd>
                    ${ship}
                  </dl>
                </div>
              </div>
            </td>
          </tr>`;
      }).join('');

      historyEl.innerHTML = `
        <table class="order-table">
          <caption class="visually-hidden">訂單紀錄，共 ${sorted.length} 筆</caption>
          <thead>
            <tr>
              <th scope="col">香水與訂單編號</th>
              <th scope="col" class="col-date">訂購日期</th>
              <th scope="col" class="col-status">狀態</th>
              <th scope="col" class="col-total">金額</th>
              <th scope="col" class="col-action">操作</th>
            </tr>
          </thead>
          <tbody>${rows}
          </tbody>
        </table>`;

      historyEl.querySelectorAll('.order-thumb img').forEach((img) => {
        img.addEventListener('error', () => {
          if (!img.src.endsWith(FALLBACK_THUMB)) img.src = FALLBACK_THUMB;
        }, { once: true });
      });
    };
    historyEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.order-toggle');
      if (!btn) return;
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      btn.firstChild.textContent = open ? '收合明細' : '查看明細';
      document.getElementById(btn.getAttribute('aria-controls')).hidden = !open;
    });
    renderOrders();
    // 其他分頁（例如結帳完成）更新訂單時同步
    window.addEventListener('storage', (e) => { if (e.key === 'pt-orders') renderOrders(); });

    /* ---------- 收件地址 ---------- */
    const addressForm = document.getElementById('address-form');
    const addressList = document.getElementById('address-list');
    const addressStatus = document.getElementById('address-status');
    const getAddresses = () => {
      const all = store.get('pt-addresses', {});
      const list = all && typeof all === 'object' ? all[getUser().email] : null;
      return Array.isArray(list) ? list : [];
    };
    const setAddresses = (list) => {
      const all = store.get('pt-addresses', {}) || {};
      all[getUser().email] = list;
      store.set('pt-addresses', all);
    };
    const renderAddresses = () => {
      const list = getAddresses();
      if (!list.length) {
        addressList.innerHTML = `
          <div class="member-empty">
            <p class="member-empty__title">尚未新增收件地址</p>
            <p class="member-empty__text">填寫「新增收件地址」表單後，<br>你的常用收件資料將會顯示在這裡。</p>
            <span class="member-empty__rule" aria-hidden="true"></span>
            <p class="member-empty__text">新增第一筆常用收件地址，結帳時就能直接帶入。</p>
          </div>`;
        return;
      }
      addressList.innerHTML = `<ul class="address-list">${list.map((a) => `
        <li class="address-item">
          <div class="address-item__head">
            <span class="address-item__name">${esc(a.name)}</span>
            ${a.isDefault ? '<span class="address-item__badge">預設地址</span>' : ''}
          </div>
          <p class="address-item__text">${esc(a.phone)}</p>
          <p class="address-item__text">${esc(a.zip)} ${esc(a.city)}${esc(a.line)}</p>
          <button class="address-item__remove" type="button" data-remove="${esc(a.id)}">刪除這筆地址<span class="visually-hidden">：${esc(a.name)}</span></button>
        </li>`).join('')}
      </ul>`;
    };
    addressList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove]');
      if (!btn) return;
      const list = getAddresses().filter((a) => a.id !== btn.dataset.remove);
      if (list.length && !list.some((a) => a.isDefault)) list[0].isDefault = true;
      setAddresses(list);
      renderAddresses();
      addressStatus.textContent = '已刪除收件地址。';
      document.getElementById('saved-address-title').setAttribute('tabindex', '-1');
      document.getElementById('saved-address-title').focus();
    });
    bindValidation(addressForm, {
      'address-name': (v) => (!v.trim() ? '請輸入收件人姓名。' : rules.name(v)),
      'address-phone': rules.phone,
      'address-city': rules.city,
      'address-zip': rules.zip,
      'address-line': rules.line,
    }, () => {
      const list = getAddresses();
      const isDefault = document.getElementById('address-default').checked || !list.length;
      if (isDefault) list.forEach((a) => { a.isDefault = false; });
      list.push({
        id: `addr-${Date.now()}`,
        name: document.getElementById('address-name').value.trim(),
        phone: document.getElementById('address-phone').value.replace(/[\s-]/g, ''),
        city: document.getElementById('address-city').value.trim(),
        zip: document.getElementById('address-zip').value.trim(),
        line: document.getElementById('address-line').value.trim(),
        isDefault,
      });
      setAddresses(list);
      renderAddresses();
      justSaved = true;
      addressForm.reset();
      addressStatus.textContent = '已儲存收件地址。';
    });
    let justSaved = false;
    addressForm.addEventListener('reset', () => {
      if (justSaved) { justSaved = false; return; }
      addressStatus.textContent = '已清除表單內容。';
    });
    renderAddresses();
  }
})();
