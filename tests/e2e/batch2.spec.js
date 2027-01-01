import { submitPoint } from './submit-point.js';
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
});
for (const path of [
  'member/login',
  'member/register',
  'member/reset-password',
  'checkout/login',
]) {
  test('AC-01–03 ' + path, async ({ page, browserName }) => {
    await page.goto('pages/' + path + '.html');
    await expect(page.locator('main figure')).toHaveCount(0);
    const back = page.locator('.member-back,.checkout-back');
    for (const width of [375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      const form = page.locator('main form');
      const box = await form.boundingBox();
      expect(Math.abs(2 * box.x + box.width - width)).toBeLessThanOrEqual(2);
      expect(box.width).toBeLessThanOrEqual(488);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      const rect = await back.boundingBox();
      expect(rect.y + rect.height).toBeLessThanOrEqual(
        (await page.locator('main h1').boundingBox()).y,
      );
      for (const target of await page
        .locator('main a:visible, main button:visible, main input:visible')
        .all()) {
        const size = await target.boundingBox();
        expect(
          Math.min(size.height, size.width),
          await target.evaluate((el) => el.outerHTML),
        ).toBeGreaterThanOrEqual(44);
        expect(size.x).toBeGreaterThanOrEqual(0);
        expect(size.x + size.width).toBeLessThanOrEqual(width);
      }
    }
    expect(
      await page
        .locator('main input')
        .evaluateAll((inputs) =>
          inputs.every((i) => i.labels.length && i.autocomplete),
        ),
    ).toBe(true);
    // macOS WebKit 用 Option+Tab 巡覽連結。
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
    await page.keyboard.press(tab);
    await page.keyboard.press(tab);
    await expect(back).toBeFocused();
    expect(
      await back.evaluate(
        (a) =>
          a.matches(':focus-visible') &&
          getComputedStyle(a).outlineStyle !== 'none',
      ),
    ).toBe(true);
    const url = new URL(await back.getAttribute('href'), page.url()).href;
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(url);
  });
}

const email = 'synthetic@example.test';
const data = {
  reset: { email },
  profile: { name: 'Synthetic', phone: '0912345678', email },
  address: {
    name: 'Synthetic',
    phone: '0912345678',
    city: '臺北市',
    zip: '100',
    line: '合成測試路100號',
  },
};
for (const mode of ['disabled', 'blocked', 'delayed', 'get']) {
  test.describe(mode, () => {
    test.use({ javaScriptEnabled: mode !== 'disabled' });
    for (const [kind, values] of Object.entries(data)) {
      test('AC-04–05 ' + kind, async ({ page }) => {
        const reset = kind === 'reset',
          address = kind === 'address',
          delayed = mode === 'delayed';
        if (delayed && !reset)
          await page.addInitScript(() =>
            localStorage.setItem(
              'pt-user',
              JSON.stringify({
                name: 'Initial',
                email: 'initial@example.test',
              }),
            ),
          );
        if (mode === 'blocked' || mode === 'get')
          await page.route('**/*.js', (r) => r.abort());
        let release;
        const gate = new Promise((resolve) => {
          release = resolve;
        });
        const script = reset ? '**/member/auth.js' : '**/member/account.js';
        if (delayed)
          await page.route(script, async (r) => {
            await gate;
            await r.continue();
          });
        const pending = delayed ? page.waitForRequest(script) : null;
        await page.goto(
          'pages/member/' +
            (reset ? 'reset-password' : 'account') +
            '.html' +
            (address ? '#addresses' : ''),
          { waitUntil: delayed ? 'commit' : 'load' },
        );
        await pending;
        const form = page.locator('#' + kind + '-form');
        await expect(form).toHaveAttribute('method', 'dialog');
        await expect(form.locator('[name]')).toHaveCount(0);
        // Tabs require JS. Expose the existing panel without binding any handlers.
        if (address)
          await page
            .locator('#panel-addresses')
            .evaluate((el) => (el.hidden = false));
        if (mode === 'get') await form.evaluate((f) => (f.method = 'get'));
        const fields = Object.entries(values).map(([key, value]) => [
          page.locator('#' + kind + '-' + key),
          value,
          key,
        ]);
        for (const [field, value, key] of fields) {
          if (key === 'city') await field.selectOption(value);
          else await field.fill(value);
        }
        const submit = form.locator('[type=submit]');
        await expect(submit).toBeDisabled();
        const [x, y] = await submitPoint(submit);
        const state = () =>
          page.evaluate(() => [location.href, history.length, history.state]);
        const initial = await state();
        const events = [];
        page.on('request', (r) => {
          const url = new URL(r.url());
          // 字型可能在記錄期間才下載；網址含表單資料時仍要記錄
          if (
            (r.resourceType() === 'font' ||
              (r.resourceType() === 'stylesheet' &&
                url.origin === 'https://fonts.googleapis.com')) &&
            !Object.values(values).some((value) =>
              decodeURIComponent(url.href).includes(value),
            )
          )
            return;
          events.push(r.url());
        });
        page.on('framenavigated', (f) => events.push(f.url()));
        page.on('response', (r) => {
          if (r.status() === 405) events.push(405);
        });
        try {
          await page.mouse.click(x, y);
          await fields[0][0].press('Enter');
          await page.waitForTimeout(250); // eslint-disable-line no-restricted-properties -- 確認這段時間內沒有送出請求或換頁
          expect(events).toEqual([]);
          expect(await state()).toEqual(initial);
          for (const [field, value] of fields)
            await expect(field).toHaveValue(value);
        } finally {
          release();
        }
        if (!delayed) return;
        await page.waitForLoadState();
        for (const [field, value] of fields)
          await expect(field).toHaveValue(value);
        await submit.click();
        if (reset)
          await expect(page.locator('#reset-sent')).toHaveText(
            '密碼重設功能目前建置中，暫時無法發送重設信件。',
          );
        else if (address) {
          const list = page.locator('#address-list');
          await expect(list).toContainText(values.line);
          await list.locator('[data-edit]').click();
          await page.fill('#address-line', '合成測試路200號');
          await submit.click();
          await page.reload();
          await expect(list.locator('li')).toHaveCount(1);
          await expect(list).toContainText('合成測試路200號');
          await list.locator('[data-remove]').click();
          await expect(list.locator('li')).toHaveCount(0);
        } else {
          await expect(page.locator('#profile-status')).toContainText('已儲存');
          expect(
            await page.evaluate(() =>
              JSON.parse(localStorage.getItem('pt-user')),
            ),
          ).toMatchObject({ email, name: values.name });
          expect(
            await page.evaluate(
              (email) =>
                JSON.parse(localStorage.getItem('pt-members'))[email].phone,
              email,
            ),
          ).toBe(values.phone);
        }
      });
    }
  });
}

for (const width of [375, 1024, 1440]) {
  test('AC-03 auth links ' + width, async ({ page, browserName }) => {
    await page.setViewportSize({ width, height: 960 });
    let reference;
    for (const path of ['member/register', 'member/login', 'checkout/login']) {
      await page.mouse.move(0, 0);
      await page.goto('pages/' + path + '.html');
      const register = path === 'member/register';
      if (!register) {
        await expect(page.locator('body')).not.toContainText('示意登入');
        await expect(
          page.locator('.login-notice:not([data-current-user])'),
        ).toHaveCount(0);
        await expect(page.locator('.login-notice:visible')).toHaveCount(0);
      }
      const link = page.getByRole('link', {
        name: register ? '已有帳戶？返回登入' : '還沒有帳戶？建立帳戶',
        exact: true,
      });
      const read = () =>
        link.evaluate((a) => {
          const s = getComputedStyle(a);
          return [
            s.color,
            s.fontSize,
            s.fontWeight,
            s.lineHeight,
            s.letterSpacing,
            s.margin,
            s.padding,
            s.textDecoration,
            s.textUnderlineOffset,
            s.outline,
            s.outlineOffset,
            s.border,
            s.backgroundColor,
            s.boxShadow,
            s.height,
          ];
        });
      const box = await link.boundingBox();
      expect(Math.abs(2 * box.x + box.width - width)).toBeLessThanOrEqual(2);
      expect(box.height).toBeGreaterThanOrEqual(44);
      await expect(link).toHaveCSS('text-decoration-line', 'underline');
      const normal = await read();
      await link.hover();
      const hover = await read();
      expect(hover[0]).not.toBe(normal[0]);
      await page.mouse.move(0, 0);
      await page.locator('form [type=submit]').focus();
      await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
      await expect(link).toBeFocused();
      expect(
        await link.evaluate(
          (a) =>
            a.matches(':focus-visible') &&
            getComputedStyle(a).outlineStyle !== 'none',
        ),
      ).toBe(true);
      const states = [normal, hover, await read()];
      if (register) reference = states;
      else expect(states).toEqual(reference);
    }
  });
}

const second = 'other@example.test';
const injection = '"><img src=x onerror="window.injected=true">';
async function account(page, hash = '#addresses') {
  await page.goto('pages/member/login.html');
  await page.evaluate(
    ({ email, second, address, injection }) => {
      PT.store.set('pt-members', {
        [email]: { name: 'Synthetic', phone: address.phone },
        [second]: { name: 'Other', phone: '0987654321' },
      });
      PT.store.set('pt-addresses', {
        [email]: [
          { ...address, id: 'one', isDefault: true },
          { ...address, id: injection, line: injection, isDefault: false },
        ],
      });
      PT.signIn(email);
    },
    { email, second, address: data.address, injection },
  );
  await page.goto('pages/member/account.html' + hash);
}
const snapshot = (page) =>
  page.evaluate(() =>
    ['pt-members', 'pt-addresses', 'pt-user'].map((key) =>
      PT.store.get(key, null),
    ),
  );
async function failWrites(page, key) {
  await page.evaluate((key) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('測試', 'QuotaExceededError');
      write.call(this, k, v);
    };
    window.restoreWrites = () => {
      Storage.prototype.setItem = write;
    };
  }, key);
}
test('地址跳脫、改預設、刪除編輯中的預設地址與單筆遞補', async ({ page }) => {
  await account(page);
  const list = page.locator('#address-list');
  await expect(list).toContainText(injection);
  await expect(list.locator('img')).toHaveCount(0);
  expect(await page.evaluate(() => window.injected)).toBeFalsy();
  const edit = list.locator('[data-edit]').last();
  await expect(edit).toHaveAttribute('data-edit', injection);
  await edit.click();
  await expect(page.locator('#address-line')).toHaveValue(injection);
  await page.check('#address-default');
  await page.click('#address-form [type=submit]');
  expect((await snapshot(page))[1][email].map((a) => a.isDefault)).toEqual([
    false,
    true,
  ]);
  await edit.click();
  await list.locator('[data-remove]').last().click();
  await expect(page.locator('#address-form-title')).toHaveText('新增收件地址');
  await expect(page.locator('#address-line')).toHaveValue('');
  await edit.click();
  await expect(page.locator('#address-default')).toBeChecked();
  await page.uncheck('#address-default');
  await page.click('#address-form [type=submit]');
  expect((await snapshot(page))[1][email]).toEqual([
    { ...data.address, id: 'one', isDefault: true },
  ]);
});
for (const key of ['pt-members', 'pt-addresses', 'pt-user']) {
  test('個人資料寫入失敗 ' + key, async ({ page }) => {
    await account(page, '#profile');
    const before = await snapshot(page);
    await page.fill('#profile-name', 'Changed');
    await page.fill('#profile-email', 'changed@example.test');
    await failWrites(page, key);
    await page.click('#profile-form [type=submit]');
    await expect(page.locator('#profile-status')).toContainText('無法儲存');
    await expect(page.locator('#profile-name')).toHaveValue('Changed');
    await expect(page.locator('#profile-email')).toHaveValue(
      'changed@example.test',
    );
    await expect(page.locator('[data-greeting-name]')).toContainText(
      'Synthetic',
    );
    expect(await snapshot(page)).toEqual(before);
  });
}
for (const action of ['新增', '編輯', '刪除']) {
  test('地址寫入失敗 ' + action, async ({ page }) => {
    await account(page);
    const before = await snapshot(page);
    if (action === '新增') {
      for (const [key, value] of Object.entries(data.address)) {
        if (key === 'city') await page.selectOption('#address-city', value);
        else await page.fill('#address-' + key, value);
      }
    } else await page.click('[data-edit=one]');
    await page.fill('#address-line', '合成路三號');
    await failWrites(page, 'pt-addresses');
    const submit = page.locator('#address-form [type=submit]');
    if (action === '刪除') await page.click('[data-remove=one]');
    else await submit.click();
    await expect(page.locator('#address-status')).toContainText('無法');
    await expect(page.locator('#address-line')).toHaveValue('合成路三號');
    expect(await snapshot(page)).toEqual(before);
    await page.evaluate(() => window.restoreWrites());
    await submit.click();
    const saved = (await snapshot(page))[1][email];
    expect(saved).toHaveLength(action === '新增' ? 3 : 2);
    expect(saved[action === '新增' ? 2 : 0].line).toBe('合成路三號');
  });
}
async function expectOther(page) {
  await expect(page.locator('#profile-email')).toHaveValue(second);
  await expect(page.locator('#profile-name')).toHaveValue('Other');
  await expect(page.locator('#profile-phone')).toHaveValue('0987654321');
  await expect(page.locator('#address-line')).toHaveValue('');
  await expect(page.locator('[data-edit]')).toHaveCount(0);
  await expect(page.locator('#address-form-title')).toHaveText('新增收件地址');
}
test('換帳號上一頁及重新整理只回填目前會員', async ({ page }) => {
  await account(page, '#profile');
  await page.fill('#profile-name', 'Draft');
  await page.goto('pages/member/login.html');
  await page.evaluate((email) => {
    PT.store.remove('pt-user');
    PT.signIn(email);
  }, second);
  await page.goBack();
  await expectOther(page);
  await page.click('#profile-form [type=submit]');
  expect((await snapshot(page))[2].email).toBe(second);
  await page.fill('#profile-name', 'Draft');
  await page.reload();
  await expectOther(page);
});
for (const cross of [false, true]) {
  test(
    (cross ? '跨分頁' : '同頁') + '編輯時換帳號與登出',
    async ({ page, context }) => {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await account(page);
      const source = cross ? await context.newPage() : page;
      if (cross) await source.goto('pages/member/login.html');
      await page.click('[data-edit=one]');
      await source.evaluate((email) => PT.signIn(email), second);
      await expectOther(page);
      await source.evaluate((email) => PT.signIn(email), email);
      await page.click('[data-edit=one]');
      await source.evaluate(() => PT.store.remove('pt-user'));
      await expect(page).toHaveURL(/login.html/);
      expect(errors).toEqual([]);
    },
  );
}
test('通知抵達前儲存地址也須核對會員', async ({ page, context }) => {
  await page.addInitScript(() => {
    window.addEventListener('storage', (event) => {
      if (event.key === 'pt-user') event.stopImmediatePropagation();
    });
  });
  await account(page);
  const other = await context.newPage();
  await other.goto('pages/member/login.html');
  await page.click('[data-edit=one]');
  const before = await snapshot(page);
  await other.evaluate((email) => PT.signIn(email), second);
  expect((await snapshot(page))[2].email).toBe(second);
  await expect(page.locator('#address-form-title')).toHaveText('編輯收件地址');
  await expect(page.locator('#address-line')).toHaveValue(data.address.line);
  await page.fill('#address-line', '合成路拒寫測試號');
  await page.click('#address-form [type=submit]');
  expect((await snapshot(page))[1]).toEqual(before[1]);
  await expect(page.locator('#address-status')).toContainText('會員');
  await expectOther(page);
});

test('重設信箱在上一頁、重新整理與快取還原時重新讀取', async ({ page }) => {
  await account(page);
  await page.goto('pages/member/reset-password.html');
  const field = page.locator('#reset-email');
  await expect(field).toHaveValue(email);
  await page.goto('pages/member/login.html');
  await page.evaluate((email) => PT.signIn(email), second);
  await page.goBack();
  await expect(field).toHaveValue(second);
  await field.fill(email);
  await page.reload();
  await expect(field).toHaveValue(second);
  await field.fill(email);
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent('pageshow', { persisted: true }),
    ),
  );
  await expect(field).toHaveValue(second);
});

test('會員中心快取還原清除未儲存個資與編輯狀態', async ({ page }) => {
  await account(page, '#profile');
  await page.fill('#profile-name', 'Draft');
  await page.click('#tab-addresses');
  await page.click('[data-edit=one]');
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent('pageshow', { persisted: true }),
    ),
  );
  await expect(page.locator('#profile-name')).toHaveValue('Synthetic');
  await expect(page.locator('#address-line')).toHaveValue('');
  await expect(page.locator('#address-form-title')).toHaveText('新增收件地址');
});
