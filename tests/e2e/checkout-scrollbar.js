import { expect } from '@playwright/test';
export async function checkCheckoutLock(page, width, height, classic) {
  await page.setViewportSize({ width, height });
  await page.addInitScript(() => {
    const email = 'dummy@example.test';
    localStorage.setItem(
      'pt-user',
      JSON.stringify({ email, name: 'Synthetic' }),
    );
    sessionStorage.setItem(
      'pt-checkout-items',
      JSON.stringify([{ id: 'lazy-day-100ml', qty: 1 }]),
    );
    sessionStorage.setItem(
      'pt-checkout-info',
      JSON.stringify({ valid: true, shipping: 'home', email }),
    );
  });
  await page.goto('pages/checkout/confirm.html');
  await page.addStyleTag({ content: 'body { min-height: 200vh; }' });
  const gap = await page.evaluate(
    () => innerWidth - document.documentElement.clientWidth,
  );
  if (classic) expect(gap).toBe(15);
  else expect(gap).toBe(0);
  const bounds = () =>
    page.evaluate(() =>
      ['main', '.checkout-steps', '#submit-order'].map((selector) => {
        const { left, right } = document
          .querySelector(selector)
          .getBoundingClientRect();
        return [left, right];
      }),
    );
  const before = await bounds();
  const check = async (open) => {
    await expect(page.locator('html')).toHaveCSS(
      'padding-right',
      open ? gap + 'px' : '0px',
    );
    expect(await bounds()).toEqual(before);
  };
  if (width < 1024) {
    await page.click('.checkout-summary-trigger');
    await check(true);
    const edges = await page.evaluate(() =>
      [
        '[data-summary-sheet]',
        '.summary-sheet-backdrop',
        '.checkout-progress',
        '.checkout-dock',
      ].map(
        (selector) =>
          document.querySelector(selector).getBoundingClientRect().right,
      ),
    );
    expect(edges).toEqual([width, width, width, width]);
    await page.click('.summary-sheet__close');
    await check(false);
    await page.click('.checkout-summary-trigger');
  }
  await page.click('#submit-order');
  await expect(page.locator('#pay-card')).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/summary-sheet-open/);
  await check(true);
  if (width < 1024) {
    for (const selector of ['.checkout-progress', '.checkout-dock']) {
      const bar = page.locator(selector);
      await expect(bar).toHaveCSS('padding-right', 16 + gap + 'px');
      expect(await bar.evaluate((el) => el.getBoundingClientRect().right)).toBe(
        width,
      );
    }
  }
  await page.click('[data-pay-close]');
  await expect(page.locator('html')).not.toHaveClass(/pay-dialog-open/);
  await check(false);

  if (width >= 1024) return;
  await page.evaluate(() =>
    localStorage.setItem(
      'pt-orders',
      JSON.stringify([
        {
          id: '001',
          status: '待付款',
          date: '2026-01-01',
          total: 100,
          items: [{ id: 'lazy-day-100ml', qty: 1 }],
        },
      ]),
    ),
  );
  await page.goto('pages/member/account.html#orders');
  await page.addStyleTag({ content: 'body { min-height: 200vh; }' });
  await page.click('.order-toggle');
  const trigger = page.locator('[data-pay-order]:visible');
  const positions = () =>
    page.evaluate(() =>
      ['main', '.site-header [data-cart-link]', '[data-pay-order]'].map((s) => {
        const { left, right } = document
          .querySelector(s)
          .getBoundingClientRect();
        return [left, right];
      }),
    );
  const initial = await positions();
  await trigger.click();
  await expect(page.locator('#pay-card')).toBeVisible();
  const header = page.locator('.site-header');
  await expect(header).toHaveCSS('padding-right', 16 + gap + 'px');
  expect(await header.evaluate((el) => el.getBoundingClientRect().right)).toBe(
    width,
  );
  expect(await positions()).toEqual(initial);
  await page.click('[data-pay-close]');
  await expect(page.locator('html')).not.toHaveClass(/pay-dialog-open/);
  expect(await positions()).toEqual(initial);
}
