/* 會員中心（需先載入 shared.js；未登入時會先導向登入頁） */
(() => {
  'use strict';

  if (!window.PT.member) return;
  const {
    store, getUser, setUser, getMembers, page, esc, rules, bindValidation
  } = PT.member;

  if (page === 'account') {
    const user = getUser();
    if (!user) {
      location.replace(PT.page('login', '?next=account'));
      return;
    }
    let owner = user.email;
    let loggingOut = false;
    const fresh = performance.getEntriesByType('navigation')[0]?.type === 'navigate';

    /* ---------- 標題問候：Hello, 會員姓名（沒有姓名時只顯示 Hello） ---------- */
    const greetingName = document.querySelector('[data-greeting-name]');
    const renderGreeting = (name) => {
      if (greetingName) greetingName.textContent = name && name.trim() ? `, ${name.trim()}` : '';
    };
    renderGreeting(user.name);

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
      loggingOut = true;
      store.remove('pt-user');
      loggingOut = false;
      window.location.href = PT.page('home');
    });

    // 手機版：登出移到「Hello, 姓名」右側；實際搬動 DOM，讓鍵盤與螢幕報讀的順序和畫面一致
    const logoutBlock = document.querySelector('.member-sidebar__footer');
    const sidebarInner = document.querySelector('.member-sidebar__inner');
    const sidebarTitle = document.querySelector('.member-sidebar__title');
    const mobileQuery = window.matchMedia('(max-width: 1023px)');
    const placeLogout = () => {
      if (!logoutBlock || !sidebarInner || !sidebarTitle) return;
      if (mobileQuery.matches) sidebarTitle.after(logoutBlock);
      else sidebarInner.append(logoutBlock);
      logoutBlock.classList.toggle('member-sidebar__footer--top', mobileQuery.matches);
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
      const current = getUser() || {};
      const member = getMembers()[current.email] || {};
      nameInput.value = current.name || '';
      emailInput.value = current.email || '';
      phoneInput.value = member.phone || '';
    };
    // 延遲載入時保留已輸入的欄位。
    const pending = [nameInput, emailInput, phoneInput].map((input) => [input, input.value]);
    fillProfile();
    if (fresh) {
      for (const [input, value] of pending) if (value) input.value = value;
    }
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
      if (!verifyOwner()) return;
      const oldEmail = owner;
      const name = nameInput.value.trim();
      const email = emailInput.value.trim().toLowerCase();
      const phone = phoneInput.value.replace(/[\s-]/g, '');
      const previousMembers = getMembers();
      const members = { ...previousMembers, [email]: { ...previousMembers[oldEmail], name, phone } };
      const previousAddresses = store.get('pt-addresses', {}) || {};
      const migrate = email !== oldEmail && previousAddresses[oldEmail];
      if (email !== oldEmail) delete members[oldEmail];
      // 最後才更新登入狀態，後續寫入失敗時盡量還原先前的資料。
      const failed = () => { profileStatus.textContent = '無法儲存個人資料，請確認瀏覽器儲存空間後重試。'; };
      if (!store.set('pt-members', members)) return failed();
      if (migrate) {
        const addresses = { ...previousAddresses, [email]: previousAddresses[oldEmail] };
        delete addresses[oldEmail];
        if (!store.set('pt-addresses', addresses)) {
          store.set('pt-members', previousMembers);
          return failed();
        }
      }
      if (!setUser(name, email)) {
        if (migrate) store.set('pt-addresses', previousAddresses);
        store.set('pt-members', previousMembers);
        return failed();
      }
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
    const money = PT.formatPrice;
    const formatDate = (d) => String(d || '').slice(0, 10).replace(/-/g, '/');
    // 付款狀態：已取消＝未付款、待付款＝待付款，其餘依訂單資料（預設已付款）
    const paymentStatusOf = (order, status) => (status === '已取消' ? '未付款' : status === '待付款' ? '待付款' : (order.paymentStatus || '已付款'));
    const discountText = (order) => (order.discount ? `- ${money(order.discount)}` : money(0));
    const giftText = (order) => (order.giftWrap ? '免費' : '未加購');
    const safeImage = (src) => {
      // 只接受站內相對路徑，避免載入外部或 javascript: 網址
      if (typeof src !== 'string' || !src || /^[a-z]+:|^\/\//i.test(src)) return PT.url(FALLBACK_THUMB);
      return PT.url(src);
    };

    const historyEl = document.getElementById('order-history');
    const listView = document.querySelector('.order-list-view');
    const orderView = document.getElementById('order-view');
    const desktopMQ = window.matchMedia('(min-width: 1024px)');
    let shownOrders = [];
    const renderOrders = () => {
      const orders = PT.getOrders().filter((o) => o && typeof o === 'object');

      if (!orders.length) {
        historyEl.innerHTML = `
          <div class="member-empty">
            <p class="member-empty__title">目前還沒有訂單</p>
            <p class="member-empty__text">完成結帳後，訂單會自動出現在這裡，<br>你可以隨時回來查看付款與配送進度。</p>
            <span class="member-empty__rule" aria-hidden="true"></span>
            <a class="button button--primary" href="${PT.page('product', '#purchase')}">前往選購</a>
          </div>`;
        return;
      }

      // 新的訂單排前面（依日期，相同日期保留後寫入者在前）
      const sorted = PT.sortOrders(orders);
      shownOrders = sorted;

      const rows = sorted.map((order, idx) => {
        const items = Array.isArray(order.items) ? order.items : [];
        const first = items[0] || {};
        const totalQty = items.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
        const name = first.name ? `${first.name}${items.length > 1 ? ` 等 ${items.length} 項` : ''}` : '香水訂單';
        const status = order.status || '處理中';
        const statusClass = STATUS_CLASS[status] || 'processing';
        const total = order.total ?? items.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 0), 0);
        const detailId = `order-detail-${idx}`;
        const subtotal = order.subtotal ?? items.reduce((s2, it) => s2 + (Number(it.price) || 0) * (Number(it.qty) || 0), 0);
        const payStatus = paymentStatusOf(order, status);
        const ship = order.shipping && typeof order.shipping === 'object' ? order.shipping : {};
        const row = (label, value, cls = '') => `<div><dt>${label}</dt><dd${cls ? ` class="${cls}"` : ''}>${esc(value)}</dd></div>`;
        const itemList = items.map((it) => `
                    <li>${esc(it.name || '商品')}${it.variant ? `｜${esc(it.variant)}` : ''} × ${esc(it.qty || 1)}</li>`).join('');
        // Figma 1424:5458（待付款）另有「收件資訊」；1140:2440（已付款）沒有
        const recipient = status === '待付款' ? `
                <hr class="member-divider">
                <section class="order-detail__group">
                  <h3>收件資訊</h3>
                  <dl class="order-detail__rows">
                    ${row('收件人', ship.name || ship.recipient || '—')}
                    ${row('手機', ship.phone || '—')}
                    ${row('電子郵件', ship.email || '—')}
                  </dl>
                </section>` : '';
        return `
          <tr class="order-row">
            <td class="order-row__main">
              <p class="order-row__number"><span class="order-row__number-label">訂單編號</span><span class="order-product__id">${esc(order.id || '—')}</span></p>
              <div class="order-product">
                <span class="order-thumb"><img src="${esc(safeImage(first.image))}" alt="${esc(first.name || '香水')}" width="56" height="56" loading="lazy" decoding="async"></span>
                <span class="order-product__info">
                  <span class="order-product__name">${esc(name)}</span>
                  <span class="order-product__status"><span class="order-product__label">訂單狀態：</span><span class="order-status order-status--${statusClass}">${esc(status)}</span></span>
                  <span class="order-product__date">訂購日期：${esc(formatDate(order.date) || '—')}</span>
                </span>
              </div>
            </td>
            <td class="col-date">${esc(formatDate(order.date) || '—')}</td>
            <td class="col-id">${esc(order.id || '—')}</td>
            <td class="col-total" data-label="金額">${money(total)}</td>
            <td class="col-action"><button class="order-toggle" type="button" aria-expanded="false" aria-controls="${detailId}" data-order-index="${idx}">查看明細<span class="visually-hidden">：訂單 ${esc(order.id || '')}</span></button></td>
          </tr>
          <tr class="order-detail-row" id="${detailId}" hidden>
            <td colspan="5">
              <div class="order-detail">
                ${orderNotice(order, status)}
                <section class="order-detail__group order-detail__group--items">
                  <h3>購買內容（共 ${totalQty || items.length} 件）</h3>
                  <ul class="order-detail__items">${itemList || '<li>沒有商品資料</li>'}
                  </ul>
                </section>
                <hr class="member-divider">
                <section class="order-detail__group">
                  <h3>付款與配送</h3>
                  <dl class="order-detail__rows">
                    ${row('付款狀態', payStatus, `order-detail__pay${payStatus === '未付款' ? ' is-muted' : ''}`)}
                    ${row('付款方式', order.payment || '—')}
                    ${row('配送方式', ship.method || '—')}
                    ${row('禮物包裝', giftText(order))}
                  </dl>
                </section>${recipient}
                <hr class="member-divider">
                <dl class="order-detail__rows">
                  ${row('商品小計', money(subtotal))}
                  ${row('運費', money(order.shippingFee || 0))}
                  ${row('優惠折扣', discountText(order))}
                </dl>
                <hr class="member-divider">
                <p class="order-detail__total"><span>總計</span><span>${money(total)}</span></p>
              </div>
            </td>
          </tr>`;
      }).join('');

      historyEl.innerHTML = `
        <table class="order-table">
          <caption class="visually-hidden">訂單紀錄，共 ${sorted.length} 筆</caption>
          <thead>
            <tr>
              <th scope="col">香水與訂單狀態</th>
              <th scope="col" class="col-date">訂購日期</th>
              <th scope="col" class="col-id">訂單編號</th>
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
    /* ---------- 桌機：訂單明細畫面（Figma 575:13844／575:13876／792:7583／805:4399） ---------- */
    let lastToggle = null;
    const deadline = PT.paymentDialog.payDeadline;
    const closeDetail = ({ focus = false } = {}) => {
      if (orderView.hidden) return;
      orderView.hidden = true;
      orderView.innerHTML = '';
      listView.hidden = false;
      if (focus && lastToggle && document.contains(lastToggle)) lastToggle.focus();
    };
    const orderNotice = (order, status) => {
      let notice = '';
      if (status === '待付款') {
        notice = `
          <div class="od-notice od-notice--unpaid">
            <div class="od-notice__text">
              <p class="od-notice__title">這筆訂單尚未完成付款</p>
              <p class="od-notice__desc">請於 ${esc(deadline(order.date))} 前完成付款。逾期訂單將自動取消（示意提示，本展示不會自動變更狀態）。</p>
            </div>
            <button class="button button--primary od-notice__action" type="button" data-pay-order>前往付款</button>
          </div>`;
      } else if (status === '已取消') {
        notice = `
          <div class="od-notice od-notice--cancelled">
            <div class="od-notice__text">
              <p class="od-notice__title">這筆訂單已取消</p>
              <p class="od-notice__desc">此訂單狀態為已取消（示意展示，本展示不會自動取消訂單），不會向你收取任何費用。如果仍想購買，請重新下單。</p>
            </div>
            <a class="button button--secondary od-notice__action" href="${PT.page('product')}">再次選購</a>
          </div>`;
      }
      return notice;
    };
    const payOrder = (order) => {
      const previousPayment = order.paymentStatus;
      PT.paymentDialog.open(order, {
        onClose: (reason) => {
          // 對話框開啟時由其 alert 即時提示，關閉後只播報實際變更的最終狀態。
          if (reason === 'paid' || previousPayment !== order.paymentStatus) {
            document.querySelector('[data-orders-status]').textContent = `訂單 ${order.id} ${order.paymentStatus}`;
          }
          closeDetail();
          renderOrders();
          const index = shownOrders.findIndex((item) => item.id === order.id);
          const toggle = historyEl.querySelector(`[data-order-index="${index}"]`);
          if (!toggle) { document.getElementById('tab-orders').focus(); return; }
          toggle.click();
          const detail = desktopMQ.matches ? orderView : document.getElementById(toggle.getAttribute('aria-controls'));
          const retry = detail.querySelector('[data-pay-order]');
          if (reason === 'cancel' && retry) retry.focus();
          else if (!desktopMQ.matches) toggle.focus();
        },
      });
    };
    const openDetail = (order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const status = order.status || '處理中';
      const statusClass = STATUS_CLASS[status] || 'processing';
      const total = order.total ?? items.reduce((s2, it) => s2 + (Number(it.price) || 0) * (Number(it.qty) || 0), 0);
      const subtotal = order.subtotal ?? items.reduce((s2, it) => s2 + (Number(it.price) || 0) * (Number(it.qty) || 0), 0);
      const payStatus = paymentStatusOf(order, status);
      const method = (order.shipping && order.shipping.method) || '—';
      const lines = items.map((it) => `
            <div class="od-line">
              <img class="od-line__img" src="${esc(safeImage(it.image))}" alt="${esc(it.name || '香水')}" width="108" height="108" loading="lazy" decoding="async">
              <div class="od-line__info">
                <p class="od-line__name">${esc(it.name || '商品')}</p>
                <p class="od-line__meta">${it.variant ? `${esc(it.variant)}&nbsp;&nbsp;·&nbsp;&nbsp;` : ''}數量 ${esc(it.qty || 1)}</p>
              </div>
            </div>`).join('') || '<p class="od-line__meta">沒有商品資料</p>';
      orderView.innerHTML = `
        <div class="od-heading">
          <hgroup class="member-heading">
            <p class="member-heading__en" lang="en">Order Details</p>
            <h2 class="member-heading__zh" tabindex="-1">訂單明細</h2>
            <p class="member-heading__lead">${esc(order.id || '—')}</p>
          </hgroup>
          <button class="button button--secondary od-back" type="button">返回訂單紀錄</button>
        </div>${orderNotice(order, status)}
        <article class="od-card" aria-label="訂單內容">
          <dl class="od-facts">
            <div><dt>訂單狀態</dt><dd class="order-status order-status--${statusClass}">${esc(status)}</dd></div>
            <div><dt>訂購日期</dt><dd>${esc(formatDate(order.date) || '—')}</dd></div>
            <div><dt>訂單編號</dt><dd>${esc(order.id || '—')}</dd></div>
          </dl>
          <div class="od-lines">${lines}
          </div>
          <section class="od-pay" aria-labelledby="od-pay-title">
            <h3 class="od-pay__title" id="od-pay-title">付款與配送</h3>
            <dl class="od-pay__grid">
              <div><dt>付款狀態</dt><dd class="od-pay__status${payStatus === '未付款' ? ' is-muted' : ''}">${esc(payStatus)}</dd></div>
              <div><dt>配送方式</dt><dd>${esc(method)}</dd></div>
              <div><dt>商品小計</dt><dd>${money(subtotal)}</dd></div>
              <div><dt>運費</dt><dd>${money(order.shippingFee || 0)}</dd></div>
              <div><dt>優惠折扣</dt><dd>${discountText(order)}</dd></div>
              <div><dt>禮物包裝</dt><dd>${giftText(order)}</dd></div>
            </dl>
          </section>
          <p class="od-total"><span>總計</span><span>${money(total)}</span></p>
        </article>`;
      orderView.querySelectorAll('.od-line__img').forEach((img) => {
        img.addEventListener('error', () => { if (!img.src.endsWith(FALLBACK_THUMB)) img.src = PT.url(FALLBACK_THUMB); }, { once: true });
      });
      orderView.querySelector('.od-back').addEventListener('click', () => closeDetail({ focus: true }));
      const payBtn = orderView.querySelector('[data-pay-order]');
      payBtn?.addEventListener('click', () => payOrder(order));
      listView.hidden = true;
      orderView.hidden = false;
      document.querySelector('.member-panels')?.scrollTo?.({ top: 0 });
      orderView.querySelector('.member-heading__zh').focus();
    };
    desktopMQ.addEventListener('change', () => {
      if (!desktopMQ.matches) { closeDetail(); return; }
      // 切到桌機：收起手機展開的明細列（桌機改用訂單明細畫面）
      historyEl.querySelectorAll('.order-toggle[aria-expanded="true"]').forEach((btn) => {
        btn.setAttribute('aria-expanded', 'false');
        btn.firstChild.textContent = '查看明細';
        document.getElementById(btn.getAttribute('aria-controls')).hidden = true;
      });
    });
    document.getElementById('tab-orders').addEventListener('click', () => closeDetail());

    historyEl.addEventListener('click', (e) => {
      const pay = e.target.closest('[data-pay-order]');
      if (pay) {
        const toggle = pay.closest('tr').previousElementSibling.querySelector('.order-toggle');
        payOrder(shownOrders[Number(toggle.dataset.orderIndex)]);
        return;
      }
      const btn = e.target.closest('.order-toggle');
      if (!btn) return;
      if (desktopMQ.matches) {
        const order = shownOrders[Number(btn.dataset.orderIndex)];
        if (order) { lastToggle = btn; openDetail(order); }
        return;
      }
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      btn.firstChild.textContent = open ? '收合明細' : '查看明細';
      document.getElementById(btn.getAttribute('aria-controls')).hidden = !open;
    });
    renderOrders();
    // 其他分頁（例如結帳完成）更新訂單時同步
    window.addEventListener('storage', (e) => { if (e.key === 'pt-orders') { closeDetail(); renderOrders(); } });

    /* ---------- 收件地址 ---------- */
    const addressForm = document.getElementById('address-form');
    const addressList = document.getElementById('address-list');
    const addressStatus = document.getElementById('address-status');
    let editingId = null;
    let editingOwner = null;
    const addressTitle = document.getElementById('address-form-title');
    const getAddresses = () => {
      const all = store.get('pt-addresses', {});
      const list = all && typeof all === 'object' ? all[owner] : null;
      return Array.isArray(list) ? list : [];
    };
    const setAddresses = (list) => {
      const all = store.get('pt-addresses', {}) || {};
      all[owner] = list;
      if (!verifyOwner()) return false;
      if (store.set('pt-addresses', all)) return true;
      addressStatus.textContent = '無法儲存地址變更，請確認瀏覽器儲存空間後重試。';
      return false;
    };
    const renderAddresses = () => {
      const list = getAddresses();
      if (!list.length) {
        addressList.innerHTML = `
          <div class="member-empty">
            <p class="member-empty__title">尚未新增收件地址</p>
            <p class="member-empty__text">填寫「新增收件地址」表單後，<br>你的常用收件資料將會顯示在這裡</p>
            <span class="member-empty__rule" aria-hidden="true"></span>
            <p class="member-empty__text">新增第一筆常用收件地址，方便管理收件資訊（結帳帶入功能尚未開放）。</p>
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
          <button class="address-item__remove" type="button" data-edit="${esc(a.id)}">編輯地址<span class="visually-hidden">：${esc(a.name)}</span></button>
          <button class="address-item__remove" type="button" data-remove="${esc(a.id)}">刪除這筆地址<span class="visually-hidden">：${esc(a.name)}</span></button>
        </li>`).join('')}
      </ul>`;
    };
    addressList.addEventListener('click', (e) => {
      if (!verifyOwner()) return;
      const edit = e.target.closest('[data-edit]');
      if (edit) {
        const address = getAddresses().find((a) => a.id === edit.dataset.edit);
        if (!address) return;
        addressForm.reset();
        editingId = address.id;
        editingOwner = owner;
        addressTitle.textContent = '編輯收件地址';
        addressStatus.textContent = '';
        for (const key of ['name', 'phone', 'city', 'zip', 'line']) {
          document.getElementById('address-' + key).value = address[key];
        }
        document.getElementById('address-default').checked = address.isDefault;
        document.getElementById('address-name').focus();
        return;
      }
      const btn = e.target.closest('[data-remove]');
      if (!btn) return;
      const list = getAddresses().filter((a) => a.id !== btn.dataset.remove);
      if (list.length && !list.some((a) => a.isDefault)) list[0].isDefault = true;
      if (!setAddresses(list)) return;
      if (editingId === btn.dataset.remove) addressForm.reset();
      renderAddresses();
      addressStatus.textContent = '已刪除收件地址。';
      document.getElementById('saved-address-title').setAttribute('tabindex', '-1');
      document.getElementById('saved-address-title').focus();
    });
    bindValidation(addressForm, {
      'address-name': (v) => (!v.trim() ? '請輸入收件人姓名' : rules.name(v)),
      'address-phone': rules.phone,
      'address-city': rules.city,
      'address-zip': rules.zip,
      'address-line': rules.line,
    }, () => {
      const list = getAddresses();
      const isDefault = document.getElementById('address-default').checked || !list.length;
      if (isDefault) list.forEach((a) => { a.isDefault = false; });
      const index = list.findIndex((a) => a.id === editingId);
      const address = {
        id: editingId || `addr-${Date.now()}`,
        name: document.getElementById('address-name').value.trim(),
        phone: document.getElementById('address-phone').value.replace(/[\s-]/g, ''),
        city: document.getElementById('address-city').value.trim(),
        zip: document.getElementById('address-zip').value.trim(),
        line: document.getElementById('address-line').value.trim(),
        isDefault,
      };
      if (index < 0) list.push(address);
      else list[index] = address;
      if (!list.some((a) => a.isDefault)) list[0].isDefault = true;
      if (!setAddresses(list)) return;
      renderAddresses();
      justSaved = true;
      addressForm.reset();
      addressStatus.textContent = '已儲存收件地址。';
    });
    let justSaved = false;
    addressForm.addEventListener('reset', () => {
      editingId = null;
      editingOwner = null;
      addressTitle.textContent = '新增收件地址';
      if (justSaved) { justSaved = false; return; }
      addressStatus.textContent = '已清除表單內容。';
    });
    const syncAccount = (restore = false) => {
      const current = getUser();
      const changed = current?.email !== owner;
      renderGreeting(current?.name);
      fillProfile();
      if (!changed && !restore) return;
      owner = current?.email;
      addressForm.reset();
      closeDetail();
      renderOrders();
      renderAddresses();
      const notice = changed ? '會員已變更，請重新確認資料。' : '';
      addressStatus.textContent = notice;
      profileStatus.textContent = notice || profileDefaultMsg;
      if (!current && !loggingOut) {
        location.replace(PT.page('login', location.hash === '#orders' ? '?next=account%23orders' : '?next=account'));
      }
    };
    const verifyOwner = () => {
      if (owner && owner === getUser()?.email && (!editingId || editingOwner === owner)) return true;
      syncAccount(true);
      return false;
    };
    window.addEventListener('pt:userchange', () => syncAccount());
    window.addEventListener('storage', (event) => {
      if (event.key === 'pt-user' || event.key === null) syncAccount();
    });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted || !fresh) syncAccount(true);
      else verifyOwner();
    });
    if (!fresh) addressForm.reset();
    renderAddresses();
  }
})();
