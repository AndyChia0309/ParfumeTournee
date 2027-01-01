import { test, expect } from '@playwright/test';
test.use({ reducedMotion: 'no-preference' });
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
});
const seen = (page) =>
  page.addInitScript(() => sessionStorage.setItem('pt-intro-seen', '1'));
const dust = (page) => page.locator('.home-dust');
// 隔一段時間比對畫布內容，判斷動畫是否還在跑
const moving = (page) =>
  dust(page).evaluate(async (canvas) => {
    const before = canvas.toDataURL();
    await new Promise((resolve) => setTimeout(resolve, 300));
    return canvas.toDataURL() !== before;
  });

test('只在同底色區塊顯示，畫面內沒有時停止、回來後繼續', async ({ page }) => {
  await seen(page);
  await page.goto('./');
  await expect(dust(page)).toHaveAttribute('aria-hidden', 'true');
  await expect(dust(page)).toHaveCSS('pointer-events', 'none');
  await expect.poll(() => moving(page)).toBe(true);
  // 標了 data-dust 的區塊都要透得出光塵，沒標的都要有自己的底色蓋住
  const mismatched = await page
    .locator('main > section')
    .evaluateAll((sections) =>
      sections
        .filter(
          (section) =>
            section.hasAttribute('data-dust') !==
            (getComputedStyle(section).backgroundColor === 'rgba(0, 0, 0, 0)'),
        )
        .map((section) => section.id),
    );
  expect(mismatched).toEqual([]);
  for (const [id, on] of [
    ['interactive-story', false],
    ['about-us', true],
  ]) {
    // 深色區塊的中段，上下都看不到同底色區塊
    await page.locator('#' + id).evaluate((section) =>
      scrollTo({
        top:
          section.getBoundingClientRect().top +
          scrollY +
          (section.offsetHeight - innerHeight) / 2,
        behavior: 'instant',
      }),
    );
    await expect.poll(() => moving(page)).toBe(on);
  }
});

for (const [width, height] of [
  [320, 88],
  [480, 105.6],
  [768, 120],
  [1024, 122.88],
  [1440, 172.8],
  [1600, 180],
])
  test('留白帶透明且高度符合版面 ' + width, async ({ page }) => {
    await seen(page);
    await page.setViewportSize({ width, height: 844 });
    await page.goto('./');
    const gap = page.locator('#interactive-story + [data-dust]');
    await expect(gap).toHaveCount(1);
    await expect(gap).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(gap).toHaveCSS('background-image', 'none');
    expect(
      Math.abs((await gap.boundingBox()).height - height),
    ).toBeLessThanOrEqual(0.5);
  });

test('開場結束後才開始', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.intro')).toBeVisible();
  await expect(dust(page)).not.toHaveClass(/is-on/);
  expect(await moving(page)).toBe(false);
  await page.keyboard.press('Escape');
  await expect(dust(page)).toHaveClass(/is-on/);
  await expect.poll(() => moving(page)).toBe(true);
});

test('減少動態效果時只顯示靜態一幀', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(dust(page)).toHaveCSS('opacity', '1');
  expect(await moving(page)).toBe(false);
  const painted = await dust(page).evaluate((canvas) =>
    canvas
      .getContext('2d')
      .getImageData(0, 0, canvas.width, canvas.height)
      .data.some(Boolean),
  );
  expect(painted).toBe(true);
});

test('畫布解析度最多 2 倍，並跟著視窗調整', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
  });
  const page = await context.newPage();
  await page.route('https://**', (r) => r.abort());
  await seen(page);
  await page.goto('./');
  await expect(dust(page)).toHaveJSProperty('width', 780);
  await page.setViewportSize({ width: 812, height: 375 });
  await expect(dust(page)).toHaveJSProperty('width', 1624);
  await context.close();
});

