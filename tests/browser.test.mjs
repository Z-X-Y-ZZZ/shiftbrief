import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const html = new URL('../shiftbrief.html', import.meta.url).href;
let browser;

before(async () => {
  browser = await chromium.launch({ headless: true,
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
});
after(async () => { await browser?.close(); });

const ready = page => page.getByRole('dialog', { name: 'Review the next brief' });
async function rehearsal(page) {
  await page.getByRole('button', { name: 'Load rehearsal' }).click();
  await ready(page).getByRole('button', { name: 'Replace brief' }).click();
}
const loadFixture = page => page.locator('#import-file').setInputFiles(
  fileURLToPath(new URL('../examples/rehearsal.json', import.meta.url)),
);
async function download(page, name) {
  const answer = page.waitForEvent('download');
  await page.getByRole('button', { name }).click();
  return answer;
}

test('offline handoff: review, edit, actually download, mark verified, review reopened JSON', async () => {
  const context = await browser.newContext({ offline: true, acceptDownloads: true });
  try {
    const page = await context.newPage();
    const errors = [], network = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()); });
    await page.goto(html);
    await rehearsal(page);
    assert.match(await page.locator('#readiness').innerText(), /Assign an owner to 1 outstanding item/);

    await page.getByRole('button', { name: 'Edit Confirm the next billing export lands' }).click();
    await page.getByLabel('Responsible owner').fill('Riley');
    await page.getByLabel('Follow-up status').selectOption('blocked');
    await page.getByRole('button', { name: 'Save follow-up' }).click();
    assert.equal(await page.locator('#readiness-label').innerText(), 'Required handoff details are present.');
    assert.equal(await page.locator('#metric-blocked').innerText(), '1');

    await page.getByLabel('Event time (UTC)').fill('2025-09-04T18:30');
    await page.getByLabel('Event label').fill('Incoming shift joined');
    await page.getByRole('button', { name: 'Export JSON' }).click();
    assert.match(await page.getByRole('status').innerText(), /unfinished/);
    await page.getByRole('button', { name: 'Add event' }).click();
    assert.equal(await page.locator('#metric-events').innerText(), '3');

    const md = await download(page, 'Download .md');
    const markdown = await readFile(await md.path(), 'utf8');
    assert.match(markdown, /blocked.*Owner: Riley/);
    assert.match(markdown, /18:30Z.*Incoming shift joined/);
    assert.equal(md.suggestedFilename(), 'billing-export-delay.md');

    const json = await download(page, 'Export JSON');
    const file = await json.path();
    assert.match(await page.locator('#save-state').innerText(), /not yet verified/);
    assert.match(await page.getByRole('status').innerText(), /Open the downloaded file and check that its contents match the current brief/);
    assert.ok(await page.getByRole('button', { name: 'I verified the JSON copy' }).isVisible());
    await page.getByRole('button', { name: 'I verified the JSON copy' }).click();
    assert.match(await page.locator('#save-state').innerText(), /No changes/);
    assert.match(await page.getByRole('status').innerText(), /verified by you.*does not monitor the file/);

    const reopened = await context.newPage();
    await reopened.goto(html);
    await reopened.locator('#import-file').setInputFiles(file);
    await ready(reopened).waitFor();
    assert.equal(await reopened.getByLabel('Handoff title').inputValue(), '');
    assert.match(await ready(reopened).innerText(), /Billing export delay/);
    await ready(reopened).getByRole('button', { name: 'Replace brief' }).click();
    assert.equal(await reopened.getByLabel('Handoff title').inputValue(), 'Billing export delay');
    await reopened.getByRole('button', { name: 'Edit Confirm the next billing export lands' }).click();
    assert.equal(await reopened.getByLabel('Responsible owner').inputValue(), 'Riley');
    assert.equal(await reopened.getByLabel('Follow-up status').inputValue(), 'blocked');
    assert.equal(await reopened.locator('#metric-events').innerText(), '3');
    assert.deepEqual(errors, []);
    assert.deepEqual(network, []);
  } finally { await context.close(); }
});

