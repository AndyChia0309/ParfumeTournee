/* 線上互動章節播放器（三章共用）
   流程：開場 → 各互動步驟 → 結尾。熱點與主要按鈕做同一件事，滑鼠、觸控、鍵盤都能完成。
   載入順序：site.js → chapter-N.js → video.js → sound.js → 本檔

   各章資料欄位：
   - introText、startLabel：開場文案與開始按鈕
   - audio.src：整段配音（與影片同一條時間軸，第 1 格＝0 秒）
   - video：{ fps, intro }，影格編號從 1 開始；開場停在 intro 格
   - steps：各互動步驟
     - mode：tap 點擊／count 點數次／rub 按住滑動／drag 拖曳到 drop／pull 按住往旁邊拖
     - spot、drop：熱點與放置區 [x, y, w, h]，Figma 舞台 908×874 中互動畫面（64, 55, 780×780）的 px
     - frame：影片播到這一格停住等互動；stops：計數步驟每點一下的停點；pullTo：拉開時帶動到的影格
     - scrub：搓動進度帶動影片（scrubTo：改帶到這一格，可倒帶）；loop：等待時來回播的影格
     - prop／propGone／resume：拖曳物件圖與影片接續點
     - audioCue：互動音效從配音第幾格開始（互動後才播）
     - audioLoop：等待時循環播的配音片段 [起, 迄]（秒）
   - end：{ frame, text, links }，章節結尾 */
