import { test, expect } from '@playwright/test';
test.use({ reducedMotion: 'reduce' });
for (const [width, height] of [
  [1280, 550],
  [812, 375],
  [844, 390],
  [1920, 1080],
  [1280, 720],
  [390, 844],
]) {
  test('AC-06–10 layout ' + width + 'x' + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route('https://**', (r) => r.abort());
    const box = async (selector) =>
      page.locator(selector).first().boundingBox();
    async function visit(path) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      ).toBe(true);
    }
    await visit('./');
    expect((await box('.home-hero-logo')).width).toBeGreaterThanOrEqual(120);
    const logo = await box('.home-hero-logo');
    expect(logo.y + logo.height).toBeLessThanOrEqual(
      (await box('.home-hero-actions')).y,
    );
    if (width >= 1024) expect(logo.height).toBeGreaterThanOrEqual(160);
    if (width >= 1024)
      for (const icon of await page.locator('.story-step-illustration').all()) {
        const rect = await icon.boundingBox();
        expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(96);
      }
    await page
      .locator('#interactive-story')
      .getByText('開始互動')
      .click({ trial: true });
    await visit('pages/shop/product-lazy-day.html#product-showcase');
    // 桌機閒置預載 3D 的首次繪製會占用主執行緒，等就緒再量測，行動版保留延遲載入。
    if (width >= 1024) {
      await expect(
        page.locator('#product-showcase iframe'),
      ).not.toHaveAttribute('inert', '', { timeout: 25000 });
    }
    if (width === 844 || width === 812) {
      await expect(page.locator('.rotation-hint')).toBeVisible({
        timeout: 25000,
      });
      await expect(page.locator('.purchase-trigger')).toBeVisible();
      const hint = await box('.rotation-hint');
      expect(
        (await box('.purchase-trigger')).y - hint.y - hint.height,
      ).toBeGreaterThanOrEqual(8);
    }
    const bottle = await box('#product-showcase .product-hero-bottle');
    expect(bottle.height).toBeGreaterThanOrEqual(width >= 1024 ? 288 : 240);
    expect((await box('.view-controls')).y).toBeGreaterThanOrEqual(
      bottle.y + bottle.height,
    );
    await page.click('.purchase-trigger');
    expect(
      await page
        .locator('.product-details')
        .evaluate((e) => e.scrollHeight - e.clientHeight),
    ).toBeLessThanOrEqual(1);
    const buy = await box('.product-content');
    const actions = await box('.add-to-cart');
    expect(actions.y + actions.height).toBeLessThanOrEqual(
      buy.y + buy.height + 1,
    );
    await page.locator('.add-to-cart').click({ trial: true });
    await expect(page.locator('.purchase-close')).toBeInViewport();
    for (const n of [1, 2, 3]) {
      await visit('pages/story/chapter-' + n + '.html');
      await page.locator('.chapter-action').click({ trial: true });
      expect((await box('.chapter-scene')).width).toBeGreaterThan(200);
      expect(
        await page
          .locator('.chapter-screen')
          .evaluate((e) => e.scrollHeight - e.clientHeight),
      ).toBeLessThanOrEqual(1);
    }
  });
}
