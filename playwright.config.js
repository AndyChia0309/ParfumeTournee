// CLAUDE.md 要求 Chromium 與 WebKit 都要跑；CI 目前只裝 Chromium，以 --project=chromium 執行
export default {
  testDir: 'tests/e2e',
  testMatch: '*.spec.js',
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:4199/ParfumeTournee/',
    actionTimeout: 9000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        channel: process.env.CI ? undefined : 'chrome',
        launchOptions: { args: ['--enable-unsafe-swiftshader'] },
      },
    },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command:
      'npm run preview -- --port 4199 --strictPort --host 127.0.0.1 --base=/ParfumeTournee/',
    url: 'http://127.0.0.1:4199/ParfumeTournee/',
  },
};
