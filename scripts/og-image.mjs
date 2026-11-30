// CI, after the smoke tests: the link-preview picture (og:image) for the hosted copy, a 1200x630
// shot of the home page saved next to it. The emailed file never loads it.
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(resolve('dist-customer/index.html')).href);
await page.getByRole('heading', { name: /One platform for all apps/ }).waitFor();
await page.screenshot({ path: 'dist-customer/og.png' });
await browser.close();
console.log('dist-customer/og.png written');
