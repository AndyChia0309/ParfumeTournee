/* 結帳・登入會員（需先載入 shared.js） */
(() => {
  'use strict';

  const { getUser, setFieldError, validateEmail } = PT.checkout;

  const initLogin = () => {
    const status = document.querySelector('[data-login-status]');
    if (getUser()) {
      status.textContent = '你已登入，正在前往結帳頁…';
      window.location.replace(PT.page('checkout'));
      return;
    }
    const form = document.getElementById('checkout-login-form');
    const alertBox = form.querySelector('[data-form-alert]');
    const email = document.getElementById('login-email');
    const password = document.getElementById('login-password');
    const fields = { email, password };
    const rules = {
      email: () => validateEmail(email.value),
      password: () => (!password.value ? '請輸入密碼' : ''),
    };
    const check = (name) => {
      const msg = rules[name]();
      setFieldError(fields[name], msg);
      return !msg;
    };
    ['email', 'password'].forEach((name) => {
      const c = fields[name];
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
      if (!PT.signIn(email.value)) {
        alertBox.textContent = PT.signInError;
        return;
      }
      password.value = '';
      status.textContent = '登入成功，正在前往結帳頁…';
      window.location.href = PT.page('checkout');
    });
  };

  initLogin();
})();
