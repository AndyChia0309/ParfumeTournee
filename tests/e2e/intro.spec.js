import { globSync, readFileSync, statSync } from 'node:fs';
import { test, expect, devices } from '@playwright/test';
test.use({ reducedMotion: 'no-preference' });
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await decoding(page, { supported: true, smooth: true });
});
// 結果不能隨測試機器的解碼能力改變；null 代表沒有這個 API，'hang' 代表一直沒有回應。
function decoding(page, info, memory = 8) {
  return page.addInitScript(
    ([info, memory]) => {
      const define = (name, value) =>
        Object.defineProperty(navigator, name, { value, configurable: true });
      define('deviceMemory', memory);
      define(
        'mediaCapabilities',
        info
          ? {
              decodingInfo(config) {
                window.asked = config;
                return info === 'hang'
                  ? new Promise(() => {})
                  : Promise.resolve(info);
              },
            }
          : undefined,
      );
    },
    [info, memory],
  );
}
const invitation = (page) =>
  page.getByRole('button', { name: '開啟香水夢遊邀請函' });
const skip = (page) => page.getByRole('button', { name: '跳過動畫' });
// 跳過按鈕點擊後才出現；只量版面、不需要播放時直接顯示。
const showSkip = (page) =>
  page.locator('.intro-skip').evaluate((el) => (el.hidden = false));
async function home(page) {
  await expect(page.locator('.intro')).toHaveCount(0);
  await expect(page.locator('.home-hero h1')).toBeVisible();
  await expect(
    page
      .locator('main, .site-header, .skip-link, .section-nav, footer')
      .and(page.locator('[inert]')),
  ).toHaveCount(0);
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    'rgb(252, 249, 245)',
  );
  await expect(page.locator('html')).not.toHaveCSS(
    'background-color',
    'rgb(23, 6, 5)',
  );
  await expect(page.locator('html')).toHaveCSS('scrollbar-width', 'auto');
}
test('poster, Escape before opening and tab lifetime', async ({
  page,
  context,
}) => {
  await page.goto('./');
  await expect(page.locator('.intro picture img')).toHaveJSProperty(
    'naturalWidth',
    1920,
  );
  await expect(page.locator('.intro video')).toHaveJSProperty('paused', true);
  await expect(invitation(page)).toHaveText('Click to Open');
  await expect(page.locator('html')).toHaveCSS('scrollbar-width', 'none');
  await invitation(page).focus();
  await page.keyboard.press('Escape');
  await home(page);
  await page.reload();
  await home(page);
  await Promise.all([
    page.waitForEvent('domcontentloaded'),
    page.locator('.header-brand-link').click(),
  ]);
  await home(page);
  await page.goto('pages/story/chapter-1.html');
  await expect(page.locator('#home-intro')).toHaveCount(0);
  await page.goto('index.html');
  await home(page);
  const fresh = await context.newPage();
  await fresh.route('https://**', (r) => r.abort());
  await fresh.goto('./');
  await expect(invitation(fresh)).toBeVisible();
});
test('real MP4 with sound, slogan and natural ending', async ({ page }) => {
  await page.goto('./');
  await openAndObserve(page, true);
  const video = page.locator('.intro video');
  await expect(video).toHaveJSProperty('muted', false);
  // 一進站就點要先等整支下載，電腦忙碌時 WebKit 開始播 Blob 也較慢。
  await expect(page.locator('.intro picture')).toHaveCount(0, {
    timeout: 15000,
  });
  await expect(page.locator('.intro-open')).toHaveCSS('opacity', '0');
  const slogan = page.locator('.intro p');
  await expect(slogan).toBeHidden();
  // 標語依媒體時間顯示，換片和緩衝不算播放時間。沿用實播測試的總時限。
  const { exit, ended } = await finished(page);
  expect({ exit, ended }).toEqual({ exit: 'ended', ended: true });
  const { sloganText, hiddenAfter, closing } = await page.evaluate(
    () => window.introPlayback,
  );
  expect(sloganText).toBe('白日的香水是夜晚的夢幻化而成的');
  expect(hiddenAfter).toBe(true);
  const surface = await page
    .locator('body')
    .evaluate((body) => getComputedStyle(body).backgroundColor);
  expect(closing).toEqual({
    ended: true,
    opacity: '0',
    background: surface,
  });
  await home(page);
  await page.reload();
  await home(page);
});
for (const key of ['Enter', 'Space'])
  test('real playback and skip via ' + key, async ({ page }) => {
    await page.goto('./');
    await invitation(page).press(key);
    await page.waitForFunction(
      () => document.querySelector('.intro video')?.currentTime > 0.1,
      null,
      { timeout: 15000 },
    );
    const video = await page.locator('.intro video').elementHandle();
    await skip(page).click();
    expect(await video.evaluate((v) => v.paused)).toBe(true);
    await home(page);
  });
for (const how of ['click', 'tap', 'Enter', 'Space'])
  test.describe('skip button appears after ' + how, () => {
    test.use({ hasTouch: true });
    test('hidden while waiting, focused and usable afterwards', async ({
      page,
    }) => {
      // 扣住影片，確認載入中也能跳過。
      await page.route('**/home-intro*.mp4', () => {});
      await page.goto('./', { waitUntil: 'domcontentloaded' });
      await expect(invitation(page)).toBeVisible();
      const button = page.locator('.intro-skip');
      await expect(button).toBeHidden();
      // 依角色查詢會略過 hidden 的元素，和螢幕閱讀器一致。
      await expect(skip(page)).toHaveCount(0);
      for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        await expect(invitation(page)).toBeFocused();
      }
      if (how === 'click') await invitation(page).click();
      else if (how === 'tap') await invitation(page).tap();
      else await page.keyboard.press(how);
      await expect(skip(page)).toBeFocused();
      await expect(button).toHaveCSS('animation-name', 'intro-appear');
      await expect(button).toHaveCSS('animation-duration', '0.3s');
      await expect(button).toHaveCSS('opacity', '1');
      await expect(page.locator('.intro-loading')).toBeVisible();
      if (how === 'tap') await skip(page).tap();
      else if (how === 'click') await skip(page).click();
      else await page.keyboard.press(how);
      await home(page);
    });
  });
