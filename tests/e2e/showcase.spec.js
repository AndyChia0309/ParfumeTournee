import { test, expect } from '@playwright/test';
const url = 'pages/shop/product-lazy-day.html#product-showcase';
test.use({
  hasTouch: true,
  reducedMotion: 'reduce',
  ...(process.env.SHOWCASE_URL ? { baseURL: process.env.SHOWCASE_URL } : {}),
});
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
});
// 觸控以 Chrome CDP 模擬；尺寸依 CLAUDE.md 的手機直式與橫式
const cases = [
  { name: 'mouse rotation' },
  { name: 'touch rotation and vertical scroll 375x812', touch: [375, 812] },
  { name: 'touch rotation and vertical scroll 812x375', touch: [812, 375] },
];
for (const { name, touch } of cases) {
  test(name, async ({ page, browserName }) => {
    test.skip(!!touch && browserName !== 'chromium', 'CDP touch only');
    if (touch)
      await page.setViewportSize({ width: touch[0], height: touch[1] });
    await page.goto(url);
    const frame = page.locator('#product-showcase iframe');
    await expect(frame).not.toHaveAttribute('inert', '', { timeout: 25000 });
    await expect(
      page.locator('#product-showcase .view-controls__status'),
    ).not.toContainText('無法');
    await frame.evaluate((el) =>
      el.scrollIntoView({ block: 'center', behavior: 'instant' }),
    );
    const angle = () =>
      frame.evaluate((el) => el.contentWindow.perfume.cameraState().azimuth);
    const hint = page.locator('.view-controls .rotation-icon');
    await expect(hint).toBeVisible();
    await expect(hint).toHaveAttribute('aria-hidden', 'true');
    await expect(hint).toHaveCSS('pointer-events', 'none');
    await expect(
      page.locator('.rotation-hint, .view-controls__hint'),
    ).toHaveCount(0);
    await expect(page.locator('#product-showcase')).not.toContainText(
      '點選下方角度',
    );
    const start = await angle();
    const box = await frame.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    if (touch) {
      const session = await page.context().newCDPSession(page);
      const swipe = async (dx, dy) => {
        for (let i = 0; i <= 6; i++)
          await session.send('Input.dispatchTouchEvent', {
            type: i ? 'touchMove' : 'touchStart',
            touchPoints: [{ x: x + i * dx, y: y + i * dy }],
          });
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        });
      };
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      });
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchCancel',
        touchPoints: [],
      });
      await expect(hint).toHaveCSS('opacity', '1');
      await page.touchscreen.tap(x, y);
      await expect(hint).toHaveCSS('opacity', '1');
      const initial = await page.evaluate(() => scrollY);
      await swipe(0, -16);
      await expect
        .poll(() => page.evaluate(() => scrollY))
        .toBeGreaterThan(initial + 10);
      expect(await angle()).toBe(start);
      await expect(hint).toHaveCSS('opacity', '1');
      // 結束慣性捲動，讓後續旋轉仍從畫布中央開始。
      await page.touchscreen.tap(10, 10);
      await frame.evaluate((el) =>
        el.scrollIntoView({ block: 'center', behavior: 'instant' }),
      );
      await swipe(16, 0);
      await expect
        .poll(async () => Math.abs((await angle()) - start))
        .toBeGreaterThan(5);
      const top = await page.evaluate(() => scrollY);
      await swipe(0, -16);
      await expect
        .poll(() => page.evaluate(() => scrollY))
        .toBeGreaterThan(top + 10);
    } else {
      await page.mouse.move(x, y);
      await expect(hint).toHaveCSS('opacity', '1');
      await page.mouse.click(x, y);
      await expect(hint).toHaveCSS('opacity', '1');
      await page.mouse.click(x, y, { button: 'right' });
      await expect(hint).toHaveCSS('opacity', '1');
      const stage = frame.contentFrame().locator('#stage');
      await stage.focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      await expect(hint).toHaveCSS('opacity', '1');
      await stage.press('a');
      await expect(hint).toHaveCSS('opacity', '1');
      await frame.evaluate((el) =>
        el.scrollIntoView({ block: 'center', behavior: 'instant' }),
      );
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 100, y, { steps: 6 });
      await page.mouse.up();
      await expect
        .poll(async () => Math.abs((await angle()) - start))
        .toBeGreaterThan(5);
    }
    await expect(hint).toHaveCSS('opacity', '1');
    await expect(hint).toHaveAttribute('aria-hidden', 'true');
  });
}
for (const failure of ['module', 'WebGL2']) {
  test('fallback ' + failure, async ({ page }) => {
    if (failure === 'module')
      await page.route('**/views/shop/viewer.js*', (r) => r.abort());
    else
      await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type === 'webgl2' ? null : original.call(this, type, ...args);
        };
      });
    await page.goto(url);
    const section = page.locator('#product-showcase');
    const message = section.locator('.view-controls__status');
    await expect(message).toContainText('靜態商品圖', { timeout: 10000 });
    await expect(message).toBeVisible();
    // 失敗時不再顯示載入中，角度按鈕也不可操作
    await expect(section.locator('.viewer-loading')).toHaveCSS('opacity', '0');
    await expect(section.locator('.viewer-loading__text')).toBeEmpty();
    await expect(section.locator('[data-view]:enabled')).toHaveCount(0);
    await expect(section.locator('.rotation-icon')).toBeHidden();
    await expect(section.locator('img')).toBeVisible();
    await expect(section.locator('iframe')).toHaveAttribute('inert', '');
    await expect(section.locator('.view-controls__angles')).toBeHidden();
    await expect(section.locator('.view-controls__help')).toBeHidden();
  });
}

