import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test, vi } from 'vitest';
import { render } from '../../scripts/render.mjs';

// 模擬只改共用設定，確認靜態 HTML 與瀏覽器計算都會更新。
const config = vi.hoisted(() => ({ alternate: false }));
vi.mock('node:fs', async (original) => {
  const fs = await original();
  return {
    ...fs,
    readFileSync(path, ...args) {
      const source = fs.readFileSync(path, ...args);
      if (path !== 'src/lib/site.js' || !config.alternate) return source;
      return source
        .replace('fee: 60', 'fee: 72')
        .replace('fee: 100', 'fee: 130')
        .replace('DREAM100', 'TEST25')
        .replace('amount = 100', 'amount = 25');
    },
  };
});

test.each([
  [false, 60, 100, 'DREAM100', 100],
  [true, 72, 130, 'TEST25', 25],
])(
  'checkout prices (alternate=%s)',
  (alternate, store, home, code, discount) => {
    config.alternate = alternate;
    const ctx = {
      URL,
      document: {
        currentScript: { src: 'file:///src/lib/site.js' },
        body: { dataset: {} },
      },
    };
    ctx.window = ctx;
    for (const file of ['src/lib/site.js', 'src/views/checkout/shared.js'])
      runInNewContext(readFileSync(file, 'utf8'), ctx);
    const { calcTotals, COUPONS } = ctx.PT.checkout;
    const html = render('pages/checkout/checkout.html');
    expect(html).toContain('可使用測試碼 ' + code);
    expect(
      html.match(new RegExp('data-shipping-fee>NT\\$ ' + store + '<', 'g')),
    ).toHaveLength(2);
    expect(render('pages/shop/product-lazy-day.html')).toContain(
      '超商取貨 NT$ ' + store + '）',
    );
    expect(COUPONS[code].text).toBe('折抵 NT$ ' + discount);
    for (const [key, fee] of Object.entries({ store, home })) {
      expect(html).toContain('choice-card__desc">NT$ ' + fee + '<');
      expect(calcTotals([{ price: 500, qty: 2 }], key, code)).toMatchObject({
        shippingFee: fee,
        discount,
        total: 1000 + fee - discount,
      });
    }
    expect(calcTotals([{ price: 10, qty: 1 }], 'store', code).total).toBe(
      store,
    );
  },
);
