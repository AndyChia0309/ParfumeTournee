import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test, expect } from 'vitest';
function load(saved) {
  const PT = {
    store: {
      get: (key) => saved[key],
      set: (key, value) => (saved[key] = value),
      remove: (key) => delete saved[key],
    },
  };
  runInNewContext(readFileSync('src/stores/cart-store.js', 'utf8'), {
    PT,
    window: { PT },
    document: { querySelectorAll: () => [] },
  });
  return PT.cart;
}
test('legacy cart keeps ids and quantity, and takes prices from the catalog', () => {
  const id = 'lazy-day-50ml';
  const cart = load({
    'pt-cart': [
      { id, qty: '2', nameEn: 'Lazy Day', price: 850 },
      { id, qty: 1 },
      { id: 'retired-item', qty: 1, price: 500 },
      null,
    ],
  });
  expect(cart.readCart()).toEqual([
    expect.objectContaining({ id, qty: 3, price: 999, variant: '50 ml' }),
    // 目錄沒有的商品沿用 storage 價格，不從購物車移除
    expect.objectContaining({ id: 'retired-item', qty: 1, price: 500 }),
  ]);
  expect(cart.PRODUCTS[id].nameEn).toBe('Lazy in the day time');
});
test('cart follows catalog price changes', () => {
  const id = 'lazy-day-100ml';
  const saved = { 'pt-cart': [{ id, qty: 2, price: 1599 }] };
  const cart = load(saved);
  cart.PRODUCTS[id].price = 1499;
  expect(cart.readCart()[0].price).toBe(1499);
  cart.writeCart(cart.readCart());
  cart.PRODUCTS[id].price = 1699;
  expect(cart.readCart()[0].price).toBe(1699);
});
test('restores deferred items once', () => {
  const id = 'lazy-day-100ml';
  const cart = load({
    'pt-cart': [{ id, qty: 1 }],
    'pt-cart-later': [{ id, qty: 2 }],
  });
  cart.restoreLater();
  cart.restoreLater();
  expect(cart.readCart()[0].qty).toBe(3);
});
