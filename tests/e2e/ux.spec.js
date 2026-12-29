import { test, expect } from '@playwright/test';
import { measureField, capture } from './ux-helpers.js';
test.use({ reducedMotion: 'reduce' });
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
});

for (const [width, height] of [
  [1280, 550],
  [812, 375],
  [900, 540],
  [1024, 768],
])
  for (const n of [1, 2, 3]) {
    test(`AC-02–05 chapter ${n} at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('pages/story/chapter-' + n + '.html');
      const box = (selector) => page.locator(selector).boundingBox();
      const action = page.locator('.chapter-action');
      const sound = page.locator('.chapter-sound');
      await expect(action).toBeVisible({ timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      const back = await box('.chapter-back'),
        replay = await box('.chapter-direction--replay'),
        volume = await box('.chapter-sound');
      expect(back.x).toBeCloseTo(width - volume.x - volume.width, 0);
      expect(replay.x + replay.width).toBeLessThan(volume.x);
      for (const b of [volume, replay]) {
        expect([b.y, b.width, b.height]).toEqual([
          back.y,
          back.width,
          back.height,
        ]);
      }
      const pressed = await sound.getAttribute('aria-pressed');
      await sound.press('Space');
      await expect(sound).not.toHaveAttribute('aria-pressed', pressed);
      const chapter = page.locator('.chapter');
      const prefix = 'story-' + width + '-' + n;
      let long = false;
      for (let i = 0; i < 20; i++) {
        const step = await chapter.getAttribute('data-step');
        const end = step === 'end';
        const button = end ? page.locator('.chapter-finish').first() : action;
        await expect(button).toBeVisible({ timeout: 15000 });
        const frame = await box('.chapter-scene'),
          copy = await box('.chapter-content'),
          prompt = await box('.chapter-prompt'),
          b = await button.boundingBox();
        expect(frame.width).toBeGreaterThanOrEqual(width < 1024 ? 240 : 360);
        expect(frame.y - volume.y - volume.height).toBeGreaterThanOrEqual(8);
        expect(
          Math.abs(frame.y + frame.height / 2 - copy.y - copy.height / 2),
        ).toBeLessThan(2);
        expect(b.y - prompt.y - prompt.height).toBeGreaterThanOrEqual(8);
        expect(b.width).toBeGreaterThanOrEqual(200);
        if (step === 'intro') expect(b.width).toBe(200);
        expect(b.x + b.width).toBeLessThan(frame.x);
        const text = await button.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return [
            range.getClientRects().length,
            range.getBoundingClientRect().width,
          ];
        });
        expect(text[0]).toBe(1);
        expect(b.width - text[1]).toBeGreaterThanOrEqual(24);
        if (step === 'bobo3') long = true;
        if (end || step === 'intro' || step === 'bobo3')
          await capture(
            page,
            prefix + '-' + step,
            { frame, copy, prompt, b, volume },
            true,
          );
        if (end) break;
        await button.press('Enter');
        await expect(
          page
            .locator('.chapter-action:visible,.chapter-finish:visible')
            .first(),
        ).toBeVisible({ timeout: 15000 });
      }
      await expect(chapter).toHaveAttribute('data-step', 'end');
      if (n === 3) expect(long).toBe(true);
      await page.getByRole('button', { name: '重播本章' }).press('Enter');
      await expect(chapter).toHaveAttribute('data-step', 'intro');
      await page.locator('.chapter-back').press('Enter');
      await expect(page).toHaveURL(/index.html$/);
    });
  }
test('AC-06 and AC-10 gallery and reviews', async ({ page }) => {
  await page.route(/\/viewer\.html/, (r) => r.abort());
  await page.goto('pages/shop/product-lazy-day.html');
  await page.click('.purchase-trigger');
  const main = page.locator('[data-gallery-main]'),
    thumbs = page.locator('[data-gallery-thumb]');
  for (const img of [main, thumbs.first().locator('img')]) {
    await expect(img).toHaveAttribute('alt', /正面/);
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(() => img.evaluate((el) => el.naturalWidth && el.currentSrc))
      .toMatch(/purchase-front.webp$/);
  }
  await capture(page, 'gallery');
  await thumbs.nth(1).click();
  await expect(main).toHaveAttribute('src', /product-1.png$/);
  await thumbs.nth(1).press('ArrowLeft');
  await expect
    .poll(() => main.evaluate((el) => el.currentSrc))
    .toMatch(/purchase-front.webp$/);
  await page.keyboard.press('Escape');
  await expect(page.locator('.review-count')).toContainText('示意');
  await expect(page.locator('.review-write')).toBeDisabled();
  await page.locator('.review-write').scrollIntoViewIfNeeded();
  await capture(page, 'reviews');
});
for (const width of [390, 1280])
  test('AC-09–10 member ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const [path, id] of [
      ['login', 'login-email'],
      ['reset-password', 'reset-email'],
      ['register', 'register-name'],
    ]) {
      await page.goto('pages/member/' + path + '.html');
      await measureField(
        page,
        id,
        id.endsWith('email') ? 'gypqj@example.com' : undefined,
      );
      if (path === 'login') await measureField(page, 'login-password');
    }
    for (const [key, value] of Object.entries({
      name: '測試',
      email: 'demo@example.test',
      password: 'demo1234',
      confirm: 'demo1234',
    }))
      await page.fill('#register-' + key, value);
    await page.click('#register-form button[type=submit]');
    await page.click('#tab-profile');
    await measureField(page, 'profile-name');
    await measureField(page, 'profile-email', 'gypqj@example.com');
    await page.click('#tab-addresses');
    await expect(
      page.locator('#panel-addresses .member-heading__lead'),
    ).not.toContainText('快速選擇');
    await measureField(page, 'address-line');
    await page.click('#tab-payments');
    await expect(
      page.locator('#panel-payments .member-empty__text'),
    ).toContainText('本展示站不提供');
    await capture(page, 'payment-' + width);
  });

for (const width of [390, 1280])
  test('AC-09 checkout ' + width, async ({ page }) => {
    // 其餘結帳欄位在 site.spec.js 的購物流程中量測
    await page.setViewportSize({ width, height: 844 });
    await page.goto('pages/checkout/login.html');
    await measureField(page, 'login-email', 'gypqj@example.com');
  });

test('AC-06 PNG fallback without AVIF', async ({ page, browserName }) => {
  if (browserName === 'chromium') {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setDisabledImageTypes', {
      imageTypes: ['avif'],
    });
  } else {
    // WebKit 無 CDP，以瀏覽器不支援的 MIME 模擬跳過 AVIF。
    await page.route('**/product-lazy-day.html', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: (await response.text()).replaceAll(
          'type="image/avif"',
          'type="image/unsupported"',
        ),
      });
    });
  }
  await page.route(/\/viewer\.html/, (r) => r.abort());
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('pages/shop/product-lazy-day.html');
    await page.click('.purchase-trigger');
    const main = page.locator('[data-gallery-main]');
    for (let i = 1; i <= 4; i++) {
      await page.locator('[data-gallery-thumb]').nth(i).click();
      await expect
        .poll(() =>
          main.evaluate(
            (el) => el.complete && el.naturalWidth > 0 && el.currentSrc,
          ),
        )
        .toMatch(new RegExp('product-' + i + '\\.png$'));
      await capture(
        page,
        'png-' + width + '-' + i,
        await main.evaluate((el) => [el.currentSrc, el.naturalWidth]),
      );
    }
  }
});

for (const [width, height] of [
  [375, 812],
  [1023, 768],
  [900, 600],
  [900, 541],
])
  for (const n of [1, 2, 3])
    test(`stacked chapter ${n} at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('pages/story/chapter-' + n + '.html');
      await page.evaluate(() => document.fonts.ready);
      let initial;
      for (let i = 0; i < 20; i++) {
        const button = page.locator('.chapter-actions .button:visible').first();
        await expect(button).toBeVisible({ timeout: 15000 });
        const step = await page.locator('.chapter').getAttribute('data-step');
        const frame = await page.locator('.chapter-scene').boundingBox();
        const b = await button.boundingBox();
        // 高度不足時鍵盤聚焦會捲頁，量測文件內座標以區分捲動與版面跳動。
        const scrollY = await page.evaluate(() => window.scrollY);
        frame.y += scrollY;
        b.y += scrollY;
        initial ??= { frame, b };
        await capture(
          page,
          'stacked-' + width + 'x' + height + '-' + n + '-' + i + '-' + step,
          { frame, b },
          true,
        );
        expect(b.width).toBe(Math.min(420, width - 32));
        expect(b.x + b.width / 2).toBeCloseTo(width / 2, 1);
        expect(
          await button.evaluate((el) => {
            const r = document.createRange();
            r.selectNodeContents(el);
            return r.getClientRects().length;
          }),
        ).toBe(1);
        expect(frame.width).toBeGreaterThanOrEqual(200);
        expect(frame.width).toBeCloseTo(initial.frame.width, 1);
        expect(Math.abs(frame.y - initial.frame.y)).toBeLessThan(1);
        expect(Math.abs(b.y - initial.b.y)).toBeLessThan(1);
        if (step === 'end') return;
        await button.press('Enter');
      }
      throw Error('Missing chapter end');
    });

