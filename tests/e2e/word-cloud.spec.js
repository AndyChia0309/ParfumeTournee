import { test, expect } from '@playwright/test';
const words =
  '溫柔 自由 白日夢 微醺 清晨 花香 優雅 慵懶 夢遊 好奇 自在 浪漫'.split(' ');
test.use({ reducedMotion: 'no-preference' });
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.addInitScript(() => sessionStorage.setItem('pt-intro-seen', '1'));
});
async function center(button) {
  const box = await button.boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
}
async function clickBubble(page, button) {
  await page.mouse.click(...(await center(button)));
}
async function visit(page) {
  await page.goto('./');
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator('.colleen-options')
    .evaluate((e) =>
      e.scrollIntoView({ behavior: 'instant', block: 'center' }),
    );
  return page.locator('#colleen button');
}
for (const width of [320, 375, 390, 768, 1024, 1440]) {
  test('選詞與點擊區 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const buttons = await visit(page);
    await expect(buttons).toHaveText(words);
    await expect(page.locator('#colleen input, #colleen form')).toHaveCount(0);
    const stage = page.locator('.colleen-options');
    const box = await stage.boundingBox();
    expect(Math.min(box.x, width - box.x - box.width)).toBeGreaterThanOrEqual(
      24,
    );
    await expect(stage).toHaveCSS('touch-action', 'auto');
    await expect(stage).toHaveCSS('mask-image', 'none');
    await expect(stage).toHaveCSS('-webkit-mask-image', 'none');
    expect(
      await page.evaluate(
        () => document.querySelector('#colleen').scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const layout = await buttons.evaluateAll((bs) => {
      const stage = bs[0].parentElement.getBoundingClientRect();
      const boxes = bs.map((b) => b.getBoundingClientRect());
      const rows = new Map();
      for (const [i, r] of boxes.entries()) {
        const css = getComputedStyle(bs[i]);
        rows.set(r.top, (rows.get(r.top) || 0) + 1);
        if (
          css.opacity !== '1' ||
          css.filter !== 'none' ||
          css.visibility !== 'visible' ||
          r.width < 44 ||
          Math.abs(r.width - r.height) > 1 ||
          r.left < stage.left ||
          r.right > stage.right ||
          r.top < stage.top ||
          r.bottom > stage.bottom
        )
          return [];
        if (
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) !==
          bs[i]
        )
          return [];
        if (
          boxes
            .slice(i + 1)
            .some(
              (q) =>
                q.left < r.right &&
                q.right > r.left &&
                q.top < r.bottom &&
                q.bottom > r.top,
            )
        )
          return [];
      }
      return [...rows.values()];
    });
    expect(layout).toEqual([3, 4, 3, 2]);
    if (width < 1024) {
      const parts = await page
        .locator(
          '#colleen .section-heading, .colleen-scene, .colleen-profile > p, #colleen-question, .colleen-options',
        )
        .evaluateAll((ns) => ns.map((n) => n.getBoundingClientRect()));
      expect(parts.every((r, i) => !i || parts[i - 1].bottom <= r.top)).toBe(
        true,
      );
      // 介紹文字到提問
      expect(Math.abs(parts[3].top - parts[2].bottom - 32)).toBeLessThan(0.5);
    }
    await clickBubble(page, buttons.nth(2));
    const choice = page.locator('.colleen-choice');
    await expect(choice).toHaveText('白日夢');
    await expect(choice).toHaveCSS('pointer-events', 'none');
    await expect(choice).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(choice).toHaveCSS('background-image', 'none');
    await expect(choice).toHaveCSS('border-width', '0px');
    await expect(choice).toHaveCSS('border-radius', '0px');
    await expect(choice).toHaveCSS('box-shadow', 'none');
    await expect(choice).toHaveCSS('animation-duration', '5s');
    const background = page.locator('.colleen-cloud span:not(.colleen-choice)');
    await expect(background).toHaveCount(8);
    const speeds = await background.evaluateAll((nodes) =>
      nodes.map(
        (node) => 11 / parseFloat(getComputedStyle(node).animationDuration),
      ),
    );
    for (const speed of speeds) {
      expect(speed).toBeGreaterThanOrEqual(1.35);
      expect(speed).toBeLessThanOrEqual(1.45);
    }
    const nodes = page.locator('.colleen-cloud span');
    expect(await nodes.count()).toBeLessThanOrEqual(16);
    expect(
      await nodes.evaluateAll((ns) =>
        ns.every(
          (n) =>
            n.ariaHidden === 'true' &&
            getComputedStyle(n).pointerEvents === 'none',
        ),
      ),
    ).toBe(true);
    await expect(page.locator('.colleen-choice')).toHaveCSS(
      'animation-play-state',
      'running',
    );
  });
}
test('鍵盤、儲存、重整與冷卻到期', async ({ page, browserName }) => {
  // 固定時鐘，冷卻斷言不受執行快慢影響
  const start = Date.now();
  await page.clock.setFixedTime(start);
  const buttons = await visit(page);
  await buttons.first().focus();
  // macOS WebKit 預設用 Option + Tab 導覽到按鈕。
  const optionTab = browserName === 'webkit' && process.platform === 'darwin';
  await page.keyboard.press(optionTab ? 'Alt+Tab' : 'Tab');
  await expect(buttons.nth(1)).toBeFocused();
  await expect(buttons.nth(1)).toHaveCSS('outline-style', 'solid');

  await page.keyboard.press('Enter');
  const status = page.locator('.colleen-status');
  const pressed = page.locator('#colleen [aria-pressed=true]');
  const times = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem('pt-colleen-last-sent')),
    );
  await buttons.first().press('Space');
  await expect(pressed).toHaveText(['溫柔', '自由']);
  await expect(
    page.locator('#colleen button:disabled, .colleen-timer'),
  ).toHaveCount(0);
  await buttons.nth(1).press('Enter');
  await expect(status).toHaveText('「自由」需等 3 秒後再試');
  await expect(page.locator('.colleen-choice')).toHaveCount(2);

  await page.reload();
  // 尚未點擊，已選的詞就要亮起
  await expect(pressed).toHaveText(['溫柔', '自由']);
  await page.clock.setFixedTime(start + 1500);
  await buttons.nth(1).press('Space');
  await expect(status).toHaveText('「自由」需等 2 秒後再試');
  await page.clock.setFixedTime(start + 2999);
  await buttons.nth(1).press('Space');
  expect((await times()).自由).toBe(start);
  await expect(page.locator('.colleen-choice')).toHaveCount(0);

  await page.clock.setFixedTime(start + 3000);
  await buttons.nth(1).press('Enter');
  await expect(page.locator('.colleen-choice')).toHaveText('自由');
  await expect(buttons.nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem('pt-colleen-words')),
    ),
  ).toEqual(['自由', '溫柔', '自由']);
});
test('冷卻提示在冷卻結束時清除', async ({ page }) => {
  await page.clock.install();
  const buttons = await visit(page);
  const status = page.locator('.colleen-status');
  await page.clock.pauseAt(Date.now() + 60000);
  await buttons.first().click();
  await page.clock.runFor(500);
  await buttons.first().click();
  await expect(status).toHaveText('「溫柔」需等 3 秒後再試');
  await page.clock.runFor(500);
  await expect(status).toHaveText('「溫柔」需等 2 秒後再試');
  await page.clock.runFor(1000);
  await expect(status).toHaveText('「溫柔」需等 1 秒後再試');
  await page.clock.runFor(999);
  await buttons.first().click();
  await expect(status).toHaveText('「溫柔」需等 1 秒後再試');
  await page.clock.runFor(1);
  await expect(status).toBeEmpty();
  await buttons.first().click();
  await expect(status).toHaveText('已選擇「溫柔」');
  await buttons.first().click();
  await page.clock.runFor(1500);
  await buttons.nth(1).click();
  await buttons.nth(1).click();
  await page.clock.runFor(1500);
  await expect(status).toHaveText('「自由」需等 2 秒後再試');
  await page.clock.runFor(1500);
  await expect(status).toBeEmpty();
});
test('選過的詞加入背景飄字', async ({ page }) => {
  const buttons = await visit(page);
  await buttons.nth(2).click();
  const shown = await page
    .locator('.colleen-cloud span')
    .first()
    .evaluate((node) =>
      // 12 個原詞加 1 個選詞，走完一輪時選過的詞要出現兩次
      Array.from({ length: 13 }, () => {
        node.dispatchEvent(new Event('animationiteration'));
        return node.textContent;
      }),
    );
  expect(shown.filter((word) => word === '白日夢')).toHaveLength(2);
  expect(new Set(shown).size).toBe(12);
});
for (const [width, height] of [
  [390, 844],
  [1440, 900],
])
  test('線上互動標題在底圖與遮罩上達 AA ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    const image = page.locator('.interactive-story-decoration');
    const heading = page.locator('#interactive-story .section-heading');
    await heading.evaluate((e) =>
      e.scrollIntoView({ behavior: 'instant', block: 'center' }),
    );
    // 底圖沒載入時只剩酒紅底色，對比會假性過關
    await expect
      .poll(() => image.evaluate((e) => e.complete && e.naturalWidth))
      .toBeGreaterThan(0);
    await image.evaluate((e) => e.decode());
    const colors = await heading.evaluate((e) =>
      [...e.children].map((n) => getComputedStyle(n).color),
    );
    expect(colors.length).toBeGreaterThan(0);
    const clip = await heading.boundingBox();
    await heading.evaluate((e) => (e.style.visibility = 'hidden'));
    const shot = (await page.screenshot({ clip })).toString('base64');
    const ratio = await page.evaluate(
      async ([shot, colors]) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + shot;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        const { data } = ctx.getImageData(0, 0, image.width, image.height);
        const luminance = (rgb) =>
          [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
            const c = rgb[i] / 255;
            return (
              sum +
              weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
            );
          }, 0);
        let brightest = 0;
        for (let i = 0; i < data.length; i += 4)
          brightest = Math.max(brightest, luminance(data.slice(i, i + 3)));
        return Math.min(
          ...colors.map(
            (color) =>
              (luminance(color.match(/[\d.]+/g).map(Number)) + 0.05) /
              (brightest + 0.05),
          ),
        );
      },
      [shot, colors],
    );
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
test('連選十二詞只輪替三條路徑', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const buttons = await visit(page);
  await buttons.evaluateAll((bs) => bs.slice(0, 3).forEach((b) => b.click()));
  const choices = page.locator('.colleen-choice');
  await expect(choices).toHaveCount(3);
  expect(
    await choices.evaluateAll((nodes) => {
      const boxes = nodes
        .map((n) => n.getBoundingClientRect())
        .sort((a, b) => a.left - b.left);
      return boxes.every(
        (b, i) =>
          b.left >= 0 &&
          b.right <= innerWidth &&
          (!i || boxes[i - 1].right < b.left),
      );
    }),
  ).toBe(true);
  await buttons.evaluateAll((bs) => bs.slice(3).forEach((b) => b.click()));
  await expect(choices).toHaveText(words.slice(-3));
  await expect(page.locator('#colleen [aria-pressed=true]')).toHaveCount(12);
  await expect(page.locator('.colleen-cloud span')).toHaveCount(11);
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem('pt-colleen-words')),
    ),
  ).toEqual(words);
  await expect(choices).toHaveCount(0, { timeout: 7000 });
});
test('減少動態並即時切換偏好', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const buttons = await visit(page);
  await expect(buttons.last()).toHaveCSS('transition-duration', '0s');
  await expect(buttons.first()).toHaveCSS('filter', 'none');
  const before = await center(buttons.first());
  await page.waitForTimeout(200); // eslint-disable-line no-restricted-properties -- 確認減少動態時位置不變
  expect(await center(buttons.first())).toEqual(before);
  await clickBubble(page, buttons.first());
  await clickBubble(page, buttons.last());
  await expect(page.locator('#colleen [aria-pressed=true]')).toHaveCount(2);
  await expect(page.locator('#colleen [role=status]')).toContainText('浪漫');
  expect(
    await page
      .locator('.colleen-cloud')
      .evaluate((e) => e.getAnimations({ subtree: true }).length),
  ).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('.colleen-choice').first()).toHaveCSS(
    'animation-name',
    'colleen-choice',
  );
});
for (const [width, height] of [
  [320, 700],
  [390, 844],
  [812, 375],
  [1024, 768],
  [1440, 900],
])
  test('減少動態時選詞不遮擋背景詞 ' + width, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    const buttons = await visit(page);
    for (let i = 0; i < 3; i++) await buttons.nth(i).click();
    await expect(page.locator('.colleen-choice')).toHaveCount(3);
    // 飄字框固定四字寬，兩側留有空白，所以量文字本身
    const overlaps = await page
      .locator('.colleen-cloud span')
      .evaluateAll((nodes) => {
        const boxes = nodes.map((n) => {
          const range = document.createRange();
          range.selectNodeContents(n);
          return [n.textContent, range.getBoundingClientRect()];
        });
        return boxes.flatMap(([a, p], i) =>
          boxes
            .slice(i + 1)
            .filter(
              ([, q]) =>
                p.left < q.right &&
                q.left < p.right &&
                p.top < q.bottom &&
                q.top < p.bottom,
            )
            .map(([b]) => a + '×' + b),
        );
      });
    expect(overlaps).toEqual([]);
  });
