import { defineConfig } from '@playwright/test';

const dev = 'http://127.0.0.1:5178/prop-hunt/';

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 180000,
  use: {
    viewport: { width: 960, height: 544 },
    channel: process.env.PROP_HUNT_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  },
  webServer: { command: 'npm run dev', url: dev, reuseExistingServer: true },
});
