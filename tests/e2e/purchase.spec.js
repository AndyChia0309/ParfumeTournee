import { test, expect } from '@playwright/test';
const product = 'pages/shop/product-lazy-day.html';
test.use({ reducedMotion: 'reduce' });
test.beforeEach(async ({ page }) => {
  await page.route(/\/viewer\.html/, (r) => r.abort());
  await page.route('https://**', (r) => r.abort());
});
for (const [width, height] of [
  [1920, 1080],
  [1280, 720],
  [1280, 550],
  [1024, 768],
  [1023, 768],
  [768, 1024],
  [390, 844],
  [812, 375],
  [375, 812],
]) {
  test('AC-01–05,07 ' + width + 'x' + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(product);
    const desktop = width >= 1024;
    // 平板沿用桌機的右欄排列，矮橫向手機除外。
    const twoColumn = desktop || (width >= 768 && height > 540);
    const trigger = page.locator('.purchase-trigger');
    await expect(
      page.locator(
        '#buy,main [data-product-form],.product-hero-cta,a[href="#buy"]',
      ),
    ).toHaveCount(0);
    await expect(page.locator('#product-hero')).not.toContainText('立即選購');
    for (const id of [
      'brand-film',
      'scent-notes',
      'product-showcase',
      'fragrance-profile',
      'fragrance-guide',
      'reviews',
    ]) {
      await expect(page.locator('#' + id)).toBeVisible();
      await expect(
        page.locator('.section-nav-list a[href="#' + id + '"]'),
      ).toHaveCount(1);
    }
    await expect(trigger).toHaveAccessibleName('立即選購');
    await expect(trigger.locator('svg')).toBeVisible();
    await expect(trigger.locator('span')).toBeVisible({ visible: desktop });
    await expect(trigger).toHaveCSS('position', 'fixed');
    const rect = await trigger.boundingBox();
    expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(44);
    expect(rect.x + rect.width).toBeGreaterThan(width - 50);
    expect(rect.y + rect.height).toBeGreaterThan(height - 50);
    const ratio = await trigger.evaluate((el) => {
      const luminance = (color) =>
        color
          .match(/\d+/g)
          .slice(0, 3)
          .reduce((sum, c, i) => {
            const n = Number(c) / 255;
            return (
              sum +
              [0.2126, 0.7152, 0.0722][i] *
                (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
            );
          }, 0);
      const style = getComputedStyle(el);
      return (
        (luminance(style.color) + 0.05) /
        (luminance(style.backgroundColor) + 0.05)
      );
    });
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const copyright = await page.locator('.footer-copyright').boundingBox();
    expect(copyright.y + copyright.height).toBeLessThanOrEqual(rect.y + 1);
    await page.evaluate(() => scrollTo(0, 320));
    const position = await page.evaluate(() => scrollY);
    await trigger.click();
    await expect(page).toHaveURL(product);
    await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
    await expect(page.locator('.purchase-close')).toBeFocused();
    expect(
      await page
        .locator('.product-heading')
        .evaluate(
          (el) =>
            el.lastElementChild.getBoundingClientRect().top -
            el.firstElementChild.getBoundingClientRect().bottom,
        ),
    ).toBeGreaterThanOrEqual(twoColumn ? 15 : height <= 540 ? 2 : 7);
    // 手機的標題列在捲動區外，平板與桌機的商品名稱在右欄。
    if (twoColumn) {
      await expect(
        page.locator('.product-details > .product-heading + .product-price'),
      ).toBeVisible();
    } else {
      const headerBox = await page.locator('.purchase-header').boundingBox();
      const headingBox = await page.locator('.product-heading').boundingBox();
      const closeBox = await page.locator('.purchase-close').boundingBox();
      const scrollBox = await page.locator('.purchase-scroll').boundingBox();
      expect(headingBox.x + headingBox.width).toBeLessThan(closeBox.x);
      expect(scrollBox.y).toBeGreaterThanOrEqual(
        headerBox.y + headerBox.height - 1,
      );
    }
    await expect(page.locator('.purchase-dialog .product-heading')).toHaveCount(
      1,
    );
    const dialog = page.locator('.purchase-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleName('白日慵懶');
    const box = await dialog.boundingBox();
    expect(Math.abs(box.x * 2 + box.width - width)).toBeLessThan(2);
    expect(Math.abs(box.y * 2 + box.height - height)).toBeLessThan(2);
    await expect(page.locator('.product-price .field-label')).toBeVisible({
      visible: !twoColumn,
    });
    // 價格下方的分隔線只在手機與平板顯示。
    await expect(page.locator('.product-price')).toHaveCSS(
      'border-bottom-width',
      desktop ? '0px' : '1px',
    );
    if (twoColumn) {
      const x = async (selector) =>
        Math.round((await page.locator(selector).boundingBox()).x);
      const left = await x('.product-description');
      let above = 0;
      for (const selector of [
        '[data-product-amount]',
        '.size-options',
        '.product-quantity [data-stepper]',
        '.add-to-cart',
      ]) {
        expect(await x(selector)).toBe(left);
        const { y } = await page.locator(selector).boundingBox();
        expect(y).toBeGreaterThan(above);
        above = y;
      }
      await expect(
        page.locator(
          '.product-details > .product-price + .product-description',
        ),
      ).toBeVisible();
      await expect(page.locator('.product-price')).toHaveCount(1);
    }
    const gallery = await page.locator('.product-gallery').boundingBox();
    if (twoColumn)
      expect(gallery.x + gallery.width).toBeLessThan(
        (await page.locator('.product-details').boundingBox()).x,
      );
    if (height === 550 || width < 720 || height < 400)
      expect(
        await page
          .locator(twoColumn ? '.purchase-scroll' : '.purchase-story')
          .evaluate((el) => el.scrollHeight > el.clientHeight),
      ).toBe(true);
    await expect(page.locator('.product-thumb')).toHaveCount(5);
    await expect(page.locator('#product-title')).toHaveText('白日慵懶');
    await expect(page.locator('.product-tagline')).toContainText('白日的香水');
    expect(
      await page.evaluate(() =>
        [
          document.documentElement,
          document.querySelector('.purchase-scroll'),
          document.querySelector('.purchase-story'),
        ].every((el) => el.scrollWidth <= el.clientWidth),
      ),
    ).toBe(true);
    await page.locator('.add-to-cart').click({ trial: true });
    await expect(page.locator('.add-to-cart')).toBeInViewport({ ratio: 0.99 });
    await expect(page.locator('.purchase-close')).toBeInViewport({
      ratio: 1,
    });
    await page.click('.purchase-close');
    await expect(trigger).toBeFocused();
    await expect(page).toHaveURL(product);
    expect(await page.evaluate(() => scrollY)).toBe(position);
  });
}
for (const width of [390, 1280])
  test(
    'AC-04 鎖定背景、焦點循環、關閉與減少動態 ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(product);
      const trigger = page.locator('.purchase-trigger');
      const dialog = page.locator('.purchase-dialog');
      for (const method of ['Escape', 'backdrop', 'close']) {
        await trigger.click();
        await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
        await expect(dialog).toHaveCSS('animation-name', 'none');
        await expect(page.locator('.purchase-close')).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(page.locator('.add-to-cart')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator('.purchase-close')).toBeFocused();
        if (method === 'Escape') await page.keyboard.press(method);
        else if (method === 'backdrop') {
          // 剛打開的 500ms 內不收點擊，避免連點誤關
          await expect(dialog).not.toHaveClass(/is-opening/);
          await page.mouse.click(4, 4);
        } else await page.click('.purchase-close');
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
        await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
      }
    },
  );
