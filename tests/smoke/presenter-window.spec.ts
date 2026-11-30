// The presenter window: Pop out opens the notes in a second window (file:// as customers open it), which
// follows the explorer's page and step and drives its animation and deck.
import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const FILE = pathToFileURL(resolve('dist/index.html')).href;

test('the presenter window follows the explorer and drives it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${FILE}#/nci/hci?deck=nci%2Fhci%2Cpartial`);
  await expect(page.locator('.mod-head h1')).toBeFocused();
  await page.keyboard.press('p');
  const [win] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Pop out to a second window' }).click()]);
  win.on('pageerror', (e) => errors.push(String(e)));
  await expect(win.getByRole('heading', { level: 1 })).toHaveText('Legacy vs Nutanix HCI');
  await expect(win.getByRole('heading', { name: 'Key numbers' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: /^Presenter · / }), 'the side panel closes').toHaveCount(0);
  // Pause from the second window.
  const play = page.locator('.playbar .pbtn').first();
  await expect(play).toHaveAttribute('aria-label', 'Pause');
  await win.getByRole('button', { name: 'Pause' }).click();
  await expect(play).toHaveAttribute('aria-label', 'Play');
  await expect(win.getByRole('button', { name: 'Play' })).toBeVisible();
  // Step forward: the explorer moves, and the second window names the step.
  await win.getByRole('button', { name: 'Next step' }).click();
  await expect(win.locator('.pw-step').first()).toContainText('Step 2 of');
  // The deck's Next in the second window moves the explorer; the window follows.
  await win.getByRole('button', { name: 'Next in deck' }).click();
  await expect(page.locator('.mod-head h1')).toHaveText('Don’t want the full stack?');
  await expect(win.getByRole('heading', { level: 1 })).toHaveText('Don’t want the full stack?');
  // The explorer reloads: the window says hello again and picks up where it is.
  await page.reload();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Back to platform' }).click();
  await expect(win.getByRole('heading', { level: 1 })).toHaveText('Platform overview');
  expect(errors).toEqual([]);
});

test('opened on its own, the presenter window says how to open it', async ({ page }) => {
  await page.goto(`${FILE}#/presenter`);
  await expect(page.getByText('Open this window from the explorer')).toBeVisible();
});
