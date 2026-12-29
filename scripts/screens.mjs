import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { pages } from './render.mjs';
const browser = await chromium.launch({ channel: 'chrome' });
const [label, url] = process.argv.slice(2);
for (const width of [1440, 390]) {
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    reducedMotion: 'reduce',
  });
  await page.route('https://**', (r) => r.abort());
  page.on('pageerror', (e) => console.error(e.message));
  for (const path of pages) {
    await page.goto(url + path);
    await page.waitForTimeout(350);
    const name = '.local/' + label + width + path.replaceAll('/', '-');
    writeFileSync(
      name + '.json',
      JSON.stringify(
        await page.evaluate(() => [
          document.body.scrollWidth,
          document.body.scrollHeight,
          ...Array.from(
            document.querySelectorAll('main,h1,header,footer'),
            (e) => e.getBoundingClientRect(),
          ),
        ]),
      ),
    );
    await page.screenshot({ path: name + '.png' });
  }
  await page.close();
}
await browser.close();
