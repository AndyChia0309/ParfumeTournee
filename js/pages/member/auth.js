/* =========================================================
   香水夢遊 Parfum Tournée — 會員登入／建立帳戶／重設密碼
   pages/member/login.html、register.html、reset-password.html；需先載入 shared.js
   ========================================================= */
(() => {
  'use strict';

  if (!window.PT.member) return;
  const {
    getUser, setUser, getMembers, saveMember, page, esc, rules, bindValidation, nextUrl, showAlert
  } = PT.member;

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
      window.location.href = PT.page('account');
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
})();
