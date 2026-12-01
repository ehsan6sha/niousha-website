import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT || 4174);

// Which browser engines to test. Chromium by default; all three with
//   E2E_BROWSERS=chromium,webkit,firefox npm run test:e2e
// (first time: npx playwright install webkit firefox).
const engines = (process.env.E2E_BROWSERS || 'chromium').split(',').map((s) => s.trim()).filter(Boolean);
const sizes = [
  { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  { name: 'tablet', use: { viewport: { width: 900, height: 1100 } } },
  { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
];
const projects = [];
for (const engine of engines) {
  for (const size of sizes) {
    const use = { browserName: engine, ...size.use };
    if (engine === 'firefox') delete use.isMobile; // Firefox has no mobile emulation switch; the narrow viewport is what matters here
    projects.push({ name: engine === 'chromium' ? size.name : `${engine}-${size.name}`, use });
  }
}

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.mjs',
  timeout: 45000,
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}/site/`,
    trace: 'off',
  },
  webServer: {
    command: 'node tests/e2e/serve-fixtures.mjs',
    url: `http://localhost:${port}/ready`,
    reuseExistingServer: false,
    timeout: 180000,
  },
  projects,
});
