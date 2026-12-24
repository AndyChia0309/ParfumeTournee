import { measureField } from './ux-helpers.js';
import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
});
test('mobile keyboard and reveal', async ({ page: p, browserName }) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto('./');
  // macOS 的 WebKit 預設要 Option+Tab 才會聚焦連結
  await p.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(p.locator('.skip-link')).toBeFocused();
  await p.locator('.menu-toggle').press('Enter');
  await expect(p.locator('#mobile-menu')).toBeVisible();
  const social = p.locator('.mobile-menu__social a').first();
  await expect(social).toHaveAttribute('href', /instagram\.com/);
  await expect(social).toHaveAttribute('rel', 'noopener noreferrer');
  await p.keyboard.press('Escape');
  await expect(p.locator('.menu-toggle')).toBeFocused();
  await p.locator('.reveal').first().scrollIntoViewIfNeeded();
  await expect(p.locator('.reveal').first()).toHaveClass(/is-visible/);
});
test('viewer', async ({ page: p }) => {
  await p.goto('pages/shop/viewer.html');
  await p.waitForFunction(() => window.perfume?.ready, null, {
    timeout: 20000,
  });
  await p.click('[data-view=side]');
  await expect(p.locator('[data-view=side]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
test('shop through payment', async ({ page: p }) => {
  // 桌機在 idle 時預載同源 3D iframe；CI 以 SwiftShader 繪圖會佔住同一個主執行緒 7～8 秒，
  // 點擊與之競速而逾時。這裡只測購物流程，3D 由 showcase.spec.js 涵蓋
  await p.route(/\/viewer\.html/, (r) => r.abort());
  await p.goto('pages/shop/product-lazy-day.html');
  await p.click('.add-to-cart');
  await expect(p.locator('[data-cart-badge]').first()).toHaveText('1');
  await p.reload();
  await expect(p.locator('[data-cart-badge]').first()).toHaveText('1');
  await p.goto('pages/shop/cart.html');
  await p.click('[data-checkout]');
  await measureField(p, 'login-email');
  await p.fill('#login-email', 'demo@example.test');
  await p.fill('#login-password', 'test-only-123');
  await p.click('#checkout-login-form button[type=submit]');
  await expect(p.locator('label[for=co-coupon]')).toContainText('模擬');
  await expect(p.locator('#co-coupon')).toHaveAccessibleDescription(/DREAM100/);
  await measureField(p, 'co-first-name');
  await measureField(p, 'co-coupon');
  const total = p.locator(
    '.checkout-summary > .summary-totals .summary-row--total',
  );
  await expect
    .poll(() => total.evaluate((el) => getComputedStyle(el, '::before').height))
    .toBe('1px');
  await p.click('#open-store-picker');
  await expect(p.locator('#store-picker-title')).toContainText('模擬');
  await measureField(p, 'sp-keyword');
  await p.keyboard.press('Escape');
  await expect(p.locator('#open-store-picker')).toBeFocused();
  await p.click('.shipping-option:has([value=home])');
  await p.selectOption('#co-city', { index: 1 });
  for (const [key, val] of Object.entries({
    email: 'demo@example.test',
    'last-name': '陳',
    'first-name': '小明',
    phone: '0912345678',
    address: '測試區測試路一段123號5樓',
  }))
    await p.fill('#co-' + key, val);
  await p.click('.payment-option:has([value=online])');
  await p.click('[form=checkout-form]');
  await p.click('#submit-order');
  await measureField(p, 'pay-exp', '12/35');
  await p.fill('#pay-card', '4242424242424242');
  await p.fill('#pay-exp', '1235');
  await p.fill('#pay-cvc', '123');
  await p.click('[data-pay-submit]');
  await expect(p).toHaveURL(/complete.html/);
  await expect(p.locator('.checkout-dock a').first()).toHaveText(
    '查看我的訂單',
  );
});
for (const n of [1, 2, 3])
  test('story ' + n, async ({ page: p }) => {
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.goto('pages/story/chapter-' + n + '.html');
    await p.locator('.chapter-action').press('Enter');
    await expect(p.locator('.chapter')).not.toHaveAttribute(
      'data-step',
      'intro',
      { timeout: 12000 },
    );
    await expect
      .poll(
        async () => {
          const state = await p.locator('.chapter').getAttribute('data-step');
          if (state !== 'end')
            await p.locator('.chapter-action').press('Enter');
          return state;
        },
        { timeout: 45000, intervals: [300, 500, 800] },
      )
      .toBe('end');
    await expect(p.locator('.chapter-finish').first()).toBeVisible();
  });
test('reset is a local simulation', async ({ page }) => {
  await page.goto('pages/member/reset-password.html');
  await page.fill('#reset-email', 'demo@example.test');
  await page.locator('#reset-email').press('Enter');
  await expect(page.locator('#reset-sent')).toContainText('不會寄送');
  await expect(page.locator('#reset-title')).toBeFocused();
});

for (const viewport of [1024, 1440])
  for (const [name, destination] of [
    ['線上互動', 'pages/story/chapter-1.html'],
    ['選購香水', 'pages/shop/product-lazy-day.html'],
    ['Scroll Down', '#brand-story'],
  ]) {
    test(`AC-01 desktop hero click ${viewport}: ${name}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: viewport, height: 900 });
      await page.goto('./');
      // locator.click() 會重試到遮擋消失，直接驗證第一次滑鼠點擊。
      const link = page.locator('.home-hero').getByRole('link', { name });
      const { x, y, width, height } = await link.boundingBox();
      await page.mouse.click(x + width / 2, y + height / 2);
      await expect(page).toHaveURL(destination);
    });
  }