test('手機選單共用底色與光塵，關閉、背景分頁及減少動態時靜止', async ({
  page,
}) => {
  await seen(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const panel = page.locator('#mobile-menu');
  const canvas = panel.locator('canvas');
  const toggle = page.locator('.menu-toggle');
  const changes = () =>
    canvas.evaluate(async (node) => {
      const start = node.toDataURL();
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
      return start !== node.toDataURL();
    });
  await toggle.click();
  const surface = await page
    .locator('body')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(surface).toBe('rgb(252, 249, 245)');
  await expect(panel).toHaveCSS('background-color', surface);
  await expect(canvas).toHaveAttribute('aria-hidden', 'true');
  await expect(canvas).toHaveCSS('pointer-events', 'none');
  await expect(canvas).toHaveCSS('opacity', '0.4');
  await expect.poll(changes).toBe(true);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await changes()).toBe(false);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(changes).toBe(true);
  await panel.locator('.mobile-menu__close').click();
  await expect(panel).toBeHidden();
  expect(await changes()).toBe(false);
  await toggle.click();
  await expect(canvas).toHaveCount(1);
  await expect.poll(changes).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await changes()).toBe(false);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(changes).toBe(true);
  await page.setViewportSize({ width: 1024, height: 844 });
  await expect(panel).toBeHidden();
  expect(await changes()).toBe(false);
});

test('內頁延後載入光塵，失敗與晚到不阻擋選單', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let attempts = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/src/views/home/dust.js', async (route) => {
    if (++attempts === 1) return route.abort();
    await gate;
    await route.continue();
  });
  await page.goto('pages/shop/cart.html');
  expect(attempts).toBe(0);
  const toggle = page.locator('.menu-toggle');
  const canvas = page.locator('#mobile-menu canvas');
  const failed = page.waitForEvent('requestfailed', (r) =>
    r.url().endsWith('/dust.js'),
  );
  await toggle.click();
  await failed;
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await toggle.click();
  await expect.poll(() => attempts).toBe(2);
  await page.keyboard.press('Escape');
  release();
  await page.waitForFunction(() => !!window.PT.createDust);
  await expect(canvas).toHaveCount(0);
  await toggle.click();
  await expect(canvas).toBeVisible();
  expect(attempts).toBe(2);
});

test('橫式選單捲到底仍鋪滿光塵', async ({ page }) => {
  await seen(page);
  await page.setViewportSize({ width: 812, height: 375 });
  await page.goto('./');
  await page.locator('.menu-toggle').click();
  const menu = page.locator('#mobile-menu');
  await expect(menu).toHaveCSS('transform', 'none');
  for (const bottom of [false, true]) {
    expect(
      await menu.evaluate(async (m, end) => {
        m.scrollTop = end ? m.scrollHeight : 0;
        await new Promise(requestAnimationFrame);
        const c = m.querySelector('canvas');
        const r = c.getBoundingClientRect();
        return [
          m.scrollHeight,
          m.querySelector('.mobile-menu__inner').offsetHeight,
          m.scrollTop,
          r.top,
          r.bottom,
          r.width,
        ];
      }, bottom),
    ).toEqual([772, 772, bottom ? 397 : 0, 0, 375, 812]);
  }
  await expect(menu.locator('.mobile-menu__social a').first()).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
});

test('開場 inert 鎖定頁首', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const header = page.locator('.site-header');
  await expect(header).toHaveAttribute('inert', '');
  await page.evaluate(async () => {
    const original = Object.getOwnPropertyDescriptor(window, 'scrollY');
    Object.defineProperty(window, 'scrollY', {
      value: 250,
      configurable: true,
    });
    dispatchEvent(new Event('scroll'));
    await new Promise(requestAnimationFrame);
    if (original) Object.defineProperty(window, 'scrollY', original);
    else delete window.scrollY;
  });
  await expect(header).not.toHaveClass(/is-collapsed/);
  await page.keyboard.press('Escape');
  await expect(header).not.toHaveAttribute('inert');
  await expect(header).not.toHaveClass(/is-collapsed/);
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }));
  await expect(header).toHaveClass(/is-collapsed/);
});

test('載入中重開僅插入一個腳本', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/dust.js', async (r) => {
    await gate;
    await r.continue();
  });
  await page.goto('pages/shop/cart.html');
  const request = page.waitForRequest('**/dust.js');
  const toggle = page.locator('.menu-toggle');
  await toggle.click();
  await request;
  await page.keyboard.press('Escape');
  await expect(page.locator('#mobile-menu')).toBeHidden();
  await toggle.click();
  const count = await page.locator('script[src$="dust.js"]').count();
  release();
  expect(count).toBe(1);
  await expect(page.locator('#mobile-menu canvas')).toBeVisible();
});