test('AC-03,05,06 桌機與手機共用圖庫、價格、庫存和購物車', async ({ page }) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(product);
    await page.click('.purchase-trigger');
    const form = page.locator('[data-product-form]');
    await expect(form.locator('[data-product-amount]')).toHaveText('NT$ 999');
    await form.locator('[value="100ml"]').check();
    await expect(form.locator('[data-product-amount]')).toHaveText('NT$ 1,599');
    for (let i = 1; i <= 4; i++) {
      await page.locator('.product-thumb').nth(i).click();
      await expect(page.locator('[data-gallery-main-source]')).toHaveAttribute(
        'srcset',
        new RegExp('product-' + i + '.avif$'),
      );
      await expect
        .poll(() =>
          page
            .locator('[data-gallery-main]')
            .evaluate((el) => el.complete && el.naturalWidth && el.currentSrc),
        )
        .toMatch(new RegExp('product-' + i + '.avif$'));
    }
    const plus = form.locator('[data-step="1"]');
    const max = width === 1280 ? 10 : 8;
    for (let i = 1; i < max; i++) await plus.click();
    await expect(plus).toBeDisabled();
    await expect(form.locator('[data-qty]')).toHaveText(String(max));
    if (width === 1280)
      for (let i = 0; i < 8; i++)
        await form.locator('[data-step="-1"]').click();
    await form.locator('.add-to-cart').click();
    await expect(page.locator('.purchase-dialog')).toBeHidden();
    await expect(page.locator('#cart-drawer-title')).toHaveText('已加入購物車');
    await expect(page.locator('[data-drawer-announcer]')).toContainText(
      '已加入 白日慵懶 100 ml',
    );
    // 徽章計算品項數，同一容量合併後仍是一項。
    await expect(page.locator('[data-cart-badge]').first()).toHaveText('1');
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem('pt-cart'))),
    ).toMatchObject([
      { id: 'lazy-day-100ml', qty: width === 1280 ? 2 : 10, price: 1599 },
    ]);
    await page.click('.cart-drawer__close');
    await expect(page.locator('.purchase-trigger')).toBeFocused();
    await page.click('[data-cart-link]');
    await expect(page.locator('[data-cart-drawer]')).toBeVisible();
    await page.click('.cart-drawer__close');
  }
  await page.click('.purchase-trigger');
  await page.click('.add-to-cart');
  await expect(page.locator('[data-qty-hint]')).toContainText('已達');
  await page.click('.purchase-close');
  await expect(page.locator('[data-cart-badge]').first()).toHaveText('1');
});

