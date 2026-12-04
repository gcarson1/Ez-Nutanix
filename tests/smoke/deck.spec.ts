// Decks: a track in the notes panel starts one; it rides along on every route, steps with the header's
// buttons or a clicker's Page Up and Page Down, survives choices and search, and ends on request.
import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const FILE = pathToFileURL(resolve('dist/index.html')).href;

test('a preset track steps through its modules and keeps the deck in every link', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(FILE);
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tracks' }), 'not on the home page any more').toHaveCount(0);
  await page.keyboard.press('p');
  await expect(page.getByRole('complementary', { name: /Presenter/ }).getByRole('heading', { name: 'Tracks' })).toBeVisible();
  await page.getByRole('button', { name: /^VMware exit/ }).click();
  const deck = page.getByRole('group', { name: 'VMware exit deck' });
  await expect(page).toHaveURL(/#\/nci\/hci\?deck=nci%2Fhci%2Cpartial%2Cnci%2Fmove%2Cnci%2Fdr%2Cnci%2Flcm$/);
  await expect(deck).toContainText('VMware exit · 1 of 5');
  await expect(deck.getByRole('button', { name: 'Previous in deck' })).toBeDisabled();
  // A clicker's Page Down and Page Up.
  await expect(page.locator('.mod-head h1')).toBeFocused();
  await page.keyboard.press('PageDown');
  await expect(page.locator('.mod-head h1')).toHaveText('Don’t want the full stack?');
  await expect(deck).toContainText('2 of 5');
  await page.keyboard.press('PageUp');
  await expect(deck).toContainText('1 of 5');
  await deck.getByRole('button', { name: 'Next in deck' }).click();
  await deck.getByRole('button', { name: 'Next in deck' }).click();
  await expect(deck).toContainText('3 of 5');
  await expect(page.locator('.mod-head h1')).toHaveText('Migration with Nutanix Move');
  await expect(page.locator('.mod-head h1')).toBeFocused();
  // Search leaves the deck on; a module outside it can be added.
  await page.keyboard.press('/');
  await expect(page.getByRole('combobox', { name: 'Search modules and settings' })).toBeFocused();
  await page.keyboard.type('metro availabilty');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/nci\/dr\?deck=[^&]+&rep=metro$/);
  await expect(page.getByRole('group', { name: 'Replication' }).getByRole('button', { name: 'Metro Availability' })).toHaveAttribute('aria-pressed', 'true');
  await expect(deck).toContainText('4 of 5');
  await page.goto(`${FILE}#/storage?deck=nci%2Fhci%2Cnci%2Fdr`);
  await expect(page.getByRole('group', { name: 'Deck deck' })).toContainText('– of 2');
  await page.getByRole('button', { name: 'Add to deck' }).click();
  await expect(page.getByRole('group', { name: 'Deck deck' })).toContainText('3 of 3');
  // The same button stays, now "Added", so focus does not fall to the page.
  await expect(page.getByRole('button', { name: 'Added to deck' })).toBeFocused();
  // It has nothing left to press, so Space still pauses the animation.
  const play = page.locator('.playbar .pbtn').first();
  const before = await play.getAttribute('aria-label');
  await page.keyboard.press(' ');
  await expect(play).not.toHaveAttribute('aria-label', before ?? '');
  await page.getByRole('button', { name: 'End deck' }).click();
  await expect(page).toHaveURL(/#\/storage$/);
  await expect(page.getByRole('button', { name: 'Add to deck' })).toBeVisible();
  // Without a deck, Page Down is the browser's again.
  await page.keyboard.press('PageDown');
  await expect(page).toHaveURL(/#\/storage$/);
  expect(errors).toEqual([]);
});

test('Esc after Add to deck or End deck goes up a level and keeps that change', async ({ page }) => {
  await page.goto(`${FILE}#/nci`);
  await page.locator('[data-path="nci/hci"]').first().click();
  await expect(page.locator('.mod-head h1')).toHaveText('Legacy vs Nutanix HCI');
  await page.getByRole('button', { name: 'Add to deck' }).click();
  await expect(page).toHaveURL(/#\/nci\/hci\?deck=nci%2Fhci$/);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/nci\?deck=nci%2Fhci$/);
  await page.locator('[data-path="nci/dr"]').first().click();
  await expect(page.locator('.mod-head h1')).toHaveText('Disaster Recovery');
  await page.getByRole('button', { name: 'End deck' }).click();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/nci$/);
});