test('reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await home(page);
});
// Chromium 在派送 change 前若先被讀到新的 matches，就不會再派送；固定重現這個時序。
test('reduced motion read before its change event', async ({ page }) => {
  await page.addInitScript(() => {
    const native = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const list = native(query);
      if (query === '(prefers-reduced-motion: reduce)') {
        Object.defineProperty(list, 'matches', { get: () => !!window.reduced });
        list.addEventListener = () => {};
      }
      return list;
    };
  });
  // 海報載入後才會準備下載影片，先扣住才能在那之前切換。
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route('**/home-intro-poster.webp', async (r) => {
    await held;
    await r.continue();
  });
  const requests = [];
  page.on('request', (r) => {
    if (r.url().endsWith('.mp4')) requests.push(r.url());
  });
  await page.goto('./', { waitUntil: 'commit' });
  await expect(page.locator('.intro')).toBeFocused();
  await page.evaluate(() => (window.reduced = true));
  release();
  await home(page);
  expect(requests).toEqual([]);
});
function saveData(page) {
  return page.addInitScript(() =>
    Object.defineProperty(navigator, 'connection', {
      value: { saveData: true },
    }),
  );
}

test('broken MP4', async ({ page }) => {
  await saveData(page);
  await page.route('**/home-intro*.mp4', (r) => r.abort());
  await page.goto('./');
  await invitation(page).click();
  await home(page);
});
for (const mode of ['reject', 'stall', 'error'])
  test('simulated ' + mode, async ({ page }) => {
    await page.addInitScript((mode) => {
      HTMLMediaElement.prototype.play = function () {
        if (mode === 'reject') return Promise.reject(new Error('blocked'));
        if (mode === 'error') this.dispatchEvent(new Event('error'));
        return new Promise(() => {});
      };
    }, mode);
    await page.goto('./');
    await invitation(page).click();
    // 4K 等 4 秒、改接 1080p 後再等 8 秒，另外要留兩次下載的時間。
    await expect(page.locator('.intro')).toHaveCount(0, { timeout: 22000 });
    await home(page);
  });

test('cover alignment across orientation changes and video-time fades', async ({
  page,
}) => {
  await page.goto('./');
  await showSkip(page);
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [1280, 550],
    [768, 1024],
    [390, 844],
    [812, 375],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height });
    const card = await invitation(page).boundingBox();
    const button = await skip(page).boundingBox();
    const hint = await page.locator('.intro-open span').boundingBox();
    // 直式手機把主體拉遠，其餘版面剛好填滿。
    const phone = width < 768 && height > width;
    const scale = Math.max(width / 1280, (height / 720) * (phone ? 0.97 : 1));
    expect(Math.abs(card.width - 313 * scale)).toBeLessThan(3);
    expect(Math.abs(card.y - (height / 2 - 142 * scale))).toBeLessThan(3);
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.x + card.width).toBeLessThanOrEqual(width);
    expect(hint.y).toBeGreaterThan(0);
    expect(hint.y + hint.height).toBeLessThan(card.y);
    expect(button.width).toBeGreaterThanOrEqual(44);
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(button.y).toBeGreaterThan(card.y + card.height);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  await invitation(page).click();
  await expect(page.locator('.intro picture')).toHaveCount(0);
  const video = page.locator('.intro video');
  await video.evaluate((v) => v.pause());
  for (const [t, opacity] of [
    [8.9, 0],
    [9.5, 0.5],
    [11, 1],
    [12.7, 0.5],
    [13.3, 0],
  ]) {
    await video.evaluate((v, time) => {
      v.currentTime = time;
    }, t);
    await expect
      .poll(() =>
        page
          .locator('.intro p')
          .evaluate((p) => Number(getComputedStyle(p).opacity)),
      )
      .toBeCloseTo(opacity, 1);
  }
  const backgroundOf = (selector) =>
    page
      .locator(selector)
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  const surface = 'rgb(252, 249, 245)';
  // 最後往回跳，確認轉場跟著媒體時鐘還原，而不是只會往前。
  for (const [t, opacity] of [
    [12.6, 1],
    [13.1, 0.5],
    [13.6, 0],
    [11, 1],
  ]) {
    await video.evaluate((v, time) => {
      v.currentTime = time;
    }, t);
    await expect
      .poll(() => video.evaluate((v) => Number(getComputedStyle(v).opacity)))
      .toBeCloseTo(opacity, 1);
    for (const selector of ['html', 'body'])
      expect(await backgroundOf(selector)).toBe(
        opacity < 1 ? surface : 'rgb(23, 6, 5)',
      );
    if (opacity < 1) {
      expect(await backgroundOf('.intro')).toBe(surface);
      expect(await backgroundOf('.intro-stage')).toBe('rgba(0, 0, 0, 0)');
    } else expect(await backgroundOf('.intro')).toBe('rgba(0, 0, 0, 0)');
  }
  await skip(page).click();
  await home(page);
});

test('blocked storage and missing WebP still allow leaving', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new Error('disabled');
      },
    }),
  );
  await page.route('**/home-intro-poster.webp', (r) => r.abort());
  await page.goto('./');
  await expect(page.locator('.intro picture img')).toHaveJSProperty(
    'naturalWidth',
    1920,
  );
  await page.keyboard.press('Escape');
  await home(page);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('homepage remains available', async ({ page }) => {
    await page.goto('./');
    await home(page);
    await expect(page.locator('.home-hero-actions a')).toHaveCount(2);
  });
});

// 所有裝置同一套：同一支影片、同一張海報、同一種提前下載。
for (const [name, options] of [
  ['desktop', { viewport: { width: 1280, height: 720 } }],
  ['iPhone', devices['iPhone 15']],
  ['iPhone landscape', devices['iPhone 15 landscape']],
  ['Android', devices['Pixel 7']],
  ['tablet', devices['iPad Mini']],
]) {
  test.describe('one source on ' + name, () => {
    const use = { ...options };
    delete use.defaultBrowserType;
    test.use(use);
    test('plays one downloaded Blob without seeking first', async ({
      page,
    }) => {
      await page.addInitScript(() => {
        window.seeks = [];
        window.blobs = [];
        const { get, set } = Object.getOwnPropertyDescriptor(
          HTMLMediaElement.prototype,
          'currentTime',
        );
        Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
          get,
          set(time) {
            window.seeks.push(time);
            set.call(this, time);
          },
        });
        const create = URL.createObjectURL;
        URL.createObjectURL = (blob) => {
          window.blobs.push([blob.type, blob.size]);
          return create.call(URL, blob);
        };
      });
      const requests = [];
      page.on('request', (r) => {
        if (/home-intro/.test(r.url())) requests.push(r.url().split('/').pop());
      });
      await page.goto('./');
      const video = page.locator('.intro video');
      await expect(video).toHaveAttribute('src', /^blob:/);
      const src = await video.getAttribute('src');
      await invitation(page).click();
      // 媒體時鐘可以在網頁尚未收到下一個動畫影格時繼續前進。
      await page.waitForFunction(
        () => document.querySelector('.intro video')?.currentTime > 0.3,
        null,
        { polling: 50 },
      );
      await expect(page.locator('.intro picture')).toHaveCount(0);
      await expect(video).toHaveAttribute('src', src);
      // 1080p 在 iPhone 要放大 2.25 倍，點擊後字會明顯變柔。
      await expect(video).toHaveJSProperty('videoWidth', 3840);
      expect(requests.sort()).toEqual([
        'home-intro-card-logo.svg',
        'home-intro-poster.webp',
        'home-intro.mp4',
      ]);
      // iPhone 上播放前的跳轉不會完成，影片在播也會被當成停住。
      expect(await page.evaluate(() => [window.seeks, window.blobs])).toEqual([
        [],
        [['video/mp4', statSync('assets/videos/home-intro.mp4').size]],
      ]);
      await skip(page).click();
      await home(page);
    });
  });
}