test('儲存被封鎖仍可選詞及冷卻', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked');
      },
    }),
  );
  const buttons = await visit(page);
  await buttons.first().press('Enter');
  await expect(page.locator('.colleen-choice')).toBeVisible();
  await buttons.first().press('Enter');
  await expect(page.locator('.colleen-status')).toContainText('需等');
  await buttons.last().press('Space');
  await expect(page.locator('.colleen-choice')).toHaveCount(2);
});
test('離開畫面或分頁隱藏時暫停', async ({ page }) => {
  await visit(page);
  const word = page.locator('.colleen-cloud span').first();
  await expect(word).toHaveCSS('animation-play-state', 'running');
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect(word).toHaveCSS('animation-play-state', 'paused');
  await page
    .locator('#colleen')
    .evaluate((e) => e.scrollIntoView({ behavior: 'instant' }));
  await expect(word).toHaveCSS('animation-play-state', 'running');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(word).toHaveCSS('animation-play-state', 'paused');
});

test('鍵盤按原順序逐詞顯示焦點', async ({ page, browserName }) => {
  const buttons = await visit(page);
  const key =
    browserName === 'webkit' && process.platform === 'darwin'
      ? 'Alt+Tab'
      : 'Tab';
  await buttons.first().focus();
  for (let i = 0; i < 12; i++) {
    if (i) await page.keyboard.press(key);
    const b = buttons.nth(i);
    await expect(b).toBeFocused();
    await expect(b).toHaveCSS('filter', 'none');
    await expect(b).toHaveCSS('opacity', '1');
    await expect(b).toHaveCSS('outline-style', 'solid');
    await expect(b).toHaveCSS('outline-width', '2px');
  }
});

