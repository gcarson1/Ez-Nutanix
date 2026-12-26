// Opens the built file, then every module, and checks it renders with no console errors.
import { type Page } from '@playwright/test';
import { LOOK, test, expect } from './fixture';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { MODULES } from './module-list';

const FILE = pathToFileURL(resolve('dist/index.html')).href;

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

test('landing page renders every pane and opens a module', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(FILE);
  await expect(page.getByRole('heading', { name: /One platform for all apps/ })).toBeVisible();
  for (const name of ['Prism Federation', 'Cloud Manager', 'Kubernetes Platform', 'Data Lens', 'Files, Objects', 'Cloud Native AOS', 'Database Service', 'Enterprise AI', 'Nutanix Cloud Infrastructure', 'Public cloud · NC2', 'OEM of your choice']) {
    await expect(page.getByRole('button', { name: new RegExp(name) }).first()).toBeVisible();
  }
  // The clouds' logos are part of the NC2 card: the card is the button, and Esc returns focus to it.
  await expect(page.getByRole('button', { name: 'AWS', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /Public cloud · NC2/ }).click();
  await expect(page.locator('.mod-head h1')).toHaveText('Hybrid & Public Cloud');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: /One platform for all apps/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Public cloud · NC2/ })).toBeFocused();
  await page.getByRole('button', { name: /Nutanix Cloud Infrastructure/ }).click();
  await expect(page.locator('.mod-head h1')).toHaveText('Nutanix Cloud Infrastructure');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: /One platform for all apps/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the menu switches the home page to the original slide design, and back, and remembers the choice', async ({ page }) => {
  // Many steps, and the CI runner is busy with the axe sweep at the same time.
  test.slow();
  const errors = watchErrors(page);
  await page.goto(FILE);
  await expect(page.locator('.hm')).toBeVisible();
  const pick = async () => {
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: 'UI settings' }).click();
    await page.getByRole('switch', { name: 'Original slide home page' }).click();
    await page.keyboard.press('Escape');
  };
  await pick();
  await expect(page.locator('.slide')).toBeVisible();
  await expect(page.locator('.hm')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /One Platform For All Apps, Data & AI Anywhere/ })).toBeVisible();
  // The slide keeps the external storage and ESXi layers, and each opens its tab of the same module.
  for (const [name, tab] of [['Nutanix with external storage', 'ext'], ['ESXi on Nutanix', 'esxi']]) {
    await page.getByRole('button', { name }).click();
    await expect(page.locator('.mod-head h1')).toHaveText('Don’t want the full stack?');
    expect(page.url()).toContain(`tab=${tab}`);
    await page.keyboard.press('Escape');
    await expect(page.locator('.slide')).toBeVisible();
  }
  // The choice is saved, and the switch shows it on every page. The page is not reloaded here: Chromium on a busy
  // machine can hand a reloaded file:// page an empty store for good, so reading the choice back at load is checked
  // by the tour tests below, which start from a saved choice.
  expect(await page.evaluate(() => localStorage.getItem('nax-home'))).toBe('slide');
  await page.getByRole('button', { name: 'Nutanix Cloud Infrastructure' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'UI settings' }).click();
  await expect(page.getByRole('switch', { name: 'Original slide home page' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('.slide-title')).toBeVisible();
  // The click waits for the page to settle, so the key handler is in place when H is pressed.
  await page.locator('.slide-title').click();
  await page.keyboard.press('h');
  await expect(page.locator('.hm')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const design of ['stack', 'slide']) {
  test(`guided tour walks the panes, and its card never covers the part it describes (${design} home page)`, async ({ page }) => {
    await page.addInitScript((d) => localStorage.setItem('nax-home', d), design);
    for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 768, height: 1024 }]) {
      await page.setViewportSize(size);
      await page.goto(FILE);
      await page.getByRole('button', { name: 'Take the tour' }).click();
      const card = page.getByRole('dialog', { name: 'Guided tour' });
      await expect(card).toBeVisible();
      for (let i = 0; i < 6; i++) {
        if (i) await card.getByRole('button', { name: 'Next' }).click();
        // Wait for the scroll to settle, then the spotlit part and the card must not overlap and both must be on screen.
        await expect
          .poll(() =>
            page.evaluate(() => {
              const a = document.querySelector('.spot')!.getBoundingClientRect();
              const c = document.querySelector('.tour-card')!.getBoundingClientRect();
              const bar = document.querySelector('.bar')!.getBoundingClientRect().bottom;
              const apart = a.bottom <= c.top || c.bottom <= a.top;
              return apart && a.top >= bar && a.bottom <= innerHeight && c.top >= bar && c.bottom <= innerHeight;
            }),
            { message: `${size.width}x${size.height} step ${i + 1}` },
          )
          .toBe(true);
      }
      await expect(card.getByRole('button', { name: 'Open Nutanix Cloud Infrastructure' })).toBeVisible();
    }
  });
}

test('H switches the home design only on the home page, outside dialogs, and mid-tour keeps the spotlight', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci`);
  await page.locator('.mod-head h1').click();
  await page.keyboard.press('h');
  expect(await page.evaluate(() => localStorage.getItem('nax-home'))).toBeNull();
  await page.goto(FILE);
  await page.locator('.hm-title').click();
  // With a dialog open, H leaves the page behind it alone.
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('h');
  await expect(page.locator('.hm')).toBeVisible();
  await page.keyboard.press('Escape');
  // Mid-tour, the new design takes over the spotlight and the card stays.
  await page.getByRole('button', { name: 'Take the tour' }).click();
  const card = page.getByRole('dialog', { name: 'Guided tour' });
  await expect(card).toBeVisible();
  await expect(page.locator('.hm .spot')).toHaveCount(1);
  await page.keyboard.press('h');
  await expect(page.locator('.slide .spot')).toHaveCount(1);
  await expect(card).toBeVisible();
  expect(errors).toEqual([]);
});

test('the menu button drops the top bar actions as bubbles', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/cluster`);
  const menu = page.getByRole('button', { name: 'Menu' });
  const bubbles = page.getByRole('group', { name: 'Menu' }).getByRole('button');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await menu.click();
  // Notes, Glossary, Keyboard shortcuts and UI settings: Back is its own button in the bar, not in the menu.
  await expect(bubbles).toHaveCount(4);
  // Esc closes it, keeps focus on the menu button and stays on the page.
  await page.keyboard.press('Escape');
  await expect(bubbles).toHaveCount(0);
  await expect(menu).toBeFocused();
  await expect(page).toHaveURL(/#\/nci\/cluster$/);
  // UI settings opens its switches; the theme switch turns dark on and the card stays open to show it.
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await menu.click();
  const settings = page.getByRole('button', { name: 'UI settings' });
  await settings.click();
  await expect(settings).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('group', { name: 'UI settings' }).getByRole('switch')).toHaveText([/Original slide home page/, /Full screen/, /Dark theme/, /New animations/]);
  const dark = page.getByRole('switch', { name: 'Dark theme' });
  await expect(dark).toHaveAttribute('aria-checked', 'false');
  await dark.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(dark).toHaveAttribute('aria-checked', 'true');
  await expect(dark).toBeFocused();
  // Esc from a switch closes the whole menu and hands focus back to the menu button.
  await page.keyboard.press('Escape');
  await expect(bubbles).toHaveCount(0);
  await expect(menu).toBeFocused();
  // Opening the menu again starts with the settings folded.
  await menu.click();
  await expect(page.getByRole('switch')).toHaveCount(0);
  // A click anywhere else closes it.
  await page.locator('.mod-head h1').click();
  await expect(bubbles).toHaveCount(0);
  // Checked again here: a late Esc going up a level would have changed the page by now.
  await expect(page).toHaveURL(/#\/nci\/cluster$/);
  // A dialog opened from a bubble hands focus back to the menu button.
  await menu.click();
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  // So does a shortcut typed while a bubble has focus.
  await menu.click();
  await page.getByRole('button', { name: 'Glossary' }).focus();
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  // On the home page there is nothing to go back to.
  await page.goto(FILE);
  await menu.click();
  await expect(bubbles).toHaveCount(4);
  await page.getByRole('button', { name: 'UI settings' }).click();
  await expect(page.getByRole('switch', { name: 'Original slide home page' })).toHaveAttribute('aria-checked', 'false');
  expect(errors).toEqual([]);
});

