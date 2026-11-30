// The customer build (npm run build makes both files): the P panel is plain Notes, with no SE coaching.
import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { MODULES } from './module-list';

const CUSTOMER = pathToFileURL(resolve('dist-customer/index.html')).href;

test('the customer build shows notes with key numbers and questions, and no talk track', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${CUSTOMER}#/storage`);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Notes', exact: true }).click();
  const notes = page.getByRole('complementary', { name: /^Notes · / });
  await expect(notes.getByRole('heading', { name: 'Key numbers' })).toBeVisible();
  await expect(notes.getByRole('heading', { name: 'Questions' })).toBeVisible();
  await expect(notes).not.toContainText('Talk track');
  await expect(notes).not.toContainText('What to click next');
  expect(errors).toEqual([]);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the page lists every module, made from the registry at build time', async ({ page }) => {
    await page.goto(CUSTOMER);
    await expect(page.getByRole('heading', { name: 'Nutanix Cloud Infrastructure' })).toBeVisible();
    await expect(page.locator('li')).toHaveCount(MODULES.length);
    await expect(page.getByText('Unified Storage: Files, Volumes, Objects', { exact: true })).toBeVisible();
  });
});
