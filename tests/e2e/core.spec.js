import { submitPoint } from './submit-point.js';
import { test, expect } from '@playwright/test';
import { checkCheckoutLock } from './checkout-scrollbar.js';
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route(/\/viewer\.html/, (r) => r.abort());
});
for (const mode of ['disabled', 'blocked', 'delayed']) {
  test.describe(mode, () => {
    test.use({ javaScriptEnabled: mode !== 'disabled' });
    for (const path of ['member/login', 'member/register', 'checkout/login']) {
      test(path, async ({ page }) => {
        const delayed = mode === 'delayed';
        const script = path.startsWith('member')
          ? '**/member/auth.js'
          : '**/checkout/login.js';
        if (mode === 'blocked') await page.route('**/*.js', (r) => r.abort());
        let release;
        const gate = new Promise((resolve) => {
          release = resolve;
        });
        if (delayed)
          await page.route(script, async (r) => {
            await gate;
            await r.continue();
          });
        const pending = delayed ? page.waitForRequest(script) : null;
        await page.goto('pages/' + path + '.html', {
          waitUntil: delayed ? 'commit' : 'load',
        });
        await pending;
        const form = page.locator('.member-form');
        await expect(form).toHaveAttribute('method', 'dialog');
        const fields = await form.locator('input').all();
        const values = [];
        for (const input of fields) {
          const type = await input.getAttribute('type');
          const value =
            type === 'email'
              ? 'dummy@example.test'
              : type === 'password'
                ? 'Synthetic123'
                : 'Synthetic';
          await input.fill(value);
          values.push(value);
        }
        const submit = form.locator('[type=submit]');
        await expect(submit).toBeEnabled();
        const [x, y] = await submitPoint(submit);
        const initial = page.url();
        const length = await page.evaluate(() => history.length);
        const requests = [];
        const navigations = [];
        page.on('request', (r) => {
          if (r.resourceType() !== 'font') requests.push(r.url());
        });
        page.on('framenavigated', (f) => navigations.push(f.url()));
        try {
          await page.mouse.click(x, y);
          await page.waitForTimeout(200); // eslint-disable-line no-restricted-properties -- 確認這段時間內沒有送出請求或換頁
          expect(requests).toEqual([]);
          expect(navigations).toEqual([]);
          expect(page.url()).toBe(initial);
          expect(await page.evaluate(() => history.length)).toBe(length);
          for (const [i, input] of fields.entries())
            await expect(input).toHaveValue(values[i]);
        } finally {
          release();
        }
        if (delayed) {
          await page.waitForLoadState();
          await submit.click();
          await expect(page).toHaveURL(
            path.startsWith('member')
              ? /member\/account\.html$/
              : /checkout\/checkout\.html$/,
          );
        }
      });
    }
  });
}
for (const [hash, tab] of [
  ['', 'profile'],
  ['#orders', 'orders'],
]) {
  test('mobile current page and selected tab ' + tab, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript(() =>
      localStorage.setItem(
        'pt-user',
        JSON.stringify({ email: 'dummy@example.test', name: 'Synthetic' }),
      ),
    );
    await page.goto('pages/member/account.html' + hash);
    await expect(
      page.locator('[role=tab][aria-selected=true]'),
    ).toHaveAttribute('id', 'tab-' + tab);
    await page.click('.menu-toggle');
    await expect(
      page.locator('#mobile-menu a').filter({ hasText: '訂單紀錄' }),
    ).toHaveAttribute('href', /account\.html#orders$/);
    const current = page.locator('#mobile-menu [aria-current=page]');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveText('會員中心');
    await expect(current).toHaveAttribute('href', /account\.html$/);
  });
}
test('orders shortcuts, strict next and guest return', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('pages/checkout/complete.html');
  const links = page.locator('a').filter({ hasText: '查看我的訂單' });
  await expect(links).toHaveCount(2);
  for (const link of await links.all())
    await expect(link).toHaveAttribute('href', /account\.html#orders$/);
  await page.goto('pages/member/login.html');
  for (const next of [
    '//outside.test',
    'https://outside.test',
    'account#addresses',
    'checkout#orders',
    'account%23orders',
    '../account.html#orders',
    'constructor',
  ]) {
    await page.evaluate(
      (next) =>
        history.replaceState(null, '', '?next=' + encodeURIComponent(next)),
      next,
    );
    expect(await page.evaluate(() => PT.member.nextUrl())).toBe(
      new URL('account.html', page.url()).href,
    );
  }
  await page.goto('pages/shop/product-lazy-day.html');
  await expect(
    page.locator('footer').getByRole('link', { name: '訂單紀錄' }),
  ).toHaveCount(0);
  await page.click('.menu-toggle');
  await expect(
    page.locator('#mobile-menu a').filter({ hasText: '訂單紀錄' }),
  ).toHaveCount(0);
  await page.goto('pages/member/account.html#orders');
  await expect(page).toHaveURL(/login.html\?next=account%23orders$/);
  await expect(page.locator('#login-alert')).toContainText('請先登入會員');
  await page.fill('#login-email', 'dummy@example.test');
  await page.fill('#login-password', 'Synthetic123');
  await page.press('#login-password', 'Enter');
  await expect(page).toHaveURL(/account.html#orders$/);
  await expect(page.locator('#tab-orders')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.locator('.member-empty a').filter({ hasText: '前往選購' }).click();
  await expect(page.locator('.purchase-dialog')).toBeVisible();
});
for (const path of ['shop/cart', 'checkout/checkout', 'checkout/confirm'])
  test('empty ' + path, async ({ page }) => {
    await page.goto('pages/' + path + '.html');
    await page.click(
      '.cart-empty__cta, [data-empty-state] .checkout-button--primary',
    );
    await expect(page.locator('.purchase-dialog')).toBeVisible();
  });
for (const [width, height] of [
  [375, 812],
  [812, 375],
  [1000, 750],
  [1280, 720],
])
  test('checkout scroll lock ' + width, async ({ page }) =>
    checkCheckoutLock(page, width, height, false),
  );

for (const width of [375, 1440]) {
  test('member navigation sync ' + width, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.goto('pages/shop/product-lazy-day.html');
    const footer = page.locator('footer');
    const orders = footer.getByRole('link', { name: '訂單紀錄' });
    const menu = page.locator('#mobile-menu .mobile-menu__member');
    const mobile = menu.locator('a').filter({ hasText: '訂單紀錄' });
    const guest = async () => {
      await expect(orders).toHaveCount(0);
      await expect(footer.locator('a[href$="#orders"]')).toBeHidden();
      await expect(mobile).toHaveCount(0);
      await expect(menu.locator('a')).toHaveText([
        '會員登入',
        '建立帳戶',
        '購物車',
      ]);
    };
    const member = async () => {
      for (const link of [mobile, orders])
        await expect(link).toHaveAttribute('href', /account\.html#orders$/);
      await expect(orders).toBeVisible();
      await expect(menu.locator('a')).toHaveText([
        '會員中心',
        '訂單紀錄',
        '購物車',
      ]);
    };
    await guest();
    const other = await context.newPage();
    await other.goto('pages/member/login.html');
    for (const source of [page, other]) {
      if (width === 375) {
        await page.click('.menu-toggle');
        await menu.locator('a').first().focus();
      } else await footer.getByRole('link', { name: '建立帳戶' }).focus();
      await source.evaluate(() => PT.signIn('dummy@example.test'));
      await member();
      if (width === 375) {
        await expect(menu.locator('a').first()).toBeFocused();
        await mobile.focus();
      } else {
        await expect(
          footer.getByRole('link', { name: '建立帳戶' }),
        ).toBeFocused();
        await orders.focus();
      }
      await source.evaluate(() => PT.store.remove('pt-user'));
      await guest();
      if (width === 375) {
        await expect(menu.locator('a').first()).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(
          menu.getByRole('link', { name: '建立帳戶' }),
        ).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.locator('.menu-toggle')).toBeFocused();
      } else
        await expect(
          footer.getByRole('link', { name: '會員登入' }),
        ).toBeFocused();
    }
    await other.close();
  });
}