for (const [width, height, expected] of [
  [375, 812, 343],
  [390, 844, 358],
  [768, 1024, 420],
  [1023, 1366, 420],
]) {
  test(`AC-04 portrait action ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const n of [1, 2, 3]) {
      await page.goto('pages/story/chapter-' + n + '.html');
      const action = page.locator('.chapter-action');
      await expect(action).toBeVisible({ timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      const box = await action.boundingBox();
      expect(box.width).toBe(expected);
      expect(box.x + box.width / 2).toBeCloseTo(width / 2, 1);
      await capture(page, 'action-' + width + '-' + n, box);
    }
  });
}
test('購買圖庫五個角度共用透明留白，縮圖與主圖一致', async ({ page }) => {
  await page.route(/\/viewer\.html/, (r) => r.abort());
  await page.goto('pages/shop/product-lazy-day.html');
  await page.click('.purchase-trigger');
  const main = page.locator('[data-gallery-main]');
  await expect(main).toHaveCSS('mix-blend-mode', 'normal');
  await expect(main).toHaveCSS('filter', 'none');
  for (const thumb of await page.locator('[data-gallery-thumb]').all()) {
    await thumb.click();
    const url = await thumb.locator('img').evaluate(async (el) => {
      await el.decode();
      return el.currentSrc;
    });
    await expect
      .poll(() => main.evaluate((el) => el.complete && el.currentSrc))
      .toBe(url);
    const bounds = await main.evaluate(async (el) => {
      await el.decode();
      const canvas = document.createElement('canvas');
      canvas.width = el.naturalWidth;
      canvas.height = el.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(el, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let top = canvas.height,
        bottom = 0,
        left = canvas.width,
        right = 0;
      for (let i = 0; i < pixels.length / 4; i++) {
        if (pixels[i * 4 + 3] < 16) continue;
        const x = i % canvas.width,
          y = Math.floor(i / canvas.width);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
      return [canvas.width, canvas.height, top, bottom, left + right];
    });
    expect(bounds.slice(0, 2)).toEqual([536, 776]);
    for (const [actual, target] of [
      [bounds[2], 39],
      [bounds[3], 736],
      [bounds[4], 535],
    ])
      expect(Math.abs(actual - target)).toBeLessThanOrEqual(3);
  }
});
