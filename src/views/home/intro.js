(() => {
  const key = 'pt-intro-seen';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches) return;
  try {
    if (sessionStorage.getItem(key)) return; // eslint-disable-line no-restricted-properties -- 早於 site.js 執行，不能用 PT.store
  } catch {
    // 儲存空間被封鎖時仍可操作邀請函。
  }

  const intro = document
    .querySelector('#home-intro')
    .content.firstElementChild.cloneNode(true);
  const video = intro.querySelector('video');
  const poster = intro.querySelector('img');
  const logo = intro.querySelector('.intro-logo');
  const fade = intro.querySelector('.intro-fade');
  const open = intro.querySelector('.intro-open');
  const skip = intro.querySelector('.intro-skip');
  const slogan = intro.querySelector('p');
  const loading = intro.querySelector('.intro-loading');
  let closing = false;
  let frame;
  let timeout;
  let deadline;
  let lastTime = 0;
  let shownTime = 0;
  let movedAt = 0;
  const fallback = video.dataset.fallback;
  let file = video.getAttribute('src');
  let request = new AbortController();
  let downloading = false;
  let ready = false;
  let blobUrl;
  let attempt = 0;
  let watchingPaint = false;
  // 最近 8 格畫出來的時間；沒有新畫面多久就算解碼跟不上。
  let painted = [];
  let paintedCount = 0;
  let paintedTime = 0;
  let waitingSince = 0;
  let lastSync = 0;
  // 中途改接備用影片：從 resumeAt 接著播，接上前用 still 蓋住。
  let switching = false;
  let resumeAt = 0;
  let still;

  const previousFocus = document.activeElement;
  const changed = new Set();
  const listeners = new AbortController();
  let removal;
  let paint;

  const startY = scrollY;

  // 上下延伸的高度由 intro.css 依工具列是否伸縮決定，沒有工具列時是 0。
  function bleed() {
    return parseFloat(getComputedStyle(intro).scrollMarginTop) || 0;
  }

  function pin() {
    // 雙指放大後要能移動畫面，縮回原尺寸再固定。
    if (closing || visualViewport?.scale > 1.01) return;
    const top = bleed();
    if (Math.abs(scrollY - top) > 0.5) scrollTo({ top, behavior: 'instant' });
  }

  function lock() {
    const signal = listeners.signal;
    const block = (event) => {
      if (event.touches?.length > 1 || event.ctrlKey || visualViewport?.scale > 1.01) return;
      if (event.cancelable) event.preventDefault();
    };
    document.addEventListener('touchmove', block, { passive: false, signal });
    document.addEventListener('wheel', block, { passive: false, signal });
    // 點狀態列、還原捲動位置等都擋不掉，只能捲回來。
    for (const type of ['scroll', 'resize', 'load', 'pageshow'])
      window.addEventListener(type, pin, { signal });
    visualViewport?.addEventListener('resize', pin, { signal });
    pin();
  }

  // 首頁捲回原位，開場同步位移，淡出時畫面不跳動。
  function unlock() {
    const target =
      location.hash &&
      document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView({ behavior: 'instant' });
    else scrollTo({ top: startY, behavior: 'instant' });
    intro.style.top = scrollY - bleed() + 'px';
  }

  // 只接管尚未 inert 的兄弟，包含稍後插入的選單、抽屜等。
  function isolate() {
    if (intro.parentNode !== document.body) {
      finish('removed');
      cleanup();
      return;
    }
    for (const node of document.body.children) {
      if (node === intro || node.matches('script, template, style, link, [inert]')) continue;
      node.setAttribute('inert', '');
      changed.add(node);
    }
  }
  const observer = new MutationObserver(isolate);

  function cleanup() {
    observer.disconnect();
    clearTimeout(removal);
    listeners.abort();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    open.onclick = skip.onclick = null;
    poster.onload = poster.onerror = null;
    video.onended =
      video.onerror =
      video.ontimeupdate =
      video.onprogress =
      video.onloadedmetadata =
        null;
    intro.remove();
    intro.classList.remove('closing', 'ending');
    for (const node of changed) node.removeAttribute('inert');
    changed.clear();
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    // 光塵在開場移除後才啟動。
    intro.dispatchEvent(new Event('close'));
  }

  // reason 寫在元素上，測試與排查時才看得出是使用者跳過，還是哪一個保護讓它退場。
  function finish(reason) {
    if (closing) return;
    closing = true;
    intro.dataset.exit = reason;
    clearTimeout(timeout);
    clearTimeout(deadline);
    cancelAnimationFrame(frame);
    cancelAnimationFrame(paint);
    loading.hidden = true;
    request.abort();
    video.pause();
    if (!open.disabled) {
      video.removeAttribute('src');
      video.load();
    }
    slogan.hidden = true;
    motion.removeEventListener('change', onMotion);
    try {
      sessionStorage.setItem(key, '1'); // eslint-disable-line no-restricted-properties -- 早於 site.js 執行，不能用 PT.store
    } catch {
      // 不讓寫入失敗阻止退場。
    }
    intro.classList.add('closing');
    unlock();
    removal = setTimeout(cleanup, motion.matches ? 0 : 500);
  }

  // 4K 只給確定播得順的裝置。不看 hardwareConcurrency：Safari 會刻意少報，好的 iPhone 會被誤判。
  async function canPlay4K() {
    if (navigator.deviceMemory < 4) return 'memory';
    if (!navigator.mediaCapabilities?.decodingInfo) return 'no-api';
    try {
      const { supported, smooth } =
        await navigator.mediaCapabilities.decodingInfo({
          type: 'file',
          video: {
            contentType: 'video/mp4; codecs="avc1.640033"',
            width: 3840,
            height: 2160,
            framerate: 24,
            bitrate: 1952518,
          },
        });
      return supported && smooth ? 'smooth' : 'not-smooth';
    } catch {
      return 'query-failed';
    }
  }
  // 一進站就查，等海報和首頁載入時通常已有答案，不拖慢下載。
  const capability = canPlay4K();

  async function chooseVideo() {
    let timer;
    const reason = await Promise.race([
      capability,
      new Promise(
        (resolve) => (timer = setTimeout(resolve, 300, 'query-timeout')),
      ),
    ]);
    clearTimeout(timer);
    // 查詢期間可能已經改用備用影片。
    if (intro.dataset.video) return;
    if (reason !== 'smooth') file = fallback;
    intro.dataset.video = file.split('/').pop();
    intro.dataset.videoReason = reason;
  }

  // 改用 1080p；已經是 1080p 就回傳 false，由呼叫端退場。
  function useFallback(reason) {
    if (closing || file === fallback) return false;
    file = fallback;
    intro.dataset.video = file.split('/').pop();
    intro.dataset.videoSwitch = reason;
    if (open.disabled) {
      switching = true;
      // 解碼卡住時聲音的時鐘可能還在走，從最後看到的畫面接才不會漏。
      resumeAt = video.requestVideoFrameCallback
        ? paintedTime
        : video.currentTime;
      if (!poster.isConnected) freeze();
    }
    attempt++;
    lastTime = 0;
    request.abort();
    request = new AbortController();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = null;
    downloading = ready = false;
    // 同一個 video 元素已在點擊時解除手勢限制，換來源後可以直接播。
    video.removeAttribute('src');
    video.load();
    if (open.disabled) watchProgress();
    download();
    return true;
  }

  function freeze() {
    still = document.createElement('canvas');
    still.width = 1920;
    still.height = 1080;
    still.style.opacity = video.style.opacity;
    try {
      still.getContext('2d').drawImage(video, 0, 0, 1920, 1080);
    } catch {
      // 解碼器已壞、取不到畫面時，就只剩舞台底色和載入提示。
    }
    video.after(still);
  }

  function onPaint(_, data) {
    if (closing) return;
    video.requestVideoFrameCallback(onPaint);
    if (switching) return;
    paintedTime = data?.mediaTime ?? video.currentTime;
    recordPaint();
    removePoster();
  }

  function recordPaint() {
    painted.push(performance.now());
    if (painted.length > 8) painted.shift();
  }

  function resetPaint() {
    painted = [];
    waitingSince = performance.now();
  }

  // 只在資料已經到手時計時，網路慢不會被當成解碼跟不上。
  function hasDataAhead() {
    if (blobUrl) return true;
    const { buffered, currentTime, duration } = video;
    for (let i = 0; i < buffered.length; i++)
      if (
        buffered.start(i) <= currentTime + 0.1 &&
        buffered.end(i) >= Math.min(currentTime + 1, duration - 0.1)
      )
        return true;
    return false;
  }

  function checkDecoding() {
    const now = performance.now();
    const gap = now - lastSync;
    lastSync = now;
    if (!ready || file === fallback) return;
    if (!video.requestVideoFrameCallback) {
      const quality = video.getVideoPlaybackQuality?.();
      const count = quality
        ? quality.totalVideoFrames - quality.droppedVideoFrames
        : video.currentTime;
      if (count !== paintedCount) recordPaint();
      paintedCount = count;
    }
    // 切到背景、暫停、跳轉或網頁自己卡住，都不是解碼的問題。
    if (
      gap > 500 ||
      video.seeking ||
      (painted.length && video.paused) ||
      !hasDataAhead()
    )
      resetPaint();
    else if (
      painted.length ? now - painted[0] > 2000 : now - waitingSince > 4000
    )
      useFallback(painted.length ? 'slow-frames' : 'no-frames');
  }

  function watchProgress() {
    clearTimeout(timeout);
    // 起播前 8 秒、播放中 5 秒內，畫面沒前進也沒收到新資料才算停住；慢但有在下載就繼續等。
    if (!closing)
      timeout = setTimeout(
        () => {
          if (switching && ready && resumeAt) {
            // 跳轉沒有完成就從頭播，總比直接進首頁好。
            resumeAt = 0;
            video.src = blobUrl ?? file;
            play();
          } else finish(lastTime ? 'stalled' : 'no-data');
        },
        lastTime ? 5000 : 8000,
      );
  }

  // 以媒體時鐘決定透明度，緩衝或暫停時文字與片尾轉場也會停下。
  function sync() {
    if (closing) return;
    checkDecoding();
    if (
      switching &&
      !video.seeking &&
      video.readyState > 2 &&
      video.currentTime > resumeAt
    )
      switching = false;
    // 還沒接上前，標語和片尾轉場停在中斷的時間。
    const t = switching ? resumeAt : video.currentTime;
    // 載入提示只看影片時間有沒有前進：網路慢時 playing 會在畫面動之前就觸發，之後也不一定再送 waiting。
    if (!switching && t !== shownTime) {
      shownTime = t;
      movedAt = performance.now();
      loading.hidden = true;
      removePoster();
    } else if (switching || performance.now() - movedAt > 500)
      loading.hidden = false;
    const opacity = Math.min(1, t - 9, 13.2 - t);
    slogan.hidden = opacity <= 0;
    slogan.style.opacity = Math.max(0, opacity);
    // 接著影片自身的變亮淡到網站底色，並在播完前完成，避免停在片尾的羊皮紙色。
    const ending = Math.min(1, Math.max(0, (t - 12.7) / 0.8));
    intro.classList.toggle('ending', ending > 0);
    video.style.opacity = 1 - ending;
    // 布簾約 8.1 秒離開畫面；影片從 12 秒起自己變亮，底色要跟著提亮才不會留下暗帶。
    const parchment = Math.min(1, Math.max(0, (t - 8.1) / 0.6));
    const lift = Math.min(0.55, Math.max(0, (t - 12) * 0.48));
    fade.style.setProperty('--intro-parchment', parchment);
    fade.style.setProperty('--intro-ending', 1 - (1 - lift) * (1 - ending));
    frame = requestAnimationFrame(sync);
  }

  open.onclick = () => {
    if (closing) return;
    open.disabled = true;
    // 邀請函按鈕停用後會失去焦點，要先顯示跳過按鈕才能接手。
    skip.hidden = false;
    skip.focus({ preventScroll: true });
    loading.hidden = false;
    frame = requestAnimationFrame(sync);
    startDeadline();
    if (ready) {
      play();
      return;
    }
    // 下載完才 play() 就不在點擊的同步流程裡；先在這裡 load()，iOS 才會解除這個元素的手勢限制。
    // 同時拿掉網址，避免影片另外再下載一份。
    video.removeAttribute('src');
    video.load();
    watchProgress();
    download();
  };

  function startDeadline() {
    clearTimeout(deadline);
    // 影片約 14 秒；斷斷續續的資料會一直重設 watchProgress 的計時，所以另設總時限。
    deadline = setTimeout(() => finish('deadline'), 40000);
  }

  function play() {
    watchProgress();
    resetPaint();
    const current = ++attempt;
    // 換來源會讓上一次的 play() 被中斷，不能當成播放失敗。
    const fail = ({ name }) => {
      if (closing || current !== attempt) return;
      const reason = 'play-' + name;
      const unsupported =
        name === 'NotSupportedError' || name === 'EncodingError';
      if (!unsupported || !useFallback(reason)) finish(reason);
    };
    video.onloadedmetadata = () => {
      if (switching && resumeAt) video.currentTime = resumeAt;
    };
    try {
      // 第一格真的畫出來才撤海報，否則會閃一下底色。
      if (!watchingPaint) video.requestVideoFrameCallback?.(onPaint);
      watchingPaint = true;
      video.play().catch(fail);
    } catch (error) {
      fail(error);
    }
  }

  // macOS WebKit 預設會略過按鈕，明確維持兩個操作的鍵盤順序。
  function handleKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      finish('skip');
      return;
    }
    // 直接擋下捲動鍵，免得畫面先動再被拉回；空白鍵在按鈕上要保留啟動功能。
    const scrolls =
      ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key) ||
      (event.key === ' ' && !event.target.closest?.('button'));
    if (scrolls) event.preventDefault();
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const first = document.activeElement !== open && document.activeElement !== skip;
    const toSkip =
      open.disabled ||
      document.activeElement === open ||
      (first && event.shiftKey);
    (toSkip && !skip.hidden ? skip : open).focus({ preventScroll: true });
  }
  // 點擊非按鈕區域後，焦點可能暫時回到 body。
  document.addEventListener('keydown', handleKey, { signal: listeners.signal });
  skip.onclick = () => finish('skip');
  const onMotion = () => finish('reduced-motion');
  motion.addEventListener('change', onMotion);
  video.onended = () => finish('ended');
  video.onerror = () => {
    const reason = 'error-' + video.error?.code;
    if (!useFallback(reason)) finish(reason);
  };
  video.onprogress = () => {
    if (open.disabled) watchProgress();
  };
  video.ontimeupdate = () => {
    // 只有畫面真的前進才算進度，停在原地的 timeupdate 不延長等待。
    if (!open.disabled || video.currentTime === lastTime) return;
    lastTime = video.currentTime;
    watchProgress();
  };

  function removePoster() {
    poster.parentElement?.remove();
    logo.remove();
    still?.remove();
  }

  // iOS 點擊前不下載影片，點擊後用 video 讀網址又很慢（實機 12.6 秒才起播），所以自己整支抓成 Blob。
  // 播放前不能設 currentTime：iPhone 上待機時的跳轉不會完成，影片在播也會被當成停住。
  async function download() {
    if (downloading) return;
    downloading = true;
    const current = request;
    if (!intro.dataset.video) await chooseVideo();
    if (closing || current !== request) return;
    let idle;
    const received = () => {
      clearTimeout(idle);
      idle = setTimeout(() => current.abort(), 5000);
      if (open.disabled) watchProgress();
    };
    try {
      received();
      const response = await fetch(file, { signal: current.signal });
      if (!response.ok) throw new Error(response.status);
      const reader = response.body.getReader();
      const chunks = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received();
      }
      if (!closing && current === request)
        blobUrl = URL.createObjectURL(new Blob(chunks, { type: 'video/mp4' }));
    } catch {
      // 失敗，或 5 秒沒收到資料：改由 video 直接讀網址。
    }
    clearTimeout(idle);
    if (closing || current !== request) return;
    ready = true;
    if (blobUrl) {
      video.src = blobUrl;
      video.preload = 'auto';
    } else if (open.disabled || video.getAttribute('src') !== file)
      video.src = file;
    if (!open.disabled) return;
    // 等下載的時間不算進播放的總時限，否則慢速網路會播到一半被切掉。
    startDeadline();
    play();
  }

  function preload() {
    if (closing) return;
    // Chromium 若在派送 change 前先被讀到新的 matches，就不再派送；這裡讀到時要自己退場，否則會一直停在邀請函。
    if (motion.matches) finish('reduced-motion');
    else if (!navigator.connection?.saveData) download();
  }

  poster.onerror = () => {
    if (poster.currentSrc.endsWith('.webp')) {
      intro.querySelector('source').remove();
    } else finish('poster');
  };
  // 等首頁 load 和海報繪製後才開始下載，不和首頁其他內容搶頻寬。
  poster.onload = () => {
    // 海報還沒出來時，字樣會單獨浮在深色底上。
    logo.hidden = false;
    if (open.disabled || closing) return;
    clearTimeout(timeout);
    const afterPaint = () => {
      paint = requestAnimationFrame(() => {
        paint = requestAnimationFrame(preload);
      });
    };
    if (document.readyState === 'complete') afterPaint();
    else
      window.addEventListener('load', afterPaint, {
        once: true,
        signal: listeners.signal,
      });
  };
  watchProgress();
  document.body.append(intro);
  observer.observe(document.body, { childList: true });
  isolate();
  lock();
  intro.focus({ preventScroll: true });
})();