(() => {
  const article = document.querySelector('.chapter[data-chapter]');
  if (!article) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const REPLAY_ICON = PT.url('assets/icons/story/chapter-replay.svg');

  const data = (PT.story.chapters || {})[article.dataset.chapter];
  if (!data) return;

  /* ---------- DOM ---------- */
  const promptEl = article.querySelector('.chapter-prompt');
  const titleEl = article.querySelector('.chapter-prompt__title');
  const textEl = article.querySelector('.chapter-prompt__text');
  const actionsEl = article.querySelector('.chapter-actions');
  const actionBtn = article.querySelector('.chapter-action');
  const navEl = article.querySelector('.chapter-navigation');
  const introNavHTML = navEl.innerHTML;
  const hotspot = article.querySelector('.chapter-hotspot');
  const dropTarget = article.querySelector('.chapter-drop-target');
  const propCover = article.querySelector('.chapter-prop-cover');
  const scenePhoto = article.querySelector('.chapter-scene-photo');
  const propImg = document.createElement('img'); // 可拖曳的互動物件（例如第二章的毛巾）
  propImg.className = 'chapter-hotspot-prop';
  propImg.alt = '';
  propImg.draggable = false;
  const statusEl = article.querySelector('.chapter-status');
  const actor = data.video ? article.querySelector('.chapter-actor') : null;
  const sceneEl = article.querySelector('.chapter-scene');
  // 桌機的返回鈕上緣對齊互動畫面上緣：把畫框的實際高度交給 CSS 計算（--scene-h）
  if (window.ResizeObserver) {
    new ResizeObserver(() => article.style.setProperty('--scene-h', `${sceneEl.getBoundingClientRect().height}px`)).observe(sceneEl);
  }

  /* ---------- 狀態 ---------- */
  let stepIndex = -1; // -1 = 開場；steps.length = 章節結束
  let counter = 0; // 「推開窗戶」等計數型步驟
  let busy = false; // 轉場中避免重複觸發
  let rubDist = 0; // 「按住並滑動」累積距離（放開後再按可接續）
  let droppedByUser = false; // 使用者親手把物件拖到定位（影片可略過物件飛過去的段落）
  let scrubFrame = 0; // 搓泡泡／拉毛巾時影片目前停的影格
  let pullDone = 0; // 「按住往旁邊拖」已拉開的進度（放開後再按可接續）
  let swallowClick = false; // 按住搓完／拖完的那一次放開不算點擊（避免直接點到下一步的熱點）

  const delay = (ms) => (reduceMotion.matches ? 0 : ms);
  const plain = (html) => html.replace(/<br[^>]*>/g, '');
  const announce = (msg) => {
    statusEl.textContent = '';
    // 讓螢幕閱讀器確實播報新內容
    window.requestAnimationFrame(() => { statusEl.textContent = msg; });
  };
  const replayAnim = (el, cls) => {
    el.classList.remove(cls);
    void el.offsetWidth; // 重新觸發動畫
    el.classList.add(cls);
  };

  /* ---------- 去背影片（video.js） ---------- */
  const video = PT.story.createVideo({ el: actor, fps: data.video ? data.video.fps : 30, reduceMotion });
  const { frameTime, cueTime, seekTo, whenFrameShown, startLoop, stopLoop, playTo, unlock: unlockActor } = video;
  // 播到 step 之前，配音要停在它的互動音效之前（沒有互動音效就不限制）
  const cutBefore = (step) => (step && step.audioCue ? cueTime(step.audioCue) : null);

  /* ---------- 配音（sound.js） ---------- */
  const sound = data.audio ? PT.story.createSound({ src: data.audio.src, actor, endTime: frameTime(data.end.frame), article, sceneEl }) : null;
  video.sound = sound;

  const placeBox = (el, box) => {
    const [x, y, w, h] = box;
    el.style.setProperty('--x', x);
    el.style.setProperty('--y', y);
    el.style.setProperty('--w', w);
    el.style.setProperty('--h', h);
    el.style.transform = '';
  };

  const replayButton = () => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chapter-direction chapter-direction--replay';
    btn.innerHTML = `重播本章<img src="${REPLAY_ICON}" alt="" width="20" height="20">`;
    btn.addEventListener('click', () => { unlockActor(); goTo(-1, { focus: true }); });
    return btn;
  };

  const enter = (...els) => els.forEach((el) => replayAnim(el, 'is-entering'));

  /* ---------- 繪製各狀態 ---------- */
  function renderIntro() {
    stopLoop();
    article.dataset.step = 'intro';
    titleEl.hidden = true;
    textEl.innerHTML = data.introText;
    actionsEl.replaceChildren(actionBtn);
    actionBtn.textContent = data.startLabel;
    navEl.innerHTML = introNavHTML;
    hotspot.hidden = true;
    dropTarget.hidden = true;
    hideProp();
  }

  // 拖曳物件：熱點裡放物件圖，原位置用實景照蓋住影片裡的同一個物件，看起來就像把它拿起來
  function showProp(step) {
    const useProp = Boolean(step.prop && video.ok && propCover);
    hotspot.classList.toggle('has-prop', useProp);
    if (!useProp) { hideProp(); return; }
    propImg.src = step.prop;
    hotspot.append(propImg);
    placeBox(propCover, step.spot);
    propCover.style.backgroundImage = `url("${scenePhoto.currentSrc || scenePhoto.src}")`;
    propCover.hidden = false;
  }
  function hideProp() {
    propImg.remove();
    hotspot.classList.remove('has-prop', 'is-dropped');
    if (propCover) propCover.hidden = true;
  }

  function renderStep(step) {
    article.dataset.step = step.id;
    // 這一步的手勢（搓、拉）帶動配音時，不播到下一步的互動音效
    if (sound) sound.segment({ cut: cutBefore(data.steps[data.steps.indexOf(step) + 1]) });
    titleEl.hidden = false;
    titleEl.textContent = step.title;
    textEl.innerHTML = step.mode === 'count' ? step.texts[counter] : step.text;
    actionsEl.replaceChildren(actionBtn);
    actionBtn.textContent = step.mode === 'count' ? step.actions[counter] : step.action;
    navEl.replaceChildren(replayButton());

    hotspot.hidden = false;
    hotspot.classList.remove('is-hit', 'is-dragging', 'is-dropped', 'is-pulling');
    hotspot.style.transform = '';
    hotspot.dataset.mode = step.mode;
    hotspot.setAttribute('aria-label', step.mode === 'count' ? `${step.label}（${counter}／${step.count}）` : step.label);
    hotspot.style.setProperty('--progress', 0);
    rubDist = 0;
    scrubFrame = step.frame;
    pullDone = 0;
    droppedByUser = false;
    placeBox(hotspot, step.spot);
    dropTarget.hidden = !step.drop;
    if (step.drop) placeBox(dropTarget, step.drop);
    showProp(step);
    if (actor && step.loop) startLoop(step.loop, step.frame); else stopLoop();
    if (sound && step.audioLoop && video.ok) sound.loop(step.audioLoop);
  }

  function renderEnd() {
    stopLoop();
    const end = data.end;
    article.dataset.step = 'end';
    titleEl.hidden = true;
    textEl.innerHTML = end.text;
    hotspot.hidden = true;
    dropTarget.hidden = true;
    hideProp();
    const links = end.links.map((l) => {
      const a = document.createElement('a');
      a.className = `button button--${l.variant} chapter-finish`;
      a.href = l.href;
      a.textContent = l.label;
      return a;
    });
    actionsEl.replaceChildren(...links, replayButton());
    navEl.replaceChildren();
  }

  /* 影片播放中：收起主要按鈕，避免使用者以為還能點（下一步出現時再顯示） */
  const setPlaying = (on) => {
    article.classList.toggle('is-playing', on);
    video.showLoading(on);
  };

  function goTo(index, { focus = false } = {}) {
    stepIndex = index;
    counter = 0;
    busy = false;
    setPlaying(false);
    const { steps } = data;
    if (index < 0) {
      renderIntro();
      if (actor) playTo(data.video.intro, { from: 1 });
      announce(`回到開場。${plain(data.introText)}`);
      if (focus) actionBtn.focus();
    } else if (index >= steps.length) {
      renderEnd();
      announce(`本章結束。${plain(data.end.text)}`);
      if (focus) actionsEl.querySelector('a')?.focus();
    } else {
      const step = steps[index];
      renderStep(step);
      announce(`${step.title}。${plain(step.mode === 'count' ? step.texts[0] : step.text)}`);
      if (focus) actionBtn.focus();
    }
    enter(promptEl, actionsEl, navEl);
  }

  /* 完成目前步驟（熱點、主要按鈕都呼叫這裡） */
  function complete() {
    unlockActor();
    if (busy) return;
    if (stepIndex < 0) {
      if (actor) {
        busy = true;
        const keepFocus = document.activeElement === actionBtn;
        setPlaying(true);
        // 第一步有互動音效時，開場這段配音播到音效開始前就停
        playTo(data.steps[0].frame, { audio: { cut: cutBefore(data.steps[0]) } }).then(() => goTo(0, { focus: keepFocus }));
        return;
      }
      goTo(0, { focus: document.activeElement === actionBtn });
      return;
    }
    const step = data.steps[stepIndex];
    if (!step) return;

    replayAnim(hotspot, 'is-hit');

    if (step.mode === 'count' && counter < step.count - 1) {
      counter += 1;
      textEl.innerHTML = step.texts[counter];
      actionBtn.textContent = step.actions[counter];
      hotspot.setAttribute('aria-label', `${step.label}（${counter}／${step.count}）`);
      announce(plain(step.texts[counter]));
      // 影片章節：每點一下就播到下一個停點（例如窗戶一點點被推開）
      if (actor && step.stops) {
        busy = true;
        // 窗戶還卡著時不播配音（推開的聲音留到最後一下）
        playTo(step.stops[counter - 1], { audio: { cut: cutBefore(step) } }).then(() => { busy = false; });
      }
      return;
    }

    busy = true;
    const keepFocus = document.activeElement === actionBtn || document.activeElement === hotspot;
    if (actor) {
      // 影片章節：先收起熱點，等可琳演到下一個互動物件（或章節結尾）再顯示下一步
      const next = stepIndex + 1;
      const target = next < data.steps.length ? data.steps[next].frame : data.end.frame;
      dropTarget.hidden = true;
      if (hotspot.classList.contains('has-prop')) {
        // 物件留在放下的位置，等影片「真的畫出」物件已到位的那一格，再同時移除物件圖和遮罩，避免閃爍
        hotspot.classList.add('is-dropped');
        const shownAt = droppedByUser && step.resume ? step.resume : step.propGone;
        whenFrameShown(shownAt, () => {
          if (!hotspot.classList.contains('is-dropped')) return;
          hotspot.hidden = true;
          hideProp();
        });
      } else {
        hotspot.hidden = true;
      }
      setPlaying(true);
      // 拖曳放到定位才跳過影片裡物件飛過去的那幾格；用按鈕完成時照常播完整段
      // 搓動步驟有 resume 時一律從那一格接著播（搓動時影片被倒帶過，不能從目前位置往後播）
      const from = step.resume && (droppedByUser || step.mode === 'rub') ? step.resume : undefined;
      droppedByUser = false;
      // 配音對位：剛完成的步驟有互動音效 → 從音效開頭播（配音稍微落後影片）；
      // 下一步有互動音效 → 這段配音播到音效開始前就停，等使用者互動
      const pausedAt = step.stops ? step.stops[step.stops.length - 1] : step.frame; // 影片停住的那一格（點數步驟是最後一個停點）
      const audio = {
        lag: step.audioCue && from == null ? frameTime(pausedAt) - cueTime(step.audioCue) : 0,
        cut: cutBefore(data.steps[next]),
      };
      playTo(target, { from, audio }).then(() => goTo(next, { focus: keepFocus }));
      return;
    }
    window.setTimeout(() => {
      const next = stepIndex + 1;
      // 重新繪製會讓按鈕暫時離開 DOM 而失焦：原本焦點在按鈕或熱點時，移回主要按鈕（結束時移到第一個連結）
      goTo(next, { focus: keepFocus });
    }, delay(320));
  }

  actionBtn.addEventListener('click', complete);

  /* ---------- 熱點：點擊／滑過／按住滑動／拖曳 ---------- */
  const currentStep = () => (stepIndex >= 0 ? data.steps[stepIndex] : null);
  let pointer = null; // { id, x, y, sx, sy, progress }
  // 拖曳時最後的指標位置：用來判斷是否放在可琳身上（不受拖曳動畫影響）
  let lastX = 0;
  let lastY = 0;

  hotspot.addEventListener('click', (e) => {
    const step = currentStep();
    if (!step) return;
    if (swallowClick && e.detail !== 0) { swallowClick = false; return; }
    // 鍵盤觸發（Enter / Space）時 e.detail 為 0：所有模式都直接完成
    if (e.detail === 0 || step.mode === 'tap' || step.mode === 'count') {
      complete();
    }
  });

  hotspot.addEventListener('pointerdown', (e) => {
    const step = currentStep();
    swallowClick = false;
    if (!step || busy || e.button !== 0) return;
    if (step.mode === 'rub' || step.mode === 'drag' || step.mode === 'pull') {
      e.preventDefault();
      try { hotspot.setPointerCapture(e.pointerId); } catch (err) { /* 部分瀏覽器不支援時略過 */ }
      pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY };
      if (step.mode === 'drag') hotspot.classList.add('is-dragging');
      if (step.mode === 'pull') hotspot.classList.add('is-pulling');
    }
  });

  hotspot.addEventListener('pointermove', (e) => {
    const step = currentStep();
    if (!step || busy) return;

    // 「按住滑過花瓣」：按著滑鼠／手指滑進花瓣就算完成
    if (step.swipe && e.buttons === 1 && !pointer) { complete(); return; }

    if (!pointer || pointer.id !== e.pointerId) return;
    const dx = e.clientX - pointer.x;
    const dy = e.clientY - pointer.y;
    pointer.x = e.clientX;
    pointer.y = e.clientY;

    if (step.mode === 'rub') {
      rubDist += Math.hypot(dx, dy);
      const need = hotspot.getBoundingClientRect().width * 2.2; // 搓動距離約為熱點寬度 2.2 倍
      const progress = Math.min(rubDist / need, 1);
      hotspot.style.setProperty('--progress', progress.toFixed(2));
      if (step.scrub && video.ok && !reduceMotion.matches) {
        // 漸進式：搓的進度對應到本步驟到下一步之間的影格（有 scrubTo 時改為帶到那一格，例如倒著播讓霧氣退散）
        const nextFrame = data.steps[stepIndex + 1] ? data.steps[stepIndex + 1].frame : data.end.frame;
        const to = step.scrubTo != null ? step.scrubTo : nextFrame;
        const f = Math.round(step.frame + progress * (to - step.frame));
        // 倒著帶影片時不跟著播配音（配音倒著聽不出意思）
        if (f !== scrubFrame) { scrubFrame = f; seekTo(f); if (sound && step.scrubTo == null) sound.scrub(frameTime(f)); }
      }
      if (progress >= 1) { pointer = null; swallowClick = true; complete(); }
    } else if (step.mode === 'pull') {
      // 從按下的位置拖離越遠，毛巾拉開越多；往回拖會跟著退回去
      const r = hotspot.getBoundingClientRect();
      const need = Math.max(r.width, r.height) * 0.55;
      const progress = Math.min(pullDone + Math.hypot(e.clientX - pointer.sx, e.clientY - pointer.sy) / need, 1);
      pointer.progress = progress;
      if (video.ok && !reduceMotion.matches) {
        const f = Math.round(step.frame + progress * (step.pullTo - step.frame));
        if (f !== scrubFrame) { scrubFrame = f; seekTo(f); if (sound) sound.scrub(frameTime(f)); }
      }
      if (progress >= 1) {
        pointer = null;
        hotspot.classList.remove('is-pulling');
        swallowClick = true;
        complete();
      }
    } else if (step.mode === 'drag') {
      const tx = e.clientX - pointer.sx;
      const ty = e.clientY - pointer.sy;
      hotspot.style.transform = `translate(${tx}px, ${ty}px)`;
      lastX = e.clientX;
      lastY = e.clientY;
      dropTarget.classList.toggle('is-over', isOverDrop());
    }
  });

  const isOverDrop = () => {
    const b = dropTarget.getBoundingClientRect();
    return lastX >= b.left && lastX <= b.right && lastY >= b.top && lastY <= b.bottom;
  };

  const endPointer = () => {
    const step = currentStep();
    if (!pointer) return;
    if (step && step.mode === 'pull') pullDone = pointer.progress || pullDone;
    pointer = null;
    hotspot.classList.remove('is-dragging', 'is-pulling');
    if (step && step.mode === 'drag') {
      const ok = isOverDrop();
      dropTarget.classList.remove('is-over');
      if (ok) {
        droppedByUser = true;
        swallowClick = true;
        complete();
      } else {
        hotspot.style.transform = ''; // 放錯位置：毛巾回到原處
        announce('還差一點，把毛巾拖到可琳身上。');
      }
    }
  };
  hotspot.addEventListener('pointerup', endPointer);
  hotspot.addEventListener('pointercancel', endPointer);

  /* 初始狀態 */
  renderIntro();
  if (actor) playTo(data.video.intro, { from: 1 });
})();
