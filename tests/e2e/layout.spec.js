import { test, expect } from '@playwright/test';
test.use({ reducedMotion: 'reduce' });
for (const [width, height] of [
  [1280, 550],
  [812, 375],
  [844, 390],
  [1920, 1080],
  [1280, 720],
  [390, 844],
  [768, 1024],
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
    await expect(page.locator('#product-showcase iframe')).not.toHaveAttribute(
      'inert',
      '',
      { timeout: 25000 },
    );
    // 手機橫式改為左瓶右按鈕，其他尺寸上下排列
    const landscape = width < 1024 && height <= 540;
    const icon = await box('.rotation-icon');
    const angles = await box('.view-controls__angles');
    const help = await box('.view-controls__help');
    const text = await box('.view-controls__text--mouse');
    expect(icon.x + icon.width).toBeLessThan(text.x);
    expect(
      Math.abs(icon.y + icon.height / 2 - text.y - text.height / 2),
    ).toBeLessThan(1);
    expect(help.x).toBeGreaterThanOrEqual(0);
    expect(help.x + help.width).toBeLessThanOrEqual(width);
    const fontSize = await page
      .locator('.view-controls__text--mouse')
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(Math.abs(icon.height - fontSize)).toBeLessThanOrEqual(2);
    const buttons = page.locator('.view-controls__angles button');
    await expect(buttons).toHaveCount(6);
    const first = await buttons.first().boundingBox();
    for (const button of await buttons.all()) {
      const rect = await button.boundingBox();
      expect(rect.height).toBeGreaterThanOrEqual(47);
      expect(rect.width).toBeGreaterThan(54);
      expect(
        await button.evaluate((el) =>
          parseFloat(getComputedStyle(el).fontSize),
        ),
      ).toBeGreaterThanOrEqual(15);
      expect(Math.abs(rect.width - first.width)).toBeLessThan(1);
    }
    expect(fontSize).toBeGreaterThanOrEqual(
      width >= 768 && !landscape ? 15 : 14,
    );
    expect(angles.y + angles.height).toBeLessThan(help.y);
    await expect(page.locator('.view-controls__text:visible')).toHaveText(
      '拖曳旋轉 · Ctrl 或 ⌘ 加捲動縮放 · 方向鍵旋轉',
    );
    const contrast = await page
      .locator('.view-controls__help')
      .evaluate((el) => {
        const luminance = (color) =>
          color.match(/[0-9.]+/g).reduce((sum, channel, i) => {
            const v = Number(channel) / 255;
            return (
              sum +
              [0.2126, 0.7152, 0.0722][i] *
                (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
            );
          }, 0);
        const background = getComputedStyle(
          el.closest('section'),
        ).backgroundColor;
        return (
          (luminance(background) + 0.05) /
          (luminance(getComputedStyle(el).color) + 0.05)
        );
      });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
    await expect(page.locator('.purchase-trigger')).toBeVisible();
    for (const item of landscape
      ? [angles]
      : [angles, await box('#product-showcase iframe')]) {
      expect(
        Math.abs(item.x + item.width / 2 - help.x - help.width / 2),
      ).toBeLessThan(1);
    }
    const bottle = await box('#product-showcase .product-hero-bottle');
    expect(bottle.height).toBeGreaterThanOrEqual(width >= 1024 ? 288 : 240);
    const rem = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).fontSize),
    );
    expect(help.y - angles.y - angles.height).toBeCloseTo(rem, 0);
    if (landscape) expect(angles.x).toBeGreaterThan(bottle.x + bottle.width);
    else expect(angles.y - bottle.y - bottle.height).toBeCloseTo(2.5 * rem, 0);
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

test('320px wraps the guidance beside the icon without clipping controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route('https://**', (r) => r.abort());
  await page.goto('pages/shop/product-lazy-day.html#product-showcase');
  await expect(page.locator('#product-showcase iframe')).not.toHaveAttribute(
    'inert',
    '',
    { timeout: 25000 },
  );
  const icon = await page.locator('.rotation-icon').boundingBox();
  const text = await page.locator('.view-controls__text:visible').boundingBox();
  expect(text.height).toBeGreaterThan(icon.height);
  expect(icon.x + icon.width).toBeLessThan(text.x);
  expect(
    Math.abs(icon.y + icon.height / 2 - text.y - text.height / 2),
  ).toBeLessThan(1);
  for (const selector of ['.view-controls__angles', '.view-controls__help']) {
    const rect = await page.locator(selector).boundingBox();
    expect(rect.width).toBeLessThanOrEqual(320);
    expect(Math.abs(rect.x + rect.width / 2 - 160)).toBeLessThan(1);
  }
  // 量實際文字而非外框，換行後圖文仍要整組置中
  const right = await page
    .locator('.view-controls__text:visible')
    .evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return Math.max(...[...range.getClientRects()].map((r) => r.right));
    });
  expect(Math.abs((icon.x + right) / 2 - 160)).toBeLessThan(2);
});