test('快取返回關選單並停止繪圖', async ({ page }) => {
  await seen(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.locator('.menu-toggle').click();
  const menu = page.locator('#mobile-menu');
  await expect(menu).toHaveClass(/is-open/);
  await page.evaluate(() =>
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );
  await expect(menu).toBeHidden();
  expect(
    await menu.locator('canvas').evaluate(async (c) => {
      const before = c.toDataURL();
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
      return c.toDataURL() === before;
    }),
  ).toBe(true);
});

test('同幀快速開關不殘留展開狀態', async ({ page }) => {
  await seen(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.locator('.menu-toggle').evaluate(async (toggle) => {
    toggle.click();
    document.querySelector('.mobile-menu__close').click();
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  await expect(page.locator('#mobile-menu')).not.toHaveClass(/is-open/);
});

const openCart = async (page) => {
  await page.locator('[data-cart-link]:visible').first().click();
  await expect(page.locator('.cart-drawer-root')).toHaveClass(/is-open(\s|$)/);
};
for (const [width, height] of [
  [390, 844],
  [812, 375],
  [1023, 700],
])
  test('手機購物車滿版且沒有遮罩 ' + width, async ({ page }) => {
    await seen(page);
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await openCart(page);
    const root = page.locator('.cart-drawer-root');
    const full = { x: 0, y: 0, width, height };
    await expect(root).toHaveCSS('transform', 'none');
    // 底色要在固定定位的最外層，Safari 的狀態列與工具列才會同色
    await expect(root).toHaveCSS('position', 'fixed');
    await expect(root).toHaveCSS('background-color', 'rgb(252, 249, 245)');
    await expect(page.locator('.cart-drawer-backdrop')).toBeHidden();
    for (const box of [
      root,
      root.locator('.cart-drawer'),
      root.locator('canvas'),
    ])
      expect(await box.boundingBox()).toEqual(full);
    const shop = await root.locator('[data-drawer-shop]').boundingBox();
    expect(shop.height).toBe(48);
    expect(height - shop.y - shop.height).toBe(24);
  });

for (const [height, gap] of [
  [900, 80.5],
  [600, 35],
])
  test(
    '桌機購物車維持側邊面板與遮罩，光塵只鋪面板 ' + height,
    async ({ page }) => {
      await seen(page);
      await page.setViewportSize({ width: 1440, height });
      await page.goto('./');
      await openCart(page);
      const panel = page.locator('.cart-drawer');
      const backdrop = page.locator('.cart-drawer-backdrop');
      await expect(panel).toHaveCSS('transform', 'none');
      expect(await panel.boundingBox()).toEqual({
        x: 897.5,
        y: 0,
        width: 542.5,
        height,
      });
      await expect(backdrop).toHaveCSS('opacity', '1');
      await expect(backdrop).toHaveCSS(
        'background-color',
        'rgba(54, 41, 38, 0.4)',
      );
      const canvas = panel.locator('canvas');
      expect(await canvas.boundingBox()).toEqual(await panel.boundingBox());
      const shop = await panel.locator('[data-drawer-shop]').boundingBox();
      expect(shop.height).toBeCloseTo(47.25, 1);
      expect(height - shop.y - shop.height).toBeCloseTo(gap, 1);
      await expect(page.locator('.cart-drawer-root')).not.toHaveClass(
        /is-opening/,
      );
      await page.mouse.click(100, height / 2);
      await expect(page.locator('.cart-drawer-root')).toBeHidden();
    },
  );

const cartDust = (page) => {
  const canvas = page.locator('.cart-drawer canvas');
  const changes = () =>
    canvas.evaluate(async (node) => {
      const start = node.toDataURL();
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
      return start !== node.toDataURL();
    });
  return { canvas, changes };
};
for (const [width, height] of [
  [390, 844],
  [1440, 900],
])
  test(
    '購物車光塵在關閉、背景分頁及減少動態時靜止 ' + width,
    async ({ page }) => {
      await seen(page);
      await page.setViewportSize({ width, height });
      await page.goto('./');
      await openCart(page);
      const root = page.locator('.cart-drawer-root');
      const { canvas, changes } = cartDust(page);
      await expect(canvas).toHaveAttribute('aria-hidden', 'true');
      await expect(canvas).toHaveCSS('pointer-events', 'none');
      await expect(canvas).toHaveCSS('opacity', '0.4');
      // 光塵在面板底色之上、內容之下
      await expect(canvas).toHaveCSS('z-index', '-1');
      await expect(page.locator('.cart-drawer')).toHaveCSS(
        'isolation',
        'isolate',
      );
      await expect.poll(changes).toBe(true);
      for (const hidden of [true, false]) {
        await page.evaluate((value) => {
          Object.defineProperty(document, 'hidden', {
            value,
            configurable: true,
          });
          document.dispatchEvent(new Event('visibilitychange'));
        }, hidden);
        await expect.poll(changes).toBe(!hidden);
      }
      await page.keyboard.press('Escape');
      await expect(root).toBeHidden();
      expect(await changes()).toBe(false);
      await openCart(page);
      await expect(canvas).toHaveCount(1);
      await expect.poll(changes).toBe(true);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect.poll(changes).toBe(false);
      expect(
        await canvas.evaluate((node) =>
          node
            .getContext('2d')
            .getImageData(0, 0, node.width, node.height)
            .data.some(Boolean),
        ),
      ).toBe(true);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect.poll(changes).toBe(true);
    },
  );

test('購物車開著時切換寬度，光塵依新尺寸重繪且不中斷', async ({ page }) => {
  await seen(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await openCart(page);
  const { canvas, changes } = cartDust(page);
  await expect.poll(changes).toBe(true);
  for (const [width, panelWidth] of [
    [1440, 542.5],
    [390, 390],
  ]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(canvas).toHaveCount(1);
    await expect(canvas).toBeVisible();
    await expect
      .poll(async () => (await canvas.boundingBox()).width)
      .toBe(panelWidth);
    // 畫布解析度跟上新尺寸，光點才不會被拉伸
    await expect
      .poll(() =>
        canvas.evaluate((node) => {
          const ratio = Math.min(devicePixelRatio, 2);
          return [
            node.width - Math.round(node.clientWidth * ratio),
            node.height - Math.round(node.clientHeight * ratio),
          ];
        }),
      )
      .toEqual([0, 0]);
    await expect.poll(changes).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('.cart-drawer-root')).toBeHidden();
  expect(await changes()).toBe(false);
});

test('矮視窗購物車捲到底仍鋪滿光塵', async ({ page }) => {
  await seen(page);
  await page.addInitScript(() =>
    localStorage.setItem(
      'pt-cart',
      JSON.stringify([{ id: 'lazy-day-50ml', qty: 1 }]),
    ),
  );
  await page.setViewportSize({ width: 812, height: 375 });
  await page.goto('./');
  await openCart(page);
  const root = page.locator('.cart-drawer-root');
  await expect(root).toHaveCSS('transform', 'none');
  expect(
    await root.locator('.cart-drawer__main').evaluate(async (main) => {
      main.scrollTop = main.scrollHeight;
      await new Promise(requestAnimationFrame);
      return main.scrollTop;
    }),
  ).toBeGreaterThan(0);
  expect(await root.locator('canvas').boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 812,
    height: 375,
  });
  await expect(root.locator('.cart-drawer__view-cart')).toBeInViewport();
  // 「前往結帳」維持原高度，不跟著空車按鈕改
  expect(
    (await root.locator('.cart-drawer__checkout').boundingBox()).height,
  ).toBe(54);
});

test('內頁選單與購物車共用一次光塵下載，失敗後可再試', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let attempts = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/src/views/home/dust.js', async (route) => {
    if (++attempts === 1) return route.abort();
    await gate;
    await route.continue();
  });
  await page.goto('pages/shop/product-lazy-day.html');
  expect(attempts).toBe(0);
  const failed = page.waitForEvent('requestfailed', (r) =>
    r.url().endsWith('/dust.js'),
  );
  await openCart(page);
  await failed;
  await page.keyboard.press('Escape');
  await expect(page.locator('.cart-drawer-root')).toBeHidden();
  await page.locator('.menu-toggle').click();
  await expect.poll(() => attempts).toBe(2);
  await page.keyboard.press('Escape');
  await expect(page.locator('#mobile-menu')).toBeHidden();
  await openCart(page);
  await expect(page.locator('script[src$="dust.js"]')).toHaveCount(1);
  release();
  await expect(page.locator('.cart-drawer-root canvas')).toBeVisible();
  // 下載完成時選單已關閉，不替它建畫布
  await expect(page.locator('#mobile-menu canvas')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.cart-drawer-root')).toBeHidden();
  await page.locator('.menu-toggle').click();
  await expect(page.locator('#mobile-menu canvas')).toBeVisible();
  expect(attempts).toBe(2);
});