test('rotation keeps the same source while waiting and playing', async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 659 });
  await page.goto('./');
  const video = page.locator('.intro video');
  await expect(video).toHaveAttribute('src', /^blob:/);
  const src = await video.getAttribute('src');
  await page.setViewportSize({ width: 734, height: 343 });
  await expect(video).toHaveAttribute('src', src);
  await invitation(page).click();
  await page.setViewportSize({ width: 393, height: 659 });
  await page.waitForFunction(
    () => document.querySelector('.intro video')?.currentTime > 0.5,
  );
  await expect(video).toHaveAttribute('src', src);
  await skip(page).click();
  await home(page);
});

// 下載途中點擊：等同一份下載完成，不另外用網址再抓一份。
test('click while downloading waits for the same Blob', async ({ page }) => {
  // 影片切成 12 段，每秒送一段，超過 8 秒的起播保護。
  const bytes = readFileSync('assets/videos/home-intro.mp4').toString('base64');
  await page.addInitScript((data) => {
    const { fetch } = window;
    window.fetch = (...args) => {
      if (!String(args[0]).endsWith('home-intro.mp4')) return fetch(...args);
      window.fetches = (window.fetches ?? 0) + 1;
      const file = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const size = Math.ceil(file.length / 12);
      let sent = 0;
      const body = new ReadableStream({
        async pull(controller) {
          await new Promise((r) => setTimeout(r, 1000));
          controller.enqueue(file.slice(sent, (sent += size)));
          if (sent >= file.length) controller.close();
        },
      });
      return Promise.resolve(new Response(body));
    };
    const { load, play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.load = function () {
      window.loadEvent ??= window.event?.type;
      return load.call(this);
    };
    HTMLMediaElement.prototype.play = function () {
      window.playedFrom = this.src;
      return play.call(this);
    };
  }, bytes);
  const requests = [];
  page.on('request', (r) => {
    if (r.url().endsWith('.mp4')) requests.push(r.url());
  });
  await page.goto('./');
  await invitation(page).click();
  const video = page.locator('.intro video');
  await expect(page.locator('.intro-loading')).toBeVisible();
  // iOS 只在點擊的同步流程裡解除有聲播放的限制。
  expect(await page.evaluate(() => window.loadEvent)).toBe('click');
  await page.waitForTimeout(9000); // eslint-disable-line no-restricted-properties -- 確認載入超過 8 秒仍不退場
  await expect(page.locator('.intro-loading')).toBeVisible();
  await expect(page.locator('.intro picture')).toHaveCount(1);
  await expect(video).not.toHaveAttribute('src');
  await page.waitForFunction(
    () => document.querySelector('.intro video')?.currentTime > 0.3,
  );
  await expect(page.locator('.intro picture')).toHaveCount(0);
  await expect(page.locator('.intro-loading')).toBeHidden();
  expect(await page.evaluate(() => window.playedFrom)).toMatch(/^blob:/);
  expect(await page.evaluate(() => window.fetches)).toBe(1);
  expect(requests).toEqual([]);
  await skip(page).click();
  await home(page);
});

for (const mode of ['fails', 'hangs'])
  for (const early of [false, true])
    test(`falls back to the URL when the download ${mode}${early ? ' after the click' : ''}`, async ({
      page,
    }) => {
      await page.addInitScript((mode) => {
        const { fetch } = window;
        window.fetch = (...args) => {
          if (!String(args[0]).endsWith('home-intro.mp4'))
            return fetch(...args);
          return new Promise((_, reject) => {
            window.failed = false;
            const fail = () => {
              window.failed = true;
              reject(new TypeError('failed'));
            };
            if (mode === 'fails') setTimeout(fail, 1500);
            args[1].signal.addEventListener('abort', fail);
          });
        };
      }, mode);
      await page.goto('./');
      if (!early)
        await page.waitForFunction(() => window.failed, null, {
          timeout: 9000,
        });
      await invitation(page).click();
      await page.waitForFunction(
        () => document.querySelector('.intro video')?.currentTime > 0.3,
        null,
        { timeout: 12000 },
      );
      await expect(page.locator('.intro video')).toHaveAttribute(
        'src',
        'assets/videos/home-intro.mp4',
      );
      await expect(page.locator('.intro picture')).toHaveCount(0);
      await skip(page).click();
      await home(page);
    });

test('unavailable video keeps the poster, then releases on click', async ({
  page,
}) => {
  await page.route('**/home-intro*.mp4', (r) => r.abort());
  await page.goto('./');
  await page.waitForTimeout(500); // eslint-disable-line no-restricted-properties -- 確認影片載入失敗後海報仍在
  await expect(page.locator('.intro picture img')).toBeVisible();
  await invitation(page).click();
  await home(page);
});

// 退場只保留 500ms。在點擊前就開始記錄，避免忙碌時錯過退場或標語。
async function openAndObserve(page, checkSlogan = false) {
  await page.locator('.intro').evaluate((intro, checkSlogan) => {
    const video = intro.querySelector('video');
    const slogan = intro.querySelector('p');
    const state = (window.introPlayback = {});
    const observer = new MutationObserver(() => {
      if (checkSlogan) {
        if (!slogan.hidden && getComputedStyle(slogan).opacity === '1')
          state.sloganText = slogan.textContent;
        if (state.sloganText && slogan.hidden) state.hiddenAfter = true;
      }
      if (!intro.dataset.exit) return;
      observer.disconnect();
      const { ended, videoWidth } = video;
      state.result = { exit: intro.dataset.exit, ended, videoWidth };
      if (checkSlogan && intro.classList.contains('closing')) {
        state.closing = {
          ended,
          opacity: getComputedStyle(video).opacity,
          background: getComputedStyle(intro).backgroundColor,
        };
      }
    });
    observer.observe(intro, { attributeFilter: ['data-exit'] });
    if (checkSlogan)
      observer.observe(slogan, { attributeFilter: ['style', 'hidden'] });
  }, checkSlogan);
  await invitation(page).click();
}

async function finished(page) {
  const result = await page.waitForFunction(
    () => window.introPlayback.result,
    null,
    { timeout: 40000, polling: 100 },
  );
  return result.jsonValue();
}
function videos(page) {
  const requests = [];
  page.on('request', (r) => {
    if (r.url().endsWith('.mp4')) requests.push(r.url().split('/').pop());
  });
  return requests;
}
const LITE = 'home-intro-1080.mp4';
// 扣住 1080p，才來得及檢查換片期間的畫面。
async function holdLite(page) {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route('**/' + LITE, async (r) => {
    await held;
    await r.continue();
  });
  return release;
}

test('smooth 4K decoding picks the 4K file', async ({ page }) => {
  const requests = videos(page);
  await page.goto('./');
  await expect(page.locator('.intro video')).toHaveAttribute('src', /^blob:/);
  await openAndObserve(page);
  expect(await finished(page)).toEqual({
    exit: 'ended',
    ended: true,
    videoWidth: 3840,
  });
  expect(requests).toEqual(['home-intro.mp4']);
  expect(await page.evaluate(() => window.asked)).toEqual({
    type: 'file',
    video: {
      contentType: 'video/mp4; codecs="avc1.640033"',
      width: 3840,
      height: 2160,
      framerate: 24,
      bitrate: expect.any(Number),
    },
  });
  await home(page);
});

for (const [name, info, reason, memory] of [
  ['not smooth', { supported: true, smooth: false }, 'not-smooth'],
  ['unsupported', { supported: false, smooth: false }, 'not-smooth'],
  ['no API', null, 'no-api'],
  ['no answer', 'hang', 'query-timeout'],
  ['low memory', { supported: true, smooth: true }, 'memory', 2],
])
  test('1080p plays to the end: ' + name, async ({ page }) => {
    await decoding(page, info, memory);
    const requests = videos(page);
    await page.goto('./');
    const intro = page.locator('.intro');
    await expect(intro).toHaveAttribute('data-video-reason', reason);
    await expect(page.locator('.intro video')).toHaveAttribute('src', /^blob:/);
    await openAndObserve(page);
    expect(await finished(page)).toEqual({
      exit: 'ended',
      ended: true,
      videoWidth: 1920,
    });
    expect(requests).toEqual([LITE]);
    await home(page);
  });

for (const [mode, reason] of [
  ['error', /^error-/],
  ['frozen', /^slow-frames$/],
  ['seek fails', /^error-/],
])
  test('4K failing midway continues in 1080p: ' + mode, async ({ page }) => {
    const requests = videos(page);
    await page.goto('./');
    const video = page.locator('.intro video');
    await expect(video).toHaveAttribute('src', /^blob:/);
    await openAndObserve(page);
    await page.waitForFunction(
      () => document.querySelector('.intro video').currentTime > 2,
      null,
      { timeout: 15000 },
    );
    const release = await holdLite(page);
    const at = await video.evaluate((v, mode) => {
      if (mode === 'frozen') {
        // 暫停就不會再有新影格；回報沒有暫停，等於解碼卡住。
        v.pause();
        Object.defineProperty(v, 'paused', { get: () => false });
      } else {
        if (mode === 'seek fails')
          // 重現 iPhone 上跳轉不會完成：時間停住，影片也不動。
          Object.defineProperty(v, 'currentTime', {
            get: Object.getOwnPropertyDescriptor(
              HTMLMediaElement.prototype,
              'currentTime',
            ).get,
            set() {
              this.playbackRate = 0;
            },
          });
        v.dispatchEvent(new Event('error'));
      }
      return v.currentTime;
    }, mode);
    await expect(page.locator('.intro')).toHaveAttribute(
      'data-video-switch',
      reason,
    );
    // 換片期間停在最後的畫面並顯示載入中，不能閃回海報或深色底。
    await expect(page.locator('.intro canvas')).toBeVisible();
    await expect(page.locator('.intro-loading')).toBeVisible();
    await expect(skip(page)).toBeVisible();
    await expect(skip(page)).toBeFocused();
    release();
    if (mode !== 'seek fails') {
      await expect(page.locator('.intro canvas')).toHaveCount(0);
      const resumed = await video.evaluate((v) => v.currentTime);
      expect(resumed).toBeGreaterThan(at - 0.3);
      expect(resumed).toBeLessThan(at + 4);
    }
    expect(await finished(page)).toEqual({
      exit: 'ended',
      ended: true,
      videoWidth: 1920,
    });
    expect(requests).toEqual(['home-intro.mp4', LITE]);
    await home(page);
  });

test('4K that never paints falls back to 1080p from the start', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const { play } = HTMLMediaElement.prototype;
    let calls = 0;
    HTMLMediaElement.prototype.play = function () {
      return calls++ ? play.call(this) : new Promise(() => {});
    };
  });
  const release = await holdLite(page);
  await page.goto('./');
  const intro = page.locator('.intro');
  await openAndObserve(page);
  await expect(intro).toHaveAttribute('data-video-switch', 'no-frames', {
    timeout: 10000,
  });
  // 預先下載的第一格可能已經畫出來，這時由定格畫面接手。
  await expect(
    page.locator('.intro picture').or(page.locator('.intro canvas')),
  ).toHaveCount(1);
  release();
  expect(await finished(page)).toMatchObject({ exit: 'ended', ended: true });
  await home(page);
});

