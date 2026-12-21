// The tests run in one animation look at a time, picked with NAX_LOOK=new|legacy (the default is new);
// CI runs both. The page starts with that look chosen the way a viewer's menu choice is remembered.
import { test as base, expect } from '@playwright/test';

export const LOOK = process.env.NAX_LOOK === 'legacy' ? 'legacy' : 'new';

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript((look) => localStorage.setItem('nax-look', look), LOOK);
    await use(page);
  },
});
export { expect };
