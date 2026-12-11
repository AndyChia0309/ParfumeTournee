/* =========================================================
   香水夢遊 Parfum Tournée — 會員頁共用（純前端示意）
   登入、建立帳戶、重設密碼、會員中心共用：localStorage 工具、欄位驗證、密碼顯示切換。
   各頁的互動在 auth.js（登入／建立帳戶／重設密碼）與 account.js（會員中心）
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
    window.location.replace(PT.page('login', '?next=account'));
    return;
  }

  /* ---------- 共用：escape 文字，避免把資料當 HTML ---------- */
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

  /* 頁首手機選單：統一由 js/components/site-header.js 處理 */

  // 已登入時，頁首的會員圖示改連會員中心
  if (getUser()) {
    document.querySelectorAll('[data-member-link]').forEach((a) => a.setAttribute('href', PT.page('account')));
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
    const allowed = { account: PT.page('account'), checkout: PT.page('checkout'), cart: PT.page('cart') };
    return allowed[next] || PT.page('account');
  };

  const showAlert = (el, message) => {
    if (!el) return;
    el.textContent = message;
    el.hidden = !message;
  };

  window.PT.member = {
    store,
    getUser,
    setUser,
    getMembers,
    saveMember,
    page,
    esc,
    EMAIL_RE,
    PHONE_RE,
    ZIP_RE,
    MIN_PASSWORD,
    rules,
    fieldOf,
    errorOf,
    showError,
    bindValidation,
    nextUrl,
    showAlert,
  };
})();
