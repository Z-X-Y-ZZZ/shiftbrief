/**
 * Optional baseline reproduction with the original 0.1.0 HTML.
 * Requires Playwright and a Chromium executable, just like test:browser.
 */
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');

async function main() {
  if (process.argv.length !== 3) throw Error('Usage: node examples/verify-legacy-loss.cjs /path/to/v0.1.0/shiftbrief.html');
  const browser = await chromium.launch({
    headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  });
  try {
    const c = await browser.newContext({ offline: true, acceptDownloads: false });
    const page = await c.newPage();
    await page.goto(pathToFileURL(resolve(process.argv[2])).href);
    await page.getByRole('button', { name: 'Load rehearsal' }).click();
    await page.getByLabel('Handoff title').fill('Not on disk');
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export JSON' }).click();
    assert.ok(await (await pending).failure(), 'expected a blocked download');
    let dialogs = 0;
    page.on('dialog', async d => { dialogs++; await d.accept(); });
    const closed = page.waitForEvent('close');
    await page.close({ runBeforeUnload: true });
    await closed;
    assert.equal(dialogs, 0);
    console.log('v0.1.0: JSON download rejected; tab closed without an unsaved-work alert.');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
