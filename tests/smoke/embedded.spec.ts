// The file is sometimes viewed inside an embedded preview that loads it as an
// about:srcdoc iframe. There, history.replaceState with a URL throws a SecurityError.
// The app must keep working (state lives in memory) and must not log errors.
import { test, expect } from '@playwright/test';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('works inside an about:srcdoc preview frame', async ({ page }) => {
  const html = readFileSync(resolve('dist/index.html'), 'utf8');
  const escaped = html.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const host = join(mkdtempSync(join(tmpdir(), 'nax-')), 'host.html');
  writeFileSync(host, `<!doctype html><html><body style="margin:0"><iframe style="width:1600px;height:900px;border:0" srcdoc="${escaped}"></iframe></body></html>`);

  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto(pathToFileURL(host).href);

  const app = page.frameLocator('iframe');
  await app.getByRole('button', { name: /Nutanix Cloud Infrastructure/ }).click();
  await expect(app.locator('.mod-head h1')).toHaveText('Nutanix Cloud Infrastructure');
  await app.getByRole('button', { name: /Disaster Recovery/ }).click();
  await expect(app.locator('.mod-head h1')).toHaveText('Disaster Recovery');

  // A URL-backed control: the choice must stick even though the URL can't change.
  const metro = app.getByRole('button', { name: 'Metro Availability' });
  await metro.click();
  await expect(metro).toHaveAttribute('aria-pressed', 'true');

  // Back (in the top bar's menu) still works through the in-memory route.
  await app.getByRole('button', { name: 'Menu' }).click();
  await app.getByRole('button', { name: 'Back to Nutanix Cloud Infrastructure' }).click();
  await expect(app.locator('.mod-head h1')).toHaveText('Nutanix Cloud Infrastructure');

  // F can't take the screen from inside a frame: it says why and leaves the page as it is.
  await app.locator('.mod-head h1').press('f');
  await expect(app.locator('.toast')).toContainText('opens on its own');
  await expect(app.locator('body')).not.toHaveClass(/\bstage\b/);
  // Nor can it open the notes window: Shift+P keeps the notes in the side panel and says why.
  await app.locator('.mod-head h1').press('Shift+P');
  await expect(app.locator('.toast')).toContainText('notes stay in this panel');
  await expect(app.getByRole('complementary', { name: /^Presenter · / })).toBeVisible();

  expect(errors).toEqual([]);
});