test('AC-05,07 空車選購、旋轉與矮視窗抽屜', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(product);
  await page.click('[data-cart-link]');
  await page.click('[data-drawer-shop]');
  await page.locator('.product-thumb').last().click();
  await page.locator('[value="100ml"]').check();
  await page.locator('.product-content [data-step="1"]').click();
  for (const [width, height] of [
    [768, 1024],
    [1280, 720],
    [812, 375],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page).toHaveURL(product);
    await expect(page.locator('.purchase-close')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.product-thumb').last()).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(
      page.locator(
        width >= 1024 || height > 540
          ? '.product-details [data-product-amount]'
          : '.purchase-controls [data-product-amount]',
      ),
    ).toHaveText('NT$ 1,599');
    await expect(page.locator('.product-content [data-qty]')).toHaveText('2');
    await expect(
      page.locator(
        (width >= 1024 || height > 540
          ? '.product-details'
          : '.purchase-header') + ' > .product-heading',
      ),
    ).toBeVisible();
  }
  await page.click('.add-to-cart');
  await expect(page.locator('.cart-drawer-root')).toHaveClass(/is-open/);
  await expect(page.locator('[data-drawer-list]')).toBeInViewport();
  await page.locator('[data-drawer-checkout]').click({ trial: true });
  await expect(page.locator('[data-drawer-checkout]')).toBeInViewport({
    ratio: 0.99,
  });
  await page.click('.cart-drawer__close');
  await expect(page.locator('.purchase-trigger')).toBeFocused();
});
test('AC-05 其他頁空車連結支援子路徑', async ({ page }) => {
  await page.goto('./');
  await page.click('[data-cart-link]');
  await page.click('[data-drawer-shop]');
  await expect(page).toHaveURL(product);
  await expect(page.locator('.purchase-close')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.purchase-trigger')).toBeFocused();
});

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [767, 800],
  [568, 320],
  [812, 375],
]) {
  test('AC-05,07 固定選購操作 ' + width + 'x' + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(product);
    await page.click('.purchase-trigger');
    await page.evaluate(() => document.fonts.ready);
    const story = page.locator('.purchase-story');
    const price = page.locator('.product-price');
    await expect(price).toHaveCount(1);
    await expect(price).toHaveAttribute('aria-live', 'polite');
    await expect(price.locator('.field-label')).toHaveText('價格');
    await expect(price).toHaveCSS('border-bottom-width', '1px');
    const amount = page.locator('[data-product-amount]');
    await expect(amount).toHaveText('NT$ 999');
    const controls = [
      '.purchase-controls .product-price',
      '.size-options',
      '.product-quantity [data-stepper]',
      '.add-to-cart',
      '.purchase-close',
    ];
    const coordinates = () =>
      Promise.all(
        controls.map((selector) => page.locator(selector).boundingBox()),
      );
    const initial = await coordinates();
    const label = await page.locator('.product-size legend').boundingBox();
    const [priceBox, sizeBox, qtyBox, addBox] = initial;
    // 三列由上而下：價格、容量與數量同列、全寬加入購物車。
    expect(priceBox.x).toBeCloseTo(label.x, 0);
    expect(priceBox.y + priceBox.height).toBeLessThanOrEqual(label.y);
    expect(qtyBox.y).toBeCloseTo(sizeBox.y, 0);
    expect(qtyBox.x).toBeGreaterThan(sizeBox.x + sizeBox.width);
    expect(addBox.y).toBeGreaterThanOrEqual(sizeBox.y + sizeBox.height);
    expect(addBox.x).toBeCloseTo(sizeBox.x, 0);
    expect(addBox.x + addBox.width).toBeCloseTo(qtyBox.x + qtyBox.width, 0);
    expect(priceBox.width).toBeCloseTo(addBox.width, 0);
    // 矮橫向的操作區在圖文右側，其餘在下方。
    const sideDock = height <= 540;
    const storyBox = await story.boundingBox();
    if (sideDock)
      expect(priceBox.x).toBeGreaterThanOrEqual(storyBox.x + storyBox.width);
    else
      expect(priceBox.y).toBeGreaterThanOrEqual(storyBox.y + storyBox.height);
    expect(
      await page
        .locator('.purchase-controls')
        .evaluate((el) => el.scrollHeight <= el.clientHeight),
    ).toBe(true);
    expect(
      await page
        .locator('.size-option span')
        .evaluateAll((els) =>
          els.every(
            (el) => el.scrollWidth <= el.clientWidth && el.offsetHeight === 44,
          ),
        ),
    ).toBe(true);

    for (const fraction of [0, 0.5, 1]) {
      const offset = await story.evaluate((el, ratio) => {
        const distance = el.scrollHeight - el.clientHeight;
        el.scrollTop = distance * ratio;
        return [el.scrollTop, distance];
      }, fraction);
      expect(offset[1]).toBeGreaterThan(0);
      expect(Math.abs(offset[0] - offset[1] * fraction)).toBeLessThanOrEqual(1);
      expect(await coordinates()).toEqual(initial);
      for (const selector of controls)
        await expect(page.locator(selector)).toBeInViewport({ ratio: 0.99 });
      await page
        .locator(fraction === 0.5 ? '[value="50ml"]' : '[value="100ml"]')
        .check();
      await expect(amount).toHaveText(
        fraction === 0.5 ? 'NT$ 999' : 'NT$ 1,599',
      );
      await page.locator('.product-quantity [data-step="1"]').click();
      await page.locator('.product-quantity [data-step="-1"]').click();
      await page.locator('.add-to-cart').click({ trial: true });
      await page.locator('.purchase-close').click({ trial: true });
      expect(await coordinates()).toEqual(initial);
      expect(await story.evaluate((el) => el.scrollTop)).toBe(offset[0]);
    }
    const text = await page.locator('.product-text').boundingBox();
    expect(text.y + text.height).toBeLessThanOrEqual(
      storyBox.y + storyBox.height,
    );
    expect(text.y + text.height).toBeGreaterThan(storyBox.y);
    await page.click('.add-to-cart');
    await expect(page.locator('#cart-drawer-title')).toHaveText('已加入購物車');
  });
}

