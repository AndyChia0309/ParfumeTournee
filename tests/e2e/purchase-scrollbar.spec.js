import { test, expect } from '@playwright/test';
import { checkCheckoutLock } from './checkout-scrollbar.js';
// macOS 預設是覆蓋式捲軸，量不到寬度；這裡強制使用 Linux、Windows 的傳統捲軸。
// launchOptions 屬於 worker 層級，只能放在檔案最上層，所以獨立成一個檔案。
test.skip(
  ({ browserName }) => browserName !== 'chromium',
  '只有 Chromium 能切換成傳統捲軸',
);
test.use({
  reducedMotion: 'reduce',
  launchOptions: {
    ignoreDefaultArgs: ['--hide-scrollbars'],
    args: ['--disable-features=OverlayScrollbar'],
  },
});
test.beforeEach(async ({ page }) => {
  await page.route(/\/viewer\.html/, (r) => r.abort());
  await page.route('https://**', (r) => r.abort());
});
for (const [width, height] of [
  [1280, 720],
  [390, 844],
])
  test(
    '傳統捲軸下彈窗置中、最右側可關閉、背景不橫移 ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('pages/shop/product-lazy-day.html');
      expect(
        await page.evaluate(
          () => innerWidth - document.documentElement.clientWidth,
        ),
      ).toBeGreaterThan(0);
      const background = (closeDialog = false) =>
        page.evaluate((closeDialog) => {
          if (closeDialog) document.querySelector('.purchase-dialog').close();
          return [
            '#product-hero',
            '.site-header',
            '.site-header [data-cart-link]',
            '.purchase-trigger',
          ].map((selector) => {
            const { left, right } = document
              .querySelector(selector)
              .getBoundingClientRect();
            return [selector, Math.round(left), Math.round(right)];
          });
        }, closeDialog);
      const before = await background();
      const dialog = page.locator('.purchase-dialog');
      const open = async () => {
        await page.click('.purchase-trigger');
        await expect(dialog).toBeVisible();
        await expect(dialog).not.toHaveClass(/is-opening/);
      };

      await open();
      const box = await dialog.boundingBox();
      expect(Math.abs(box.x * 2 + box.width - width)).toBeLessThan(2);
      expect(await background()).toEqual(before);
      await page.mouse.click(width - 2, height / 2);
      await expect(dialog).toBeHidden();
      expect(await background()).toEqual(before);

      // 在同一段程式關閉並量測，此時 close 事件還沒觸發，背景也必須已經回正
      await open();
      expect(await background(true)).toEqual(before);
      await expect(dialog).toBeHidden();

      // 彈窗關閉後抽屜接手鎖捲動，補償值不可被彈窗的 close 事件清掉
      await open();
      await page.click('.add-to-cart');
      const drawer = page.locator('.cart-drawer-root');
      await expect(drawer).toHaveClass(/is-open(\s|$)/);
      await expect(drawer).not.toHaveClass(/is-opening/);
      expect(await background()).toEqual(before);
      await page.keyboard.press('Escape');
      await expect(drawer).toBeHidden();
      expect(await background()).toEqual(before);
    },
  );
for (const [width, height] of [
  [375, 812],
  [812, 375],
  [1000, 750],
  [1280, 720],
])
  test('checkout scroll lock ' + width, async ({ page }) =>
    checkCheckoutLock(page, width, height, true),
  );
