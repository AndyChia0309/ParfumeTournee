/* 會員頁共用：欄位驗證、密碼顯示切換、未登入導向
   localStorage：pt-user { name, email }（不存密碼）、pt-orders（唯讀）、
   pt-members { [email]: { name, phone } }、pt-addresses { [email]: [地址] } */
(() => {
  'use strict';

  /* ---------- localStorage 工具（site.js） ---------- */
  const { store, getUser, esc } = PT;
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
    window.location.replace(PT.page('login', location.hash === '#orders' ? '?next=account%23orders' : '?next=account'));
    return;
  }

  /* ---------- 表單驗證 ---------- */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHONE_RE = /^09\d{8}$/;
  const ZIP_RE = /^\d{3}(\d{2,3})?$/;
  const MIN_PASSWORD = 8;

  const rules = {
    name: (v) => (!v.trim() ? '請輸入姓名' : v.trim().length > 40 ? '姓名最多 40 個字' : ''),
    email: (v) => {
      const s = v.trim();
      if (!s) return '請輸入電子郵件';
      if (!EMAIL_RE.test(s)) return '電子郵件格式不正確';
      return '';
    },
    loginPassword: (v) => (!v ? '請輸入密碼' : ''),
    newPassword: (v) => {
      if (!v) return '請設定密碼';
      if (v.length < MIN_PASSWORD) return `密碼至少需 ${MIN_PASSWORD} 個字元`;
      if (/\s/.test(v)) return '密碼不能包含空白';
      return '';
    },
    phoneOptional: (v) => {
      const s = v.replace(/[\s-]/g, '');
      if (!s) return '';
      return PHONE_RE.test(s) ? '' : '手機號碼格式不正確';
    },
    phone: (v) => {
      const s = v.replace(/[\s-]/g, '');
      if (!s) return '請輸入手機號碼';
      return PHONE_RE.test(s) ? '' : '手機號碼格式不正確';
    },
    city: (v) => (!v.trim() ? '請選擇縣市與地區' : ''),
    zip: (v) => {
      const s = v.trim();
      if (!s) return '請輸入郵遞區號';
      return ZIP_RE.test(s) ? '' : '郵遞區號格式不正確';
    },
    line: (v) => (!v.trim() ? '請輸入詳細地址' : ''),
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
    // 不支援 dialog 而退回 GET 時，也必須先綁好 preventDefault 才能送出。
    form.querySelector('[type="submit"]').disabled = false;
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

  const nextPage = () => {
    const next = new URLSearchParams(window.location.search).get('next');
    // 只允許站內固定頁面，避免開放式導向
    return ['account', 'account#orders', 'checkout', 'cart'].includes(next) ? next : 'account';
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
    nextPage,
    nextUrl: () => {
      const next = nextPage();
      return next === 'account#orders' ? PT.page('account', '#orders') : PT.page(next);
    },
    showAlert,
  };
})();
