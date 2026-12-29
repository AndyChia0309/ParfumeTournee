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
  if (classic) expect(gap).toBeGreaterThan(0);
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
  await page.click('[data-pay-close]');
  await expect(page.locator('html')).not.toHaveClass(/pay-dialog-open/);
  await check(false);
}
