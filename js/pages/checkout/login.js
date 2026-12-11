/* =========================================================
   香水夢遊 Parfum Tournée — 結帳・登入會員
   pages/checkout/login.html；需先載入 shared.js
   ========================================================= */
(() => {
  'use strict';

  const { KEYS, writeJSON, LS, getUser, setFieldError, validateEmail } = PT.checkout;

  /* =========================================================
     login.html：結帳・登入會員
     ========================================================= */
  const initLogin = () => {
    const status = document.querySelector('[data-login-status]');
    if (getUser()) {
      status.textContent = '你已登入，正在前往結帳頁…';
      window.location.replace(PT.page('checkout'));
      return;
    }
    const form = document.getElementById('checkout-login-form');
    const alertBox = form.querySelector('[data-form-alert]');
    const email = form.elements.email;
    const password = form.elements.password;
    const rules = {
      email: () => validateEmail(email.value),
      password: () => {
        if (!password.value) return '請輸入密碼。';
        if (password.value.length < 8) return '密碼至少需 8 個字元，請再確認一次。';
        return '';
      },
    };
    const check = (name) => {
      const msg = rules[name]();
      setFieldError(form.elements[name], msg);
      return !msg;
    };
    ['email', 'password'].forEach((name) => {
      const c = form.elements[name];
      c.addEventListener('blur', () => { if (c.value) check(name); });
      c.addEventListener('input', () => {
        if (c.getAttribute('aria-invalid') === 'true') check(name);
        if (!form.querySelector('[aria-invalid="true"]')) alertBox.textContent = '';
      });
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const okEmail = check('email');
      const okPass = check('password');
      if (!okEmail || !okPass) {
        alertBox.textContent = '登入資料有誤，請依欄位下方的提示修正。';
        (okEmail ? password : email).focus();
        return;
      }
      // 純前端示意：只記錄名稱與信箱，不儲存密碼
      const mail = email.value.trim();
      writeJSON(LS, KEYS.user, { name: mail.split('@')[0], email: mail });
      password.value = '';
      status.textContent = '登入成功，正在前往結帳頁…';
      window.location.href = PT.page('checkout');
    });
  };

  initLogin();
})();
