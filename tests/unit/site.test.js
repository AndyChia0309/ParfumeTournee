import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test, expect } from 'vitest';
function load() {
  const saved = new Map([
    ['pt-members', JSON.stringify({ 'demo@example.test': { name: '王小美' } })],
  ]);
  const window = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (k) => saved.get(k) ?? null,
      removeItem: (k) => saved.delete(k),
      setItem: (k, v) => saved.set(k, v),
    },
  });
  runInNewContext(readFileSync('src/lib/site.js', 'utf8'), {
    window,
    Event,
    URL,
    document: {
      currentScript: { src: 'https://example.test/src/lib/site.js' },
    },
  });
  return window;
}
test('same-day unshift order survives descending date sort', () => {
  const orders = [
    { date: '2026-01-01', id: 'old' },
    { date: '2026-01-02', id: '002' },
    { date: '2026-01-02', id: '001' },
  ];
  expect(
    load()
      .PT.sortOrders(orders)
      .map((o) => o.id),
  ).toEqual(['002', '001', 'old']);
  expect(orders[0].id).toBe('old');
});
test('signIn normalizes member lookup and returns persistence result', () => {
  const { PT, localStorage } = load();
  expect(PT.signIn(' DEMO@example.test ')).toBe(true);
  expect(PT.getUser()).toEqual({ name: '王小美', email: 'demo@example.test' });
  expect(PT.signIn('Unknown@example.test')).toBe(true);
  expect(PT.getUser().name).toBe('unknown');
  localStorage.setItem = () => {
    throw Error();
  };
  expect(PT.signIn('x@example.test')).toBe(false);
});
test('updates preserve same-day order after failed and successful payment', () => {
  const window = load();
  const { PT } = window;
  runInNewContext(
    readFileSync('src/components/payment-dialog/payment-dialog.js', 'utf8'),
    { window, PT },
  );
  const { upsertOrder } = PT.paymentDialog;
  const order = { date: '2026-01-02', id: '001', status: '待付款' };
  upsertOrder(order);
  upsertOrder({ ...order, id: '002' });
  for (const paymentStatus of ['付款未完成', '已付款']) {
    upsertOrder({
      ...order,
      paymentStatus,
      status: paymentStatus === '已付款' ? '處理中' : '待付款',
    });
    expect(PT.getOrders().map((o) => o.id)).toEqual(['002', '001']);
    expect(PT.getOrders()[1].paymentStatus).toBe(paymentStatus);
  }
  expect(upsertOrder(order)).toBe(false);
  expect(PT.getOrders()[1].paymentStatus).toBe('已付款');
});

test('只有登入狀態成功變更時才通知同頁', () => {
  const window = load();
  const { store } = window.PT;
  const changes = [];
  window.addEventListener('pt:userchange', () =>
    changes.push(window.PT.getUser()),
  );
  const user = { email: 'sample@example.test' };
  store.set('pt-user', user);
  store.set('pt-user', user);
  store.set('pt-members', {});
  store.remove('pt-user');
  store.remove('pt-user');
  window.localStorage.setItem = () => {
    throw Error();
  };
  expect(store.set('pt-user', user)).toBe(false);
  expect(changes).toEqual([user, null]);
});