test('undecodable 4K is replaced before the click', async ({ page }) => {
  await page.route('**/home-intro.mp4', (r) =>
    r.fulfill({ contentType: 'video/mp4', body: Buffer.alloc(200000, 7) }),
  );
  const requests = videos(page);
  await page.goto('./');
  await expect(page.locator('.intro')).toHaveAttribute(
    'data-video-switch',
    /^error-/,
  );
  await expect(page.locator('.intro video')).toHaveJSProperty(
    'videoWidth',
    1920,
  );
  await openAndObserve(page);
  expect(await finished(page)).toMatchObject({ exit: 'ended', ended: true });
  expect(requests).toEqual(['home-intro.mp4', LITE]);
  await home(page);
});

test('a slow network is not mistaken for slow decoding', async ({ page }) => {
  // 只能用網址播，而且資料遲遲不來：等得比解碼的 4 秒門檻久，仍不改接。
  await page.addInitScript(() => {
    const { fetch } = window;
    window.fetch = (...args) =>
      String(args[0]).endsWith('.mp4')
        ? Promise.reject(new TypeError('failed'))
        : fetch(...args);
  });
  // WebKit 會分多次請求，每次都延遲會超過原有的 8 秒保護。
  let delay = 6000;
  await page.route('**/home-intro.mp4', async (r) => {
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay = 0;
    await r.continue();
  });
  await page.goto('./');
  await invitation(page).click();
  await page.waitForFunction(
    () => document.querySelector('.intro video').currentTime > 0.5,
    null,
    { timeout: 20000 },
  );
  await expect(page.locator('.intro')).not.toHaveAttribute('data-video-switch');
  await skip(page).click();
  await home(page);
});

