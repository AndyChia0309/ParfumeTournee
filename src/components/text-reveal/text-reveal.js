/* 文字由左至右淡入：.text-reveal 第一次進入畫面時播放一次。
   首頁標語由 intro.js 從 template 複製出來，所以要在 intro.js 之後載入。 */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;

  // 帶 hidden 的文字要等到顯示後才算進入畫面，不必另外通知。
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      observer.unobserve(target);
      target.classList.add('is-visible');
    });
  }, { threshold: 0.15 });

  document.querySelectorAll('.text-reveal').forEach((el) => {
    // 播完或中途被隱藏都拿掉遮罩，再次出現時不重播。
    const done = () => el.classList.remove('is-ready');
    el.addEventListener('animationend', done, { once: true });
    el.addEventListener('animationcancel', done, { once: true });
    el.classList.add('is-ready');
    observer.observe(el);
  });
})();
