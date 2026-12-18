/* 首頁互動 */
(() => {
  const sectionNav = document.querySelector('.section-nav');
  const sectionLinks = [...document.querySelectorAll('.section-nav-list a')];
  const primaryLinks = [...document.querySelectorAll('.primary-nav-list a')];
  const sections = [...document.querySelectorAll('main > section[id]')];

  /* ---------- 目前區塊：側邊圓點＋主選單高亮 ---------- */
  const navMap = {
    'brand-story': 'brand-story',
    'story-flow': 'brand-story',
    colleen: 'brand-story',
    'interactive-story': 'interactive-story',
    fragrance: 'fragrance',
    'about-us': 'about-us',
  };

  const setActive = (id) => {
    sectionLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${id}`));
    primaryLinks.forEach((a) => {
      const match = (a.dataset.section ? `#${a.dataset.section}` : a.getAttribute('href')) === `#${navMap[id]}`;
      if (match) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    const current = document.getElementById(id);
    sectionNav.classList.toggle('on-dark', !!current && current.classList.contains('section--dark'));
  };

  // 以畫面中線判斷目前所在區塊
  const activeObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setActive(entry.target.id);
      });
    },
    { rootMargin: '-50% 0px -50% 0px' }
  );
  sections.forEach((s) => activeObserver.observe(s));
  setActive(sections[0].id);

  /* ---------- 捲動進場動畫 ---------- */
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );
    revealEls.forEach((el) => revealObserver.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }
})();

/* ---------- 故事流程（手機版）：水平滑動＋左右箭頭＋頁點 ---------- */
(() => {
  const root = document.querySelector('[data-story-carousel]');
  if (!root) return;
  const track = root.querySelector('[data-story-track]');
  const steps = [...track.children];
  const prev = root.querySelector('[data-story-prev]');
  const next = root.querySelector('[data-story-next]');
  const dots = [...root.querySelectorAll('.story-carousel__dots span')];
  const current = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  const go = (i) => {
    const k = Math.max(0, Math.min(steps.length - 1, i));
    track.scrollTo({ left: k * track.clientWidth, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const sync = () => {
    const i = current();
    dots.forEach((d, k) => d.classList.toggle('is-current', k === i));
    prev.disabled = i <= 0;
    next.disabled = i >= steps.length - 1;
  };
  prev.addEventListener('click', () => go(current() - 1));
  next.addEventListener('click', () => go(current() + 1));
  // 捲動與縮放時每個畫格最多同步一次
  let pending = false;
  const queue = () => { if (!pending) { pending = true; window.requestAnimationFrame(() => { pending = false; sync(); }); } };
  track.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  sync();
})();