test('card lettering waits for the poster, lines up and leaves with it', async ({
  page,
}) => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route('**/home-intro-poster.*', async (r) => {
    await held;
    await r.continue();
  });
  await page.goto('./', { waitUntil: 'commit' });
  const logo = page.locator('.intro-logo');
  await expect(logo).toHaveJSProperty('naturalWidth', 300);
  // 海報還沒出來時不能單獨浮在深色底上。
  await expect(logo).toBeHidden();
  release();
  await expect(logo).toBeVisible();
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    const stage = await page.locator('.intro-stage').boundingBox();
    const box = await logo.boundingBox();
    // 影片第一格（寬 1920）中 (815, 380) 起 300×170。
    const scale = stage.width / 1920;
    expect(box.x - stage.x).toBeCloseTo(815 * scale, 0);
    expect(box.y - stage.y).toBeCloseTo(380 * scale, 0);
    expect(box.width).toBeCloseTo(300 * scale, 0);
    expect(box.height).toBeCloseTo(170 * scale, 0);
  }
  await invitation(page).click();
  await expect(page.locator('.intro picture')).toHaveCount(0, {
    timeout: 15000,
  });
  await expect(logo).toHaveCount(0);
  await skip(page).click();
  await home(page);
});

test('card lettering stays black while the card moves', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.intro video')).toHaveAttribute('src', /^blob:/);
  await invitation(page).click();
  await page.waitForFunction(
    () => document.querySelector('.intro video').currentTime > 0.1,
  );
  // 第 48 格卡片已縮小、紙面變亮；字若變灰，深色像素會幾乎消失。
  const dark = await page.evaluate(async () => {
    const video = document.querySelector('.intro video');
    video.pause();
    await new Promise((resolve) => {
      video.onseeked = resolve;
      video.currentTime = 48.4 / 24;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 480;
    const context = canvas.getContext('2d');
    const scale = video.videoWidth / 1920;
    context.drawImage(
      video,
      ...[832, 454, 240, 120].map((n) => n * scale),
      0,
      0,
      960,
      480,
    );
    const { data } = context.getImageData(0, 0, 960, 480);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 1] < 70) count++;
    return count / (960 * 480);
  });
  expect(dark).toBeGreaterThan(0.012);
  await skip(page).click();
  await home(page);
});

test('no bleed or edge shading when the stage fills the window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./');
  await expect(page.locator('.intro')).toHaveCSS('height', '720px');
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('.intro picture img')).toHaveJSProperty(
    'complete',
    true,
  );
  // 影片在兩張截圖之間載入完成，也會造成幾個像素的色差。
  await expect(page.locator('.intro video')).toHaveAttribute('src', /^blob:/);
  await page.waitForFunction(
    () => document.querySelector('.intro video').readyState >= 2,
  );
  await page.addStyleTag({
    content: '.intro-open span { animation: none !important }',
  });
  const withFade = await page.screenshot();
  await page.addStyleTag({ content: '.intro-fade { display: none }' });
  const without = await page.screenshot();
  // 多一層合成在 WebKit 會有 1 階色值的進位差，肉眼看不出來。
  const difference = await page.evaluate(
    async (images) => {
      const [a, b] = await Promise.all(
        images.map(async (data) => {
          const image = new Image();
          image.src = 'data:image/png;base64,' + data;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext('2d');
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      return a.reduce((max, v, i) => Math.max(max, Math.abs(v - b[i])), 0);
    },
    [withFade, without].map((png) => png.toString('base64')),
  );
  expect(difference).toBeLessThanOrEqual(2);
});

for (const mode of ['saveData', 'seen', 'reduce', 'skip', 'early play'])
  test('preload gate ' + mode, async ({ page }) => {
    if (mode === 'saveData') await saveData(page);
    if (mode === 'seen')
      await page.addInitScript(() =>
        sessionStorage.setItem('pt-intro-seen', '1'),
      );
    if (mode === 'reduce') await page.emulateMedia({ reducedMotion: 'reduce' });
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route('**/home.js', async (r) => {
      await held;
      await r.continue();
    });
    const requests = [];
    page.on('request', (r) => {
      if (r.url().endsWith('/home-intro.mp4')) requests.push(r.url());
    });
    await page.goto('./', { waitUntil: 'commit' });
    await page.waitForSelector('#home-intro', { state: 'attached' });
    if (mode === 'skip') {
      await expect(page.locator('.intro')).toBeFocused();
      await page.keyboard.press('Escape');
    }
    if (mode === 'early play') {
      await invitation(page).click();
      await expect(page.locator('.intro picture')).toHaveCount(0);
      await expect(page.locator('.intro video')).toHaveJSProperty(
        'muted',
        false,
      );
    } else expect(requests).toHaveLength(0);
    release();
    await page.waitForLoadState('load');
    await page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          ),
        ),
    );
    if (mode === 'early play') expect(requests).toHaveLength(1);
    else if (mode === 'saveData')
      await expect(page.locator('.intro video')).toHaveJSProperty(
        'preload',
        'none',
      );
    else await home(page);
    if (mode !== 'early play') expect(requests).toHaveLength(0);
  });

