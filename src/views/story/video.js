/* 可琳的去背影片：下載、iPhone 解鎖、播到指定影格、停點循環
   WebKit 用透明 HEVC，其他瀏覽器用 WebM。
   PT.story.createVideo({ el, fps, reduceMotion })；之後設定 video.sound 讓配音跟著影片走。
   Blob 下載、seek 對準影格中間、點擊時同步 play() 是 Safari／iPhone 相容處理，不可移除。 */
(() => {
  window.PT.story = window.PT.story || {};

  window.PT.story.createVideo = ({ el, fps = 30, reduceMotion }) => {
    const actor = el;
    // ok：影片可用（載入失敗時變成 false）；sound：配音，由播放器設定
    const api = { sound: null, get ok() { return actorOK; } };
    const frameTime = (f) => (f - 0.5) / fps; // 對準影格中間，seek 時不會落到前一格
    const cueTime = (f) => (f - 1) / fps; // 配音裡第 f 格開始的時間（秒）
    let actorOK = false;
    let playToken = 0;
    let actorReady = Promise.resolve();
    let actorLoading = false;
    let loader = null;
    let loaderTimer = 0;

    if (actor) {
      const ua = navigator.userAgent;
      const webkitOnly = /AppleWebKit/.test(ua) && !/(Chrome|Chromium|Android)\//.test(ua);
      const url = webkitOnly ? actor.dataset.hevc : actor.dataset.webm;
      const type = webkitOnly ? 'video/mp4' : 'video/webm';
      actor.muted = true;
      actorOK = true;
      actorLoading = true;
      const fail = () => { actorOK = false; actor.hidden = true; };
      actor.addEventListener('error', fail);

      // 載入提示：影片還在下載時使用者就按了開始，顯示進度，不讓畫面看起來卡住
      loader = document.createElement('div');
      loader.className = 'chapter-loading';
      loader.hidden = true;
      loader.innerHTML = '<span class="chapter-loading__text" role="status">可琳準備中…<span class="chapter-loading__pct" aria-hidden="true"></span></span><span class="chapter-loading__bar" aria-hidden="true"><span></span></span>';
      actor.after(loader);
      const setProgress = (ratio) => {
        loader.classList.add('is-determinate');
        loader.style.setProperty('--load', ratio.toFixed(3));
        loader.querySelector('.chapter-loading__pct').textContent = ` ${Math.round(ratio * 100)}%`;
      };

      // 下載時逐段計算進度；連續 15 秒沒有收到資料就放棄影片，改用靜態場景繼續互動
      const ctrl = new AbortController();
      let stall = 0;
      const kick = () => { window.clearTimeout(stall); stall = window.setTimeout(() => ctrl.abort(), 15000); };
      const readBlob = async (res) => {
        const total = Number(res.headers.get('content-length')) || 0;
        if (!res.body || !res.body.getReader) return res.blob();
        const reader = res.body.getReader();
        const chunks = [];
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          kick();
          chunks.push(value);
          got += value.length;
          if (total) setProgress(Math.min(got / total, 1));
        }
        return new Blob(chunks, { type });
      };

      // 先整支下載成 Blob 再播放：不論伺服器是否支援分段下載（Range），都能精準跳到指定影格
      kick();
      actorReady = fetch(url, { signal: ctrl.signal })
        .then((res) => { if (!res.ok) throw new Error(res.status); return readBlob(res); })
        .then((blob) => {
          window.clearTimeout(stall);
          // iPhone／iPad 在使用者點擊前不會載入影片畫面（loadeddata 不會觸發），
          // 所以下載完成就算準備好；真正的影格資料在播放前再等（見 whenMeta）
          actor.src = URL.createObjectURL(blob);
          actor.load();
        })
        .catch(fail)
        .finally(() => {
          window.clearTimeout(stall);
          actorLoading = false;
          window.clearTimeout(loaderTimer);
          loader.hidden = true;
        });
    }

    // iOS 規定影片要在使用者點擊的當下呼叫過 play() 才能載入與播放：首次符合條件的點擊同步解鎖，之後不再重複
    let actorUnlocked = false;
    const unlockActor = () => {
      if (api.sound) api.sound.unlock();
      if (!actor || actorUnlocked || !actorOK) return;
      actorUnlocked = true;
      const pr = actor.play();
      if (pr && pr.catch) pr.catch(() => {});
      actor.pause();
    };
    // 等影片載入到可以跳格（metadata）；等不到時不判定失敗，之後再試
    const whenMeta = (ms) => new Promise((resolve) => {
      if (!actorOK || actor.readyState >= 1) { resolve(true); return; }
      const ok = () => { window.clearTimeout(t); resolve(true); };
      const t = window.setTimeout(() => { actor.removeEventListener('loadedmetadata', ok); resolve(false); }, ms);
      actor.addEventListener('loadedmetadata', ok, { once: true });
    });

    const seekTo = (frame) => {
      if (!actorOK) return;
      actor.pause();
      try { actor.currentTime = frameTime(frame); } catch (err) { /* 尚未載入 metadata 時略過 */ }
    };

    // 影片實際畫出 frame（含）之後的影格時呼叫 cb；用 requestVideoFrameCallback 確認已顯示，不只看 currentTime
    const whenFrameShown = (frame, cb) => {
      let fired = false;
      const fire = () => { if (!fired) { fired = true; cb(); } };
      const start = cueTime(frame) - 0.001; // 第 frame 格開始的時間
      if (!actorOK) { fire(); return; }
      if (actor.requestVideoFrameCallback) {
        const tick = (now, meta) => { if (fired) return; if (meta.mediaTime >= start) fire(); else actor.requestVideoFrameCallback(tick); };
        actor.requestVideoFrameCallback(tick);
      } else {
        const poll = () => { if (fired) return; if (!actor.seeking && actor.currentTime >= start + 0.5 / fps) fire(); else window.requestAnimationFrame(poll); };
        window.requestAnimationFrame(poll);
      }
      window.setTimeout(fire, 4000); // 保險：影片卡住時仍會移除
    };

    // 停點循環：等待互動時讓一小段影格來回播（例如頭髮上的火持續燃燒）；來回播放不會有跳回開頭的斷點
    let loopTimer = 0;
    const stopLoop = () => { window.clearInterval(loopTimer); loopTimer = 0; if (api.sound) api.sound.stopLoop(); };
    const startLoop = ([a, b], from) => {
      stopLoop();
      if (!actorOK || reduceMotion.matches) return;
      const seq = [];
      for (let f = a; f <= b; f += 1) seq.push(f);
      for (let f = b - 1; f > a; f -= 1) seq.push(f);
      let i = Math.max(0, seq.indexOf(from));
      loopTimer = window.setInterval(() => { // eslint-disable-line no-restricted-properties -- 停點影格循環，stopLoop 會清除
        if (actor.seeking) return; // 上一格還沒解完就等下一拍，不堆積
        i = (i + 1) % seq.length;
        seekTo(seq[i]);
      }, 1000 / fps);
    };

    // 從目前位置播到 frame 停住；無法播放或使用者偏好減少動態時直接跳到該格
    // opts.from：先跳到這一格再播；opts.audio：這一段配音的對位 { lag, cut }
    const playTo = (frame, opts = {}) => {
      stopLoop();
      if (api.sound) api.sound.segment(opts.audio);
      const token = ++playToken;
      return actorReady
        .then(() => whenMeta(actorUnlocked ? 8000 : 1500))
        .then(() => (token === playToken ? playFrames(token, frame, opts) : new Promise(() => {})));
    };
    const playFrames = (token, frame, { from } = {}) => new Promise((resolve) => {
      if (!actorOK || frame == null) { resolve(); return; }
      if (from != null) seekTo(from);
      const target = frameTime(frame);
      let finished = false;
      const done = () => {
        if (finished || token !== playToken) return;
        finished = true;
        seekTo(frame);
        resolve();
      };
      // 容許 1/4 格誤差：剛跳到目標格時 currentTime 可能因浮點誤差略小於目標，不該為此短暫播放
      if (reduceMotion.matches || actor.currentTime >= target - 0.25 / fps) { done(); return; }

      const step = 1 / fps;
      const watch = () => {
        if (token !== playToken) return;
        if (actor.ended || actor.currentTime >= target - step) { done(); return; }
        if (api.sound && !actor.paused) api.sound.sync(actor.currentTime);
        if (actor.requestVideoFrameCallback) actor.requestVideoFrameCallback(watch);
        else window.requestAnimationFrame(watch);
      };
      // 保險：影片卡住（網路慢、被系統暫停）時，超過預期時間就直接跳到目標影格
      const budget = (target - actor.currentTime) * 1000 + 2500;
      window.setTimeout(() => { if (token === playToken) done(); }, budget);
      actor.play().then(watch).catch(done);
    });

    // 影片播放中顯示載入提示（影片還沒下載完才顯示；稍等一下再出現，網路快時不會閃一下）
    const showLoading = (on) => {
      if (!loader) return;
      window.clearTimeout(loaderTimer);
      if (on && actorLoading) loaderTimer = window.setTimeout(() => { if (actorLoading) loader.hidden = false; }, 250);
      else loader.hidden = true;
    };

    return Object.assign(api, {
      fps,
      frameTime,
      cueTime,
      unlock: unlockActor,
      seekTo,
      whenFrameShown,
      startLoop,
      stopLoop,
      playTo,
      showLoading,
    });
  };
})();
