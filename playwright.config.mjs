import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'parity',
  testMatch: /browser\.spec\.mjs$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'parity/out/browser-report' }]],
  use: {
    headless: true,
    // Deterministic text rasterization for screenshots: grayscale anti-aliasing
    // and a fixed colour profile, so compositing choices can't change glyph pixels.
    launchOptions: { args: ['--disable-lcd-text', '--force-color-profile=srgb', '--font-render-hinting=none'] },
  },
  webServer: {
    command: 'npx wrangler dev --local --port 8788 --ip 127.0.0.1',
    url: 'http://127.0.0.1:8788/',
    reuseExistingServer: true,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
});
