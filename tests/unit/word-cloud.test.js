import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';
function load(saved = {}) {
  const window = Object.assign(new EventTarget(), {
    localStorage: { getItem: (k) => saved[k] ?? null },
  });
  const context = {
    window,
    Event,
    URL,
    document: {
      currentScript: { src: 'https://example.test/src/lib/site.js' },
      querySelector: () => null,
    },
  };
  for (const file of ['src/lib/site.js', 'src/views/home/word-cloud.js'])
    runInNewContext(readFileSync(file, 'utf8'), context);
  return window.PT;
}
const { cooldownLeft, recentWords, validTimes } = load().wordCloud;
test('冷卻 3 秒依時間戳計算，忽略未來與無效值', () => {
  expect(
    [0, 999, 1000, 2999, 3000, -1, NaN].map((ms) =>
      cooldownLeft(12345, 12345 + ms),
    ),
  ).toEqual([3000, 2001, 2000, 1, 0, 0, 0]);
  expect(cooldownLeft(undefined, 12345)).toBe(0);
});
test('僅保存最新二十筆合法印象，保留重複選擇', () => {
  const allowed = ['自由', '清晨'];
  const latest = [...Array(19).fill('清晨'), '自由'];
  expect(recentWords(['自由', ...latest, null, '其他'], allowed)).toEqual(
    latest,
  );
  expect(recentWords({}, allowed)).toEqual([]);
});
test('舊時間戳與損壞資料不啟用冷卻', () => {
  for (const raw of ['12345', 'null', '[1]', '{', '"abc"']) {
    const { store, wordCloud } = load({ 'pt-colleen-last-sent': raw });
    const data = store.get('pt-colleen-last-sent', {});
    expect(wordCloud.validTimes(data, ['自由'], 20000)).toEqual({});
  }
});
test('各詞獨立計時，只接受白名單及有效時間', () => {
  const times = validTimes(
    {
      自由: 12000,
      清晨: 18500,
      未知: 18000,
      浪漫: 30000,
      好奇: '15000',
    },
    ['自由', '清晨', '浪漫', '好奇'],
    20000,
  );
  expect(times).toEqual({ 自由: 12000, 清晨: 18500 });
  expect(cooldownLeft(times.自由, 20000)).toBe(0);
  expect(cooldownLeft(times.清晨, 20000)).toBe(1500);
});