test.describe('iPhone', () => {
  // defaultBrowserType 不能放在 describe 內，兩個引擎都沿用專案設定。
  const iphone = { ...devices['iPhone 15'] };
  delete iphone.defaultBrowserType;
  test.use(iphone);

  // 模擬 play() 的各種結果；時鐘會停住或走走停停。
  const fakePlay = (page, mode) =>
    page.addInitScript((mode) => {
      HTMLMediaElement.prototype.play = function () {
        if (mode === 'NotAllowedError')
          return Promise.reject(new DOMException('blocked', mode));
        let time = 0;
        Object.defineProperty(this, 'currentTime', { get: () => time });
        const fire = (type) => this.dispatchEvent(new Event(type));
        fire('playing');
        const step = () => {
          time += 0.1;
          fire('timeupdate');
          fire('waiting');
        };
        step();
        // frozen：事件照發但時間不動；stutter：每 3 秒才前進一點。
        if (mode === 'frozen') setInterval(() => fire('timeupdate'), 250);
        if (mode === 'stutter') setInterval(step, 3000);
        return Promise.resolve();
      };
    }, mode);

  test('tap plays the MP4 inside the gesture', async ({ page }) => {
    const requests = [];
    page.on('request', (r) => {
      if (r.url().endsWith('.mp4')) requests.push(r.url().split('/').pop());
    });
    await page.goto('./');
    await expect(page.locator('.intro video')).toHaveAttribute('src', /^blob:/);
    await page.evaluate(() => {
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        // 事件仍在派送中，代表 play() 位於點擊的同步呼叫鏈。
        window.playEvent = window.event?.type;
        return play.call(this);
      };
    });
    await invitation(page).tap();
    await page.waitForFunction(
      () => document.querySelector('.intro video')?.currentTime > 0.5,
    );
    expect(await page.evaluate(() => window.playEvent)).toBe('click');
    await expect(page.locator('.intro video')).toHaveAttribute(
      'playsinline',
      '',
    );
    await expect(page.locator('.intro-loading')).toBeHidden();
    expect(requests).toEqual(['home-intro.mp4']);
    await skip(page).tap();
    await home(page);
  });

  test('blocked play() enters the homepage at once', async ({ page }) => {
    await fakePlay(page, 'NotAllowedError');
    await page.goto('./');
    await invitation(page).tap();
    await expect(page.locator('.intro')).toHaveCount(0, { timeout: 2000 });
    await home(page);
  });

  test('missing data shows loading, then releases', async ({ page }) => {
    await page.route('**/home-intro.mp4', () => {});
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await invitation(page).tap();
    await expect(page.locator('.intro-loading')).toBeVisible();
    await expect(skip(page)).toBeVisible();
    // 下載 5 秒沒資料改用網址，網址再 8 秒沒資料才放行。
    await expect(page.locator('.intro')).toHaveCount(0, { timeout: 16000 });
    await home(page);
  });

  test('poster lifts once a frame is painted even if the clock is stuck', async ({
    page,
  }) => {
    // 重現 iPhone 錄影：影格一直畫出來，currentTime 卻不動。
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = function () {
        this.paint?.();
        return new Promise(() => {});
      };
      HTMLVideoElement.prototype.requestVideoFrameCallback = function (paint) {
        this.paint = paint;
      };
    });
    await page.goto('./');
    await invitation(page).tap();
    await expect(page.locator('.intro picture')).toHaveCount(0);
    await skip(page).tap();
    await home(page);
  });

  test('save-data does not download ahead', async ({ page }) => {
    await saveData(page);
    const requests = [];
    page.on('request', (r) => {
      if (r.url().endsWith('.mp4')) requests.push(r.url());
    });
    await page.goto('./');
    await page.waitForTimeout(500); // eslint-disable-line no-restricted-properties -- 確認這段時間內沒有提早下載
    expect(requests).toEqual([]);
  });

  for (const [mode, reason, limit] of [
    ['frozen', 'stalled', 7000],
    ['stutter', 'deadline', 42000],
  ])
    test('playback that is ' + mode + ' still releases', async ({ page }) => {
      // 1080p 已經沒有備案，才會走到退場的保護。
      await decoding(page, null);
      await fakePlay(page, mode);
      await page.goto('./');
      const intro = await page.locator('.intro').elementHandle();
      // 時限從下載完才開始算；先等影片就緒，結果才不受下載快慢影響。
      await page.waitForFunction(
        () => document.querySelector('.intro video').readyState >= 2,
      );
      await invitation(page).tap();
      await expect(page.locator('.intro-loading')).toBeVisible();
      await expect(page.locator('.intro')).toHaveCount(0, { timeout: limit });
      expect(await intro.evaluate((el) => el.dataset.exit)).toBe(reason);
      await home(page);
    });

  test('slow data keeps waiting until it stops arriving', async ({ page }) => {
    await decoding(page, null);
    await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = function () {
        // 慢速網路的實際順序：先送 playing，影片時間卻還停在 0，也不再送 waiting。
        setTimeout(() => this.dispatchEvent(new Event('playing')), 1000);
        window.trickle = setInterval(
          () => this.dispatchEvent(new Event('progress')),
          1000,
        );
        return new Promise(() => {});
      };
    });
    await page.goto('./');
    const intro = await page.locator('.intro').elementHandle();
    await invitation(page).tap();
    // 超過 8 秒仍有資料進來，不能退場，提示也要一直在。
    await expect(page.locator('.intro-loading')).toBeVisible();
    for (let second = 0; second < 10; second++) {
      await page.waitForTimeout(1000); // eslint-disable-line no-restricted-properties -- 逐秒確認提示一直都在
      await expect(page.locator('.intro-loading')).toBeVisible({ timeout: 1 });
    }
    await expect(page.locator('.intro')).toHaveCount(1);
    await page.evaluate(() => clearInterval(window.trickle));
    await expect(page.locator('.intro')).toHaveCount(0, { timeout: 10000 });
    expect(await intro.evaluate((el) => el.dataset.exit)).toBe('no-data');
    await home(page);
  });
});

test('only the home viewport extends into safe areas', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    'content',
    'width=device-width, initial-scale=1, viewport-fit=cover',
  );
  const pages = globSync('pages/**/*.html');
  expect(pages).toHaveLength(14);
  for (const name of pages) {
    const response = await page.request.get(name);
    expect(response.ok()).toBe(true);
    expect(await response.text(), name).not.toContain('viewport-fit');
  }
});