test('embedded wheel scrolls once, modifier zooms and controls remain usable', async ({
  page,
}) => {
  await page.goto(url);
  const frame = page.locator('#product-showcase iframe');
  await expect(frame).not.toHaveAttribute('inert', '', { timeout: 25000 });
  await frame.evaluate((el) =>
    el.scrollIntoView({ block: 'center', behavior: 'instant' }),
  );
  const stage = frame.contentFrame().locator('#stage');
  await stage.hover();
  const camera = () =>
    frame.evaluate((el) => el.contentWindow.perfume.cameraState());
  const top = () => page.evaluate(() => scrollY);
  const start = await top();
  const zoom = (await camera()).zoom;
  for (const delta of [100, -100]) {
    await page.mouse.wheel(0, delta);
    const expected = start + (delta > 0 ? 100 : 0);
    await expect.poll(top).toBe(expected);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    expect(await top()).toBe(expected);
    expect((await camera()).zoom).toBe(zoom);
  }
  await expect(frame.contentFrame().locator('html')).toHaveCSS(
    'background-color',
    'rgb(250, 249, 247)',
  );
  expect(
    await frame.evaluate(
      (el) =>
        el.contentDocument.querySelector('canvas').clientHeight -
        el.clientHeight,
    ),
  ).toBe(0);
  await expect(page.locator('.rotation-icon')).toHaveCSS('opacity', '1');
  await stage.dispatchEvent('wheel', {
    ctrlKey: true,
    deltaY: -100,
    cancelable: true,
    bubbles: true,
  });
  await expect.poll(async () => (await camera()).zoom).toBeGreaterThan(zoom);
  await expect(page.locator('.rotation-icon')).toHaveCSS('opacity', '1');
  expect(await top()).toBe(start);
  await page.locator('#product-showcase [data-view=side]').click();
  await expect
    .poll(async () => Math.abs((await camera()).azimuth))
    .toBeGreaterThan(45);
  await stage.press('Home');
  await expect.poll(async () => (await camera()).azimuth).toBe(0);
  await stage.press('ArrowLeft');
  await expect.poll(async () => (await camera()).azimuth).not.toBe(0);
});

