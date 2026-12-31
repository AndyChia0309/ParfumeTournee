/* 全站頁首：購物車徽章、會員連結、手機版選單、深色區塊切換、捲動收合 */
(() => {
  const cartLinks = [
    ...document.querySelectorAll(
      '.site-header a[href$="cart.html"]:not([data-no-cart-badge])',
    ),
  ];
  const accountLinks = [
    ...document.querySelectorAll('.site-header .header-account-link'),
  ];

  /* ---------- 手機版選單 ----------
     各頁只需保留 #mobile-menu 內的四個主選單連結，其餘結構由這裡產生。 */
  const menu = document.getElementById('mobile-menu');
  const menuToggle = document.querySelector('.menu-toggle');
  let renderMenuMember = () => {};
  if (menu && menuToggle) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const EN = Object.fromEntries(PT.mainNav.map(({ zh, en }) => [zh, en]));
    const oldLinks = [...menu.querySelectorAll('a')];
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };

    // 頂列：Logo＋關閉
    const top = el('div', 'mobile-menu__header');
    const brand = el('a', 'mobile-menu__brand');
    brand.href = PT.page('home');
    brand.setAttribute('aria-label', '香水夢遊 首頁');
    const logo = el('img');
    logo.src = PT.url('assets/images/header-brand-mark.webp');
    logo.alt = '';
    logo.width = 48;
    logo.height = 30;
    brand.append(logo);
    const close = el('button', 'mobile-menu__close');
    close.type = 'button';
    close.setAttribute('aria-label', '關閉選單');
    close.innerHTML =
      '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    top.append(brand, close);

    // 四個主選單（中英雙語），沿用各頁原本的 href／aria-current／data-section
    const nav = el('nav', 'mobile-menu__nav');
    nav.setAttribute('aria-label', '主選單');
    const list = el('ul', 'mobile-nav-list');
    oldLinks
      .filter((a) => EN[a.textContent.trim()])
      .forEach((a) => {
        const zh = a.textContent.trim();
        const link = el('a', 'mobile-nav-link');
        [...a.attributes].forEach((attr) => {
          if (attr.name !== 'class') link.setAttribute(attr.name, attr.value);
        });
        const en = el('span', 'mobile-nav-link__en', EN[zh]);
        en.lang = 'en';
        en.setAttribute('aria-hidden', 'true');
        link.append(en, el('span', 'mobile-nav-link__zh', zh));
        const li = el('li');
        li.append(link);
        list.append(li);
      });
    nav.append(list);

    // 會員與訂單（依登入狀態切換）
    const member = el('section', 'mobile-menu__member');
    member.setAttribute('aria-labelledby', 'mobile-menu-member-title');
    const memberTitle = el('h2', 'mobile-menu__label', '會員與訂單');
    memberTitle.id = 'mobile-menu-member-title';
    const memberList = el('ul', 'mobile-menu__links');
    member.append(memberTitle, memberList);
    renderMenuMember = (loggedIn) => {
      const items = loggedIn
        ? [
            ['會員中心', PT.page('account')],
            ['訂單紀錄', PT.page('account', '#orders')],
            ['購物車', PT.page('cart')],
          ]
        : [
            ['會員登入', PT.page('login')],
            ['建立帳戶', PT.page('register')],
            ['購物車', PT.page('cart')],
          ];
      const focused = memberList.contains(document.activeElement) ? document.activeElement.href : null;
      memberList.textContent = '';
      const current = items.findIndex(([, href]) => PT.isCurrent(href));
      items.forEach(([label, href], i) => {
        const a = el('a', 'mobile-menu__link', label);
        a.href = href;
        if (i === current)
          a.setAttribute('aria-current', 'page');
        const li = el('li');
        li.append(a);
        memberList.append(li);
      });
      if (focused) {
        const links = [...memberList.querySelectorAll('a')];
        (links.find((link) => link.href === focused) || links[0]).focus({ preventScroll: true });
      }
    };

    // 社群
    const social = el('ul', 'mobile-menu__social');
    social.setAttribute('aria-label', '社群');
    PT.social.forEach(([name, href]) => {
      const a = el('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      // 圖示用遮罩上色（素材本身是頁尾用的米白色）
      const icon = el('span', 'mobile-menu__social-icon');
      icon.setAttribute('aria-hidden', 'true');
      icon.style.setProperty(
        '--icon',
        `url("${PT.url(`assets/icons/${name.toLowerCase()}.svg`)}")`,
      );
      a.append(icon, name);
      const li = el('li');
      li.append(a);
      social.append(li);
    });

    const inner = el('div', 'mobile-menu__inner');
    inner.append(top, nav, member, social);
    menu.textContent = '';
    menu.append(inner);
    menu.className = 'mobile-menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-modal', 'true');
    menu.setAttribute('aria-label', '網站選單');
    // 移到 <body> 底下：頁首有 transform／backdrop-filter，留在裡面時 fixed 會被侷限在頁首範圍
    document.body.append(menu);

    // 內頁首次開啟才下載。載入期間若已關閉，等下次開啟再建畫布。
    let syncDust;
    let loadingDust = false;
    const openDust = () => {
      if (loadingDust || menuToggle.getAttribute('aria-expanded') !== 'true') return;
      if (!PT.createDust) {
        loadingDust = true;
        const script = document.createElement('script');
        script.src = PT.url('src/views/home/dust.js');
        script.onload = script.onerror = () => {
          loadingDust = false;
          if (PT.createDust) openDust();
        };
        document.head.append(script);
        return;
      }
      if (!syncDust) {
        const canvas = el('canvas', 'mobile-menu__dust');
        canvas.setAttribute('aria-hidden', 'true');
        menu.prepend(canvas);
        syncDust = PT.createDust(canvas, true);
      }
      syncDust(true);
    };

    let closeTimer;
    const focusables = () =>
      [...menu.querySelectorAll('a[href], button')].filter(
        (n) => n.getClientRects().length > 0 && n.tabIndex >= 0,
      );
    const onKeydown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenu(false);
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables();
      // WebKit 的預設 Tab 順序可能跳過連結，兩個方向都依選單內的 DOM 順序移動。
      if (!items.length) return;
      e.preventDefault();
      const current = items.indexOf(document.activeElement);
      const start = current < 0 && e.shiftKey ? 0 : current;
      items[(start + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
    };
    const setMenu = (open, { restoreFocus = true } = {}) => {
      const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
      if (open === isOpen) return;
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? '關閉選單' : '開啟選單');
      clearTimeout(closeTimer);
      if (open) {
        syncMember();
        menu.hidden = false;
        // 鎖捲動前先量捲軸寬度，交給 CSS 補回
        const html = document.documentElement;
        html.style.setProperty(
          '--scrollbar-compensation',
          `${window.innerWidth - html.clientWidth}px`,
        );
        html.classList.add('has-mobile-menu');
        document.addEventListener('keydown', onKeydown);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (menuToggle.getAttribute('aria-expanded') === 'true') menu.classList.add('is-open');
          }),
        );
        const firstLink = menu.querySelector('.mobile-nav-link');
        if (firstLink) firstLink.focus({ preventScroll: true });
        openDust();
      } else {
        syncDust?.(false);
        menu.classList.remove('is-open');
        document.documentElement.classList.remove('has-mobile-menu');
        if (!document.documentElement.classList.contains('has-cart-drawer'))
          document.documentElement.style.removeProperty(
            '--scrollbar-compensation',
          );
        document.removeEventListener('keydown', onKeydown);
        closeTimer = setTimeout(
          () => {
            menu.hidden = true;
          },
          reduce.matches ? 0 : 300,
        );
        if (restoreFocus) menuToggle.focus({ preventScroll: true });
      }
    };
    menuToggle.addEventListener('click', () =>
      setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'),
    );
    close.addEventListener('click', () => setMenu(false));
    // 點連結後關閉（同頁錨點也會正常捲動，因為背景鎖定已先解除）
    menu.addEventListener('click', (e) => {
      if (e.target.closest('a')) setMenu(false, { restoreFocus: false });
    });
    window.matchMedia('(min-width: 1024px)').addEventListener('change', (e) => {
      if (e.matches) setMenu(false, { restoreFocus: false });
    });
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) setMenu(false, { restoreFocus: false });
    });
  }

  const render = () => {
    const cart = PT.store.get('pt-cart', []);
    // 徽章顯示「幾項商品」：同一容量不論幾瓶都算 1 項
    const count = Array.isArray(cart)
      ? cart.filter((item) => item && Number(item.qty) > 0).length
      : 0;
    cartLinks.forEach((link) => {
      const badge = link.querySelector('[data-cart-badge]');
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
      link.setAttribute(
        'aria-label',
        count ? `購物車（${count} 項商品）` : '購物車（目前沒有商品）',
      );
    });

    syncMember();
  };

  const footerOrders = document.querySelector('[data-footer-orders]');
  let previousLogin;
  const syncMember = () => {
    const loggedIn = !!PT.getUser();
    if (loggedIn === previousLogin) return;
    previousLogin = loggedIn;
    if (footerOrders) {
      if (!loggedIn && footerOrders.contains(document.activeElement)) {
        footerOrders.parentElement.querySelector('a').focus({ preventScroll: true });
      }
      footerOrders.hidden = !loggedIn;
    }
    accountLinks.forEach((link) => {
      link.setAttribute(
        'href',
        loggedIn ? PT.page('account') : PT.page('login'),
      );
      link.setAttribute('aria-label', loggedIn ? '會員中心' : '會員登入');
    });
    renderMenuMember(loggedIn);
  };

  render();
  window.addEventListener('pt:userchange', syncMember);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncMember();
  });
  // 其他分頁修改購物車或登入狀態時同步更新
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === 'pt-cart' || e.key === 'pt-user') render();
  });
  // 從上一頁返回（bfcache）時重新讀取
  window.addEventListener('pageshow', render);

  /* ---------- 下滑提示：一開始往下捲動就淡出，回到頁面頂端再出現 ---------- */
  const hints = [...document.querySelectorAll('.scroll-hint--down')];
  if (hints.length) {
    let hidden = null;
    const syncHints = () => {
      const hide = window.scrollY > 24;
      if (hide === hidden) return; // 狀態沒變就不動 DOM
      hidden = hide;
      hints.forEach((hint) => {
        hint.classList.toggle('is-hidden', hide);
        if (hide) hint.setAttribute('tabindex', '-1');
        else hint.removeAttribute('tabindex');
      });
    };
    window.addEventListener('scroll', syncHints, { passive: true });
    syncHints();
  }

  /* ---------- 頁首背景：深色區塊上改用深色版（Figma：Navigation / Header 背景=深色） ----------
     判斷頁首正下方（膠囊中線）是哪個區塊：.section--dark、[data-header-theme="dark"]、頁尾 */
  const themeHeader = document.querySelector('.site-header');
  const darkAreas = [
    ...document.querySelectorAll(
      '.section--dark, [data-header-theme="dark"], .site-footer',
    ),
  ];
  if (themeHeader && darkAreas.length) {
    const nav = themeHeader.querySelector('.primary-nav');
    let pending = false;
    const syncTheme = () => {
      pending = false;
      const box = (nav || themeHeader).getBoundingClientRect();
      const y = box.top + box.height / 2;
      // 收合時頁首會移出畫面，改用展開時的位置判斷
      const at = y - themeHeader.getBoundingClientRect().top;
      const onDark = darkAreas.some((el) => {
        const r = el.getBoundingClientRect();
        return r.top <= at && r.bottom >= at;
      });
      themeHeader.classList.toggle('site-header--on-dark', onDark);
    };
    const queue = () => {
      if (!pending) {
        pending = true;
        requestAnimationFrame(syncTheme);
      }
    };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    window.addEventListener('load', queue);
    syncTheme();
  }

  /* ---------- 往下捲動時收合導覽列，往上捲或滑鼠移到頂端時再出現 ---------- */
  const header = document.querySelector('.site-header');
  if (header) {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const html = document.documentElement;
    const position = () =>
      Math.max(0, Math.min(window.scrollY, html.scrollHeight - html.clientHeight));
    const locked = () =>
      header.inert ||
      html.matches('.has-mobile-menu, .has-cart-drawer, .pay-dialog-open') ||
      document.querySelector('dialog[open]');
    let lastY = position();
    let ticking = false;
    const setCollapsed = (collapsed) =>
      header.classList.toggle('is-collapsed', collapsed);
    const onScroll = () => {
      ticking = false;
      const y = position();
      // 觸控關閉選單後可能仍聚焦按鈕，只有鍵盤焦點需要持續保護。
      if (locked() || y < 120 || header.querySelector(':focus-visible')) {
        setCollapsed(false);
        lastY = y;
        return;
      }
      if (Math.abs(y - lastY) < 8) return;
      setCollapsed(y > lastY);
      lastY = y;
    };
    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(onScroll);
        }
      },
      { passive: true },
    );
    header.addEventListener('focusin', () => setCollapsed(false));
    // 滑鼠移到畫面最上方時叫出導覽列
    document.addEventListener(
      'mousemove',
      (e) => {
        if (desktop.matches && e.clientY < 24) setCollapsed(false);
      },
      { passive: true },
    );
    const reset = () => {
      setCollapsed(false);
      lastY = position();
    };
    // 解鎖時先等焦點與捲動位置還原，再開始累積位移。
    const locks = new MutationObserver(() => {
      reset();
      if (!locked()) requestAnimationFrame(reset);
    });
    locks.observe(html, { attributeFilter: ['class'] });
    locks.observe(header, { attributeFilter: ['inert'] });
    locks.observe(document.body, { subtree: true, attributeFilter: ['open'] });
    desktop.addEventListener('change', reset);
    window.addEventListener('resize', () => {
      lastY = position();
    });
    new ResizeObserver(() => {
      lastY = position();
    }).observe(header);
  }
})();
