/* 會員登入／建立帳戶／重設密碼（需先載入 shared.js） */
(() => {
  'use strict';

  if (!window.PT.member) return;
  const {
    getUser, setUser, getMembers, saveMember, page, rules, bindValidation, nextUrl, showAlert
  } = PT.member;

  if (page === 'register' || page === 'login') {
    const target = page === 'register' ? 'login.html' : 'register.html';
    document.querySelectorAll(`a[href="${target}"]`).forEach((link) => {
      link.search = '?next=' + encodeURIComponent(PT.member.nextPage());
    });
  }

  /* ---------- 登入 ---------- */
  if (page === 'login') {
    const form = document.getElementById('login-form');
    const alertEl = document.getElementById('login-alert');
    const current = getUser();
    if (current) {
      const notice = document.querySelector('[data-current-user]');
      notice.textContent = `目前已以 ${current.email} 登入；重新提交將切換帳號。`;
      notice.hidden = false;
    }
    const params = new URLSearchParams(window.location.search);
    if (['account', 'account#orders'].includes(params.get('next'))) {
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
      if (!PT.signIn(document.getElementById('login-email').value)) {
        alertEl.classList.remove('form-alert--success');
        showAlert(alertEl, PT.signInError);
        return;
      }
      window.location.href = nextUrl();
    });
  }

  /* ---------- 建立帳戶 ---------- */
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
        return getMembers()[v.trim().toLowerCase()] ? '這個電子郵件已註冊過' : '';
      },
      'register-password': rules.newPassword,
      'register-confirm': (v) => {
        if (!v) return '請再輸入一次密碼';
        return v !== password.value ? '兩次輸入的密碼不一致' : '';
      },
    }, () => {
      const name = document.getElementById('register-name').value.trim();
      const email = document.getElementById('register-email').value.trim().toLowerCase();
      saveMember(email, { name });
      // 只存姓名與 email，不存密碼
      if (!setUser(name, email)) {
        showAlert(alertEl, PT.signInError);
        return;
      }
      window.location.href = nextUrl();
    });
  }

  /* ---------- 重設密碼 ---------- */
  if (page === 'reset') {
    const form = document.getElementById('reset-form');
    const sent = document.getElementById('reset-sent');
    const section = document.getElementById('reset-section');
    const title = document.getElementById('reset-title');
    const back = document.getElementById('reset-back');
    const fresh = performance.getEntriesByType('navigation')[0]?.type === 'navigate';
    const emailInput = document.getElementById('reset-email');
    const prefill = () => { emailInput.value = getUser()?.email || ''; };
    if (!fresh || !emailInput.value) prefill();
    window.addEventListener('pageshow', (event) => {
      if (event.persisted || !fresh) prefill();
    });

    bindValidation(form, { 'reset-email': rules.email }, () => {
      form.hidden = true;
      section.classList.add('member-auth-content--sent');
      title.textContent = '重設密碼暫未開放';
      const message = document.createElement('p');
      message.className = 'reset-sent-text';
      message.textContent = '密碼重設功能目前建置中，暫時無法發送重設信件。';
      sent.replaceChildren(message);
      back.className = 'button button--primary button--block';
      title.focus();
    });
  }
})();
