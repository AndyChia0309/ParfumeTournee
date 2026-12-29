(() => {
  const key = 'pt-intro-seen';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches || !window.HTMLDialogElement?.prototype.showModal) return;
  try {
    if (sessionStorage.getItem(key)) return;
  } catch {
    // 儲存空間被封鎖時仍可操作邀請函。
  }

  const intro = document
    .querySelector('#home-intro')
    .content.firstElementChild.cloneNode(true);
  const video = intro.querySelector('video');
  const poster = intro.querySelector('img');
  const open = intro.querySelector('.intro-open');
  const skip = intro.querySelector('.intro-skip');
  const slogan = intro.querySelector('p');
  const loading = intro.querySelector('.intro-loading');
  let closing = false;
  let frame;
  let timeout;
  let deadline;
  let lastTime = 0;

  // iOS 不理會 preload="auto"，點擊後才開始下載；手機改用低位元率版本，避免邊播邊等。
  if (matchMedia('(max-width: 767px), (pointer: coarse)').matches)
    video.src = video.dataset.mobileSrc;

  function finish() {
    if (closing) return;
    closing = true;
    clearTimeout(timeout);
    clearTimeout(deadline);
    cancelAnimationFrame(frame);
    loading.hidden = true;
    video.pause();
    if (!open.disabled) {
      video.removeAttribute('src');
      video.load();
    }
    slogan.hidden = true;
    motion.removeEventListener('change', finish);
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      // 不讓寫入失敗阻止退場。
    }
    intro.classList.add('closing');
    setTimeout(
      () => {
        intro.close();
        intro.remove();
      },
      motion.matches ? 0 : 500,
    );
  }

  function watchProgress() {
    clearTimeout(timeout);
    // 起播可等 8 秒；播放中途停住 5 秒就直接進首頁。
    if (!closing) timeout = setTimeout(finish, lastTime ? 5000 : 8000);
  }

  // 以媒體時鐘決定透明度，緩衝或暫停時文字與片尾轉場也會停下。
  function sync() {
    if (closing) return;
    const t = video.currentTime;
    const opacity = Math.min(1, t - 9, 13.2 - t);
    slogan.hidden = opacity <= 0;
    slogan.style.opacity = Math.max(0, opacity);
    // 接著影片自身的變亮淡到網站底色，並在播完前完成，避免停在片尾的羊皮紙色。
    const ending = Math.min(1, Math.max(0, (t - 12.7) / 0.8));
    intro.classList.toggle('ending', ending > 0);
    video.style.opacity = 1 - ending;
    frame = requestAnimationFrame(sync);
  }

  open.onclick = () => {
    if (closing) return;
    open.disabled = true;
    skip.focus({ preventScroll: true });
    loading.hidden = false;
    watchProgress();
    // 影片約 14 秒；斷斷續續的緩衝會一直重設上面的計時，所以另設總時限。
    deadline = setTimeout(finish, 25000);
    try {
      if (video.currentTime) video.currentTime = 0;
      video.play().catch(finish);
      frame = requestAnimationFrame(sync);
    } catch {
      finish();
    }
  };

  // macOS WebKit 預設會略過按鈕，明確維持兩個操作的鍵盤順序。
  intro.onkeydown = (event) => {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const first = document.activeElement === intro;
    const toSkip =
      open.disabled ||
      document.activeElement === open ||
      (first && event.shiftKey);
    (toSkip ? skip : open).focus({ preventScroll: true });
  };
  skip.onclick = finish;
  intro.oncancel = (event) => {
    event.preventDefault();
    finish();
  };
  motion.addEventListener('change', finish);
  video.onended = video.onerror = finish;
  video.onwaiting = () => {
    if (open.disabled && !closing) loading.hidden = false;
  };
  video.onplaying = () => {
    loading.hidden = true;
    poster.parentElement?.remove();
  };
  video.ontimeupdate = () => {
    // 只有畫面真的前進才算進度，停在原地的 timeupdate 不延長等待。
    if (!open.disabled || video.currentTime === lastTime) return;
    lastTime = video.currentTime;
    watchProgress();
  };

  // 等待首頁 load 和海報繪製，再讓同一個 video 自行決定緩衝量。
  function preload() {
    if (
      closing ||
      open.disabled ||
      motion.matches ||
      navigator.connection?.saveData
    )
      return;
    video.preload = 'auto';
  }
  poster.onerror = () => {
    if (poster.currentSrc.endsWith('.webp')) {
      intro.querySelector('source').remove();
    } else finish();
  };
  poster.onload = () => {
    if (open.disabled || closing) return;
    clearTimeout(timeout);
    const afterPaint = () =>
      requestAnimationFrame(() => requestAnimationFrame(preload));
    if (document.readyState === 'complete') afterPaint();
    else window.addEventListener('load', afterPaint, { once: true });
  };
  watchProgress();
  document.body.append(intro);
  intro.showModal();
  intro.focus({ preventScroll: true });
})();