const cart = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('pt-cart') || '[]'));
for (const [width, height] of [
  [1280, 720],
  [390, 844],
])
  test('連點不會誤關彈窗、誤加購或誤關抽屜 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(product);
    const dialog = page.locator('.purchase-dialog');
    // 手機的購物袋按鈕與彈窗的「加入購物車」重疊，第二下不可算成加購。
    await page.dblclick('.purchase-trigger', { delay: 10 });
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toHaveClass(/is-opening/);
    await expect(dialog).toBeVisible();
    expect(await cart(page)).toEqual([]);
    await page.dblclick('.add-to-cart', { delay: 10 });
    const drawer = page.locator('.cart-drawer-root');
    await expect(drawer).toHaveClass(/is-open(\s|$)/);
    await expect(drawer).not.toHaveClass(/is-opening/);
    await expect(drawer).toHaveClass(/is-open(\s|$)/);
    await expect(page).toHaveURL(product);
    expect(await cart(page)).toMatchObject([{ qty: 1 }]);
  });
test('從彈窗內拖曳到遮罩放開不會關閉', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(product);
  await page.click('.purchase-trigger');
  const dialog = page.locator('.purchase-dialog');
  await expect(dialog).not.toHaveClass(/is-opening/);
  const text = await page.locator('.product-tagline').boundingBox();
  await page.mouse.move(text.x + 20, text.y + 8);
  await page.mouse.down();
  await page.mouse.move(1270, 300, { steps: 4 });
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  await page.mouse.click(1270, 300);
  await expect(dialog).toBeHidden();
});
// 1024×768 放大 200% 等於 512×384；320×256 對應 WCAG 1.4.10 的 400% 重排。
for (const [width, height] of [
  [512, 384],
  [480, 320],
  [320, 256],
  [640, 360],
  [640, 275],
])
  test(
    'AC-07 放大後的矮視窗可讀完 ' + width + 'x' + height,
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(product);
      await page.click('.purchase-trigger');
      for (const selector of [
        '.product-thumb:last-child',
        '.product-text',
        '.size-options',
        '.product-quantity [data-stepper]',
        '.add-to-cart',
      ]) {
        const target = page.locator(selector).last();
        await target.evaluate((el) =>
          el.scrollIntoView({ block: 'end', behavior: 'instant' }),
        );
        // 以捲動容器裁切後的可見高度為準，不能只剩一條縫。
        expect(
          await target.evaluate((el) => {
            const box = el.getBoundingClientRect();
            let top = Math.max(0, box.top);
            let bottom = Math.min(innerHeight, box.bottom);
            for (let p = el.parentElement; p; p = p.parentElement) {
              if (getComputedStyle(p).overflowY === 'visible') continue;
              top = Math.max(top, p.getBoundingClientRect().top);
              bottom = Math.min(bottom, p.getBoundingClientRect().bottom);
            }
            return bottom - top >= Math.min(box.height, 44) - 1;
          }),
          selector,
        ).toBe(true);
      }
      await page.locator('.add-to-cart').click({ trial: true });
      await expect(page.locator('.purchase-close')).toBeInViewport({
        ratio: 1,
      });
      expect(
        await page
          .locator('.purchase-dialog')
          .evaluate((el) =>
            [
              el,
              ...el.querySelectorAll('.purchase-scroll, .purchase-story'),
            ].every((e) => e.scrollWidth <= e.clientWidth),
          ),
      ).toBe(true);
    },
  );