test('bad JSON or a canceled valid replacement preserves all current content', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(html);
    await page.getByLabel('Handoff title').fill('Keep this brief');
    await page.locator('#import-file').setInputFiles({
      name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{'),
    });
    await page.getByRole('status').getByText('was not changed', { exact: false }).waitFor();
    assert.equal(await page.getByLabel('Handoff title').inputValue(), 'Keep this brief');
    await loadFixture(page);
    await ready(page).waitFor();
    assert.equal(await page.getByLabel('Handoff title').inputValue(), 'Keep this brief');
    assert.match(await ready(page).innerText(), /unverified changes/);
    await page.keyboard.press('Escape');
    await ready(page).waitFor({ state: 'hidden' });
    assert.equal(await page.getByLabel('Handoff title').inputValue(), 'Keep this brief');
    await page.getByRole('button', { name: 'New brief' }).click();
    assert.equal(await ready(page).evaluate(el => el.ownerDocument.activeElement.id), 'replacement-cancel');
    await page.keyboard.press('Enter');
    await ready(page).waitFor({ state: 'hidden' });
    assert.equal(await page.getByLabel('Handoff title').inputValue(), 'Keep this brief');
  } finally { await page.close(); }
});

test('restoring a replaced brief recovers unapplied follow-up and timeline edits', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(html);
    await rehearsal(page);
    await page.getByLabel('Handoff title').fill('Old shift work');
    await page.getByRole('button', { name: 'Edit Confirm the next billing export lands' }).click();
    await page.getByLabel('Responsible owner').fill('Draft owner');
    await page.getByRole('button', { name: 'Edit Retry queue drained' }).click();
    await page.getByLabel('Event note (optional)').fill('Unsubmitted evidence note');
    await page.getByRole('button', { name: 'New brief' }).click();
    assert.match(await ready(page).innerText(), /follow-up draft.*timeline draft/);
    await ready(page).getByRole('button', { name: 'Replace brief' }).click();
    assert.equal(await page.getByLabel('Handoff title').inputValue(), '');
    assert.match(await page.locator('#undo-state').innerText(), /unverified work/);
    await page.getByRole('button', { name: 'Restore previous brief' }).click();
    assert.match(await ready(page).innerText(), /Old shift work/);
    await ready(page).getByRole('button', { name: 'Restore this brief' }).click();
    assert.equal(await page.getByLabel('Handoff title').inputValue(), 'Old shift work');
    assert.equal(await page.getByLabel('Responsible owner').inputValue(), 'Draft owner');
    assert.equal(await page.getByLabel('Event note (optional)').inputValue(), 'Unsubmitted evidence note');
    await page.getByRole('button', { name: 'Export JSON' }).click();
    assert.match(await page.getByRole('status').innerText(), /unfinished/);
    await page.getByRole('button', { name: 'Save follow-up' }).click();
    await page.getByRole('button', { name: 'Save event' }).click();
    const md = await download(page, 'Download .md');
    const out = await readFile(await md.path(), 'utf8');
    assert.match(out, /Draft owner/);
    assert.match(out, /Unsubmitted evidence note/);
  } finally { await page.close(); }
});

test('cancelled download keeps warning on close; newer edits cannot verify an older copy', async () => {
  const context = await browser.newContext({ acceptDownloads: false });
  try {
    const page = await context.newPage();
    await page.goto(html);
    await rehearsal(page);
    await page.getByLabel('Handoff title').fill('A change without a saved copy');
    const attempted = await download(page, 'Export JSON');
    assert.ok(await attempted.failure(), 'download was rejected by the browser context');
    assert.match(await page.locator('#save-state').innerText(), /not yet verified/);
    const prompt = page.waitForEvent('dialog', { timeout: 5000 });
    await page.close({ runBeforeUnload: true });
    const question = await prompt;
    assert.equal(question.type(), 'beforeunload');
    await question.dismiss();
    assert.equal(page.isClosed(), false);
    await page.getByLabel('Handoff title').fill('A newer change');
    assert.equal(await page.getByRole('button', { name: 'I verified the JSON copy' }).isVisible(), false);
    assert.match(await page.locator('#save-state').innerText(), /unverified changes/);
  } finally { await context.close(); }
});

