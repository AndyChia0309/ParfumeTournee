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
      page.locator('#product-showcase [role=status]'),
    ).not.toContainText('無法');
    await frame.evaluate((el) =>
      el.scrollIntoView({ block: 'center', behavior: 'instant' }),
    );
    const angle = () =>
      frame.evaluate((el) => el.contentWindow.perfume.cameraState().azimuth);
    const hint = page.locator('.rotation-hint');
    await expect(hint).toBeVisible();
    await expect(hint.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    await expect(hint).toHaveCSS('pointer-events', 'none');
    await expect(hint).toHaveCSS('transition-duration', '0s');
    // AC-05 保守估計：忽略白色漸層，僅計算半透明底疊在全黑背景。
    const contrast = await hint.evaluate((el) => {
      const style = getComputedStyle(el);
      const rgb = (value) => value.match(/[0-9.]+/g).map(Number);
      const luminance = (channels) =>
        channels.reduce((sum, c, i) => {
          const v = c / 255;
          return (
            sum +
            [0.2126, 0.7152, 0.0722][i] *
              (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
          );
        }, 0);
      // 透過 canvas 統一 color(srgb ...) 與 rgba(...) 的通道範圍。
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.fillStyle = style.backgroundColor;
      ctx.fillRect(0, 0, 1, 1);
      const bg = Array.from(ctx.getImageData(0, 0, 1, 1).data);
      bg[3] /= 255;
      return (
        (luminance(bg.slice(0, 3).map((c) => c * (bg[3] ?? 1))) + 0.05) /
        (luminance(rgb(style.color)) + 0.05)
      );
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
    await expect(hint.locator('span:visible')).toHaveText(
      touch ? '左右滑動探索瓶身' : '拖曳以旋轉瓶身',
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
    await expect(hint).toHaveCSS('opacity', '0');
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
    await expect(section.getByRole('status')).toContainText('靜態商品圖', {
      timeout: 10000,
    });
    await expect(section.getByRole('status')).toBeVisible();
    await expect(section.locator('.rotation-hint')).toBeHidden();
    await expect(section.locator('.rotation-icon')).toBeHidden();
    await expect(section.locator('img')).toBeVisible();
    await expect(section.locator('iframe')).toHaveAttribute('inert', '');
    await expect(section.locator('.view-controls__angles')).toBeHidden();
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
  await expect(page.locator('.rotation-hint')).toHaveCSS('opacity', '1');
  await stage.dispatchEvent('wheel', {
    ctrlKey: true,
    deltaY: -100,
    cancelable: true,
    bubbles: true,
  });
  await expect.poll(async () => (await camera()).zoom).toBeGreaterThan(zoom);
  await expect(page.locator('.rotation-hint')).toHaveCSS('opacity', '0');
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

// 觸控裝置不預載 3D：首屏不請求檢視器與 Three.js，捲近或按視角按鈕才載入；桌機照舊空閒預載
const plainUrl = 'pages/shop/product-lazy-day.html';
const track3d = (page) => {
  const requests = [];
  page.on('request', (r) => {
    if (/viewer\.(html|js)|\/three\//.test(r.url())) requests.push(r.url());
  });
  return requests;
};
const pastIdleLoad = async (page) => {
  await page.waitForLoadState('load');
  // 桌機空閒預載的 requestIdleCallback timeout 是 2 秒，過了仍沒請求才算延後
  await page.waitForTimeout(2500);
};
test('touch 375x812 defers 3D until the showcase is near', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const requests = track3d(page);
  await page.goto(plainUrl);
  expect(
    await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
  ).toBe(true);
  await pastIdleLoad(page);
  const frame = page.locator('#product-showcase iframe');
  expect(requests).toEqual([]);
  await expect(frame).not.toHaveAttribute('src');
  await expect(page.locator('#product-showcase img')).toBeVisible();
  await page.locator('#product-showcase').scrollIntoViewIfNeeded();
  await expect(frame).not.toHaveAttribute('inert', '', { timeout: 25000 });
  expect(requests.length).toBeGreaterThan(0);
  await expect(page.locator('#product-showcase img')).toBeHidden();
});
test('touch angle button loads 3D without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const requests = track3d(page);
  await page.goto(plainUrl);
  await pastIdleLoad(page);
  expect(requests).toEqual([]);
  await page
    .locator('#product-showcase [data-view=side]')
    .dispatchEvent('click');
  const frame = page.locator('#product-showcase iframe');
  await expect(frame).toHaveAttribute('src', /viewer\.html/);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(frame).not.toHaveAttribute('inert', '', { timeout: 25000 });
  await expect(
    page.locator('#product-showcase [data-view=side]'),
  ).toHaveAttribute('aria-pressed', 'true');
});
test.describe('desktop', () => {
  test.use({ hasTouch: false });
  test('preloads 3D at idle without scrolling', async ({ page }) => {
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
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
});

for (const action of ['key', 'angle']) {
  test('AC-03 fade ' + action, async ({ page }) => {
    // CI 軟體 GL 每幀可能耗時數秒，畫面提交後才開始轉場，保留真實淡出驗證。
    test.slow();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(url);
    const hint = page.locator('.rotation-hint');
    await expect(hint).toBeVisible({ timeout: 25000 });
    const icon = page.locator('.rotation-icon');
    await expect(icon).toBeVisible();
    await expect(icon).toHaveCSS('pointer-events', 'none');
    await expect(hint).toHaveCSS('transition-duration', '0.3s');
    if (action === 'key')
      await page
        .frameLocator('#product-showcase iframe')
        .locator('#stage')
        .press('ArrowRight');
    else await page.locator('.view-controls [data-view]').last().click();
    await expect(hint).toHaveClass(/\bis-interacted\b/, { timeout: 30000 });
    await expect(hint).toHaveCSS('opacity', '0', { timeout: 60000 });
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
  await expect(section.locator('.rotation-hint')).toBeHidden();
  await expect(section.locator('.rotation-icon')).toBeHidden();
  await expect(section.getByRole('status')).not.toContainText('靜態商品圖');
  await page.clock.fastForward(30000);
  await expect(section.getByRole('status')).toContainText('靜態商品圖');
  await expect(section.locator('.rotation-hint')).toBeHidden();
  await expect(section.locator('.rotation-icon')).toBeHidden();
});

test('AC-03 pinch zoom and reload', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP touch only');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(url);
  const hint = page.locator('.rotation-hint');
  await expect(hint).toBeVisible({ timeout: 25000 });
  const frame = page.locator('#product-showcase iframe');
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
  await expect(hint).toHaveCSS('opacity', '0');
  await page.reload();
  await expect(hint).toBeVisible({ timeout: 25000 });
  await expect(hint).toHaveCSS('opacity', '1');
});