test('儲存失敗時徽章不變，重新開啟會清掉舊提示', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (window.full && key === 'pt-cart')
        throw new DOMException('full', 'QuotaExceededError');
      return set.call(this, key, value);
    };
  });
  await page.goto(product);
  await page.evaluate(() => (window.full = true));
  await page.click('.purchase-trigger');
  await page.click('.add-to-cart');
  await expect(page.locator('.purchase-dialog')).toBeVisible();
  await expect(page.locator('[data-qty-hint]')).toContainText('無法儲存');
  await expect(page.locator('[data-cart-badge]').first()).toBeHidden();
  await page.keyboard.press('Escape');
  await page.evaluate(() => (window.full = false));
  await page.click('.purchase-trigger');
  await expect(page.locator('[data-qty-hint]')).toBeEmpty();
  await page.click('.add-to-cart');
  // 抽屜內改數量存不進去時，要說明而不是宣告成功。
  await page.evaluate(() => (window.full = true));
  await page.click('.cart-drawer [data-step="1"]');
  await expect(page.locator('[data-drawer-error]')).toContainText('無法儲存');
  await expect(page.locator('.cart-drawer [data-qty]')).toHaveText('1');
});
test('同頁網址改成 #purchase 也會開啟，上一頁回到原頁', async ({ page }) => {
  await page.goto('./');
  await page.goto(product);
  await page.evaluate(() => location.assign('#purchase'));
  await expect(page.locator('.purchase-dialog')).toBeVisible();
  await expect(page).toHaveURL(product);
  await page.goto('./');
  await page.goto(product + '#purchase');
  await expect(page.locator('.purchase-close')).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(/ParfumeTournee\/$/);
});
test('抽屜減量後可再加購的數量會更新', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('pt-cart'))
      localStorage.setItem(
        'pt-cart',
        JSON.stringify([{ id: 'lazy-day-50ml', qty: 10 }]),
      );
  });
  await page.goto(product);
  await page.click('.purchase-trigger');
  await expect(page.locator('[data-qty-hint]')).toContainText('已達');
  await page.keyboard.press('Escape');
  await page.click('[data-cart-link]');
  for (let i = 0; i < 2; i++) await page.click('.cart-drawer [data-step="-1"]');
  await page.click('.cart-drawer__close');
  await page.click('.purchase-trigger');
  await expect(page.locator('[data-qty-hint]')).toBeEmpty();
  const plus = page.locator('.product-content [data-step="1"]');
  await plus.click();
  await expect(page.locator('.product-content [data-qty]')).toHaveText('2');
  await expect(plus).toHaveAttribute('aria-disabled', 'true');
});

