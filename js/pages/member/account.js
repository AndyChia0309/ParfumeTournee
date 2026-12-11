/* =========================================================
   香水夢遊 Parfum Tournée — 會員中心
   pages/member/account.html；需先載入 shared.js（未登入時 shared.js 會導向登入頁，本檔不執行）
   ========================================================= */
(() => {
  'use strict';

  if (!window.PT.member) return;
  const {
    store, getUser, setUser, getMembers, saveMember, page, esc, rules, bindValidation
  } = PT.member;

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
      window.location.href = PT.page('home');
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
      if (typeof src !== 'string' || !src || /^[a-z]+:|^\/\//i.test(src)) return PT.url(FALLBACK_THUMB);
      return PT.url(src);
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
            <a class="button button--primary" href="${PT.page('product')}">選購白日慵懶</a>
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
