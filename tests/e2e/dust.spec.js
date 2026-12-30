import { test, expect } from '@playwright/test';
test.use({ reducedMotion: 'no-preference' });
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
});
const seen = (page) =>
  page.addInitScript(() => sessionStorage.setItem('pt-intro-seen', '1'));
const dust = (page) => page.locator('.home-dust');
// 隔一段時間比對畫布內容，判斷動畫是否還在跑
const moving = (page) =>
  dust(page).evaluate(async (canvas) => {
    const before = canvas.toDataURL();
    await new Promise((resolve) => setTimeout(resolve, 300));
    return canvas.toDataURL() !== before;
  });

test('只在同底色區塊顯示，畫面內沒有時停止、回來後繼續', async ({ page }) => {
  await seen(page);
  await page.goto('./');
  await expect(dust(page)).toHaveAttribute('aria-hidden', 'true');
  await expect(dust(page)).toHaveCSS('pointer-events', 'none');
  await expect.poll(() => moving(page)).toBe(true);
  // 標了 data-dust 的區塊都要透得出光塵，沒標的都要有自己的底色蓋住
  const mismatched = await page
    .locator('main > section')
    .evaluateAll((sections) =>
      sections
        .filter(
          (section) =>
            section.hasAttribute('data-dust') !==
            (getComputedStyle(section).backgroundColor === 'rgba(0, 0, 0, 0)'),
        )
        .map((section) => section.id),
    );
  expect(mismatched).toEqual([]);
  for (const [id, on] of [
    ['interactive-story', false],
    ['about-us', true],
  ]) {
    // 深色區塊的中段，上下都看不到同底色區塊
    await page.locator('#' + id).evaluate((section) =>
      scrollTo({
        top:
          section.getBoundingClientRect().top +
          scrollY +
          (section.offsetHeight - innerHeight) / 2,
        behavior: 'instant',
      }),
    );
    await expect.poll(() => moving(page)).toBe(on);
  }
});

for (const [width, height] of [
  [320, 88],
  [480, 105.6],
  [768, 120],
  [1024, 122.88],
  [1440, 172.8],
  [1600, 180],
])
  test('留白帶透明且高度符合版面 ' + width, async ({ page }) => {
    await seen(page);
    await page.setViewportSize({ width, height: 844 });
    await page.goto('./');
    const gap = page.locator('#interactive-story + [data-dust]');
    await expect(gap).toHaveCount(1);
    await expect(gap).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(gap).toHaveCSS('background-image', 'none');
    expect(
      Math.abs((await gap.boundingBox()).height - height),
    ).toBeLessThanOrEqual(0.5);
  });

test('開場結束後才開始', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.intro')).toBeVisible();
  await expect(dust(page)).not.toHaveClass(/is-on/);
  expect(await moving(page)).toBe(false);
  await page.keyboard.press('Escape');
  await expect(dust(page)).toHaveClass(/is-on/);
  await expect.poll(() => moving(page)).toBe(true);
});

test('減少動態效果時只顯示靜態一幀', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(dust(page)).toHaveCSS('opacity', '1');
  expect(await moving(page)).toBe(false);
  const painted = await dust(page).evaluate((canvas) =>
    canvas
      .getContext('2d')
      .getImageData(0, 0, canvas.width, canvas.height)
      .data.some(Boolean),
  );
  expect(painted).toBe(true);
});

test('畫布解析度最多 2 倍，並跟著視窗調整', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
  });
  const page = await context.newPage();
  await page.route('https://**', (r) => r.abort());
  await seen(page);
  await page.goto('./');
  await expect(dust(page)).toHaveJSProperty('width', 780);
  await page.setViewportSize({ width: 812, height: 375 });
  await expect(dust(page)).toHaveJSProperty('width', 1624);
  await context.close();
});
