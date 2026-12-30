import { expect } from '@playwright/test';

// WebKit 等待 defer 腳本時可能暫停動畫幀。先載入標題字型再核對按鈕座標，
// 不靠 Playwright 等待動畫幀，讓測試能實際點擊尚未啟用的送出按鈕。
export async function submitPoint(submit) {
  const [x, y, hit] = await submit.evaluate(async (button) => {
    await document.fonts.load('16px MonteCarlo');
    button.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = button.getBoundingClientRect();
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    return [x, y, document.elementFromPoint(x, y) === button];
  });
  expect(hit).toBe(true);

  return [x, y];
}
