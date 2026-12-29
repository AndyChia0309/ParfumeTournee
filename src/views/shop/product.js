/* 商品頁：3D 展示、香調時間軸、評論輪播與區塊導覽 */
(() => {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const viewer = document.querySelector('.product-hero-bottle iframe');
  if (viewer) {
    const section = viewer.closest('.product-showcase');
    const statusMessage = section.querySelector('.view-controls__status');
    const loadingText = section.querySelector('.viewer-loading__text');
    const controls = document.querySelectorAll('.view-controls__angles, .view-controls__help');
    let timeout;
    let statusObserver;
    function showFallback() {
      if (!viewer.inert) return;
      section.classList.remove('is-loading');
      loadingText.textContent = '';
      statusMessage.textContent = '無法載入 3D 展示，目前顯示靜態商品圖。請確認瀏覽器支援 WebGL 2 或重新整理頁面。';
      controls.forEach((element) => { element.hidden = true; });
    }
    viewer.addEventListener('load', async () => {
      if (!viewer.src || !viewer.inert) return;
      const status = viewer.contentDocument?.getElementById('status');
      if (!status) return showFallback();
      const check = () => {
        if (status.textContent.includes('無法載入')) showFallback();
      };
      statusObserver = new MutationObserver(check);
      statusObserver.observe(status, { childList: true, subtree: true });
      check();

      // 第一幀可能長時間佔用主執行緒，讓已按下的購買操作先完成。
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const purchaseOpen = () => document.querySelector('.purchase-dialog[open], [data-cart-drawer]:not([hidden])');
      if (purchaseOpen()) {
        clearTimeout(timeout);
        await new Promise((resolve) => {
          const observer = new MutationObserver(() => {
            if (purchaseOpen()) return;
            observer.disconnect();
            resolve();
          });
          document.querySelectorAll('.purchase-dialog, [data-cart-drawer]').forEach((element) => {
            observer.observe(element, { attributeFilter: ['open', 'hidden'] });
          });
        });
        timeout = setTimeout(showFallback, 30000);
      }
      viewer.contentWindow.dispatchEvent(new Event('parfum-start'));
    });
    function showViewer(event) {
      if (event.source !== viewer.contentWindow || event.origin !== location.origin ||
          event.data !== 'parfum-viewer-ready') return;
      clearTimeout(timeout);
      statusObserver?.disconnect();
      statusMessage.textContent = '';
      controls.forEach((element) => { element.hidden = false; });
      angleButtons.forEach((button) => { button.disabled = false; });
      viewer.removeAttribute('inert');
      // 靜態圖留在 3D 底下，由 CSS 等 3D 淡入後才隱藏，中間不會露出空白
      section.classList.remove('is-loading');
      section.classList.add('is-ready');
      loadingText.textContent = '3D 模型已就緒';
      window.removeEventListener('message', showViewer);
      // 部分 WebKit 版本不會把 iframe 內的滾輪交回外層頁面。第一次先讓瀏覽器原生處理，
      // 外層沒動才改為轉送；一律攔截會讓 Chromium 失去平滑捲動。Ctrl／⌘ 留給檢視器縮放。
      let forward = null;
      let probeTop = 0;
      const stage = viewer.contentDocument.getElementById('stage');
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
      describeStage();
      connectAngles();
    }
    // 檢視器裡的朗讀說明要和外頁顯示的提示相同；顯示哪一句由 CSS 依輸入裝置決定。
    const coarse = window.matchMedia('(pointer: coarse)');
    function describeStage() {
      const help = viewer.contentDocument?.getElementById('controls-help');
      const text = document.querySelector(`.view-controls__text--${coarse.matches ? 'touch' : 'mouse'}`);
      if (help) help.textContent = text.textContent;
    }
    coarse.addEventListener('change', describeStage);
    window.addEventListener('message', showViewer);

    // 視角按鈕（Figma footer.view-controls）：呼叫檢視器的 perfume.selectView；
    // 使用者在檢視器裡拖曳時，檢視器會清掉自己按鈕的選取狀態，這裡同步過來。
    const angleButtons = [...document.querySelectorAll('.view-controls__angles [data-view]')];
    const setPressed = (view) => {
      angleButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
    };
    const viewerApi = () => {
      try { return viewer.contentWindow && viewer.contentWindow.perfume; } catch (error) { return null; }
    };
    function connectAngles() {
      const api = viewerApi();
      if (!api) return;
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
        setPressed(button.dataset.view);
        viewerApi()?.selectView(button.dataset.view);
      });
    });

    // 由程式填入文字，螢幕報讀器才會把它當成狀態變更唸出來
    section.classList.add('is-loading');
    loadingText.textContent = '3D 模型載入中';

    const loadViewer = () => {
      if (viewer.src) return;
      timeout = setTimeout(showFallback, 30000);
      viewer.src = viewer.dataset.viewerSrc;
    };
    // 首屏是文字主視覺。等待字型、首屏圖示與靜態瓶身解碼，跨一個繪製週期後立即預載。
    // 直接指定展示區時優先載入。
    const preload = async () => {
      const images = document.querySelectorAll('#product-hero img, .product-hero-bottle > img');
      await Promise.allSettled([document.fonts.ready, ...Array.from(images, (img) => img.decode())]);
      requestAnimationFrame(() => requestAnimationFrame(loadViewer));
    };
    const loadLinked = () => {
      if (location.hash === '#' + viewer.closest('section').id) loadViewer();
    };
    loadLinked();
    window.addEventListener('hashchange', loadLinked);
    if (document.readyState === 'complete') preload();
    else window.addEventListener('load', preload, { once: true });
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