test('a newer replacement warns it will drop the older restore point', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(html);
    await rehearsal(page);
    await page.getByLabel('Handoff title').fill('Worth keeping');
    await page.getByRole('button', { name: 'New brief' }).click();
    await ready(page).getByRole('button', { name: 'Replace brief' }).click();
    assert.match(await page.locator('#undo-state').innerText(), /unverified work/);
    await page.getByRole('button', { name: 'Load rehearsal' }).click();
    assert.match(await ready(page).innerText(), /discard the older recovery copy/);
    await ready(page).getByRole('button', { name: 'Keep current brief' }).click();
    assert.match(await page.locator('#undo-state').innerText(), /unverified work/);
  } finally { await page.close(); }
});

test('small-screen layout, markup containment and replacement preview', async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 760 } });
  try {
    await page.goto(html);
    await rehearsal(page);
    await page.getByLabel('Current situation').fill('<img src=x onerror=alert(1)>');
    assert.equal(await page.locator('img').count(), 0);
    assert.match(await page.getByLabel('Markdown preview').inputValue(), /&lt;img/);
    await page.getByRole('button', { name: 'Load rehearsal' }).click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await ready(page).getByRole('button', { name: 'Keep current brief' }).click();
  } finally { await page.close(); }
});

test('same-title incoming copy identifies changed sections, never freshness', async () => {
  const context = await browser.newContext({offline:true});
  const page=await context.newPage();
  try {
    await page.goto(html);
    const incident = JSON.parse(await readFile(new URL('../examples/rehearsal.json', import.meta.url),'utf8'));
    const load = async value => {
      await page.locator('#import-file').setInputFiles({name:'same-handoff.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
      await ready(page).waitFor();
    };
    await load({...incident,outgoing:'Morning shift'});
    await ready(page).getByRole('button',{name:'Replace brief'}).click();
    await load({...incident,outgoing:'Night shift'});
    assert.match(await page.locator('#replacement-summary').innerText(),/Night shift.*Morning shift/);
    assert.match(await page.locator('#replacement-risk').innerText(),/differs.*cannot tell which copy is newer.*overview/);
    assert.equal(await page.getByLabel('Outgoing owner or shift').inputValue(),'Morning shift');
    await ready(page).getByRole('button',{name:'Keep current brief'}).click();
    await load({...incident,outgoing:'Morning shift'});
    assert.doesNotMatch(await page.locator('#replacement-risk').innerText(),/differs|which copy is newer/);
    await ready(page).getByRole('button',{name:'Keep current brief'}).click();
  } finally {await context.close();}
});

test('file contents can be inspected before confirmation with no carryover after cancel', async () => {
  const context = await browser.newContext({offline:true,viewport:{width:360,height:720}});
  const page = await context.newPage();
  try {
    await page.goto(html);
    const base = JSON.parse(await readFile(new URL('../examples/rehearsal.json',import.meta.url),'utf8'));
    const openFile = async owner => {
      const payload = structuredClone(base);
      payload.followups[0].owner = owner;
      const next = page.waitForEvent('filechooser');
      await page.getByRole('button',{name:'Import JSON',exact:true}).click();
      await (await next).setFiles({name:'same.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
      await ready(page).waitFor();
      assert.equal(await page.evaluate(()=>document.activeElement.id),'replacement-cancel');
      assert.equal(await page.locator('#replacement-content').isVisible(),false);
      await ready(page).getByText('Inspect selected JSON contents',{exact:true}).click();
      assert.equal(await page.locator('#replacement-content').isVisible(),true);
      assert.notEqual(await page.locator('#replacement-content').getAttribute('contenteditable'),'true');
      assert.equal(JSON.parse(await page.locator('#replacement-content').textContent()).followups[0].owner,owner);
    };
    await openFile('Avery');
    await page.keyboard.press('Escape');
    assert.equal(await page.getByLabel('Handoff title').inputValue(),'');
    assert.equal(await page.locator('#replacement-content').textContent(),'');
    await openFile('Blake');
    await ready(page).getByRole('button',{name:'Replace brief'}).click();
    assert.match(await page.locator('#tasks').innerText(),/Blake/);
    assert.match(await page.locator('#save-state').innerText(),/Imported snapshot only/);
  } finally {await context.close();}
});
