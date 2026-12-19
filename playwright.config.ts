import { defineConfig, devices } from '@playwright/test'

// BASE_URL=https://... npm run test:e2e   checks a deployed site instead of a local build.
const live = process.env.BASE_URL

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.pw.ts',
  reporter: 'list',
  timeout: 45_000,
  workers: 3,
  use: {
    baseURL: live ?? 'http://localhost:4199',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    serviceWorkers: 'block',
    actionTimeout: 8_000,
  },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 13'] } },
    { name: 'android', use: { ...devices['Pixel 5'], channel: 'chrome' } },
  ],
  webServer: live ? undefined : { command: 'npm run build && npx vite preview --port 4199 --strictPort', url: 'http://localhost:4199' },
})