test('Back is a button in the top bar, with no menu to open first, and the home page has none', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/cluster`);
  await expect(page.getByRole('group', { name: 'Menu' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to Nutanix Cloud Infrastructure' }).click();
  await expect(page).toHaveURL(/#\/nci$/);
  await page.getByRole('button', { name: 'Back to platform' }).click();
  await expect(page.locator('main.home')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Back to/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('each menu bubble carries its name, and tapping the name runs that bubble', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`${FILE}#/nci/cluster`);
    expect(await page.evaluate(() => matchMedia('(hover: none)').matches), 'a touch screen cannot hover').toBe(true);
    await page.getByRole('button', { name: 'Menu' }).tap();
    // No keyboard here, so no Keyboard shortcuts bubble: Notes, Glossary and UI settings.
    await expect(page.getByRole('group', { name: 'Menu' }).getByRole('button')).toHaveCount(3);
    await expect(page.getByRole('button', { name: 'Keyboard shortcuts' })).toHaveCount(0);
    // The name lies over the Lab's scenario buttons: the tap must land on the bubble, not on them.
    await page.locator('.bubble[aria-label="Glossary"] .bubble-tip').tap();
    await expect(page.getByRole('complementary', { name: 'Glossary' })).toBeVisible();
    await expect(page).toHaveURL(/#\/nci\/cluster$/);
    expect(errors).toEqual([]);
  });
});

test('presenter, glossary and shortcuts open from the keyboard', async ({ page }) => {
  await page.goto(`${FILE}#/nci/cluster`);
  await expect(page.locator('.mod-head h1')).toBeVisible();
  await page.keyboard.press('p');
  await expect(page.getByRole('complementary', { name: /Presenter/ })).toBeVisible();
  await expect(page.getByText('Talk track')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('g');
  await expect(page.getByRole('complementary', { name: 'Glossary' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
});

// Nutanix 2.0 layout: at 1440x900 the picture starts high, the caption sits under it (not in the
// right column), and on animation pages the left column fits the window, so the page never scrolls.
for (const m of MODULES) {
  test(`module ${m.content.path} fits the first screen`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${FILE}#/${m.content.path}`);
    const dia = page.locator('.mod svg.diagram').first();
    await expect(dia).toBeVisible();
    expect((await dia.boundingBox())!.y, 'diagram top').toBeLessThan(260);
    const bar = page.locator('.playbar').first();
    if (await bar.count()) {
      const b = (await bar.boundingBox())!;
      expect(b.y + b.height, 'play bar bottom').toBeLessThanOrEqual(900);
    }
    await expect(page.locator('.show-side .follow'), 'caption in the right column').toHaveCount(0);
    // Pages with a fitted picture (not hubs like NCI, which list tiles below) never scroll.
    if (await page.locator('.show-main.fits').count()) expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 'page scroll').toBeLessThanOrEqual(0);
  });
}

for (const m of MODULES) {
  test(`module ${m.content.path} renders`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`${FILE}#/${m.content.path}`);
    await expect(page.locator('.mod-head h1')).toHaveText(m.content.title);
    await expect(page.locator('.mod svg.diagram').first()).toBeVisible();
    // Animations autoplay: wait until the clock has moved on, scrub one if there is a scrub bar, and check for errors.
    const scrub = page.locator('.playbar input.scrub').first();
    if (await scrub.count()) {
      // Any movement proves it plays: the clock caps a frame at 0.1 s, so a heavy page under a loaded software renderer moves slowly.
      await expect.poll(async () => Number(await scrub.inputValue()), { message: 'the clock advances', timeout: 15000 }).toBeGreaterThan(0);
      await scrub.fill('0');
      await expect(page.locator('.playbar .pbtn').first()).toHaveAttribute('aria-label', 'Play');
    }
    expect(errors).toEqual([]);
  });
}