test('手機往返捲動與高度伸縮不重設文字雲', async ({ page }) => {
  await page.setViewportSize({ width: 440, height: 956 });
  const buttons = await visit(page);
  await buttons.evaluateAll((bs) => bs.forEach((b) => b.click()));
  await expect(page.locator('.colleen-cloud')).toHaveClass(/is-running/);
  const state = await page.evaluateHandle(() => {
    const nodes = [
      ...document.querySelectorAll(
        '.colleen-cloud span,.colleen-options button',
      ),
    ];
    const animations = nodes.slice(0, 11).map((n) => n.getAnimations()[0]);
    return {
      nodes,
      animations,
      height: nodes[0].parentElement.clientHeight,
      times: animations.map((a) => a.currentTime),
    };
  });
  for (let i = 0; i < 8; i++) {
    await page.setViewportSize({ width: 440, height: i % 2 ? 956 : 916 });
    const data = await state.evaluate(async (s, step) => {
      scrollBy({ top: step % 4 < 2 ? 24 : -24, behavior: 'instant' });
      await new Promise(requestAnimationFrame);
      const stable = s.animations.every(
        (a, j) =>
          a === s.nodes[j].getAnimations()[0] &&
          a.currentTime >= s.times[j] &&
          a.playState === 'running',
      );
      s.times = s.animations.map((a) => a.currentTime);
      return [
        stable,
        s.nodes.every((n) => n.isConnected),
        s.nodes[0].parentElement.clientHeight === s.height,
        s.nodes
          .slice(11)
          .every((n) => Number(getComputedStyle(n).opacity) === 1),
      ];
    }, i);
    expect(data).toEqual([true, true, true, true]);
  }
});

