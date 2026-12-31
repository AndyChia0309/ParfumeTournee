/* 可琳第一印象：點選的詞化為飄浮文字雲，選詞與冷卻時間只存在使用者的瀏覽器。
   須在 site.js 之後載入；純函式掛在 PT.wordCloud 供單元測試使用。 */
(() => {
  const PT = window.PT;
  const historyKey = 'pt-colleen-words';
  const timeKey = 'pt-colleen-last-sent';
  const COOLDOWN = 3000;

  function cooldownLeft(sent, now) {
    const elapsed = now - sent;
    return elapsed >= 0 && elapsed < COOLDOWN ? COOLDOWN - elapsed : 0;
  }

  function recentWords(values, allowed) {
    return Array.isArray(values) ? values.filter((word) => allowed.includes(word)).slice(-20) : [];
  }

  function validTimes(data, allowed, now) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    return Object.fromEntries(Object.entries(data).filter(([word, time]) =>
      allowed.includes(word) && Number.isSafeInteger(time) && time > 0 && time <= now
    ));
  }

  PT.wordCloud = { cooldownLeft, recentWords, validTimes };

  const section = document.querySelector('#colleen');
  if (!section) return;

  const buttons = [...section.querySelectorAll('.colleen-options button')];
  const words = buttons.map((button) => button.textContent);
  const cloud = section.querySelector('.colleen-cloud');
  const status = section.querySelector('.colleen-status span');
  const sent = validTimes(PT.store.get(timeKey, {}), words, Date.now());
  let history = recentWords(PT.store.get(historyKey, []), words);

  function addWord(word) {
    const node = document.createElement('span');
    node.setAttribute('aria-hidden', 'true');
    node.textContent = word;
    cloud.append(node);
    return node;
  }

  // 固定左右各四條路徑，每輪只替換文字。
  let cursor = 8;
  [10, 76, 24, 90, 10, 76, 24, 90].forEach((x, i) => {
    const node = addWord(words[i]);
    node.style.setProperty('--x', x + '%');
    node.style.setProperty('--phase', -(i + 0.5) / 8);
    // 減少動態時選詞會一直停在底部，背景詞的靜態位置只排到 70%，避免互相遮擋。
    node.style.setProperty('--still', 70 - 59 * i / 7 + '%');
    node.addEventListener('animationiteration', () => {
      const pool = words.concat(history);
      node.textContent = pool[cursor++ % pool.length];
    });
  });

  let visible = false;
  function updateMotion() {
    cloud.classList.toggle('is-running', visible && !document.hidden);
  }
  new IntersectionObserver((entries) => {
    visible = entries.at(-1).isIntersecting;
    updateMotion();
  }).observe(section);
  document.addEventListener('visibilitychange', updateMotion);

  // 每條路徑只留最新一詞，避免短時間連選重疊。
  const lanes = [50, 18, 82];
  let nextLane = 0;
  let clearStatus;
  function announce(word, remaining = 0) {
    clearTimeout(clearStatus);
    status.classList.toggle('is-warning', remaining > 0);
    if (!remaining) {
      status.textContent = `已選擇「${word}」`;
      clearStatus = setTimeout(() => { status.textContent = ''; }, 2000);
      return;
    }
    // 按原截止時間更新秒數，重點不延長冷卻。
    function update() {
      const left = cooldownLeft(sent[word], Date.now());
      const seconds = Math.ceil(left / 1000);
      status.textContent = left ? `「${word}」需等 ${seconds} 秒後再試` : '';
      if (left) clearStatus = setTimeout(update, left - (seconds - 1) * 1000);
    }
    update();
  }

  for (const button of buttons) {
    const word = button.textContent;
    if (sent[word]) button.setAttribute('aria-pressed', 'true');
    button.addEventListener('click', () => {
      const now = Date.now();
      const left = cooldownLeft(sent[word], now);
      if (left) {
        // 提示在冷卻結束的同時清除，不留下過時的秒數。
        announce(word, left);
        return;
      }
      sent[word] = now;
      history = recentWords([...history, word], words);
      button.setAttribute('aria-pressed', 'true');
      const lane = nextLane++ % lanes.length;
      cloud.querySelector(`[data-lane="${lane}"]`)?.remove();
      const node = addWord(word);
      node.dataset.lane = lane;
      node.style.setProperty('--x', lanes[lane] + '%');
      node.className = 'colleen-choice';
      node.addEventListener('animationend', () => node.remove(), { once: true });
      announce(word);
      // 寫入失敗也不影響當頁的冷卻與飄字。
      PT.store.set(timeKey, sent);
      PT.store.set(historyKey, history);
    });
  }
})();
