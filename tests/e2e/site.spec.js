import { measureField } from './ux-helpers.js';
import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('pt-intro-seen', '1'));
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
  const first = p.locator('.mobile-menu__brand');
  const last = p.locator('.mobile-menu__social a').last();
  const items = await p
    .locator('#mobile-menu :is(a[href],button):visible')
    .all();
  await first.focus();
  for (const item of items) {
    await expect(item).toBeFocused();
    await p.keyboard.press('Tab');
  }
  await expect(first).toBeFocused();
  for (const item of items.reverse()) {
    await p.keyboard.press('Shift+Tab');
    await expect(item).toBeFocused();
  }
  await p.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();
  await p.keyboard.press('Tab');
  await expect(first).toBeFocused();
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
  // 首屏穩定後預載同源 3D iframe；CI 以 SwiftShader 繪圖會佔住同一個主執行緒 7～8 秒，
  // 點擊與之競速而逾時。這裡只測購物流程，3D 由 showcase.spec.js 涵蓋
  await p.route(/\/viewer\.html/, (r) => r.abort());
  await p.goto('pages/shop/product-lazy-day.html');
  await p.click('.purchase-trigger');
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
test('reset validates email and reports unavailable service', async ({
  page,
}) => {
  await page.goto('pages/member/reset-password.html');
  await page.fill('#reset-email', 'invalid');
  await page.press('#reset-email', 'Enter');
  await expect(page.locator('#reset-email-error')).toBeVisible();
  await expect(page.locator('#reset-email')).toBeFocused();
  await page.fill('#reset-email', 'demo@example.test');
  await page.locator('#reset-email').press('Enter');
  await expect(page.locator('#reset-sent')).toHaveText(
    '密碼重設功能目前建置中，暫時無法發送重設信件。',
  );
  await expect(page.locator('#reset-title')).toBeFocused();
  await expect(page.locator('#reset-sent')).toHaveAttribute('role', 'status');
  await expect(page.locator('main')).not.toContainText(
    /模擬|示意|測試|Check Your Inbox|已寄出|demo@example/,
  );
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

for (const path of [
  './',
  'pages/shop/product-lazy-day.html',
  'pages/shop/cart.html',
  'pages/member/account.html',
]) {
  for (const [width, height] of [
    [375, 812],
    [390, 844],
    [812, 375],
  ]) {
    test(`mobile menu alignment ${path} ${width}x${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.route(/\/viewer\.html/, (route) => route.abort());
      if (path.endsWith('account.html')) {
        await page.addInitScript(() => {
          localStorage.setItem(
            'pt-user',
            JSON.stringify({ email: 'demo@example.test', name: '王小美' }),
          );
        });
      }
      await page.goto(path);
      await expect(page).toHaveURL(path);
      await expect(page.locator('.mobile-menu__close')).toBeAttached();
      await expect(page.locator('.header-brand-mark')).toBeVisible();
      await page.mouse.move(0, 0);
      for (const reduced of [false, true]) {
        await page.emulateMedia({
          reducedMotion: reduced ? 'reduce' : 'no-preference',
        });
        const result = await page.evaluate(async () => {
          const menu = document.querySelector('#mobile-menu');
          const pair = (selectors) =>
            selectors.map((selector) => document.querySelector(selector));
          const header = pair(['.header-brand-mark', '.menu-toggle']);
          const overlay = pair([
            '.mobile-menu__brand img',
            '.mobile-menu__close',
          ]);
          await Promise.all([header[0].decode(), overlay[0].decode()]);
          const bounds = (node) => {
            const { left, right, top, bottom, width, height } =
              node.getBoundingClientRect();
            return [
              left,
              right,
              top,
              bottom,
              left + width / 2,
              top + height / 2,
            ];
          };
          const baseline = header.map(bounds);
          let maxDelta = 0;
          const verify = (nodes) =>
            nodes.forEach((node) => {
              const rect = bounds(node);
              const style = getComputedStyle(node);
              if (
                style.visibility !== 'visible' ||
                +style.opacity === 0 ||
                !node.getClientRects().length ||
                !node.contains(document.elementFromPoint(rect[4], rect[5]))
              )
                throw Error('Invisible ' + node.className);
            });
          const measure = (nodes) =>
            nodes.forEach((node, i) =>
              bounds(node).forEach((value, j) => {
                maxDelta = Math.max(maxDelta, Math.abs(value - baseline[i][j]));
              }),
            );
          verify(header);
          const brand = menu.querySelector('.mobile-menu__brand');
          const transition = async (open) => {
            (open ? header : overlay)[1].click();
            if (open) {
              while (!menu.classList.contains('is-open'))
                await new Promise(requestAnimationFrame);
            }
            const slide = menu
              .getAnimations()
              .find((a) => a.transitionProperty === 'transform');
            let sample = null;
            if (slide) {
              // Seek the real CSS transition while the whole logo is on screen.
              // A busy browser can skip most of a 300 ms transition between paints.
              slide.pause();
              slide.currentTime = open ? 150 : 75;
              const x = menu.getBoundingClientRect().left;
              if (x <= 1 || x >= innerWidth - baseline[0][1])
                throw Error('Expected a visible intermediate frame at ' + x);
              verify([overlay[0]]);
              for (const node of [menu, brand, overlay[0]]) {
                const style = getComputedStyle(node);
                if (style.visibility !== 'visible' || +style.opacity !== 1)
                  throw Error('Invisible during slide: ' + node.className);
              }
              const dx = bounds(overlay[0])[0] - baseline[0][0];
              if (Math.abs(dx - x) > 1)
                throw Error('Logo displacement ' + dx + ' panel ' + x);
              slide.currentTime += 35;
              const next = menu.getBoundingClientRect().left;
              if (open ? next >= x : next <= x)
                throw Error('Wrong slide direction ' + x + ' to ' + next);
              sample = { x, dx, next };
              slide.play();
            }
            if (open) {
              if (slide) await slide.finished;
              verify(overlay);
              measure(overlay);
              const height = brand.getBoundingClientRect().height;
              if (height < 44)
                throw Error('Menu logo link below 44px: ' + height);
            } else {
              while (!menu.hidden) await new Promise(requestAnimationFrame);
              verify(header);
              measure(header);
            }
            return sample;
          };
          const opening = await transition(true);
          const closing = await transition(false);
          return { baseline, maxDelta, opening, closing };
        });
        expect(result.maxDelta, JSON.stringify(result)).toBeLessThanOrEqual(1);
        for (const sample of [result.opening, result.closing]) {
          if (reduced) expect(sample).toBeNull();
          else expect(sample).not.toBeNull();
        }
      }
    });
  }
}

test.describe('home logo navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route(/\/viewer\.html/, (route) => route.abort());
    await page.addInitScript(() => {
      window.documentId = crypto.randomUUID();
    });
  });

  async function clickLogo(page, selector) {
    const documentId = () => page.evaluate(() => window.documentId);
    const id = await documentId();
    expect(id).toBeTruthy();
    if (selector === '.mobile-menu__brand')
      await page.locator('.menu-toggle').click();
    await page.locator(selector).click();
    await page.waitForFunction(
      (previous) => window.documentId && window.documentId !== previous,
      id,
    );
    await expect(page).toHaveURL('index.html');
    await page.waitForLoadState('load');
    // Check again after layout, font loading and browser scroll restoration.
    const positions = await page.evaluate(async () => {
      await document.fonts.ready;
      const samples = [scrollY];
      for (let i = 0; i < 4; i++) {
        await new Promise(requestAnimationFrame);
        samples.push(scrollY);
      }
      return samples;
    });
    expect(positions).toEqual([0, 0, 0, 0, 0]);
  }

  test('desktop header and footer reload while section links stay local', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('index.html');
    const id = await page.evaluate(() => window.documentId);
    for (const hash of ['#brand-story', '#home-hero']) {
      await page.locator('.section-nav a[href="' + hash + '"]').click();
      await expect(page).toHaveURL('index.html' + hash);
      expect(await page.evaluate(() => window.documentId)).toBe(id);
    }
    await clickLogo(page, '.footer-brand-link');
    await page.locator('.header-brand-link').focus();
    await page.evaluate(() =>
      window.scrollTo({ top: 900, behavior: 'instant' }),
    );
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
    await clickLogo(page, '.header-brand-link');
  });

  test('root and repeated clicks on scrolled index.html', async ({ page }) => {
    await page.goto('./');
    await clickLogo(page, '.header-brand-link');
    for (const selector of [
      '.header-brand-link',
      '.header-brand-link',
      '.mobile-menu__brand',
      '.footer-brand-link',
    ]) {
      await page.evaluate(() =>
        window.scrollTo({ top: 900, behavior: 'instant' }),
      );
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
      await clickLogo(page, selector);
    }
  });

  for (const path of [
    'index.html#brand-story',
    'index.html#home-hero',
    'pages/shop/product-lazy-day.html',
    'pages/shop/cart.html',
    'pages/member/account.html',
  ]) {
    test(path, async ({ page }) => {
      if (path.endsWith('account.html')) {
        await page.addInitScript(() =>
          localStorage.setItem(
            'pt-user',
            JSON.stringify({ email: 'demo@example.test', name: '王小美' }),
          ),
        );
      }
      const selectors = ['.header-brand-link', '.mobile-menu__brand'];
      if (path.endsWith('product-lazy-day.html'))
        selectors.push('.footer-brand-link');
      for (const selector of selectors) {
        await page.goto(path);
        await expect(page).toHaveURL(path);
        await clickLogo(page, selector);
      }
    });
  }
});