for (const width of [1024, 1440]) {
  test('標題跨欄且圖文與舞台分離 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await visit(page);
    const section = page.locator('#colleen');
    const title = await section.locator('.section-heading').boundingBox();
    const left = await section.locator('.colleen-profile').boundingBox();
    const right = await section.locator('.colleen-picker').boundingBox();
    expect(Math.abs(title.x + title.width / 2 - width / 2)).toBeLessThan(1);
    expect(title.y + title.height).toBeLessThan(Math.min(left.y, right.y));
    expect(left.x).toBeGreaterThanOrEqual(90);
    expect(right.x - left.x - left.width).toBeGreaterThanOrEqual(32);
    expect(
      Math.abs(left.y + left.height / 2 - right.y - right.height / 2),
    ).toBeLessThan(1);
    if (width === 1440)
      expect((await section.boundingBox()).height).toBeLessThanOrEqual(900);
  });
}

test('同一背景節點換成三字詞再換回兩字時寬度不變', async ({ page }) => {
  await page.setViewportSize({ width: 440, height: 900 });
  await visit(page);
  const samples = await page
    .locator('.colleen-cloud span')
    .first()
    .evaluate((node) => {
      // 走完整詞庫，觸發實際換字處理器，不必等待多個動畫週期。
      return Array.from({ length: 13 }, () => {
        node.dispatchEvent(new Event('animationiteration'));
        return {
          word: node.textContent,
          width: node.getBoundingClientRect().width,
        };
      });
    });
  expect(samples.map((s) => s.word)).toContain('白日夢');
  expect(samples.some((s) => s.word.length === 2)).toBe(true);
  expect(samples[0].width).toBeGreaterThan(0);
  expect(new Set(samples.map((s) => s.width)).size).toBe(1);
});