test('cluster lab: scenario buttons sit above the picture and switch the story', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/cluster`);
  const pick = page.getByRole('group', { name: 'What happens' });
  for (const name of ['Data placement', 'Live migration', 'Planned shutdown', 'VM failover', 'Drive failure', 'CVM fails']) {
    await expect(pick.getByRole('button', { name })).toBeVisible();
  }
  const pickBox = await pick.boundingBox();
  const picBox = await page.locator('.dl-dia').boundingBox();
  expect(pickBox!.y).toBeLessThan(picBox!.y);
  await pick.getByRole('button', { name: 'VM failover' }).click();
  await expect(pick.getByRole('button', { name: 'VM failover' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.url()).toContain('sc=failover');
  await expect(page.getByRole('list', { name: 'Steps' })).toContainText('Node 2 fails');
  expect(errors).toEqual([]);
});

test('protection & capacity: erasure coding and blocks-and-racks tabs render and switch', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/capacity`);
  const tabs = page.getByRole('tablist', { name: 'Protection topics' });
  await tabs.getByRole('tab', { name: /Erasure coding/ }).click();
  await expect.poll(() => page.url()).toContain('tab=ec');
  await expect(page.locator('.mod svg.diagram').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'RF2 · 4/1 strip' })).toHaveAttribute('aria-pressed', 'true');
  await tabs.getByRole('tab', { name: 'Blocks and racks' }).click();
  await page.getByRole('button', { name: 'Node only' }).click();
  await expect.poll(() => page.url()).toContain('aw=node');
  await expect(page.locator('.mod svg.diagram').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('full-stack band opens the external storage and ESXi tabs', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(FILE);
  await page.getByRole('button', { name: /ESXi on Nutanix/ }).click();
  await expect(page.locator('.mod-head h1')).toHaveText('Don’t want the full stack?');
  const tabs = page.getByRole('tablist', { name: 'Ways to start' });
  await expect(tabs.getByRole('tab', { name: 'ESXi on Nutanix' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Convert to AHV later' }).click();
  await expect.poll(() => page.url()).toContain('go=conv');
  await expect(page.locator('.mod svg.diagram').first()).toBeVisible();
  await tabs.getByRole('tab', { name: 'Nutanix with external storage' }).click();
  await expect(page.locator('.xs-table tr', { hasText: 'Dell PowerFlex' })).toContainText('Dell SDC in the CVM');
  expect(errors).toEqual([]);
});

test('OEM of your choice opens the hardware page with every vendor', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(FILE);
  await page.getByRole('button', { name: /OEM of your choice/ }).click();
  await expect(page.locator('.mod-head h1')).toHaveText('OEM of Your Choice');
  await expect(page.getByRole('list', { name: 'Runs on' }).locator('li')).toHaveText(['Nutanix NX', 'Dell', 'HPE', 'Lenovo', 'Cisco', 'Fujitsu', 'Supermicro']);
  expect(errors).toEqual([]);
});

test('failure gauntlet: failure buttons sit above the picture, steps and caption below it, all on one screen; RF choice only for two nodes', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/failures`);
  const pick = page.getByRole('group', { name: 'What fails' });
  for (const name of ['Drive', 'Controller VM', 'Node', 'Block', 'Two nodes', 'Nearly full']) await expect(pick.getByRole('button', { name, exact: true })).toBeVisible();
  const steps = page.getByRole('list', { name: 'Steps' });
  expect((await pick.boundingBox())!.y).toBeLessThan((await page.locator('.gx-dia').boundingBox())!.y);
  await expect(page.locator('.show-main').getByRole('list', { name: 'Steps' })).toBeVisible();
  await expect(page.locator('.show-main .follow')).toBeVisible();
  await expect(page.locator('.show-side .follow')).toHaveCount(0);
  const dia = (await page.locator('.gx-dia').boundingBox())!;
  expect((await steps.boundingBox())!.y).toBeGreaterThan(dia.y + dia.height);
  // The left column fits the screen: the page itself does not scroll.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  await expect(page.getByRole('group', { name: 'Copies' })).toHaveCount(0);
  await pick.getByRole('button', { name: 'Two nodes', exact: true }).click();
  await expect.poll(() => page.url()).toContain('sc=double');
  await page.getByRole('group', { name: 'Copies' }).getByRole('button', { name: 'RF3 · 3 copies' }).click();
  await expect.poll(() => page.url()).toContain('cp=3');
  await steps.getByRole('button', { name: /Recovery/ }).click();
  await expect(steps.locator('[aria-current="step"]')).toContainText('Recovery');
  expect(errors).toEqual([]);
});

test('protection & capacity: RF2 opens on 3 nodes, RF3 moves to 5, and picking 8 sticks', async ({ page }) => {
  await page.goto(`${FILE}#/nci/capacity`);
  const nodes = page.getByRole('group', { name: 'Nodes' });
  await expect(nodes.getByRole('button', { name: '3', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'RF3 · 3 copies' }).click();
  await expect(nodes.getByRole('button', { name: '5', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await nodes.getByRole('button', { name: '8', exact: true }).click();
  await expect.poll(() => page.url()).toContain('nodes=8');
  await page.getByRole('button', { name: 'RF2 · 2 copies' }).click();
  await expect(nodes.getByRole('button', { name: '8', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('scenario state round-trips through the URL', async ({ page }) => {
  await page.goto(`${FILE}#/nci/capacity?nodes=12&rf=3&ft=3`);
  await page.reload();
  expect(page.url()).toContain('nodes=12');
  // The controls come back from the URL: 12 nodes and RF3 are pressed after the reload.
  await expect(page.getByRole('group', { name: 'Nodes' }).getByRole('button', { name: '12', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /RF3/ }).first()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('group', { name: 'Nodes' }).getByRole('button', { name: '8', exact: true }).click();
  await expect.poll(() => page.url()).toContain('nodes=8');
});

test('playback speed: the 1x button picks a speed every animation shares', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/edge`);
  const btn = page.locator('.playbar .speed-btn');
  await expect(btn).toHaveText('1x');
  await btn.click();
  const menu = page.getByRole('menu', { name: 'Playback speed' });
  await expect(menu.getByRole('menuitemradio')).toHaveText(['0.25', '0.5', '0.75', '✓Normal', '1.25', '1.5', '1.75', '2']);
  await menu.getByRole('menuitemradio', { name: '2', exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect(btn).toHaveText('2x');
  await page.keyboard.press('Shift+Comma');
  await expect(btn).toHaveText('1.75x');
  await page.goto(`${FILE}#/nci/lcm`);
  await expect(page.locator('.playbar .speed-btn')).toHaveText('1.75x');
  expect(errors).toEqual([]);
});

test('edge: the outcomes table picks size and event; nodes lose contact needs two nodes', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/edge`);
  const table = page.locator('.edge-matrix');
  const cell = (size: string, ev: string) => table.locator('tbody tr', { has: page.locator('th', { hasText: size }) }).locator('td').nth(['Drive fails', 'Node fails', 'Nodes lose contact', 'Link to the data center drops', 'Planned upgrade', 'Add a node'].indexOf(ev)).getByRole('button');
  await expect(cell('1 node', 'Nodes lose contact')).toBeDisabled();
  await expect(cell('2 nodes + Witness', 'Nodes lose contact')).toBeEnabled();
  await expect(cell('3 nodes', 'Nodes lose contact')).toBeEnabled();
  await cell('3 nodes', 'Nodes lose contact').click();
  await expect(cell('3 nodes', 'Nodes lose contact')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.url()).toContain('ev=peer');
  await expect.poll(() => page.url()).toContain('sz=3');
  await cell('1 node', 'Add a node').click();
  await expect.poll(() => page.url()).toContain('ev=expand');
  await expect(page.locator('.kpi .v', { hasText: 'Not supported' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('disaster recovery: NearSync and Sync share a choice, and Metro Availability live-migrates a planned move', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/dr`);
  const rep = page.getByRole('group', { name: 'Replication' });
  await expect(rep.getByRole('button')).toHaveText(['Async', 'NearSync / Sync', 'Metro Availability']);
  await rep.getByRole('button', { name: 'Metro Availability' }).click();
  await page.getByRole('button', { name: 'Planned failover' }).click();
  await expect.poll(() => page.url()).toContain('rep=metro');
  await expect(page.locator('.kpi .v', { hasText: 'No downtime' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('LCM: the failure scenario gives nothing away before the node fails', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/lcm?sc=fail`);
  await expect(page.getByRole('group', { name: 'What happens' }).getByRole('button')).toHaveText(['Healthy cluster', 'A node fails mid-upgrade']);
  const scrub = page.locator('.playbar input.scrub');
  await scrub.fill('0');
  await expect(page.locator('.lcm-dia')).not.toContainText('failed');
  await expect(page.locator('.lcm-dia')).not.toContainText('LCM holds');
  // a range input only takes values on its step, so set it the way a drag would
  await scrub.evaluate((r: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(r, String(Number(r.max) * 0.55));
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('.lcm-dia')).toContainText('failed');
  await expect(page.locator('.lcm-dia')).toContainText('LCM holds');
  expect(errors).toEqual([]);
});

test('legacy vs HCI: three tiers fold into one node, then nodes form a cluster', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci`);
  await page.locator('.subgrid .subtile').first().click();
  await expect(page.locator('.mod-head h1')).toHaveText('Legacy vs Nutanix HCI');
  const scrub = page.locator('.playbar input.scrub');
  const seek = (f: number) =>
    scrub.evaluate((r: HTMLInputElement, f) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(r, String(Number(r.max) * f));
      r.dispatchEvent(new Event('input', { bubbles: true }));
    }, f);
  const dia = page.locator('.hci-dia');
  // match the key exactly: "nodes on Ethernet" under Tiers to run would also match "Nodes"
  const kpi = (k: string) => page.locator('.kpi').filter({ has: page.locator('.k', { hasText: new RegExp(`^${k}$`) }) }).locator('.v');
  await seek(0.1);
  await expect(dia).toContainText('FC switch');
  // the 3-tier hosts sit on the same top-of-rack switches the cluster keeps
  await expect(dia).toContainText('VM and management traffic');
  await expect(kpi('Consoles')).toHaveText('3');
  // the three tiers are named on the left
  await expect(dia.locator('text.hci-tier-l')).toHaveText(['Compute', 'Networking', 'Storage']);
  await seek(0.48);
  await expect(dia).toContainText('Array controllers');
  // faded-out 3-tier parts are unmounted, not left at opacity 0
  await expect(dia).not.toContainText('FC switch');
  await expect(dia.locator('text.hci-tier-l')).toHaveCount(0);
  await seek(1);
  await expect(kpi('Nodes')).toHaveText('5');
  await expect(kpi('Consoles')).toHaveText('1');
  await expect(kpi('Storage controllers')).toHaveText('5');
  await expect(dia).toContainText('Top-of-rack switches');
  // Scale-Out vs 3-Tier was folded in here; its old links open this module
  await page.goto(`${FILE}#/nci/scale`);
  await expect(page.locator('.mod-head h1')).toHaveText('Legacy vs Nutanix HCI');
  expect(errors).toEqual([]);
});

test('Enterprise AI: the Agent Gateway tab routes, falls back, rate-limits and governs tools', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/ai`);
  await page.getByRole('tablist', { name: 'Enterprise AI topics' }).getByRole('tab', { name: 'Agent Gateway' }).click();
  await expect.poll(() => page.url()).toContain('tab=gw');
  const dia = page.locator('.gw-dia');
  await expect(dia).toContainText('Unified endpoint');
  await expect(dia).toContainText('MCP Gateway');
  await page.locator('.playbar input.scrub').evaluate((r: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(r, r.max);
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(dia).toContainText('customers.update · denied');
  expect(errors).toEqual([]);
});

test('Kubernetes Platform: the story is the Overview, and every part has its own animation', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nkp`);
  const tabs = page.getByRole('tablist', { name: 'Kubernetes Platform topics' });
  await expect(tabs.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.show-main .follow-k')).toHaveText(/Islands|Hidden work/);
  await expect(page.locator('.show-side')).toContainText('Also in NKP');
  const scenes: [tab: string, group: string | null, option: string, heading: RegExp][] = [
    ['Cluster lifecycle', 'Lifecycle', 'Create', /Declare the cluster|Cluster API builds it|in minutes|everywhere/],
    ['Cluster lifecycle', 'Lifecycle', 'Scale', /room to spare|Demand rises|autoscaler|Demand falls/],
    ['Cluster lifecycle', 'Lifecycle', 'Upgrade', /One cluster|Preflight|Platform applications|Workers|Upgraded/],
    ['Cluster lifecycle', 'Lifecycle', 'Self-heal', /healthy cluster|worker fails|restarts the pods|replaced/],
    ['Cluster lifecycle', 'Lifecycle', 'Air-gapped', /No way out|bundle|registry inside|mirror|checked images/],
    ['Dual-native', null, '', /virtual machines|NKP Metal|Physical workers|Kubernetes APIs|One operating model/],
    ['Fleet and tenants', 'Fleet', 'Workspaces', /Many clusters|Workspaces group|One sign-in|Tenants|Projects/],
    ['Fleet and tenants', 'Fleet', 'Attach a cluster', /did not create|Attach it|One view|upgrades stay/],
    ['Fleet and tenants', 'Fleet', 'GitOps', /lives in Git|a commit|Every cluster follows|Drift/],
    ['Fleet and tenants', 'Fleet', 'Observability', /is measured|One place|Insights|AI Navigator/],
    ['AI platform', null, '', /GPUs are scarce|queue|scheduler|four GPUs|catalog/],
    ['Apps and data', 'Apps and data', 'Traffic and storage', /request comes in|Ingress|Tenants cannot|Nutanix CSI|Shared storage/],
    ['Apps and data', 'Apps and data', 'Backup and recovery', /more than its data|Velero|mistake|NDK|recovers/],
  ];
  for (const [tab, group, option, heading] of scenes) {
    await tabs.getByRole('tab', { name: tab }).click();
    if (group) await page.getByRole('group', { name: group }).getByRole('button', { name: option }).click();
    await expect(page.locator('.show-main .follow-k'), `${tab} ${option}`).toHaveText(heading);
    await expect(page.locator('.show-main svg.diagram'), `${tab} ${option}`).toHaveCount(1);
    expect(await page.locator('.steps li').count(), `${tab} ${option}`).toBeGreaterThanOrEqual(4);
  }
  // Each scene ends on its outcome: play the last one to the end.
  await page.locator('.playbar input.scrub').evaluate((r: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(r, r.max);
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('.show-foot .kpis')).toContainText('Running at site B');
  // The lifecycle tab points to the upgrade animation instead of repeating it.
  await tabs.getByRole('tab', { name: 'Cluster lifecycle' }).click();
  await page.getByRole('link', { name: /LCM Rolling Upgrade/ }).click();
  await expect(page).toHaveURL(/#\/nci\/lcm\?tab=k8s$/);
  expect(errors).toEqual([]);
});

test('Enterprise AI opens on the Overview, which ends with every team on one platform', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/ai`);
  await expect(page.getByRole('tablist', { name: 'Enterprise AI topics' }).getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.show-main .follow-k')).toHaveText(/Every team wants AI|NAI on Kubernetes/);
  expect(await page.locator('.steps li').count()).toBe(6);
  await page.locator('.playbar input.scrub').evaluate((r: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(r, r.max);
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('.show-main .follow-k')).toHaveText('One platform for every team');
  await expect(page.locator('.show-foot .kpis')).toContainText('4 of 4');
  await expect(page.locator('.show-foot .kpis')).toContainText('Your data center');
  // A link from before the Overview still opens Model endpoint with its choice picked.
  await page.goto(`${FILE}#/ai?w=cloud`);
  await expect(page.getByRole('tablist', { name: 'Enterprise AI topics' }).getByRole('tab', { name: 'Model endpoint' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('group', { name: 'Where it runs' }).getByRole('button', { name: 'Public cloud' })).toHaveAttribute('aria-pressed', 'true');
  // ...and its choice does not trap the page there: the Overview tab still opens the Overview.
  await page.getByRole('tablist', { name: 'Enterprise AI topics' }).getByRole('tab', { name: 'Overview' }).click();
  await expect(page.getByRole('tablist', { name: 'Enterprise AI topics' }).getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
});

test('Unified Storage opens on the Overview, and an old File server link still opens Files', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/storage`);
  const tabs = page.getByRole('tablist', { name: 'Storage services' });
  await expect(tabs.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  expect(await page.locator('.steps li').count()).toBe(6);
  await page.locator('.playbar input.scrub').evaluate((r: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(r, r.max);
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('.show-main .follow-k')).toHaveText('The outcome');
  await expect(page.locator('.show-foot .kpis')).toContainText('Through LCM');
  // A link from before the Overview still opens Files with its choice picked.
  await page.goto(`${FILE}#/storage?fv=1`);
  await expect(tabs.getByRole('tab', { name: 'Files · SMB / NFS' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('group', { name: 'File server' }).getByRole('button', { name: '1 FSVM', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // ...and its choice does not trap the page there: the Overview tab still opens the Overview.
  await tabs.getByRole('tab', { name: 'Overview' }).click();
  await expect(tabs.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
});

test('Enterprise AI: every feature has its own animation, with tech previews named and no errors', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/ai`);
  const tabs = page.getByRole('tablist', { name: 'Enterprise AI topics' });
  const scenes: [tab: string, group: string, option: string, heading: RegExp, preview: boolean][] = [
    ['GPUs', 'GPU use', 'Share a GPU', /takes a whole GPU|MIG|slice/, false],
    ['GPUs', 'GPU use', 'Span GPUs', /one GPU|Tensor parallelism|Every GPU/, false],
    ['GPUs', 'GPU use', 'Span nodes', /one node|Pipeline parallelism|stage|throughput/, true],
    ['GPUs', 'GPU use', 'Hibernate', /GPU is taken|Hibernate|freed GPUs|Resume/, false],
    ['Faster answers', 'Technique', 'Speculative decoding', /token|draft model|guess|passes/, false],
    ['Faster answers', 'Technique', 'KV-cache offload', /notes|evicted|host memory|starts fast/, true],
    ['Models and data', 'Capability', 'Fine-tuning', /smaller model|LoRA|metrics|imported|Serve it/, false],
    ['Models and data', 'Capability', 'Roles and sharing', /catalog|Share only|role|refused/, false],
    ['Models and data', 'Capability', 'Grounded answers', /training|Upload|passages|cites/, false],
  ];
  for (const [tab, group, option, heading, preview] of scenes) {
    await tabs.getByRole('tab', { name: tab }).click();
    await page.getByRole('group', { name: group }).getByRole('button', { name: option }).click();
    await expect(page.locator('.show-main .follow-k'), option).toHaveText(heading);
    await expect(page.locator('.show-main svg.diagram'), option).toHaveCount(1);
    // Every step of the scene has a chip, and a preview feature says so in the picture and on the release line.
    expect(await page.locator('.steps li').count(), option).toBeGreaterThanOrEqual(3);
    await expect(page.locator('svg.diagram').getByText('Tech preview'), option).toHaveCount(preview ? 1 : 0);
    if (preview) await expect(page.locator('.show-facts .kpi').nth(0), option).toContainText('tech preview');
  }
  // The feature list on the Model endpoint tab opens the scene it names.
  await tabs.getByRole('tab', { name: 'Model endpoint' }).click();
  await page.getByRole('link', { name: 'Grounded answers' }).click();
  await expect(page).toHaveURL(/#\/ai\?o=rag&tab=own$/);
  await expect(page.getByRole('group', { name: 'Capability' }).getByRole('button', { name: 'Grounded answers' })).toHaveAttribute('aria-pressed', 'true');
  // The list that held the link is gone, so focus moves to the tab it opened.
  await expect(tabs.getByRole('tab', { name: 'Models and data' })).toBeFocused();
  expect(errors).toEqual([]);
});

test('external storage names every array with its own technology, no picker, NetApp counted as announced, and the footer shows the release', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/partial`);
  await expect(page.locator('.xs-table tbody b')).toHaveText(['Everpure FlashArray', 'Dell PowerStore', 'Dell PowerFlex', 'NetApp ONTAP']);
  await expect(page.locator('.xs-by')).toHaveText(['NVMe/TCP · FlashArray APIs', 'NVMe/TCP · PowerStore APIs (AOS 7.6)', 'Dell SDC in the CVM', 'NFS · ONTAP APIs (AFF, select FAS)']);
  // A plain list, not a picker: nothing above the picture is a toggle.
  await expect(page.locator('.show-top [aria-pressed]')).toHaveCount(0);
  await expect(page.locator('.xs-dia')).toContainText('Your existing array');
  await expect(page.locator('.kpi', { hasText: 'Supported arrays' })).toContainText('NetApp announced');
  await expect(page.locator('.kpi', { hasText: 'Supported arrays' }).locator('.v')).toHaveText('4');
  await expect(page.locator('.foot-bar .ver')).toHaveText('v2.0');
  expect(errors).toEqual([]);
});

test('the home page footer sits at the bottom of a tall window and shows the Slack handles', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${FILE}#/`);
  await expect(page.locator('.foot-bar .handle')).toHaveText(['@Besaw', '@GabeC on Slack']);
  const m = await page.evaluate(() => ({ doc: document.documentElement.scrollHeight, bottom: document.querySelector('.foot-bar')!.getBoundingClientRect().bottom }));
  expect(m.doc).toBeLessThanOrEqual(1080);
  expect(Math.round(m.bottom)).toBe(1080);
  expect(errors).toEqual([]);
});

test('arrow keys pause and scrub the animation in steps', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/dr`);
  const scrub = page.locator('.playbar input.scrub');
  await page.locator('.mod-head h1').click();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.playbar .pbtn')).toHaveAttribute('aria-label', 'Play');
  const max = Number(await scrub.getAttribute('max'));
  const a = Number(await scrub.inputValue());
  await page.keyboard.press('ArrowRight');
  const b = Number(await scrub.inputValue());
  expect(b - a).toBeCloseTo(max / 40, 1);
  await page.keyboard.press('ArrowLeft');
  expect(Number(await scrub.inputValue())).toBeCloseTo(a, 1);
  await page.keyboard.press('Shift+ArrowRight');
  const c = Number(await scrub.inputValue());
  expect(c).toBeGreaterThan(a);
  await page.keyboard.press('Shift+ArrowLeft');
  expect(Number(await scrub.inputValue())).toBeLessThan(c);
  expect(errors).toEqual([]);
});

test('Data Lens: Unusual activity shows the fixed rule missing a mass delete and UBA flagging it', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/datalens`);
  await page.getByRole('tab', { name: 'Unusual activity' }).click();
  await expect(page).toHaveURL(/#\/datalens\?tab=ua$/);
  await page.getByRole('button', { name: /One fixed rule for everyone/ }).click();
  await page.locator('.playbar input.scrub').evaluate((r: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(r, '7');
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('.show-foot .kpis')).toContainText('Missed');
  // Each step's chip lands on a picture that already matches its caption.
  await page.getByRole('button', { name: /Ben’s deletes flagged/ }).click();
  await expect(page.locator('.show-foot .kpis')).toContainText('Flagged');
  await expect(page.locator('.diagram')).toContainText('Anomaly · ben');
  await page.getByRole('button', { name: /Schedules and exclusions/ }).click();
  await expect(page.locator('.show-foot .kpis')).toContainText('svc-backup');
  await expect(page.locator('.diagram')).toContainText('Alerts today: 2');
  expect(errors).toEqual([]);
});

test('Intelligent Operations: the what-if slider jumps to the plan and changes the runway and the nodes to add', async ({ page }) => {
  test.skip(LOOK === 'legacy', 'the legacy look keeps the anomaly chart');
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/ncm?tab=ai`);
  await page.getByRole('slider', { name: /What if we add/ }).fill('90');
  await expect(page.locator('.follow')).toContainText('drop from 63 days to 6.');
  await expect(page.locator('.show-foot .kpis')).toContainText('6 days');
  await page.getByRole('button', { name: /Close the gap/ }).click();
  await expect(page.locator('.follow')).toContainText('what to add: 2 nodes');
  expect(page.url()).toContain('vms=90');
  // a typed link lands on the slider's own steps
  await page.goto(`${FILE}#/ncm?tab=ai&vms=55`);
  await expect(page.getByRole('slider', { name: /What if we add/ })).toHaveValue('60');
  expect(errors).toEqual([]);
});

test('Cloud Manager: opens on the overview, and each tab’s choice changes its story', async ({ page }) => {
  test.skip(LOOK === 'legacy', 'the legacy look keeps the four older tabs');
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/ncm`);
  await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.diagram')).toContainText('Online store');
  const caption = page.locator('.follow');
  const picture = page.locator('.diagram');

  await page.getByRole('tab', { name: 'Self-Service' }).click();
  await page.getByRole('button', { name: 'Large', exact: true }).click();
  await expect(caption).toContainText('only 28 are left, so it stops here');
  await page.getByRole('button', { name: /Nothing is built/ }).click();
  await expect(caption).toContainText('Nothing was built');
  await page.getByRole('button', { name: 'Small', exact: true }).click();
  await expect(caption).toContainText('Now the blueprint does the work');

  await page.getByRole('tab', { name: 'Cost' }).click();
  const idle = page.getByRole('slider', { name: 'Idle VMs removed' });
  await idle.fill('5');
  await expect(caption).toContainText('drops to $10,100, which is still over budget');
  await idle.fill('6');
  await expect(caption).toContainText('drops to $9,740, back under budget');
  await expect(idle).toHaveAttribute('aria-valuetext', /\$9,740, under budget/);

  await page.getByRole('tab', { name: 'Security' }).click();
  await page.getByRole('button', { name: 'Monitor', exact: true }).click();
  await expect(caption).toContainText('can still reach the database');
  await expect(picture).toContainText('Unexpected');
  await page.getByRole('button', { name: 'Enforce', exact: true }).click();
  await expect(caption).toContainText('can no longer reach the database');
  await expect(picture).toContainText('Blocked');
  expect(errors).toEqual([]);
});

const ALL_PAGES = ['nci', 'nci/hci', 'nci/cluster', 'nci/datapath', 'nci/capacity', 'nci/snapshots', 'nci/failures', 'nci/lcm', 'nci/network', 'nci/flow', 'nci/security', 'nci/dr', 'nci/move', 'nci/edge', 'central', 'ncm', 'nkp', 'datalens', 'storage', 'cnaos', 'ndb', 'ai', 'beacon', 'cloud', 'oem', 'partial'];

test('every page opens its right pane with Release version and License needed, and a Cloud Manager scene shows its own license', async ({ page }) => {
  const errors = watchErrors(page);
  for (const path of ALL_PAGES) {
    await page.goto(`${FILE}#/${path}`);
    const facts = page.locator('.show-facts .kpi');
    await expect(facts, path).toHaveCount(2);
    await expect(facts.nth(0).locator('.k'), path).toHaveText('Release version');
    await expect(facts.nth(1).locator('.k'), path).toHaveText('License needed');
    await expect(facts.nth(0).locator('.v'), path).not.toHaveText('');
    await expect(facts.nth(1).locator('.v'), path).not.toHaveText('');
  }
  await page.goto(`${FILE}#/ncm`);
  await expect(page.locator('.show-facts .kpi').nth(1).locator('.v')).toHaveText('NCM Starter to Ultimate');
  await page.getByRole('tab', { name: 'Security' }).click();
  await expect(page.locator('.show-facts .kpi').nth(1).locator('.v')).toHaveText('NCM Ultimate');
  // A tab or choice that needs something different shows its own lines.
  const lic = page.locator('.show-facts .kpi').nth(1).locator('.v');
  const rel = page.locator('.show-facts .kpi').nth(0).locator('.v');
  await page.goto(`${FILE}#/partial?tab=esxi`);
  await expect(lic).toHaveText('Nutanix license');
  await page.goto(`${FILE}#/partial`);
  await expect(lic).toHaveText('NCI-C (NCI Compute)');
  await page.goto(`${FILE}#/cnaos?on=metal`);
  await expect(rel).toHaveText('NKP 2.19');
  await expect(lic).toHaveText('NKP Pro or Ultimate');
  await page.goto(`${FILE}#/nci/lcm?tab=k8s`);
  await expect(lic).toHaveText('NKP Ultimate');
  await page.goto(`${FILE}#/nci/flow?tab=net`);
  await expect(lic).toHaveText('Listed from NCI Pro');
  // A feature at another stage says so on the release line, once, and no key number repeats it.
  const relSub = page.locator('.show-facts .kpi').nth(0).locator('.s');
  for (const [q, text] of [['tab=fast&f=kv', 'tech preview'], ['tab=gpu&g=nodes', 'tech preview'], ['tab=own', 'GA for models under 8B'], ['tab=gpu&g=hib', 'since NAI 2.3'], ['tab=gpu', 'since NAI 2.5'], ['tab=gw', 'tech preview']]) {
    await page.goto(`${FILE}#/ai?${q}`);
    await expect(rel, q).toHaveText('NAI 2.8');
    await expect(relSub, q).toContainText(text);
    await expect(page.locator('.show-foot .kpis'), q).not.toContainText(/Availability|Release version|License needed|from NAI|since NAI/);
  }
  await page.goto(`${FILE}#/ai?tab=gw`);
  await expect(lic).toHaveText('NAI plus Agent Gateway');
  await page.goto(`${FILE}#/cnaos`);
  await expect(relSub).toContainText('GA on Amazon EKS');
  await page.goto(`${FILE}#/cnaos?on=metal`);
  await expect(relSub).toContainText('confirm its support status');
  await page.goto(`${FILE}#/cloud?c=gcp`);
  await expect(rel).toHaveText('NC2 on Google Cloud is GA');
  await expect(page.getByRole('heading', { name: 'Availability' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the guided tour takes focus, keeps it, and gives it back', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(FILE);
  const start = page.getByRole('button', { name: 'Take the tour' });
  await start.click();
  const card = page.getByRole('dialog', { name: 'Guided tour' });
  await expect(card).toBeFocused();
  const inside = () => page.evaluate(() => !!document.querySelector('.tour-card')?.contains(document.activeElement));
  // Back is disabled on the first step, and a disabled button cannot keep focus: the card takes it.
  await card.getByRole('button', { name: 'Next' }).click();
  await card.getByRole('button', { name: 'Back' }).click();
  expect(await inside(), 'focus returns to the card when Back is disabled on step 1').toBe(true);
  // Through every step with the Next button, focus stays in the card.
  for (let i = 0; i < 12 && (await card.getByRole('button', { name: 'Next' }).count()); i++) {
    await card.getByRole('button', { name: 'Next' }).click();
    expect(await inside(), 'focus stays in the tour card').toBe(true);
  }
  await expect(card.getByRole('button', { name: /Open Nutanix Cloud Infrastructure/ })).toBeVisible();
  expect(await inside(), 'focus is in the card on the last step').toBe(true);
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Take the tour' })).toBeFocused();
  expect(errors).toEqual([]);
});

test('a screen reader hears the step you move to once, and not the loop playing by itself', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install();
  await page.goto(`${FILE}#/nci/hci`);
  const said = page.locator('.show-under .step-said');
  await expect(said).toHaveText('');
  // The caption is not a second live region on a page with a clock.
  await expect(page.locator('.show-under .follow')).not.toHaveAttribute('role', 'status');
  // Let the loop play through several steps by itself: nothing is spoken.
  await page.clock.runFor(40_000);
  await expect(page.locator('.steps li.now .n')).not.toHaveText('1');
  await expect(said, 'silent while the loop plays').toHaveText('');
  // Jump to a step: its heading and caption are spoken once, the heading not repeated.
  await page.locator('.steps li button').nth(1).click();
  await expect(said).toContainText(/^Step 2 of \d+: \S/);
  expect(await said.textContent()).not.toMatch(/^Step \d+ of \d+: (.{6,}?)\. \1/);
  await page.locator('.steps li button').nth(2).click();
  await expect(said).toContainText(/^Step 3 of \d+: \S/);
  // A three-part caption (year, title, text) is not repeated either.
  await page.goto(`${FILE}#/beacon`);
  await page.locator('.steps li button').nth(1).click();
  await expect(page.locator('.show-under .step-said')).toContainText(/^Step 2 of \d+: 2024/);
  const beacon = (await page.locator('.show-under .step-said').textContent()) ?? '';
  expect(beacon.match(/Kubernetes storage joins/g)?.length, 'the title is said once').toBe(1);
  expect(errors).toEqual([]);
});

test('printing holds the outcome frame and puts the page back afterwards', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nax-theme', 'dark'));
  await page.goto(`${FILE}#/nci/hci`);
  const html = page.locator('html');
  const scrub = page.locator('.playbar input.scrub');
  const playBtn = page.locator('.playbar .pbtn').first();
  const said = page.locator('.show-under .step-said');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  // Paused in the first step: printing shows the outcome (the last step) in the light theme, and Cancel or Print puts it all back.
  await playBtn.click();
  await expect(playBtn).toHaveAttribute('aria-label', 'Play');
  await scrub.evaluate((r: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(r, '1');
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const before = Number(await scrub.inputValue());
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect.poll(async () => Number(await scrub.inputValue())).toBeGreaterThan(before);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect.poll(async () => Number(await scrub.inputValue())).toBe(before);
  await expect(playBtn).toHaveAttribute('aria-label', 'Play');
  await expect(said, 'neither move is spoken as a step').toHaveText('');
  // Printing while the animation plays: it plays again afterwards.
  await playBtn.click();
  await expect(playBtn).toHaveAttribute('aria-label', 'Pause');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(playBtn).toHaveAttribute('aria-label', 'Play');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(playBtn).toHaveAttribute('aria-label', 'Pause');
  await expect(said).toHaveText('');
});

test('the download menu prints a report or saves the animation as a GIF', async ({ page }) => {
  // The shortest loop, at 2x, keeps the recording to a few seconds.
  test.setTimeout(120_000);
  await page.addInitScript(() => localStorage.setItem('nax-speed', '2'));
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/cluster`);
  const dl = page.getByRole('button', { name: 'Download', exact: true });
  await dl.click();
  await expect(dl).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Print report' })).toBeFocused();
  await expect(page.locator('.dl-note')).toContainText('slide decks');
  // Esc closes it and gives focus back.
  await page.keyboard.press('Escape');
  await expect(page.locator('.dl-menu')).toHaveCount(0);
  await expect(dl).toBeFocused();
  await expect(page.locator('.mod-head h1')).toHaveText('Cluster & DSF Lab');
  await dl.click();
  const saved = page.waitForEvent('download', { timeout: 100_000 });
  await page.getByRole('button', { name: 'Download animation GIF' }).click();
  await expect(page.getByRole('button', { name: /Stop making the GIF/ })).toBeVisible();
  await expect(page.locator('.show')).toHaveJSProperty('inert', true);
  // Shortcut keys wait until it is done: T would switch the theme mid-GIF, F would hide the menu in full screen.
  const theme = await page.locator('html').getAttribute('data-theme');
  for (const key of ['t', 'f']) await page.keyboard.press(key);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme!);
  await expect(page.locator('body')).not.toHaveClass(/\bstage\b/);
  await expect(page.getByRole('button', { name: /Stop making the GIF/ })).toBeVisible();
  const file = await saved;
  expect(file.suggestedFilename()).toBe('cluster-dsf-lab-data-placement.gif');
  const bytes = readFileSync(await file.path());
  expect(bytes.subarray(0, 6).toString()).toBe('GIF89a');
  expect(bytes.length).toBeGreaterThan(20_000);
  await expect(page.locator('.toast')).toHaveText('Saved cluster-dsf-lab-data-placement.gif');
  // The page is back: clickable, and the animation plays again.
  await expect(page.locator('.show')).toHaveJSProperty('inert', false);
  await expect(page.locator('.playbar .pbtn').first()).toHaveAttribute('aria-label', 'Pause');
  // And the keys work again.
  await page.locator('.mod-head h1').press('t');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', theme!);
  // A page without an animation offers only the report.
  await page.goto(`${FILE}#/nci`);
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Download animation GIF' })).toBeDisabled();
  await expect(page.locator('.dl-note')).toHaveText('This page has no animation to export.');
  expect(errors).toEqual([]);
});

test('a printed page is a leave-behind: the picture, every step, the key numbers, the About text and the caveats', async ({ page }) => {
  // The width a sheet of paper gives (Letter or A4 with margins), not the 1600 px of the other tests.
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.goto(`${FILE}#/nci/flow?tab=net`);
  await expect(page.getByRole('button', { name: 'Download', exact: true })).toBeVisible();
  await expect(page.locator('.print-steps')).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.print-steps')).toBeVisible();
  expect(await page.locator('.print-steps li').count()).toBeGreaterThanOrEqual(3);
  for (const hidden of ['.bar', '.steps', '.dl', '.playbar .pbtn', '.playbar input.scrub']) await expect(page.locator(hidden).first(), hidden).toBeHidden();
  for (const shown of ['.mod-head h1', '.show-stage svg.diagram', '.show-facts', '.show-foot .kpis', '.side-about', '.illus-note', '.print-foot']) await expect(page.locator(shown).first(), shown).toBeVisible();
  // Which tab it is, and the disclaimer a customer must see with a simplified picture.
  await expect(page.getByRole('tab', { name: 'Virtual Networking' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Network Security' })).toBeHidden();
  await expect(page.locator('.print-foot')).toContainText(/Facts checked on.*Illustrative visualization/s);
  await expect(page.locator('.illus-note').first()).toContainText('Illustrative:');
  // Nothing is clipped at paper width.
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.show-main .diagram-scroll')!).maskImage)).toBe('none');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('F turns on the stage: the bar folds into a pill, the footer goes, and no module scrolls at projector sizes', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  // The browser refuses full screen here, as some do, so the stage is layout only: in CI's Linux Chromium a real
  // full screen window can't be resized to the projector sizes below.
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('refused'));
  });
  await page.goto(`${FILE}#/nci/cluster`);
  await expect(page.locator('.mod-head h1')).toBeFocused();
  await page.keyboard.press('f');
  await expect(page.locator('body')).toHaveClass(/\bstage\b/);
  await expect(page.locator('.foot-bar')).toBeHidden();
  await expect(page.locator('.crumbs')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Exit full screen' })).toBeVisible();
  for (const size of [{ width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(size);
    // Margins around the edges: 48px at the sides from 760px tall, the tight 32px on a 720p projector.
    await page.goto(`${FILE}#/nci/cluster`);
    await expect(page.locator('.mod-head h1')).toBeVisible();
    const left = (await page.locator('.mod-head h1').boundingBox())!.x;
    if (size.height < 760) expect(left, `${size.width}x${size.height}`).toBe(32);
    else expect(left, `${size.width}x${size.height}`).toBeGreaterThanOrEqual(48);
    for (const m of MODULES) {
      await page.goto(`${FILE}#/${m.content.path}`);
      await expect(page.locator('.mod-head h1')).toHaveText(m.content.title);
      if (!(await page.locator('.show-main.fits').count())) continue;
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight), { message: `${m.content.path} at ${size.width}x${size.height} scrolls` }).toBeLessThanOrEqual(0);
    }
  }
  // Esc leaves the stage and stays on the page; a second Esc goes up a level as usual.
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/\bstage\b/);
  await expect(page.locator('.foot-bar')).toBeVisible();
  expect(errors).toEqual([]);
});

test('data path: an external array keeps the data, and the CVM still carries the write there', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/datapath`);
  await page.getByRole('group', { name: 'Where data lives' }).getByRole('button', { name: 'External array' }).click();
  await expect(page).toHaveURL(/where=ext/);
  await expect(page.getByRole('group', { name: 'What happens' }), 'the HCI choices go').toHaveCount(0);
  await expect(page.locator('.show-side')).toContainText('NCI Compute (NCI-C)');
  await expect(page.locator('.show-side')).toContainText('Copies on other nodes');
  await page.getByRole('list', { name: 'Steps' }).getByRole('button', { name: /Done/ }).click();
  await expect(page.locator('.show-side')).toContainText('Yes');
  await page.getByRole('group', { name: 'Where data lives' }).getByRole('button', { name: 'HCI' }).click();
  await expect(page.getByRole('group', { name: 'What happens' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the New animations switch swaps the whole look and remembers it, and N does the same', async ({ page }) => {
  const errors = watchErrors(page);
  // A viewer who has chosen nothing gets the legacy animations.
  await page.addInitScript(() => localStorage.removeItem('nax-look'));
  await page.goto(`${FILE}#/nci/failures`);
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-look', 'legacy');
  await expect(page.locator('svg.diagram').first()).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'UI settings' }).click();
  const sw = page.getByRole('switch', { name: 'New animations' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await expect(html).toHaveAttribute('data-look', 'new');
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  // only the chosen look's styles are on
  expect(await page.evaluate(() => [...document.querySelectorAll('style[data-look]')].map((s) => `${(s as HTMLElement).dataset.look}:${(s as HTMLStyleElement).media}`).sort())).toEqual(['legacy:not all', 'new:all']);
  await expect(page.locator('svg.diagram').first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('nax-look'))).toBe('new');
  await page.keyboard.press('Escape');
  await page.locator('.mod-head h1').click();
  await page.keyboard.press('n');
  await expect(html).toHaveAttribute('data-look', 'legacy');
  expect(errors).toEqual([]);
});

test('the menu points at what is new: a green dot, then a blue one on UI settings, then New tags until a switch is flipped', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${FILE}#/nci/cluster`);
  const dot = (kind: string) => page.locator(`.cue-${kind}`);
  await expect(dot('ok')).toHaveCount(1);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(dot('ok')).toHaveCount(0);
  await expect(dot('flow')).toHaveCount(1);
  await page.getByRole('button', { name: 'UI settings' }).click();
  await expect(dot('flow')).toHaveCount(0);
  const tags = page.locator('.new-tag');
  await expect(page.getByRole('switch', { name: 'Original slide home page' }).locator('.new-tag')).toHaveText('New');
  await expect(page.getByRole('switch', { name: 'New animations' }).locator('.new-tag')).toHaveText('New');
  await expect(tags).toHaveCount(2);
  // A tag goes when its own switch is flipped; the others stay.
  await page.getByRole('switch', { name: 'New animations' }).click();
  await expect(tags).toHaveCount(1);
  await expect(page.getByRole('switch', { name: 'Dark theme' }).locator('.new-tag')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('nax-seen'))).toBe('menu,settings,animations');
  expect(errors).toEqual([]);
});

// Not a reload of the page above: Chromium on busy CI machines can hand a reloaded file:// page an empty store.
test('the menu cues stay gone once they have been seen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nax-seen', 'menu,settings,home,animations'));
  await page.goto(`${FILE}#/nci/cluster`);
  await expect(page.locator('.bar-menu')).toBeVisible();
  await expect(page.locator('.cue')).toHaveCount(0);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'UI settings' }).click();
  await expect(page.getByRole('switch', { name: 'New animations' })).toBeVisible();
  await expect(page.locator('.cue, .new-tag')).toHaveCount(0);
});

