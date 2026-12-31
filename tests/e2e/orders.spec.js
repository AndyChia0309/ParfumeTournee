import { test, expect } from '@playwright/test';
const email = 'demo@example.test';
const account = 'pages/member/account.html';
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.route(/\/viewer\.html/, (r) => r.abort());
});
async function pay(p) {
  await p.fill('#pay-card', '4242424242424242');
  await p.fill('#pay-exp', '1235');
  await p.fill('#pay-cvc', '123');
  await p.click('[data-pay-submit]');
}
for (const width of [375, 1280]) {
  test(
    'order notice, retry and cancelled order ' + width,
    async ({ page: p }) => {
      await p.setViewportSize({ width, height: 812 });
      await p.goto('pages/member/login.html');
      await p.evaluate((email) => {
        localStorage.setItem(
          'pt-user',
          JSON.stringify({ email, name: '王小美' }),
        );
        localStorage.setItem(
          'pt-orders',
          JSON.stringify(
            ['待付款', '已取消'].map((status, i) => ({
              status,
              date: '2026-01-01',
              id: i ? '001' : '002',
              total: 100,
              items: [{ id: 'lazy-day-100ml', qty: 1 }],
            })),
          ),
        );
      }, email);
      const readDraft = () =>
        p.evaluate(() => [
          sessionStorage.getItem('pt-checkout-order'),
          sessionStorage.getItem('pt-checkout-items'),
          sessionStorage.getItem('pt-checkout-info'),
          localStorage.getItem('pt-cart'),
        ]);
      await p.evaluate(() => {
        const items = [{ id: 'lazy-day-100ml', qty: 1 }];
        PT.store.set('pt-cart', items);
        PT.store.set('pt-checkout-order', { id: '003' }, sessionStorage);
        PT.store.set('pt-checkout-items', items, sessionStorage);
        PT.store.set('pt-checkout-info', { valid: true }, sessionStorage);
      });
      const draft = await readDraft();
      await p.goto(account + '#orders');
      const toggle = p.locator('.order-toggle').first();
      await expect(toggle).toContainText('002');
      await toggle.click();
      const notice = p.locator('.od-notice:visible');
      await expect(notice).toContainText(
        '逾期訂單將自動取消（示意提示，本展示不會自動變更狀態）。',
      );
      await expect(notice).toContainText(/請於 .+ 前完成付款/);
      const status = p.locator('#panel-orders [role=status]');
      await expect(status).toHaveCount(1);
      await expect(p.locator('.od-notice[role=status]')).toHaveCount(0);
      const button = notice.locator('[data-pay-order]');
      await expect(button).toHaveText('前往付款');
      await button.click();
      await p.keyboard.press('Escape');
      await expect(button).toBeFocused();
      await button.click();
      await pay(p);
      await expect(p.locator('dialog[open]')).toHaveCount(0);
      await expect(
        p.locator('.order-detail__pay:visible,.od-pay__status:visible'),
      ).toHaveText('已付款');
      await expect(status).toHaveText('訂單 002 已付款');
      expect(await readDraft()).toEqual(draft);
      if (width >= 1024) await p.click('.od-back');
      await expect(toggle).toBeFocused();
      await p.locator('.order-toggle').last().click();
      await expect(notice).toContainText(
        '此訂單狀態為已取消（示意展示，本展示不會自動取消訂單），不會向你收取任何費用。如果仍想購買，請重新下單。',
      );
      await expect(notice.getByText('再次選購')).toHaveAttribute(
        'href',
        /product-lazy-day.html/,
      );
    },
  );
}
test('product checkout requirements', async ({ page: p }) => {
  await p.goto('pages/shop/product-lazy-day.html');
  await p.click('#guide-trigger-2');
  await expect(
    p.getByText('結帳前需登入或建立會員帳戶（示意流程，不會實際扣款）。'),
  ).toBeVisible();
  await expect(p.locator('body')).not.toContainText('訪客身分結帳');
});
async function register(p) {
  for (const [field, value] of Object.entries({
    name: '王小美',
    email,
    password: 'demo1234',
    confirm: 'demo1234',
  }))
    await p.fill('#register-' + field, value);
  await p.click('#register-form button[type=submit]');
}
for (const section of ['member', 'checkout']) {
  test(
    section + ' login validation and storage failure',
    async ({ page: p }) => {
      await p.goto('pages/' + section + '/login.html');
      await expect(p.locator('form.member-form')).toBeVisible();
      await p.fill('#login-email', email);
      const submit = p.locator('form.member-form button[type=submit]');
      await submit.click();
      await expect(p.locator('#login-password-error')).toHaveText('請輸入密碼');
      await p.evaluate(() => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (k === 'pt-user') throw Error();
          set.call(this, k, v);
        };
      });
      await p.fill('#login-password', 'x');
      await submit.click();
      await expect(p.getByText(/瀏覽器無法儲存登入狀態/)).toBeVisible();
      await expect(p).toHaveURL(/login.html/);
    },
  );
}
test('member registration, normalized checkout login and address lookup', async ({
  page: p,
}) => {
  await p.goto('pages/member/register.html');
  await register(p);
  await expect(p).toHaveURL(/member\/account.html/);
  await p.click('#tab-addresses');
  await expect(
    p.getByText(
      '新增第一筆常用收件地址，方便管理收件資訊（結帳帶入功能尚未開放）。',
    ),
  ).toBeVisible();
  // 會員中心載入完成時會再確認登入狀態；太早移除會導向登入頁，中斷下面的換頁。
  await p.waitForLoadState();
  await p.evaluate((email) => {
    localStorage.removeItem('pt-user');
    localStorage.setItem(
      'pt-addresses',
      JSON.stringify({ [email]: [{ name: '王小美', line: '測試路一號' }] }),
    );
  }, email);
  await p.goto('pages/checkout/login.html');
  await p.fill('#login-email', email.toUpperCase());
  await p.fill('#login-password', 'x');
  await p.click('#checkout-login-form button[type=submit]');
  await expect(p).toHaveURL(/checkout\/checkout.html/);
  expect(
    await p.evaluate(() => JSON.parse(localStorage.getItem('pt-user'))),
  ).toEqual({ email, name: '王小美' });
  await p.goto('pages/checkout/login.html');
  await expect(p).toHaveURL(/checkout\/checkout.html/);
  await p.goto('pages/member/login.html');
  await expect(p.locator('#login-form')).toBeVisible();
  await p.goto(account);
  await expect(p.locator('#profile-name')).toHaveValue('王小美');
  await p.click('#tab-addresses');
  await expect(p.locator('#address-list')).toContainText('測試路一號');
});
async function selectSmall(p) {
  await p.goto('pages/shop/cart.html');
  await p.evaluate(() =>
    PT.cart.writeCart(
      ['50', '100'].map((size) => ({ id: 'lazy-day-' + size + 'ml', qty: 1 })),
    ),
  );
  await p.reload();
  await p.locator('[data-select-item=lazy-day-100ml]').uncheck();
  await p.click('[data-checkout]');
  await expect(p).toHaveURL(/checkout\/login.html/);
}
test('abandoned checkout preserves unchecked product', async ({ page: p }) => {
  await selectSmall(p);
  await p.goBack();
  await expect(
    p.locator('[data-select-item=lazy-day-100ml]'),
  ).not.toBeChecked();
  await expect(p.locator('[data-select-item]')).toHaveCount(2);
  expect(
    await p.evaluate(() => sessionStorage.getItem('pt-checkout-items')),
  ).toBeNull();
});
test('checkout registration and separate tab preserve selected items', async ({
  page: p,
  context,
}) => {
  await selectSmall(p);
  const other = await context.newPage();
  await other.goto('./');
  await expect(other.locator('.intro')).toBeFocused();
  await other.keyboard.press('Escape');
  await other.locator('[data-cart-link]:visible').first().click();
  await expect(other.locator('[data-drawer-checkout]')).toBeVisible();
  await other.click('[data-id="lazy-day-50ml"] [data-step="1"]');
  await expect(
    other.locator('[data-id="lazy-day-50ml"] [data-qty]'),
  ).toHaveText('2');
  await p.click('a[href$="register.html?next=checkout"]');
  await register(p);
  await expect(p).toHaveURL(/checkout\/checkout.html/);
  await expect(p.locator('#co-email-hint')).toHaveText(
    '供訂單紀錄顯示使用，本展示不會實際寄送電子郵件。',
  );
  const check = async () => {
    await expect(p.locator('[data-summary-items]').first()).toContainText(
      '50 ml · 數量 1',
    );
    await expect(p.locator('[data-summary-items]').first()).not.toContainText(
      '100 ml',
    );
  };
  await check();
  await p.click('.shipping-option:has([value=home])');
  await p.selectOption('#co-city', { index: 1 });
  for (const [key, val] of Object.entries({
    email,
    'last-name': '王',
    'first-name': '小美',
    phone: '0912345678',
    address: '測試區測試路一段123號5樓',
  }))
    await p.fill('#co-' + key, val);
  await p.click('.payment-option:has([value=online])');
  await p.click('[form=checkout-form]');
  await expect(p).toHaveURL(/confirm.html/);
  await check();
  await p.click('#submit-order');
  await pay(p);
  await expect(p.locator('[data-detail-note]')).toHaveText(
    '訂單已建立，聯絡信箱：demo@example.test（示意展示，不會實際寄送確認信）。',
  );
  expect(
    await p.evaluate(() => [
      PT.getOrders()[0].items.map((i) => i.id),
      JSON.parse(localStorage.getItem('pt-cart')).map((i) => i.id),
      sessionStorage.getItem('pt-checkout-items'),
    ]),
  ).toEqual([['lazy-day-50ml'], ['lazy-day-50ml', 'lazy-day-100ml'], null]);
});
test('snapshot failure blocks checkout and empty snapshot never uses shared cart', async ({
  page: p,
}) => {
  await p.goto('pages/shop/cart.html');
  await p.evaluate(() => PT.cart.writeCart([{ id: 'lazy-day-50ml', qty: 1 }]));
  await p.reload();
  await p.evaluate(() => {
    sessionStorage.setItem('pt-checkout-items', '[]');
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'pt-checkout-items') throw Error();
      set.call(this, k, v);
    };
  });
  await p.click('[data-checkout]');
  await expect(p.locator('[data-checkout-error]')).toContainText(
    '無法儲存結帳商品',
  );
  await expect(p).toHaveURL(/cart.html/);
  await p.goto('pages/checkout/checkout.html');
  await expect(p.locator('[data-empty-state]')).toBeVisible();
});
async function seedCart(p) {
  await p.evaluate((email) => {
    PT.store.set('pt-user', { email, name: '王小美' });
    PT.cart.writeCart(
      ['50', '100'].map((size) => ({ id: 'lazy-day-' + size + 'ml', qty: 1 })),
    );
  }, email);
}
async function expectSelection(p) {
  await expect(p.locator('[data-empty-title]')).toHaveText(
    '請先選擇要結帳的商品',
  );
  await expect(p.locator('[data-empty-text]')).toHaveText(
    '請回到購物車勾選商品後再前往結帳。',
  );
  const link = p.locator('[data-empty-state] .checkout-button--primary');
  await expect(link).toHaveText('回到購物車');
  await expect(link).toHaveAttribute('href', /shop\/cart.html$/);
  await expect(p.locator('[data-checkout-content]').first()).toBeHidden();
}
for (const name of ['checkout', 'confirm']) {
  test(
    name + ' distinguishes empty cart and missing selection',
    async ({ page: p }) => {
      await p.goto('pages/checkout/' + name + '.html');
      await expect(p.locator('[data-empty-title]')).toHaveText(
        '購物車目前是空的',
      );
      await expect(p.locator('[data-empty-text]')).toContainText(
        '還沒有可以結帳的商品',
      );
      await seedCart(p);
      await p.reload();
      await expectSelection(p);
      await p.click('[data-empty-state] .checkout-button--primary');
      await expect(p).toHaveURL(/shop\/cart.html/);
    },
  );
}
test('drawer edit invalidates selection on forward navigation', async ({
  page: p,
}) => {
  await p.goto('pages/shop/product-lazy-day.html');
  await seedCart(p);
  await p.click('[data-cart-link]');
  await p.click('[data-drawer-checkout]');
  await expect(p.locator('[data-summary-items]').first()).toContainText(
    '100 ml',
  );
  await p.goBack();
  if (!(await p.locator('[data-cart-drawer]').isVisible()))
    await p.click('[data-cart-link]');
  await p.click('[data-id="lazy-day-100ml"] [data-remove]');
  await expect(
    p.locator('[data-id="lazy-day-100ml"] [data-remove]'),
  ).toHaveCount(0);
  await p.goForward();
  await expectSelection(p);
});
test('member switch notice treats stored email as text', async ({
  page: p,
}) => {
  await p.goto('pages/member/login.html');
  const email = '<b>demo</b>@example.test';
  await p.evaluate((email) => PT.store.set('pt-user', { email }), email);
  await p.reload();
  const notice = p.locator('[data-current-user].login-notice');
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText(
    '目前已以 ' + email + ' 登入；重新提交將切換帳號。',
  );
  await expect(notice.locator('b')).toHaveCount(0);
  await expect(p.locator('#login-form')).toBeVisible();
  await p.goto('pages/checkout/login.html');
  await expect(p).toHaveURL(/checkout\/checkout.html/);
});
test('member payment clears matching draft and stale confirmation cannot downgrade', async ({
  page: p,
  context,
}) => {
  await p.goto('pages/shop/cart.html');
  await seedCart(p);
  await p.evaluate((email) => {
    PT.cart.startCheckout(PT.cart.readCart().slice(0, 1));
    PT.store.set(
      'pt-checkout-info',
      {
        valid: true,
        email,
        shipping: 'home',
        firstName: '小美',
        lastName: '王',
        city: '台北市',
        address: '測試路一號',
        phone: '0912345678',
      },
      sessionStorage,
    );
  }, email);
  const confirm = 'pages/checkout/confirm.html';
  await p.goto(confirm);
  await p.click('#submit-order');
  await p.click('[data-pay-cancel]');
  await expect(p.locator('#submit-order')).toHaveText('繼續付款');
  const stale = await context.newPage();
  await stale.goto('pages/member/login.html');
  await stale.evaluate(
    (data) => {
      for (const [k, v] of Object.entries(data)) sessionStorage.setItem(k, v);
    },
    await p.evaluate(() => ({ ...sessionStorage })),
  );
  await stale.goto(confirm);
  await expect(stale.locator('#submit-order')).toHaveText('繼續付款');
  await p.goto(account + '#orders');
  await p.click('.order-toggle');
  await p.click('.order-view [data-pay-order]');
  await pay(p);
  await expect(p.locator('.od-pay__status')).toHaveText('已付款');
  expect(
    await p.evaluate(() =>
      ['items', 'info', 'order'].map((k) =>
        sessionStorage.getItem('pt-checkout-' + k),
      ),
    ),
  ).toEqual([null, null, null]);
  expect(
    await p.evaluate(() =>
      PT.cart.readCart().map(({ id, qty }) => ({ id, qty })),
    ),
  ).toEqual([{ id: 'lazy-day-100ml', qty: 1 }]);
  await expect(p.locator('[data-cart-badge]').first()).toHaveText('1');
  let dialogs = 0;
  stale.on('dialog', async (d) => {
    dialogs++;
    await d.dismiss();
  });
  await stale.click('#submit-order');
  const notice = stale.locator('.checkout-notice[data-pay-notice]');
  await expect(notice).toBeVisible();
  await expect(notice).toBeFocused();
  await expect(notice).toContainText('這筆訂單已付款');
  await expect(notice).toContainText(
    await p.evaluate(() => PT.getOrders()[0].id),
  );
  await expect(notice.getByText('查看我的訂單')).toHaveAttribute(
    'href',
    '../member/account.html#orders',
  );
  await expect(stale.locator('#submit-order')).toBeDisabled();
  await expect(stale.locator('#submit-order')).toHaveText('已付款');
  expect(dialogs).toBe(0);
  expect(
    await stale.evaluate(() => PT.getOrders().map((o) => o.paymentStatus)),
  ).toEqual(['已付款']);
});

