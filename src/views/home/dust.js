/* 首頁、手機選單與購物車抽屜共用光塵。site.js 先載入，首頁另須等 intro.js 建立開場視窗。 */
(() => {
  function createDust(canvas, menu = false) {
    const ctx = canvas.getContext('2d');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const intro = menu ? null : document.querySelector('.intro');
    const MAX = 160;
    const AREA = 15000; // 每顆分到的面積（CSS px²），1080p 約等於影片的密度
    let ready = !menu && !intro;
    const visible = new Set();
    let count = 0;
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let timer;

    const rand = (min, max) => min + Math.random() * (max - min);

    // 位置存成比例，視窗改變大小時不必重新撒點
    function spawn(p, age = 0) {
      const blurry = Math.random() < 0.08;
      p.x = Math.random();
      p.y = Math.random();
      p.vx = rand(-5, 5);
      p.vy = rand(-12, -3);
      p.size = blurry ? rand(24, 40) : 6 + 11 * Math.random() ** 2;
      p.alpha = blurry ? rand(0.16, 0.28) : rand(0.45, 0.95);
      p.life = rand(7, 16);
      p.age = age * p.life;
      p.phase = rand(0, Math.PI * 2);
      p.speed = rand(0.8, 2);
      return p;
    }
    const dust = Array.from({ length: MAX }, () => spawn({}, Math.random()));

    // 光點先畫成一張小圖再縮放貼上，比每幀重建漸層省
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const pen = sprite.getContext('2d');
    const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'black');
    glow.addColorStop(0.3, 'rgb(0 0 0 / 75%)');
    glow.addColorStop(0.6, 'rgb(0 0 0 / 20%)');
    glow.addColorStop(1, 'transparent');
    pen.fillStyle = glow;
    pen.fillRect(0, 0, 64, 64);
    pen.globalCompositeOperation = 'source-in';
    pen.fillStyle = getComputedStyle(canvas).getPropertyValue('--color-dust');
    pen.fillRect(0, 0, 64, 64);

    function draw() {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < count; i++) {
        const p = dust[i];
        // 越靠近畫面中央的標誌與內文越淡，不干擾閱讀
        const edge = Math.min(1, Math.hypot((p.x - 0.5) / 0.36, (p.y - 0.5) / 0.46));
        const twinkle = 0.75 + 0.25 * Math.sin(p.phase + p.age * p.speed);
        ctx.globalAlpha = p.alpha * twinkle * Math.sin((Math.PI * p.age) / p.life) * (0.25 + 0.75 * edge ** 2);
        ctx.drawImage(sprite, p.x * width - p.size / 2, p.y * height - p.size / 2, p.size, p.size);
      }
    }

    function tick(now) {
      // 停下再恢復時第一幀不補算，避免光點瞬移
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      for (let i = 0; i < count; i++) {
        const p = dust[i];
        p.age += dt;
        if (p.age >= p.life) spawn(p);
        // 由中心緩慢向外推，對應影片片尾的推鏡
        p.x += (p.vx / width + (p.x - 0.5) * 0.015) * dt;
        p.y += (p.vy / height + (p.y - 0.5) * 0.015) * dt;
      }
      draw();
      frame = requestAnimationFrame(tick);
    }

    function update() {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      if (!ready || !count) return;
      canvas.classList.add('is-on');
      if (motion.matches) draw();
      else if ((menu || visible.size) && !document.hidden) frame = requestAnimationFrame(tick);
    }

    function resize() {
      if (menu && (!ready || document.hidden)) return;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const w = Math.round(canvas.clientWidth * ratio);
      const h = Math.round(canvas.clientHeight * ratio);
      // 手機網址列伸縮也會觸發 resize，尺寸沒變就不重設
      if (canvas.width === w && canvas.height === h) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      count = Math.min(MAX, Math.round((width * height) / AREA));
      canvas.width = w;
      canvas.height = h;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      // 改尺寸會清空畫布，立刻補畫才不會閃一下
      draw();
      update();
    }

    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(resize, 150);
    });
    function sync() {
      resize();
      update();
    }
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', update);
    if (menu) {
      return (open) => {
        ready = open;
        sync();
      };
    }
    resize();
    // 內縮 1px：深色區塊剛好填滿視窗時，相鄰區塊的邊緣貼齊不算可見
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => visible[entry.isIntersecting ? 'add' : 'delete'](entry.target));
        update();
      },
      { rootMargin: '-1px' }
    );
    document.querySelectorAll('[data-dust]').forEach((section) => observer.observe(section));
    // 開場蓋住頁面時不畫，等視窗關閉（播完、跳過、Esc 都會走到）再淡入
    intro?.addEventListener('close', () => {
      ready = true;
      update();
    });
  }

  PT.createDust = createDust;
  const home = document.querySelector('.home-dust');
  if (home) createDust(home);
})();