test.describe('mobile safe area', () => {
  // 觸控裝置沒有滑鼠停在關閉鈕上造成的 2px hover 位移。
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 440, height: 956 },
  });
  for (const [top, bottom] of [
    [0, 0],
    [62, 98],
  ]) {
    test(top + '/' + bottom, async ({ page }) => {
      if (top) {
        await page.route('http://**/*.css', async (route) => {
          const response = await route.fetch();
          const body = (await response.text())
            .replaceAll('env(safe-area-inset-top)', top + 'px')
            .replaceAll('env(safe-area-inset-bottom)', bottom + 'px');
          await route.fulfill({ response, body });
        });
      }
      await page.goto('./');
      const transparent = 'rgba(0, 0, 0, 0)';
      const dark = 'rgb(23, 6, 5)';
      const root = page.locator('html');
      await expect(root).toHaveCSS('background-color', dark);
      await expect(page.locator('body')).toHaveCSS('background-color', dark);
      await expect(page.locator('.intro')).toHaveCSS(
        'background-color',
        transparent,
      );
      await expect(page.locator('.intro-stage')).toHaveCSS(
        'background-color',
        dark,
      );
      const box = (selector) =>
        page
          .locator(selector)
          .evaluate((el) => el.getBoundingClientRect().toJSON());
      for (const selector of ['.intro picture img', '.intro video']) {
        const rect = await box(selector);
        expect(rect.x).toBeLessThanOrEqual(0);
        expect(rect.x + rect.width).toBeGreaterThanOrEqual(440);
        // 主體拉遠後上下各露出 1.5%，由 .intro-fade 補滿；兩個引擎的次像素捨入不同。
        expect(Math.abs(rect.y - 956 * 0.015)).toBeLessThan(0.5);
        expect(Math.abs(rect.height - 956 * 0.97)).toBeLessThan(0.5);
      }
      await page
        .locator('.intro-loading')
        .evaluate((el) => (el.hidden = false));
      await showSkip(page);
      for (const [selector, gap] of [
        ['.intro-skip', 16],
        ['.intro-loading', 80],
      ]) {
        const rect = await box(selector);
        expect(956 - rect.y - rect.height).toBe(bottom + gap);
      }
      // 模擬工具列展開，動態視窗比大視窗少 120px。
      await page.evaluate(() => {
        const sheet = [...document.styleSheets].find((s) =>
          s.href?.endsWith('/intro.css'),
        );
        for (const group of sheet.cssRules) {
          for (const rule of group.cssRules ?? []) {
            if (rule.selectorText !== '.intro') continue;
            rule.style.setProperty(
              '--intro-bottom',
              rule.style
                .getPropertyValue('--intro-bottom')
                .replace('100dvh', '836px'),
            );
          }
        }
      });
      for (const [selector, gap] of [
        ['.intro-skip', 16],
        ['.intro-loading', 80],
      ]) {
        const rect = await box(selector);
        expect(rect.y).toBeGreaterThan(top);
        expect(rect.y + rect.height).toBe(836 - gap);
      }
      await skip(page).tap();
      await home(page);
      await expect(root).not.toHaveCSS('background-color', dark);
      await expect(page.locator('.site-header')).toHaveCSS(
        'padding-top',
        top + 12 + 'px',
      );
      await expect(page.locator('.home-hero')).toHaveCSS(
        'padding-top',
        top + 96 + 'px',
      );
      const logo = await box('.header-brand-mark');
      const toggle = await box('.menu-toggle');
      await page.locator('.menu-toggle').tap();
      await expect(page.locator('.mobile-menu')).toHaveCSS('transform', 'none');
      const brand = await box('.mobile-menu__brand img');
      const close = await box('.mobile-menu__close');
      for (const axis of ['x', 'y']) {
        expect(brand[axis]).toBeCloseTo(logo[axis], 1);
        expect(close[axis]).toBeCloseTo(toggle[axis], 1);
      }
      await page.locator('.mobile-menu__close').tap();
      await page.locator('.header-cart-link').tap();
      await expect(page.locator('.cart-drawer')).toHaveCSS(
        'padding-top',
        top + 24 + 'px',
      );
    });
  }
});

test('modal semantics, keyboard loop and Escape during playback', async ({
  page,
}) => {
  await page.goto('./');
  const intro = page.getByRole('dialog', { name: '香水夢遊邀請函' });
  await expect(intro).toHaveJSProperty('tagName', 'DIV');
  await expect(intro).toHaveAttribute('aria-modal', 'true');
  await expect(intro).toBeFocused();
  for (const selector of [
    'header.site-header',
    '.skip-link',
    'main',
    'footer',
    '.section-nav',
    '.home-dust',
  ]) {
    expect(
      await page
        .locator(selector)
        .first()
        .evaluate((el) => !!el.closest('[inert]')),
    ).toBe(true);
  }
  // 等待時只有邀請函可以操作。
  for (const key of ['Shift+Tab', 'Shift+Tab', 'Tab', 'Tab']) {
    await page.keyboard.press(key);
    await expect(invitation(page)).toBeFocused();
  }
  await page.keyboard.press('Enter');
  for (const key of ['Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    await expect(skip(page)).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await home(page);
});

for (const exit of ['remove', 'reduce', 'escape']) {
  test('restore focus and owned inert state on ' + exit, async ({ page }) => {
    await page.route('**/intro.js', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body:
          "document.querySelector('.skip-link').focus({preventScroll:true});document.querySelector('footer').inert=true;" +
          (await response.text()),
      });
    });
    await page.goto('./');
    await page.evaluate(() => {
      const button = document.createElement('button');
      button.id = 'late';
      document.body.append(button);
    });
    await expect(page.locator('#late')).toHaveJSProperty('inert', true);
    if (exit === 'remove')
      await page.locator('.intro').evaluate((el) => el.remove());
    else if (exit === 'reduce')
      await page.emulateMedia({ reducedMotion: 'reduce' });
    else await page.keyboard.press('Escape');
    await expect(page.locator('.intro')).toHaveCount(0);
    await expect(page.locator('.skip-link')).toBeFocused();
    await expect(page.locator('#late')).toHaveJSProperty('inert', false);
    await expect(page.locator('footer')).toHaveJSProperty('inert', true);
    await expect(page.locator('html')).toHaveCSS('scrollbar-width', 'auto');
  });
}