for (const reducedMotion of ['reduce', 'no-preference']) {
  test('選購與購物車關閉鈕一致 ' + reducedMotion, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto(product);
    async function states(button) {
      await expect(button).toBeFocused();
      await page.mouse.move(1, 1);
      await page.keyboard.press('ArrowRight');
      await expect(button).toHaveCSS('outline-style', 'solid');
      const read = () =>
        button.evaluate((el) => {
          const svg = el.querySelector('svg');
          const s = getComputedStyle(el);
          const icon = getComputedStyle(svg);
          return [
            svg.outerHTML,
            icon.width,
            icon.height,
            s.width,
            s.height,
            s.color,
            s.backgroundColor,
            s.border,
            s.borderRadius,
            s.outline,
            s.outlineOffset,
            s.transition,
          ];
        });
      const focus = await read();
      await button.hover();
      await button.evaluate((el) =>
        Promise.all(el.getAnimations().map((a) => a.finished)),
      );
      const hover = await read();
      await page.mouse.down();
      const active = await read();
      await page.mouse.up();
      return { focus, hover, active };
    }
    await page.click('.purchase-trigger');
    const close = page.getByRole('button', { name: '關閉選購' });
    const purchase = await states(close);
    await expect(close).toBeHidden();
    await page.click('[data-cart-link]');
    expect(await states(page.locator('.cart-drawer__close'))).toEqual(purchase);
  });
}
