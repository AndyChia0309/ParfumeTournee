import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
export async function capture(page, name, data = {}, fullPage = false) {
  if (!process.env.UX_EVIDENCE) return;
  const id = test.info().project.name + '-' + name;
  console.log(id, JSON.stringify(data));
  await page.screenshot({
    path: process.env.UX_EVIDENCE + '/' + id + '.png',
    fullPage,
  });
}
// 源流明體宣告的 descent 只有 12%，比 g、y 的實際字形短，才會裁切。沒安裝這套字型的環境（CI）
// 改用專案內的 MonteCarlo 套上同樣的上下緣；WebKit 若不支援覆寫，仍以本機字型測試。
export async function useShortDescentFont(page) {
  await page.addStyleTag({
    content: `@font-face {
      font-family: "GenRyuMin2 TW";
      src: local("GenRyuMin2TW-R"), url("/ParfumeTournee/vendors/fonts/montecarlo/montecarlo-latin.woff2");
      ascent-override: 88%; descent-override: 12%; line-gap-override: 0%;
    }`,
  });
  await page.evaluate(() => document.fonts.load('16px "GenRyuMin2 TW"'));
}
// 優先用 Chrome CDP 觸發真正的自動填入。WebKit 與 CI 的 headless shell 沒有這個功能，
// 只能填值並套上 Chrome 的自動填入底色：測得到裁切，但測不到 :autofill 本身的樣式（回傳 false）。
export async function autofillEmail(page, id, value) {
  const field = page.locator('#' + id);
  await field.fill('');
  if (test.info().project.name === 'chromium') {
    const session = await page.context().newCDPSession(page);
    const { root } = await session.send('DOM.getDocument');
    const { nodeId } = await session.send('DOM.querySelector', {
      nodeId: root.nodeId,
      selector: '#' + id,
    });
    const { node } = await session.send('DOM.describeNode', { nodeId });
    const error = await session
      .send('Autofill.trigger', {
        fieldId: node.backendNodeId,
        address: { fields: [{ name: 'EMAIL_ADDRESS', value }] },
      })
      .catch((e) => e);
    if (!(error instanceof Error)) {
      await expect(field).toHaveValue(value);
      expect(await field.evaluate((el) => el.matches(':autofill'))).toBe(true);
      return true;
    }
    if (!process.env.CI) throw error;
  }
  await field.fill(value);
  await field.evaluate((el) => {
    el.style.backgroundColor = 'rgb(232, 240, 254)';
  });
  return false;
}
// 欄位左緣內側、文字以外的實際底色
async function paintedBackground(page, field) {
  const shot = await field.screenshot({ caret: 'hide' });
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(img, 0, 0);
    return [...ctx.getImageData(8, Math.round(img.height / 2), 1, 1).data];
  }, shot.toString('base64'));
}
// 參考圖必須用一般 div：同一個 input 拉高後，內層編輯框仍以相同方式裁切，比不出差異。
async function referenceShot(page, field) {
  await field.evaluate((el) => {
    const style = getComputedStyle(el);
    const div = document.createElement('div');
    div.id = 'field-reference';
    div.textContent = el.value || el.placeholder;
    Object.assign(div.style, {
      position: 'fixed',
      inset: '0 auto auto 0',
      zIndex: 99999,
      width: '300px',
      height: '96px',
      padding: '0 16px',
      boxSizing: 'border-box',
      background: 'white',
      color: el.value
        ? style.color
        : getComputedStyle(el, '::placeholder').color,
      font: style.font,
      lineHeight: '96px',
      whiteSpace: 'nowrap',
      webkitTextSecurity: el.type === 'password' && el.value ? 'disc' : 'none',
    });
    // modal 在 top layer，參考文字放在外面會被遮住
    (el.closest('dialog') || document.body).append(div);
  });
  const div = page.locator('#field-reference');
  try {
    return await div.screenshot();
  } finally {
    await div.evaluate((el) => el.remove());
  }
}
async function expectUnclipped(page, id, state) {
  const field = page.locator('#' + id);
  const section = new URL(page.url()).pathname.split('/').at(-2);
  const font = await field.evaluate((el) => getComputedStyle(el).fontFamily);
  expect(font).toContain('GenRyuMin');
  const actual = await field.screenshot({ caret: 'hide' });
  const reference = await referenceShot(page, field);
  const [ink, unclipped] = await page.evaluate(
    async (images) =>
      Promise.all(
        images.map(async (data) => {
          const img = new Image();
          img.src = 'data:image/png;base64,' + data;
          await img.decode();
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          // 排除框線、圓角與右側顯示密碼控制。
          const pixels = ctx.getImageData(
            14,
            6,
            Math.min(110, img.width - 28),
            img.height - 12,
          );
          const rows = [];
          for (let y = 0; y < pixels.height; y++)
            for (let x = 0; x < pixels.width; x++) {
              const i = 4 * (y * pixels.width + x);
              if (pixels.data[i + 1] < 170) {
                rows.push(y);
                break;
              }
            }
          return rows.length ? rows.at(-1) - rows[0] + 1 : 0;
        }),
      ),
    [actual, reference].map((buffer) => buffer.toString('base64')),
  );
  const m = { ink, unclipped, font };
  expect(unclipped, id + ' ' + state).toBeGreaterThan(0);
  // soft：一次列出所有被裁切的狀態
  expect
    .soft(Math.abs(ink - unclipped), JSON.stringify({ id, state, ...m }))
    .toBeLessThanOrEqual(1);
  const key = [section, id, page.viewportSize().width, state].join('-');
  await capture(page, key, m);
  if (process.env.UX_EVIDENCE) {
    const suffix = test.info().project.name + '-' + key + '.png';
    await writeFile(process.env.UX_EVIDENCE + '/field-' + suffix, actual);
    await writeFile(
      process.env.UX_EVIDENCE + '/reference-' + suffix,
      reference,
    );
  }
}
export async function measureField(page, id, value = '測試gyp') {
  const field = page.locator('#' + id);
  // 先等欄位出現：呼叫前可能剛換頁
  await field.scrollIntoViewIfNeeded();
  await useShortDescentFont(page);
  const original = await field.inputValue();
  await field.focus();
  for (const state of ['focus', 'typing', 'blur']) {
    if (state === 'typing') await field.fill(value);
    if (state === 'blur') await field.blur();
    if (state !== 'focus') await expect(field).toHaveValue(value);
    await expectUnclipped(page, id, state);
  }
  if ((await field.getAttribute('type')) === 'email') {
    const background = await paintedBackground(page, field);
    const real = await autofillEmail(page, id, value);
    if (real) expect(await paintedBackground(page, field)).toEqual(background);
    // 會員欄位的底色畫在 input 上，須填滿外框才不會出現框中框
    if (await field.evaluate((el) => el.matches('.form-field__input')))
      expect(
        await field.evaluate(
          (el) => el.parentElement.clientHeight - el.offsetHeight,
        ),
      ).toBe(0);
    await expectUnclipped(page, id, 'autofill');
    await field.blur();
    await expectUnclipped(page, id, 'autofill-blur');
    await field.evaluate((el) => el.style.removeProperty('background-color'));
  }
  await field.fill(original);
}