const plainUrl = 'pages/shop/product-lazy-day.html';
const track3d = (page) => {
  const requests = [];
  page.on('request', (r) => {
    if (/viewer\.(html|js)|\/three\//.test(r.url())) requests.push(r.url());
  });
  return requests;
};
test('touch preload supports purchase before the first 3D frame', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let release;
  const opened = new Promise((resolve) => (release = resolve));
  await page.route(/viewer\.html/, async (r) => {
    await opened;
    await r.continue();
  });
  const request = page.waitForRequest(/viewer\.html/);
  const moduleResponse = page.waitForResponse(/views\/shop\/viewer\.js/);
  await page.goto(plainUrl);
  await request;
  const frame = page.locator('#product-showcase iframe');
  // 使用實際指標，在請求開始時立即操作，不等 Playwright 的動畫穩定檢查。
  const trigger = await page.locator('.purchase-trigger').boundingBox();
  await page.mouse.click(
    trigger.x + trigger.width / 2,
    trigger.y + trigger.height / 2,
  );
  await expect(page.locator('.purchase-dialog')).toBeVisible();
  release();
  expect((await moduleResponse).ok()).toBe(true);
  await expect(frame).toHaveAttribute('inert', '');
  await expect(page.locator('#product-showcase img')).toBeVisible();
  await page.locator('.add-to-cart').click();
  await expect(page.locator('[data-cart-badge]').first()).toHaveText('1');
  await expect(frame).toHaveAttribute('inert', '');
  await page.locator('.cart-drawer__close').click();
  await expect(frame).not.toHaveAttribute('inert', '', { timeout: 25000 });
  await expect(page.locator('#product-showcase img')).toBeHidden();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(errors).toEqual([]);
});
test('purchase works while 3D is initialising', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // viewer.js 開頁就會預先下載，要以檢視器頁面的請求判斷 3D 已開始
  const started = page.waitForRequest(/viewer\.html/);
  await page.goto(plainUrl);
  await started;
  await page.locator('.purchase-trigger').click();
  await expect(page.locator('.purchase-dialog')).toBeVisible();
  await page.locator('.add-to-cart').click();
  await expect(page.locator('[data-cart-badge]').first()).toHaveText('1');
});
for (const [width, height] of [
  [390, 844],
  [844, 390],
  [1280, 800],
])
  test(`loading and ready states ${width}x${height}`, async ({
    page,
    browserName,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width, height });
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route(/viewer\.html/, async (r) => {
      await held;
      await r.continue();
    });
    // 錨點進入時 iframe 會延後 load 事件，不能等到 load
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const section = page.locator('#product-showcase');
    const frame = section.locator('iframe');
    const buttons = section.locator('[data-view]');
    const help = section.locator('.view-controls__help');
    const loading = section.locator('.viewer-loading');
    // 載入中：按鈕停用、提示列隱藏但保留位置、顯示載入狀態
    await expect(loading).toHaveAttribute('role', 'status');
    await expect(loading).toHaveText('3D 模型載入中');
    await expect(loading).toHaveCSS('opacity', '1');
    await expect(loading.locator('.viewer-loading__ring')).toHaveCSS(
      'animation-name',
      'viewer-loading-spin',
    );
    await expect(buttons).toHaveCount(6);
    for (const button of await buttons.all())
      await expect(button).toBeDisabled();
    await expect(help).toBeHidden();
    await section.locator('[data-view=side]').click({ force: true });
    await expect(section.locator('[data-view=front]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await section.evaluate(async (el) => {
      el.scrollIntoView({ block: 'start', behavior: 'instant' });
      // WebKit 的 fonts.ready 要等頁面載完，這裡 iframe 還沒放行
      await document.fonts.load('2rem MonteCarlo');
    });
    // 以展示區為基準：進頁的平滑捲動可能還沒停，相對視窗的位置會跟著變
    const rects = () =>
      section.evaluate((el) => {
        const origin = el.getBoundingClientRect();
        return [
          '.shop-heading',
          '.product-hero-bottle',
          'iframe',
          '.view-controls__angles',
          '.view-controls__help',
        ].map((selector) => {
          const { x, y, width, height } = el
            .querySelector(selector)
            .getBoundingClientRect();
          return [x - origin.x, y - origin.y, width, height].map(Math.round);
        });
      });
    const before = await rects();
    if (browserName === 'chromium')
      await page.evaluate(() => {
        window.shifts = [];
        new PerformanceObserver((list) =>
          window.shifts.push(...list.getEntries().map((e) => e.value)),
        ).observe({ type: 'layout-shift' });
      });
    release();
    // 就緒：按鈕可按、提示出現、載入狀態淡出、靜態圖由 3D 取代
    await expect(frame).not.toHaveAttribute('inert', '', { timeout: 25000 });
    await expect(loading).toHaveText('3D 模型已就緒');
    await expect(loading).toHaveCSS('opacity', '0');
    await expect(frame).toHaveCSS('opacity', '1');
    await expect(section.locator('img')).toBeHidden();
    await expect(help).toBeVisible();
    for (const button of await buttons.all())
      await expect(button).toBeEnabled();
    expect(await rects()).toEqual(before);
    if (browserName === 'chromium')
      expect(await page.evaluate(() => window.shifts)).toEqual([]);
    await section.locator('[data-view=side]').click();
    await expect(section.locator('[data-view=side]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // 朗讀說明與畫面文字一致
    await expect(frame.contentFrame().locator('#controls-help')).toHaveText(
      await section.locator('.view-controls__text:visible').innerText(),
    );
  });
test('reduced motion swaps to 3D without animation', async ({ page }) => {
  await page.goto(url);
  const section = page.locator('#product-showcase');
  for (const selector of ['iframe', '.viewer-loading'])
    await expect(section.locator(selector)).toHaveCSS(
      'transition-duration',
      '0s',
    );
  await expect(section.locator('.viewer-loading__ring')).toHaveCSS(
    'animation-name',
    'none',
  );
});
// 改畫布尺寸會清空內容；若等到下一個影格才重畫，靜態圖換成 3D 時會閃出空白
test('canvas is redrawn in the same task whenever it is resized', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (window === top) return void (window.canvasLog = []);
    const log = top.canvasLog;
    const proto = HTMLCanvasElement.prototype;
    const height = Object.getOwnPropertyDescriptor(proto, 'height');
    Object.defineProperty(proto, 'height', {
      get: height.get,
      set(value) {
        height.set.call(this, value);
        if (!this.isConnected) return;
        const entry = { drawn: false };
        log.push(entry);
        log.current = entry;
        queueMicrotask(() => (log.current = null));
      },
    });
    const draw = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      if (log.current) log.current.drawn = true;
      return draw.apply(this, args);
    };
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url);
  await expect(page.locator('#product-showcase iframe')).not.toHaveAttribute(
    'inert',
    '',
    { timeout: 25000 },
  );
  const log = () => page.evaluate(() => window.canvasLog.map((e) => e.drawn));
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  expect(await log()).toEqual([true]);
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect.poll(async () => (await log()).length).toBeGreaterThan(1);
  expect((await log()).every(Boolean)).toBe(true);
});
for (const [width, height] of [
  [390, 844],
  [844, 390],
  [768, 1024],
  [1280, 800],
  [1920, 1080],
])
  test(`showcase heading ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    const section = page.locator('#product-showcase');
    const title = section.getByRole('heading', { level: 2 });
    await expect(title).toHaveCount(1);
    await expect(title).toHaveText('香水展示');
    await expect(section.locator('.shop-heading__en')).toHaveText(
      'Perfume Showcase',
    );
    await expect(section).toHaveAttribute('aria-labelledby', 'showcase-title');
    await expect(title).toHaveAttribute('id', 'showcase-title');
    await expect(
      page.locator('.section-nav-list a[href="#product-showcase"]'),
    ).toHaveAttribute('aria-label', '香水展示');
    // 字級和其他區塊的標題相同
    for (const part of ['.shop-heading__en', '.shop-heading__zh']) {
      const size = (id) =>
        page
          .locator(`#${id} ${part}`)
          .evaluate((el) => getComputedStyle(el).fontSize);
      expect(await size('product-showcase')).toBe(
        await size('fragrance-profile'),
      );
    }
    await section.evaluate((el) =>
      el.scrollIntoView({ block: 'start', behavior: 'instant' }),
    );
    // 錨點停下時標題不被頁首蓋住，按鈕與提示也在同一屏
    const heading = await section.locator('.shop-heading').boundingBox();
    // 量導覽列膠囊本身：頁首外框含透明內距，會比看得到的部分高
    const header = await page.locator('.primary-nav').boundingBox();
    expect(heading.y).toBeGreaterThanOrEqual(header.y + header.height);
    for (const selector of [
      '.shop-heading',
      '.view-controls__angles',
      '.view-controls__help',
    ])
      await expect(section.locator(selector)).toBeInViewport({ ratio: 0.99 });
    const angles = await section
      .locator('.view-controls__angles')
      .boundingBox();
    expect(heading.y + heading.height).toBeLessThan(angles.y);
    // 3D 畫布不可蓋住標題
    const box = await title.boundingBox();
    expect(
      await page.evaluate(
        ([x, y]) => document.elementFromPoint(x, y).id,
        [box.x + box.width / 2, box.y + box.height / 2],
      ),
    ).toBe('showcase-title');
  });
