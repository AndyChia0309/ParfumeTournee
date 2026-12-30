import { test, expect } from '@playwright/test';

const text = '白日的香水是夜晚的夢幻化而成的';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
});

test.describe('首頁標語由左至右淡入', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('標語出現時播放一次，最後完整可見', async ({ page }) => {
    await page.goto('./');
    const tagline = page.locator('.intro .text-reveal');
    // 還沒出現前只待命，不能先播掉。
    await expect(tagline).toBeHidden();
    await expect(tagline).toHaveClass('text-reveal is-ready');
    await tagline.evaluate((el) => {
      window.reveal = { starts: 0, positions: [] };
      el.addEventListener('animationstart', () => window.reveal.starts++);
      const sample = () => {
        if (el.matches('.is-ready.is-visible'))
          window.reveal.positions.push(
            parseFloat(getComputedStyle(el).maskPosition),
          );
        if (el.isConnected) requestAnimationFrame(sample);
      };
      sample();
    });

    await page.getByRole('button', { name: '開啟香水夢遊邀請函' }).click();
    await expect(tagline).toHaveClass('text-reveal is-visible', {
      timeout: 30000,
    });
    await expect(tagline).toHaveCSS('mask-image', 'none');
    await expect(page.locator('.intro p')).toHaveCSS('opacity', '1');
    await expect(tagline).toBeVisible();
    await expect(tagline).toHaveText(text);

    const { positions } = await page.evaluate(() => window.reveal);
    // 遮罩位置由 100% 降到 0%，黑色（可見）部分就是由左往右展開。
    expect(positions[0]).toBeGreaterThan(80);
    expect(positions.at(-1)).toBeLessThan(20);
    expect(positions).toEqual([...positions].sort((a, b) => b - a));

    // 隱藏後再出現不重播。
    await page.locator('.intro video').evaluate((v) => v.pause());
    await tagline.evaluate(async (el) => {
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      el.style.display = 'none';
      await frame();
      await frame();
      el.style.display = '';
      await frame();
      await frame();
    });
    await expect(tagline).toHaveCSS('animation-name', 'none');
    expect(await page.evaluate(() => window.reveal.starts)).toBe(1);
  });
});

// 減少動態時整個開場都不出現，所以把範本裡的標語放進頁面，單獨確認元件本身。
function showTagline(page) {
  return page.evaluate(() => {
    const line = document
      .querySelector('#home-intro')
      .content.querySelector('p')
      .cloneNode(true);
    line.hidden = false;
    document.querySelector('main').prepend(line);
  });
}

test.describe('減少動態', () => {
  test.use({ reducedMotion: 'reduce' });

  test('不做動畫，文字直接可見', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('.intro')).toHaveCount(0);
    await showTagline(page);
    // 重新執行元件，讓它處理剛放進來的標語。
    await page.addScriptTag({
      url: 'src/components/text-reveal/text-reveal.js',
    });
    const tagline = page.locator('main .text-reveal');
    await expect(tagline).toBeVisible();
    await expect(tagline).toHaveText(text);
    await expect(tagline).toHaveClass('text-reveal');
    // 就算已經待命才切換成減少動態，樣式也不能把文字遮住。
    await tagline.evaluate((el) => el.classList.add('is-ready'));
    await expect(tagline).toHaveCSS('animation-name', 'none');
    await expect(tagline).toHaveCSS('mask-image', 'none');
  });
});

test('元件程式沒有載入時，文字直接可見', async ({ page }) => {
  await page.route('**/text-reveal.js', (r) => r.abort());
  await page.goto('./');
  await showTagline(page);
  const tagline = page.locator('main .text-reveal');
  await expect(tagline).toHaveText(text);
  await expect(tagline).toHaveCSS('mask-image', 'none');
  await expect(tagline).toHaveCSS('opacity', '1');
});
