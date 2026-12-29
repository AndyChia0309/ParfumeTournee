import { test, expect, devices } from '@playwright/test';
test.use({ reducedMotion: 'no-preference' });
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
});
const invitation = (page) =>
  page.getByRole('button', { name: '開啟香水夢遊邀請函' });
const skip = (page) => page.getByRole('button', { name: '跳過動畫' });
async function home(page) {
  await expect(page.locator('.intro')).toHaveCount(0);
  await expect(page.locator('.home-hero h1')).toBeVisible();
  await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
}
test('poster, keyboard skip and tab lifetime', async ({ page, context }) => {
  await page.goto('./');
  await expect(page.locator('.intro img')).toHaveJSProperty(
    'naturalWidth',
    1920,
  );
  await expect(page.locator('.intro video')).toHaveJSProperty('paused', true);
  await expect(invitation(page)).toHaveText('Click to Open');
  await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
  await invitation(page).focus();
  await page.keyboard.press('Tab');
  await expect(skip(page)).toBeFocused();
  await page.keyboard.press('Enter');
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
  await invitation(page).click();
  const video = page.locator('.intro video');
  await expect(video).toHaveJSProperty('muted', false);
  await expect(page.locator('.intro picture')).toHaveCount(0);
  await expect(page.locator('.intro-open')).toHaveCSS('opacity', '0');
  const slogan = page.locator('.intro p');
  await expect(slogan).toBeHidden();
  await expect(slogan).toHaveCSS('opacity', '1', { timeout: 13000 });
  await expect(slogan).toHaveText('白日的香水是夜晚的夢幻化而成的');
  await expect(slogan).toBeHidden();
  // 播完開始退場時，影片必須已完全淡到網站底色。
  const closing = await page.waitForFunction(() => {
    const intro = document.querySelector('.intro.closing');
    return (
      intro && {
        ended: intro.querySelector('video').ended,
        opacity: getComputedStyle(intro.querySelector('video')).opacity,
        background: getComputedStyle(intro).backgroundColor,
      }
    );
  });
  const surface = await page
    .locator('body')
    .evaluate((body) => getComputedStyle(body).backgroundColor);
  expect(await closing.jsonValue()).toEqual({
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
    );
    const video = await page.locator('.intro video').elementHandle();
    await skip(page).click();
    expect(await video.evaluate((v) => v.paused)).toBe(true);
    await home(page);
  });
test('reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await home(page);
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
  await page.route('**/home-intro.mp4', (r) => r.abort());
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
    await expect(page.locator('.intro')).toHaveCount(0, { timeout: 11000 });
    await home(page);
  });

test('cover alignment across orientation changes and video-time fades', async ({
  page,
}) => {
  await page.goto('./');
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
    const scale = Math.max(width / 1280, height / 720);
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
  const surface = await backgroundOf('body');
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
    if (opacity < 1) expect(await backgroundOf('.intro')).toBe(surface);
    else expect(await backgroundOf('.intro')).not.toBe(surface);
  }
  await skip(page).click();
  await home(page);
});

test('blocked storage and missing WebP still allow skip', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new Error('disabled');
      },
    }),
  );
  await page.route('**/home-intro-poster.webp', (r) => r.abort());
  await page.goto('./');
  await expect(page.locator('.intro img')).toHaveJSProperty(
    'naturalWidth',
    1920,
  );
  await skip(page).click();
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

test('background buffering does not start playback or reset the source', async ({
  page,
}) => {
  await page.goto('./');
  const v = page.locator('.intro video');
  await expect(v).toHaveJSProperty('preload', 'auto');
  await expect(v).toHaveJSProperty('paused', true);
  await expect(v).toHaveJSProperty('currentTime', 0);
  await v.evaluate((v) => {
    v.addEventListener('emptied', () => (v.dataset.reset = 'yes'));
  });
  await invitation(page).click();
  await expect(page.locator('.intro picture')).toHaveCount(0);
  await expect(v).not.toHaveAttribute('data-reset', 'yes');
  await skip(page).click();
  await home(page);
});
test('preload failure releases the homepage', async ({ page }) => {
  const request = page.waitForRequest('**/home-intro.mp4');
  await page.route('**/home-intro.mp4', (r) => r.abort());
  await page.goto('./');
  await request;
  await home(page);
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
    if (mode === 'skip') await skip(page).click();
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
    if (mode === 'early play' || mode === 'saveData')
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

  test('tap plays the light MP4 inside the gesture', async ({ page }) => {
    const requests = [];
    page.on('request', (r) => {
      if (r.url().endsWith('.mp4')) requests.push(r.url().split('/').pop());
    });
    await page.goto('./');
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
    expect([...new Set(requests)]).toEqual(['home-intro-mobile.mp4']);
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
    await page.route('**/home-intro-mobile.mp4', () => {});
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await invitation(page).tap();
    await expect(page.locator('.intro-loading')).toBeVisible();
    await expect(skip(page)).toBeVisible();
    await expect(page.locator('.intro')).toHaveCount(0, { timeout: 10000 });
    await home(page);
  });

  for (const [mode, limit] of [
    ['frozen', 7000],
    ['stutter', 27000],
  ])
    test('playback that is ' + mode + ' still releases', async ({ page }) => {
      await fakePlay(page, mode);
      await page.goto('./');
      await invitation(page).tap();
      await expect(page.locator('.intro-loading')).toBeVisible();
      await expect(page.locator('.intro')).toHaveCount(0, { timeout: limit });
      await home(page);
    });
});
