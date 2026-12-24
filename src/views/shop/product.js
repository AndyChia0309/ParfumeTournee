/* 商品頁：3D 展示、香調時間軸、評論輪播與區塊導覽 */
(() => {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const viewer = document.querySelector('.product-hero-bottle iframe');
  if (viewer) {
    const hint = document.querySelector('.view-controls__hint');
    const rotation = document.querySelector('.rotation-hint');
    const icon = document.querySelector('.rotation-icon');
    function dismissRotation() {
      rotation.classList.add('is-interacted');
      rotation.setAttribute('aria-hidden', 'true');
    }
    const instructions = hint.textContent;
    const controls = document.querySelectorAll('.view-controls__angles, .view-controls__help');
    let timeout;
    let statusObserver;
    function showFallback() {
      if (!viewer.inert) return;
      icon.hidden = rotation.hidden = true;
      hint.textContent = '無法載入 3D 展示，目前顯示靜態商品圖。請確認瀏覽器支援 WebGL 2 或重新整理頁面。';
      controls.forEach((element) => { element.hidden = true; });
    }
    viewer.addEventListener('load', () => {
      if (!viewer.src || !viewer.inert) return;
      const status = viewer.contentDocument?.getElementById('status');
      if (!status) return showFallback();
      const check = () => {
        if (status.textContent.includes('無法載入')) showFallback();
      };
      statusObserver = new MutationObserver(check);
      statusObserver.observe(status, { childList: true, subtree: true });
      check();
    });
    function showViewer(event) {
      if (event.source !== viewer.contentWindow || event.origin !== location.origin ||
          event.data !== 'parfum-viewer-ready') return;
      clearTimeout(timeout);
      statusObserver?.disconnect();
      hint.textContent = instructions;
      controls.forEach((element) => { element.hidden = false; });
      viewer.removeAttribute('inert');
      viewer.previousElementSibling.hidden = true;
      window.removeEventListener('message', showViewer);
      // 部分 WebKit 版本不會把 iframe 內的滾輪交回外層頁面。第一次先讓瀏覽器原生處理，
      // 外層沒動才改為轉送；一律攔截會讓 Chromium 失去平滑捲動。Ctrl／⌘ 留給檢視器縮放。
      let forward = null;
      let probeTop = 0;
      const stage = viewer.contentDocument.getElementById('stage');
      icon.hidden = false;
      rotation.hidden = false;
      if (pendingView && pendingView !== 'front') dismissRotation();
      // 只在檢視器真的轉動或縮放後收起提示。直向捲頁會取消指標。
      const camera = () => viewerApi()?.cameraState();
      const pointers = new Map();
      const checkCamera = (before) => {
        if (!before || rotation.classList.contains('is-interacted')) return;
        const after = camera();
        if (after && (before.azimuth !== after.azimuth || before.elevation !== after.elevation ||
            before.zoom !== after.zoom)) dismissRotation();
      };
      // 外頁的動畫幀可能先於 iframe，等檢視器完成一次渲染再比較。
      const afterRender = (before) => {
        if (!before || rotation.classList.contains('is-interacted')) return;
        viewer.contentWindow.requestAnimationFrame(() => requestAnimationFrame(() => checkCamera(before)));
      };
      stage?.addEventListener('pointerdown', (event) => {
        if (event.button === 0) pointers.set(event.pointerId, camera());
      });
      stage?.addEventListener('pointercancel', (event) => pointers.delete(event.pointerId));
      stage?.addEventListener('pointerup', (event) => {
        afterRender(pointers.get(event.pointerId));
        pointers.delete(event.pointerId);
      });
      // 捕獲階段先記錄按鍵或滾輪操作前的相機狀態。
      stage?.addEventListener('keydown', (event) => {
        if (event.key.startsWith('Arrow')) afterRender(camera());
      }, true);
      stage?.addEventListener('wheel', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.deltaY) afterRender(camera());
      }, { capture: true, passive: true });
      stage?.addEventListener('wheel', (event) => {
        if (event.ctrlKey || event.metaKey || !event.deltaY || forward === false) return;
        const top = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? window.innerHeight
          : event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
        if (forward) {
          if (!event.cancelable) return;
          event.preventDefault();
          window.scrollBy({ top, behavior: 'instant' });
          return;
        }
        if (probeTop) { probeTop += top; return; }
        const start = window.scrollY;
        const end = document.documentElement.scrollHeight - window.innerHeight;
        if (top > 0 ? start >= end : start <= 0) return;
        probeTop = top;
        setTimeout(() => {
          forward = window.scrollY === start;
          if (forward) window.scrollBy({ top: probeTop, behavior: 'instant' });
          probeTop = 0;
        }, 150);
      }, { passive: false });
      connectAngles();
    }
    window.addEventListener('message', showViewer);

    // 視角按鈕（Figma footer.view-controls）：呼叫檢視器的 perfume.selectView；
    // 使用者在檢視器裡拖曳時，檢視器會清掉自己按鈕的選取狀態，這裡同步過來。
    const angleButtons = [...document.querySelectorAll('.view-controls__angles [data-view]')];
    let pendingView = null;
    const setPressed = (view) => {
      angleButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
    };
    const viewerApi = () => {
      try { return viewer.contentWindow && viewer.contentWindow.perfume; } catch (error) { return null; }
    };
    function connectAngles() {
      const api = viewerApi();
      if (!api) return;
      if (pendingView) { api.selectView(pendingView); pendingView = null; }
      let frameButtons = [];
      try { frameButtons = [...viewer.contentDocument.querySelectorAll('[data-view]')]; } catch (error) { return; }
      const sync = () => {
        const active = frameButtons.find((button) => button.getAttribute('aria-pressed') === 'true');
        setPressed(active ? active.dataset.view : null);
      };
      const observer = new MutationObserver(sync);
      frameButtons.forEach((button) => observer.observe(button, { attributes: true, attributeFilter: ['aria-pressed'] }));
      sync();
    }
    angleButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const api = viewerApi();
        if (!viewer.inert && button.getAttribute('aria-pressed') !== 'true') dismissRotation();
        setPressed(button.dataset.view);
        if (api && api.ready && !viewer.hasAttribute('inert')) api.selectView(button.dataset.view);
        else { pendingView = button.dataset.view; loadViewer(); }
      });
    });

    // 3D 檢視器約 730KB：等首屏內容載完、瀏覽器空閒時在背景載入，不和首屏搶頻寬；
    // 若使用者在那之前就捲近展示區，立刻開始載入。載入完成前先顯示靜態瓶身圖。
    // 觸控為主的裝置（手機、平板）CPU 弱、流量可能計費，Three.js 解析會長時間佔住主執行緒，
    // 所以不做空閒預載，只在捲近、錨點進入或按視角按鈕時載入。以觸控而非視窗寬度判斷，
    // 是因為成本來自裝置效能；桌機縮窄視窗仍有足夠效能，維持預載。
    // rootMargin 一個視窗高：展示區在手機約第三屏，使用者離開首屏後才開始下載，到達前約有一屏的下載時間。
    let viewerObserver;
    const loadViewer = () => {
      if (viewerObserver) viewerObserver.disconnect();
      if (!viewer.src) {
        timeout = setTimeout(showFallback, 30000);
        viewer.src = viewer.dataset.viewerSrc;
      }
    };
    const loadWhenIdle = () => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(loadViewer, { timeout: 2000 });
      else window.setTimeout(loadViewer, 200);
    };
    const hasObserver = 'IntersectionObserver' in window;
    if (!hasObserver || !window.matchMedia('(pointer: coarse)').matches) {
      if (document.readyState === 'complete') loadWhenIdle();
      else window.addEventListener('load', loadWhenIdle, { once: true });
    }
    const showcaseLinked = () => location.hash === '#' + viewer.closest('section').id;
    if (showcaseLinked()) loadViewer();
    window.addEventListener('hashchange', () => { if (showcaseLinked()) loadViewer(); });
    if (hasObserver) {
      viewerObserver = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadViewer();
      }, { rootMargin: '100% 0px' });
      viewerObserver.observe(viewer);
    }
  }

  /* ---------- 手風琴（Product / Accordion） ---------- */
  const initAccordion = () => {
    document.querySelectorAll('[data-accordion] .accordion-trigger').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const panel = document.getElementById(trigger.getAttribute('aria-controls'));
        const open = trigger.getAttribute('aria-expanded') !== 'true';
        trigger.setAttribute('aria-expanded', String(open));
        panel.hidden = !open;
      });
    });
  };

  /* ---------- 香調時間軸：捲動淡入＋中央線延伸 ---------- */
  const initTimeline = () => {
    const root = document.querySelector('[data-scent-timeline]');
    if (!root) return;
    const items = [...root.querySelectorAll('[data-scent-item]')];
    const progress = root.querySelector('[data-timeline-progress]');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      items.forEach((item) => item.classList.add('is-visible'));
      if (progress) progress.style.transform = 'scaleY(1)';
      return;
    }
    root.classList.add('is-animated');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target); // 已出現的不再隱藏
        }
      });
    }, { threshold: 0.6 });
    items.forEach((item) => io.observe(item));

    const body = root.querySelector('.scent-timeline-body');
    let ticking = false;
    const update = () => {
      ticking = false;
      const rect = body.getBoundingClientRect();
      const anchor = window.innerHeight * 0.6;
      const ratio = Math.min(1, Math.max(0, (anchor - rect.top) / rect.height));
      progress.style.transform = `scaleY(${ratio.toFixed(3)})`;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  };

  /* ---------- 評論輪播 ---------- */
  const initReviews = () => {
    const track = document.querySelector('[data-review-track]');
    if (!track) return;
    const prev = document.querySelector('[data-review-prev]');
    const next = document.querySelector('[data-review-next]');
    const thumb = document.querySelector('[data-review-thumb]');
    const step = () => {
      const card = track.querySelector('li');
      const gap = parseFloat(getComputedStyle(track).columnGap) || 24;
      return card ? card.getBoundingClientRect().width + gap : 300;
    };
    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      const pos = track.scrollLeft;
      if (prev) prev.disabled = pos <= 2;
      if (next) next.disabled = pos >= max - 2;
      if (thumb) {
        const visible = track.clientWidth / track.scrollWidth;
        thumb.style.width = `${Math.min(100, visible * 100)}%`;
        thumb.style.transform = `translateX(${max > 0 ? (pos / max) * ((1 / visible) - 1) * 100 : 0}%)`;
      }
    };
    const behavior = reduceMotion ? 'auto' : 'smooth';
    if (prev) prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior }));
    if (next) next.addEventListener('click', () => track.scrollBy({ left: step(), behavior }));
    // 捲動與縮放時每個畫格最多更新一次
    let pending = false;
    const queue = () => { if (!pending) { pending = true; window.requestAnimationFrame(() => { pending = false; update(); }); } };
    track.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    update();
  };

  initAccordion();
  initTimeline();
  initReviews();
})();

/* ---------- 商品頁區塊導覽 ---------- */
(() => {
  const links = [...document.querySelectorAll('.section-nav-list a[href^="#"]')];
  if (!links.length) return;

  const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
  const descending = sections.slice().reverse();
  let activeSection;
  let frame = 0;

  const update = () => {
    frame = 0;
    const readingLine = window.innerHeight * 0.25;
    const section = descending.find((item) => item.getBoundingClientRect().top <= readingLine) ?? sections[0];
    if (section === activeSection) return;

    activeSection = section;
    links.forEach((link, index) => {
      const current = sections[index] === section;
      link.classList.toggle('is-active', current);
      if (current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };

  const scheduleUpdate = () => {
    if (!frame) frame = window.requestAnimationFrame(update);
  };

  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  update();
})();

/* ---------- 品牌影片：關閉下載 ----------
   控制列的下載鈕由 controlslist="nodownload" 隱藏；這裡再關掉影片上的右鍵選單（另存影片） */
document.querySelector('.film-video')?.addEventListener('contextmenu', (e) => e.preventDefault());
