/* 配音（Web Audio）：跟著影片播，影片停在互動點時淡出；手勢帶動時跟著進度播；停點循環以交叉淡化接起來
   AudioContext 在頁面載入時先建立並解碼，使用者點擊時才恢復（瀏覽器規定）。
   PT.story.createSound({ src, actor, endTime, article, sceneEl })；不支援或沒有配音時回傳 null */
(() => {
  window.PT.story = window.PT.story || {};

  // endTime：章節結尾影格的時間（秒），影片在結尾停住時讓最後的尾音自然播完
  window.PT.story.createSound = ({ src, actor, endTime, article, sceneEl }) => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!src || !actor || !AC) return null;
    let ctx = null;
    let master = null;
    let buffer = null;
    let muted = false;
    let follow = null; // 跟著影片播的聲音 { src, g, t0, off }
    let idle = 0;
    let loopTimer = 0;
    let loopVoices = [];
    let lag = 0; // 這一段配音落後影片幾秒（互動音效從頭播時）
    let cut = null; // 這一段配音播到幾秒就停（下一個互動音效之前）
    const FADE = 0.03;
    const raw = fetch(src).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)));
    raw.catch(() => {});

    const voice = (offset, when, dur, fade = FADE) => {
      if (!buffer || offset >= buffer.duration) return null;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(1, when + fade);
      src.connect(g);
      g.connect(master);
      if (dur != null) {
        src.start(when, Math.max(0, offset), dur);
        g.gain.setValueAtTime(1, when + dur - fade);
        g.gain.linearRampToValueAtTime(0, when + dur);
      } else {
        src.start(when, Math.max(0, offset));
      }
      return { src, g, t0: when, off: offset };
    };
    const fadeOut = (v, t = FADE) => {
      if (!v) return;
      const now = ctx.currentTime;
      try {
        v.g.gain.cancelScheduledValues(now);
        v.g.gain.setValueAtTime(v.g.gain.value, now);
        v.g.gain.linearRampToValueAtTime(0, now + t);
        v.src.stop(now + t + 0.01);
      } catch (err) { /* 已經停止的聲音略過 */ }
    };
    const pos = () => (follow ? follow.off + ctx.currentTime - follow.t0 : null);

    const api = {
      init() {
        if (ctx) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 1;
        master.connect(ctx.destination);
        raw.then((ab) => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)))
          .then((b) => {
            buffer = b;
            if (!actor.paused) api.play(actor.currentTime); // 解碼完成時影片已在播：從目前位置接上
          })
          .catch(() => {});
      },
      // 使用者點擊時呼叫：恢復 AudioContext（才會出聲）
      unlock() {
        api.init();
        if (ctx.state === 'suspended') ctx.resume();
      },
      // 影片在 t 秒：配音從 t − lag 播，播到 cut 為止
      play(t) {
        if (!ctx || !buffer) return;
        api.stop();
        const off = t - lag;
        if (cut != null && off >= cut - 0.01) return;
        follow = voice(off, ctx.currentTime, cut != null ? cut - off : undefined);
      },
      // 設定下一段播放的配音對位（playTo 每次開始時呼叫）
      segment({ lag: l = 0, cut: c = null } = {}) { lag = l; cut = c; },
      stop() {
        window.clearTimeout(idle);
        if (follow) { fadeOut(follow); follow = null; }
      },
      // 播放中校正：和影片差超過 0.12 秒就重新對齊
      sync(t) {
        const want = t - lag;
        if (cut != null && want >= cut) return;
        if (!follow || Math.abs(pos() - want) > 0.12) api.play(t);
      },
      // 手勢帶動影片時：配音跟著播，手停下 0.22 秒就淡出
      scrub(t) {
        if (!ctx || !buffer) return;
        lag = 0; // 停點的 cut 保留：手勢最多只播到下一步的互動音效之前
        if (!follow || Math.abs(pos() - t) > 0.25) api.play(t);
        window.clearTimeout(idle);
        idle = window.setTimeout(api.stop, 220);
      },
      // 循環 [a, b] 秒：每段重疊 xf 秒交叉淡化，聽不出接縫
      loop([a, b]) {
        api.stopLoop();
        if (!ctx || !buffer) return;
        const xf = 0.12;
        const len = b - a;
        let next = ctx.currentTime + 0.02;
        const schedule = () => {
          while (next < ctx.currentTime + 0.3) {
            const v = voice(a, next, len, xf);
            if (v) loopVoices.push(v);
            next += len - xf;
          }
          loopVoices = loopVoices.filter((v) => v.t0 + len > ctx.currentTime);
        };
        schedule();
        loopTimer = window.setInterval(schedule, 100);
      },
      stopLoop() {
        window.clearInterval(loopTimer);
        loopTimer = 0;
        loopVoices.forEach((v) => fadeOut(v, 0.06));
        loopVoices = [];
      },
      setMuted(m) {
        muted = m;
        if (master) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02);
      },
      suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); },
      resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); },
    };

    // 影片開始播放 → 配音從同一點播；影片停住 → 配音淡出（結尾停住時讓最後的尾音自然播完）
    actor.addEventListener('playing', () => api.play(actor.currentTime));
    actor.addEventListener('pause', () => {
      if (actor.currentTime >= endTime - 0.05) return;
      api.stop();
    });
    document.addEventListener('visibilitychange', () => (document.hidden ? api.suspend() : api.resume()));
    api.init();

    // 聲音開關
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chapter-sound';
    btn.innerHTML = '<svg class="chapter-sound__on" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor"/><path d="M15.2 9a4.2 4.2 0 0 1 0 6M17.6 6.6a7.6 7.6 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
      + '<svg class="chapter-sound__off" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor"/><path d="M15.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    const render = () => {
      btn.setAttribute('aria-pressed', String(!muted));
      btn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
      btn.classList.toggle('is-muted', muted);
    };
    btn.addEventListener('click', () => { api.unlock(); api.setMuted(!muted); render(); });
    render();
    // 手機／平板：放在頁首列右側；桌機：放進互動畫面右下角（視窗大小改變時跟著搬移）
    const desktop = window.matchMedia('(min-width: 1024px)');
    const place = () => (desktop.matches ? sceneEl.append(btn) : article.append(btn));
    place();
    if (desktop.addEventListener) desktop.addEventListener('change', place); else desktop.addListener(place);
    return api;
  };
})();