test('phone portrait spacing and capsule', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  const box = (selector) =>
    page.locator('#product-showcase ' + selector).boundingBox();
  const bottle = await box('.product-hero-bottle');
  const angles = await box('.view-controls__angles');
  const help = await box('.view-controls__help');
  const icon = await box('.rotation-icon');
  expect(angles.y - bottle.y - bottle.height).toBeCloseTo(40, 0);
  expect(help.y - angles.y - angles.height).toBeCloseTo(16, 0);
  expect(Math.abs(icon.height - 14)).toBeLessThanOrEqual(2);
  const capsule = page.locator('.view-controls__angles');
  await expect(capsule).toHaveCSS('border-top-width', '1px');
  await expect(capsule).toHaveCSS('border-top-color', 'rgb(216, 200, 188)');
  expect(
    await capsule.evaluate((el) =>
      parseFloat(getComputedStyle(el).borderTopLeftRadius),
    ),
  ).toBeGreaterThanOrEqual(angles.height / 2);
  // 選取的圓形和膠囊左、上、下等距
  const active = await box('[aria-pressed=true]');
  const inset = active.x - angles.x;
  expect(inset).toBeCloseTo(5, 0);
  expect(active.y - angles.y).toBeCloseTo(inset, 0);
  expect(angles.y + angles.height - active.y - active.height).toBeCloseTo(
    inset,
    0,
  );
});
for (const [width, height] of [
  [568, 320],
  [812, 375],
  [844, 390],
])
  test(`phone landscape fits one screen ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    const section = page.locator('#product-showcase');
    expect((await section.boundingBox()).height).toBeLessThanOrEqual(
      height + 1,
    );
    await section.evaluate((el) =>
      el.scrollIntoView({ block: 'start', behavior: 'instant' }),
    );
    const bottle = await section.locator('.product-hero-bottle').boundingBox();
    const trigger = await page.locator('.purchase-trigger').boundingBox();
    for (const selector of [
      '.product-hero-bottle',
      '.view-controls__angles',
      '.view-controls__help',
    ])
      await expect(section.locator(selector)).toBeInViewport({ ratio: 0.99 });
    for (const button of await section.locator('button').all()) {
      const rect = await button.boundingBox();
      expect(rect.x).toBeGreaterThan(bottle.x + bottle.width);
      expect(rect.width).toBeGreaterThanOrEqual(44);
      expect(rect.y + rect.height).toBeLessThan(trigger.y);
    }
    // 3D 畫布橫跨整個視窗，不能蓋住右側按鈕
    await expect(section.locator('iframe')).not.toHaveAttribute('inert', '', {
      timeout: 25000,
    });
    await section.locator('[data-view=cap]').click();
    await expect(section.locator('[data-view=cap]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
test('3D program starts downloading before the page has loaded', async ({
  page,
}) => {
  await page.goto(plainUrl);
  const frame = page.locator('#product-showcase iframe');
  await expect(frame).not.toHaveAttribute('inert', '', { timeout: 25000 });
  const hrefs = () =>
    [...document.querySelectorAll('link[rel=modulepreload]')].map(
      (link) => link.href,
    );
  const files = await page.evaluate(hrefs);
  expect(files).toHaveLength(3);
  // 兩頁的清單要相同，否則會白白多下載
  expect(await frame.contentFrame().locator(':root').evaluate(hrefs)).toEqual(
    files,
  );
  expect(
    await page.evaluate((urls) => {
      const [nav] = performance.getEntriesByType('navigation');
      return urls.map(
        (url) =>
          performance.getEntriesByName(url)[0]?.startTime < nav.loadEventStart,
      );
    }, files),
  ).toEqual([true, true, true]);
});
test.describe('desktop', () => {
  test.use({ hasTouch: false });
  test('preloads 3D after first paint without scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const requests = track3d(page);
    await page.goto(plainUrl);
    expect(
      await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
    ).toBe(false);
    await expect(page.locator('#product-showcase iframe')).not.toHaveAttribute(
      'inert',
      '',
      { timeout: 25000 },
    );
    expect(requests.length).toBeGreaterThan(0);
    const timing = await page.evaluate(() => {
      const [nav] = performance.getEntriesByType('navigation');
      const resources = performance.getEntriesByType('resource');
      const hero = resources.find((r) =>
        r.name.includes('lazy-day-hero-v3.webp'),
      );
      const viewer = resources.find((r) => r.name.includes('viewer.html'));
      return [nav.loadEventEnd, hero.responseEnd, viewer.startTime];
    });
    expect(timing[2]).toBeGreaterThanOrEqual(Math.max(timing[0], timing[1]));
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
});

// 畫布跟隨螢幕密度，商品頁上限為滑鼠 1.25 倍、觸控 1.75 倍；單獨擷圖模式固定 1 倍，輸出尺寸才可預期
for (const [name, options, path, ratio] of [
  ['desktop 1x', { hasTouch: false, deviceScaleFactor: 1 }, plainUrl, 1],
  ['desktop 1.1x', { hasTouch: false, deviceScaleFactor: 1.1 }, plainUrl, 1.1],
  ['desktop 2x', { hasTouch: false, deviceScaleFactor: 2 }, plainUrl, 1.25],
  ['touch 1.5x', { hasTouch: true, deviceScaleFactor: 1.5 }, plainUrl, 1.5],
  ['touch 3x', { hasTouch: true, deviceScaleFactor: 3 }, plainUrl, 1.75],
  [
    'capture 2x',
    { hasTouch: false, deviceScaleFactor: 2 },
    'pages/shop/viewer.html?capture=front',
    1,
  ],
])
  test.describe('canvas resolution', () => {
    test.use({ ...options, viewport: { width: 1280, height: 800 } });
    test(name, async ({ page }) => {
      await page.goto(path);
      const embedded = path === plainUrl;
      if (embedded)
        await expect(
          page.locator('#product-showcase iframe'),
        ).not.toHaveAttribute('inert', '', { timeout: 25000 });
      // 畫布在編譯著色器前就已放進頁面，此時仍是預設寬度 300；ready 在設好尺寸並畫完第一格後才成立
      else
        await page.waitForFunction(() => window.perfume?.ready, null, {
          timeout: 25000,
        });
      const canvas = (
        embedded ? page.frameLocator('#product-showcase iframe') : page
      ).locator('#stage canvas');
      await expect(canvas).toBeVisible({ timeout: 25000 });
      const [actual, css] = await canvas.evaluate((el) => [
        el.width,
        el.clientWidth,
      ]);
      expect(actual / css).toBeCloseTo(ratio, 2);
    });
  });

for (const action of ['key', 'angle']) {
  test('persistent icon after ' + action, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(url);
    const icon = page.locator('.rotation-icon');
    await expect(page.locator('#product-showcase iframe')).not.toHaveAttribute(
      'inert',
      '',
      { timeout: 25000 },
    );
    if (action === 'key')
      await page
        .frameLocator('#product-showcase iframe')
        .locator('#stage')
        .press('ArrowRight');
    else await page.locator('.view-controls [data-view]').last().click();
    await expect
      .poll(
        () =>
          page
            .locator('#product-showcase iframe')
            .evaluate((el) => el.contentWindow.perfume.cameraState().azimuth),
        { timeout: 30000 },
      )
      .not.toBe(0);
    await expect(icon).toBeVisible();
  });
}

test('AC-04 viewer timeout at 30 seconds', async ({ page }) => {
  await page.clock.install();
  await page.route(/viewer\.html/, (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<div id="status">loading</div>',
    }),
  );
  await page.goto(url);
  const section = page.locator('#product-showcase');
  await expect(section.locator('iframe')).toHaveAttribute('src', /viewer/);
  await expect(section.locator('.rotation-icon')).toBeHidden();
  await expect(section.locator('.viewer-loading')).toHaveText('3D 模型載入中');
  await expect(section.locator('.view-controls__status')).toBeEmpty();
  await page.clock.fastForward(30000);
  await expect(section.locator('.view-controls__status')).toContainText(
    '靜態商品圖',
  );
  await expect(section.locator('.viewer-loading')).toHaveCSS('opacity', '0');
  await expect(section.locator('.rotation-icon')).toBeHidden();
});

test('AC-03 pinch zoom and reload', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP touch only');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(url);
  const hint = page.locator('.rotation-icon');
  const frame = page.locator('#product-showcase iframe');
  await expect(frame).not.toHaveAttribute('inert', '', { timeout: 25000 });
  await frame.evaluate((el) =>
    el.scrollIntoView({ block: 'center', behavior: 'instant' }),
  );
  const rect = await frame.boundingBox();
  const zoom = () =>
    frame.evaluate((el) => el.contentWindow.perfume.cameraState().zoom);
  const before = await zoom();
  const session = await page.context().newCDPSession(page);
  for (let i = 0; i <= 6; i++)
    await session.send('Input.dispatchTouchEvent', {
      type: i ? 'touchMove' : 'touchStart',
      touchPoints: [-1, 1].map((d, id) => ({
        id,
        x: rect.x + rect.width / 2 + d * (30 + i * 8),
        y: rect.y + rect.height / 2,
      })),
    });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await expect.poll(zoom).not.toBe(before);
  await expect(hint).toHaveCSS('opacity', '1');
  await page.reload();
  await expect(frame).not.toHaveAttribute('inert', '', { timeout: 25000 });
  await expect(hint).toBeVisible();
  await expect(hint).toHaveCSS('opacity', '1');
});