test('AC-14 auth round trip', async ({ page }) => {
  await page.goto('pages/checkout/login.html');
  await page.getByRole('link', { name: '還沒有帳戶？建立帳戶' }).click();
  for (const next of [
    'checkout',
    'cart',
    'account',
    'https://evil.example/',
    'constructor',
  ]) {
    if (next !== 'checkout')
      await page.goto('pages/member/register.html?next=' + next);
    const safe = ['checkout', 'cart'].includes(next) ? next : 'account';
    const links = page.getByRole('link', { name: /返回登入/ });
    await expect(links).toHaveCount(2);
    for (const link of await links.all())
      await expect(link).toHaveAttribute(
        'href',
        new RegExp('login.html.*next=' + safe + '$'),
      );
    await links.first().click();
    await expect(
      page.getByRole('link', { name: '還沒有帳戶？建立帳戶' }),
    ).toHaveAttribute('href', new RegExp('register.html.*next=' + safe + '$'));
    expect(await page.evaluate(() => PT.member.nextUrl())).toMatch(
      new RegExp('/' + safe + '.html$'),
    );
    if (next === 'checkout') {
      await page.fill('#login-email', email);
      await page.fill('#login-password', 'x');
      await page.locator('#login-password').press('Enter');
      await expect(page).toHaveURL(/checkout\/checkout.html$/);
    }
  }
});