// 工具列伸縮無法模擬，改寫 CSS 讓延伸高度生效；其餘版面與其他環境是同一套。
test.describe('with retractable toolbars', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 440, height: 796 },
  });
  test.beforeEach(({ page }) =>
    page.route('**/intro.css', async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace('100lvh - 100svh', '1px');
      await route.fulfill({ response, body });
    }),
  );
  const scrollTop = (page) => page.evaluate(() => scrollY);

  test('paints past both bars without viewport-constrained elements', async ({
    page,
  }) => {
    await page.goto('./');
    await expect(page.locator('.intro')).toHaveCSS('position', 'absolute');
    await expect.poll(() => scrollTop(page)).toBe(68);
    await expect(page.locator('html')).toHaveCSS('overflow', 'visible');
    await showSkip(page);
    const state = await page.evaluate(() => {
      const box = (selector) =>
        document.querySelector(selector).getBoundingClientRect().toJSON();
      return {
        pinned: [...document.querySelectorAll('body *')]
          .filter(
            (el) =>
              el.getClientRects().length &&
              ['fixed', 'sticky'].includes(getComputedStyle(el).position),
          )
          .map((el) => el.className),
        image: box('.intro picture img'),
        fade: box('.intro-fade'),
        invitation: box('.intro-open'),
        skip: box('.intro-skip'),
        width: document.documentElement.scrollWidth,
      };
    });
    expect(state.pinned).toEqual([]);
    // 影像不放大，工具列後方由底色層補滿。
    expect(state.image.height).toBeCloseTo(796 * 0.97, 0);
    expect(state.fade.top).toBe(-68);
    expect(state.fade.bottom).toBe(796 + 68);
    expect(state.invitation.left).toBeGreaterThan(44);
    expect(440 - state.invitation.right).toBeGreaterThan(44);
    expect(state.skip.bottom).toBeCloseTo(796 - 16, 0);
    expect(state.width).toBe(440);
  });

  test('page cannot be scrolled away and returns to the top', async ({
    page,
  }) => {
    await page.goto('./');
    await expect.poll(() => scrollTop(page)).toBe(68);
    for (const top of [0, 2000]) {
      await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), top);
      await expect.poll(() => scrollTop(page)).toBe(68);
    }
    for (const key of ['End', 'PageDown', 'Home', 'Space']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(300); // eslint-disable-line no-restricted-properties -- 確認按鍵後沒有捲動
      await expect.poll(() => scrollTop(page)).toBe(68);
    }
    const prevented = await page.evaluate(() =>
      ['touchmove', 'wheel'].map(
        (type) =>
          !document
            .querySelector('.intro')
            .dispatchEvent(
              new Event(type, { bubbles: true, cancelable: true }),
            ),
      ),
    );
    expect(prevented).toEqual([true, true]);
    await page.setViewportSize({ width: 812, height: 375 });
    await expect.poll(() => scrollTop(page)).toBe(68);
    await showSkip(page);
    await expect(skip(page)).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 440, height: 796 });
    await expect.poll(() => scrollTop(page)).toBe(68);
    // 退場瞬間首頁回到頂端，開場在畫面上的位置不變。
    const [before, after] = await page.evaluate(() => {
      const intro = document.querySelector('.intro');
      const before = intro.getBoundingClientRect().top;
      intro.querySelector('.intro-skip').click();
      return [before, intro.getBoundingClientRect().top];
    });
    expect(after).toBeCloseTo(before, 0);
    expect(await scrollTop(page)).toBe(0);
    await expect(page.locator('.site-header')).toBeVisible();
    await home(page);
    await expect(page.locator('.home-dust')).toHaveCSS('position', 'fixed');
    await page.evaluate(() => scrollTo({ top: 600, behavior: 'instant' }));
    await page.waitForTimeout(300); // eslint-disable-line no-restricted-properties -- 確認捲動位置沒有被拉回
    expect(await scrollTop(page)).toBe(600);
  });

  test('edge fill stays flat, follows the media clock and never flashes dark', async ({
    page,
  }) => {
    await page.goto('./');
    await invitation(page).tap();
    await expect(page.locator('.intro picture')).toHaveCount(0);
    const video = page.locator('.intro video');
    await video.evaluate((v) => v.pause());
    const velvet = [23, 6, 5];
    const parchment = [200, 178, 142];
    const surface = [252, 249, 245];
    // 影像外側（狀態列後方）的左緣與中央。
    const sample = async () => {
      const png = await page.screenshot({
        fullPage: true,
        clip: { x: 0, y: 10, width: 440, height: 1 },
      });
      return page.evaluate(async (data) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + data;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = 1;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        return [0.02, 0.51].map((x) => [
          ...context.getImageData(image.width * x, 0, 1, 1).data.slice(0, 3),
        ]);
      }, png.toString('base64'));
    };
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 8);
    for (const [time, side, middle] of [
      [5, velvet, velvet],
      [7.8, velvet, velvet],
      [10, parchment, parchment],
      [13.6, surface, surface],
    ]) {
      await video.evaluate((v, time) => {
        v.currentTime = time;
      }, time);
      await expect
        .poll(
          async () => {
            const [a, b] = await sample();
            return near(a, side) && near(b, middle);
          },
          { message: time + 's' },
        )
        .toBe(true);
    }
    // 影片暫停時底色也停住，不靠計時器。
    const parchmentOpacity = () =>
      page
        .locator('.intro-fade')
        .evaluate((el) => Number(getComputedStyle(el, '::before').opacity));
    await video.evaluate((v) => {
      v.currentTime = 8.4;
    });
    await expect.poll(parchmentOpacity).toBeCloseTo(0.5, 1);
    const held = await parchmentOpacity();
    await page.waitForTimeout(700); // eslint-disable-line no-restricted-properties -- 確認影片暫停時底色不變
    expect(await parchmentOpacity()).toBe(held);
    // 羊皮紙段跳過：底下已是網站底色，淡出時不會透出深色。
    await video.evaluate((v) => {
      v.currentTime = 10;
    });
    await expect.poll(parchmentOpacity).toBe(1);
    await skip(page).evaluate((button) => button.click());
    expect(
      await page.evaluate(() =>
        [document.documentElement, document.body].map(
          (el) => getComputedStyle(el).backgroundColor,
        ),
      ),
    ).toEqual(Array(2).fill('rgb(252, 249, 245)'));
    expect(await parchmentOpacity()).toBe(1);
    await home(page);
  });

  test('plays through, and keeps the hash target', async ({ page }) => {
    await page.goto('./#brand-story');
    await expect.poll(() => scrollTop(page)).toBe(68);
    await invitation(page).tap();
    await page.waitForFunction(
      () => document.querySelector('.intro video')?.currentTime > 0.1,
    );
    expect(await scrollTop(page)).toBe(68);
    await expect(page.locator('.intro')).toHaveCount(0, { timeout: 26000 });
    await home(page);
    await expect(page.locator('#brand-story')).toBeInViewport();
    expect(await scrollTop(page)).toBeGreaterThan(200);
  });
});
