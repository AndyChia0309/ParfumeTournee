/* =========================================================
   香水夢遊 Parfum Tournée — 線上互動章節（story 組）
   狀態機：開場(intro) → 各互動步驟 → 章節結束(end)
   - 熱點（button.chapter-hotspot）與主要按鈕（.chapter-action）做同一件事，
     滑鼠／觸控／鍵盤（Enter、Space）皆可完成互動。
   - 熱點座標以 Figma 舞台 908×874 為基準（px），CSS 換算成百分比。
   - 本頁不使用 localStorage。
   ========================================================= */
(() => {
  const article = document.querySelector('.chapter[data-chapter]');
  if (!article) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const REPLAY_ICON = 'assets/icons/story/chapter-replay.svg';

  /* ---------- 各章步驟資料（文字取自 Figma 設計稿） ---------- */
  const CHAPTERS = {
    1: {
      introText: '一個平凡的早晨，可琳的日常卻處處失控…<br>從一朵花開始，倒楣的一天就此展開！',
      startLabel: '開始第一章',
      steps: [
        { id: 'petal', poster: 'petal', title: '觸碰花瓣', text: '可琳剛拿起一朵紅花。<br>點一下花瓣，或按住滑過花瓣。', action: '點一下花瓣', label: '花瓣', mode: 'tap', swipe: true, spot: [282.4, 390.4, 124.8, 156] },
        { id: 'clock', poster: 'clock', title: '檢查時鐘', text: '時鐘好像出了問題。點一下牆上的時鐘。', action: '點一下時鐘', label: '牆上的時鐘', mode: 'tap', spot: [259, 214.9, 93.6, 195] },
        { id: 'drink', poster: 'drink', title: '遞出飲料', text: '可琳伸手想拿飲料。點一下桌上的杯子。', action: '幫可琳拿飲料', label: '桌上的杯子', mode: 'tap', spot: [524.2, 511.3, 93.6, 117] },
        {
          id: 'window', poster: 'window', title: '推開窗戶', label: '窗戶', mode: 'count', count: 3, spot: [461.8, 179.8, 280.8, 358.8],
          texts: ['窗戶卡住了。點窗戶 3 下，幫可琳把它推開。', '已點 1 下，還差 2 下。', '已點 2 下，最後再點一下就能打開。'],
          actions: ['點一下窗戶 · 0／3', '再點一下窗戶 · 1／3', '打開窗戶 · 2／3'],
        },
      ],
      end: {
        poster: 'end',
        text: '窗戶打開了，風把落葉吹進可琳的頭髮。<br>她轉身走向浴室。',
        links: [{ label: '前往第二章', href: 'story-chapter-2.html', variant: 'primary' }],
      },
    },
    2: {
      introText: '可琳跌進了浴缸。本想泡個澡喘口氣，<br>水面卻冒出一顆顆怪模怪樣的泡泡。',
      startLabel: '開始第二章',
      steps: [
        { id: 'rub', poster: 'rub', title: '搓出泡泡', text: '在浴缸水面按住並滑動，幫可琳搓出泡泡。', action: '點一下搓泡泡', label: '浴缸水面（按住並滑動）', mode: 'rub', spot: [500.8, 413.8, 226.2, 179.4] },
        { id: 'pop', poster: 'pop', title: '戳破泡泡', text: '水面上的泡泡變成了笑臉。試著點一下泡泡。', action: '戳一下泡泡', label: '笑臉泡泡', mode: 'tap', spot: [290.2, 379.48, 124.8, 124.8] },
        { id: 'towel', poster: 'towel', title: '遞上毛巾', text: '把浴缸左邊的毛巾拖到可琳身上。', action: '直接遞上毛巾', label: '浴缸左邊的毛巾（拖到可琳身上）', mode: 'drag', spot: [220, 530.8, 117, 179.4], drop: [578.8, 367, 171.6, 187.2] },
        { id: 'lift', poster: 'lift', title: '拉開毛巾', text: '點一下可琳頭上的毛巾，<br>讓她從浴缸裡站起來。', action: '拉開頭上的毛巾', label: '可琳頭上的毛巾', mode: 'tap', spot: [368.2, 351.4, 358.8, 296.4] },
      ],
      end: {
        poster: 'end',
        text: '毛巾滑下，變成一件浴袍。可琳走向梳妝台。',
        links: [{ label: '前往第三章', href: 'story-chapter-3.html', variant: 'primary' }],
      },
    },
    3: {
      introText: '可琳走到梳妝台前。鏡面泛起一層霧，<br>另一個熟悉的身影慢慢浮現。',
      startLabel: '開始第三章',
      steps: [
        { id: 'fog', poster: 'fog', title: '撥開霧氣', text: '在鏡面上按住並滑動，<br>看看霧後的身影。', action: '點一下撥開霧氣', label: '起霧的鏡面（按住並滑動）', mode: 'rub', spot: [251.2, 304.6, 226.2, 226.2] },
        { id: 'bobo1', poster: 'bobo1', title: 'BOBO 傳遞香水 1／3', text: '點右上架子上帶著香水的 BOBO，開始接力。', action: '請架上的 BOBO 傳香水', label: '架上帶著香水的 BOBO', mode: 'tap', spot: [656.8, 164.2, 109.2, 140.4] },
        { id: 'bobo2', poster: 'bobo2', title: 'BOBO 傳遞香水 2／3', text: '點架子左側接力的 BOBO，<br>讓它把香水交給下方的夥伴。', action: '請接力的 BOBO 傳香水', label: '架子左側接力的 BOBO', mode: 'tap', spot: [547.6, 164.2, 81.9, 140.4] },
        { id: 'bobo3', poster: 'bobo3', title: 'BOBO 傳遞香水 3／3', text: '點梳妝台右端的 BOBO，把香水交給可琳。', action: '請 BOBO 把香水交給可琳', label: '梳妝台右端的 BOBO', mode: 'tap', spot: [441, 484, 109.2, 124.8] },
        { id: 'spray', poster: 'spray', title: '噴上香水', text: '可琳舉起香水了。點一下她手裡的香水瓶。', action: '噴一下香水', label: '可琳手裡的香水瓶', mode: 'tap', spot: [279.28, 386.5, 93.6, 109.2] },
      ],
      end: {
        poster: 'end',
        text: '霧散了，可琳找回自信。<br>她轉了個圈，笑著送出飛吻。',
        links: [
          { label: '探索白日慵懶', href: 'product-lazy-day.html', variant: 'primary' },
          { label: '回到第一章', href: 'story-chapter-1.html', variant: 'secondary' },
        ],
      },
    },
  };

  const data = CHAPTERS[article.dataset.chapter];
  if (!data) return;

  /* ---------- DOM ---------- */
  const promptEl = article.querySelector('.chapter-prompt');
  const titleEl = article.querySelector('.chapter-prompt__title');
  const textEl = article.querySelector('.chapter-prompt__text');
  const actionsEl = article.querySelector('.chapter-actions');
  const actionBtn = article.querySelector('.chapter-action');
  const navEl = article.querySelector('.chapter-navigation');
  const introNavHTML = navEl.innerHTML;
  const posters = [...article.querySelectorAll('.chapter-poster')];
  const hotspot = article.querySelector('.chapter-hotspot');
  const dropTarget = article.querySelector('.chapter-drop-target');
  const statusEl = article.querySelector('.chapter-status');

  /* ---------- 狀態 ---------- */
  let stepIndex = -1; // -1 = 開場；steps.length = 章節結束
  let counter = 0; // 「推開窗戶」等計數型步驟
  let busy = false; // 轉場中避免重複觸發
  let rubDist = 0; // 「按住並滑動」累積距離（放開後再按可接續）

  const delay = (ms) => (reduceMotion.matches ? 0 : ms);
  const plain = (html) => html.replace(/<br\s*\/?>/g, '');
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

  const showPoster = (key) => {
    posters.forEach((img) => {
      const active = img.dataset.poster === key;
      img.classList.toggle('is-active', active);
      if (active) {
        img.removeAttribute('aria-hidden');
        img.loading = 'eager';
      } else {
        img.setAttribute('aria-hidden', 'true');
      }
    });
  };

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
    btn.addEventListener('click', () => goTo(-1, { focus: true }));
    return btn;
  };

  const enter = (...els) => els.forEach((el) => replayAnim(el, 'is-entering'));

  /* ---------- 繪製各狀態 ---------- */
  function renderIntro() {
    article.dataset.step = 'intro';
    showPoster('intro');
    titleEl.hidden = true;
    textEl.innerHTML = data.introText;
    actionsEl.replaceChildren(actionBtn);
    actionBtn.textContent = data.startLabel;
    navEl.innerHTML = introNavHTML;
    hotspot.hidden = true;
    dropTarget.hidden = true;
  }

  function renderStep(step) {
    article.dataset.step = step.id;
    showPoster(step.poster);
    titleEl.hidden = false;
    titleEl.textContent = step.title;
    textEl.innerHTML = step.mode === 'count' ? step.texts[counter] : step.text;
    actionsEl.replaceChildren(actionBtn);
    actionBtn.textContent = step.mode === 'count' ? step.actions[counter] : step.action;
    navEl.replaceChildren(replayButton());

    hotspot.hidden = false;
    hotspot.classList.remove('is-hit', 'is-dragging');
    hotspot.dataset.mode = step.mode;
    hotspot.setAttribute('aria-label', step.mode === 'count' ? `${step.label}（${counter}／${step.count}）` : step.label);
    hotspot.style.setProperty('--progress', 0);
    rubDist = 0;
    placeBox(hotspot, step.spot);
    dropTarget.hidden = !step.drop;
    if (step.drop) placeBox(dropTarget, step.drop);
  }

  function renderEnd() {
    const end = data.end;
    article.dataset.step = 'end';
    showPoster(end.poster);
    titleEl.hidden = true;
    textEl.innerHTML = end.text;
    hotspot.hidden = true;
    dropTarget.hidden = true;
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

  function goTo(index, { focus = false } = {}) {
    stepIndex = index;
    counter = 0;
    busy = false;
    const { steps } = data;
    if (index < 0) {
      renderIntro();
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
    if (busy) return;
    if (stepIndex < 0) { goTo(0, { focus: document.activeElement === actionBtn }); return; }
    const step = data.steps[stepIndex];
    if (!step) return;

    replayAnim(hotspot, 'is-hit');

    if (step.mode === 'count' && counter < step.count - 1) {
      counter += 1;
      textEl.innerHTML = step.texts[counter];
      actionBtn.textContent = step.actions[counter];
      hotspot.setAttribute('aria-label', `${step.label}（${counter}／${step.count}）`);
      const active = posters.find((p) => p.classList.contains('is-active'));
      if (active && !reduceMotion.matches) replayAnim(active, 'is-nudged');
      announce(plain(step.texts[counter]));
      return;
    }

    busy = true;
    const keepFocus = document.activeElement === actionBtn || document.activeElement === hotspot;
    window.setTimeout(() => {
      const next = stepIndex + 1;
      // 重新繪製會讓按鈕暫時離開 DOM 而失焦：原本焦點在按鈕或熱點時，移回主要按鈕（結束時移到第一個連結）
      goTo(next, { focus: keepFocus });
    }, delay(320));
  }

  actionBtn.addEventListener('click', complete);

  /* ---------- 熱點：點擊／滑過／按住滑動／拖曳 ---------- */
  const currentStep = () => (stepIndex >= 0 ? data.steps[stepIndex] : null);
  let pointer = null; // { id, x, y, sx, sy }

  hotspot.addEventListener('click', (e) => {
    const step = currentStep();
    if (!step) return;
    // 鍵盤觸發（Enter / Space）時 e.detail 為 0：所有模式都直接完成
    if (e.detail === 0 || step.mode === 'tap' || step.mode === 'count') {
      complete();
    }
  });

  hotspot.addEventListener('pointerdown', (e) => {
    const step = currentStep();
    if (!step || busy || e.button !== 0) return;
    if (step.mode === 'rub' || step.mode === 'drag') {
      e.preventDefault();
      try { hotspot.setPointerCapture(e.pointerId); } catch (err) { /* 部分瀏覽器不支援時略過 */ }
      pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY };
      if (step.mode === 'drag') hotspot.classList.add('is-dragging');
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
      if (progress >= 1) { pointer = null; complete(); }
    } else if (step.mode === 'drag') {
      const tx = e.clientX - pointer.sx;
      const ty = e.clientY - pointer.sy;
      hotspot.style.transform = `translate(${tx}px, ${ty}px)`;
      lastX = e.clientX;
      lastY = e.clientY;
      dropTarget.classList.toggle('is-over', isOverDrop());
    }
  });

  // 以指標位置判斷是否放在可琳身上（不受拖曳動畫影響）
  let lastX = 0;
  let lastY = 0;
  const isOverDrop = () => {
    const b = dropTarget.getBoundingClientRect();
    return lastX >= b.left && lastX <= b.right && lastY >= b.top && lastY <= b.bottom;
  };

  const endPointer = () => {
    const step = currentStep();
    if (!pointer) return;
    pointer = null;
    hotspot.classList.remove('is-dragging');
    if (step && step.mode === 'drag') {
      const ok = isOverDrop();
      dropTarget.classList.remove('is-over');
      if (ok) {
        complete();
      } else {
        hotspot.style.transform = ''; // 放錯位置：毛巾回到原處
        announce('還差一點，把毛巾拖到可琳身上。');
      }
    }
  };
  hotspot.addEventListener('pointerup', endPointer);
  hotspot.addEventListener('pointercancel', endPointer);

  /* 初始狀態：首屏載完後預先載入其餘場景插畫，切換時不會空白 */
  renderIntro();
  window.addEventListener('load', () => {
    posters.forEach((img) => { img.loading = 'eager'; });
  });
})();
