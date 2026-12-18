import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';

const [html, output, mode] = process.argv.slice(2);
if (!html || !output || !['rc1','rc2'].includes(mode)) throw Error('usage: node two-shifts.mjs HTML NEW_OUTPUT rc1|rc2');
const {chromium} = createRequire(import.meta.url)('playwright');
const runDir = resolve(output);
await mkdir(runDir);
const fileUrl = pathToFileURL(resolve(html)).href;
const bytesHash = bytes => createHash('sha256').update(bytes).digest('hex');
const title = 'Harbor pump handoff';
const samples = {
  night: {outgoing:'Night / BLUE', situation:'BLUE: isolated pump A', watch:'Watch blue pressure gauge', health:'investigating',
    task:'BLUE: check intake valve', owner:'Night operator', label:'BLUE: isolated pump A', note:'Night witness ONLY', at:'2025-07-06T02:00'},
  morning: {outgoing:'Morning / ORANGE', situation:'ORANGE: pump B in service', watch:'Watch orange pressure gauge', health:'monitoring',
    task:'ORANGE: review the bypass', owner:'Morning operator', label:'ORANGE: pump B reopened', note:'Morning witness ONLY', at:'2025-07-06T07:30'},
};
const browser = await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
const context = await browser.newContext({acceptDownloads:true,offline:true,viewport:{width:1280,height:900}});
const external = [], pageErrors = [];
const label = (p,n)=>p.getByLabel(n,{exact:true});
const button = (p,n)=>p.getByRole('button',{name:n,exact:true});
const preview = p=>p.getByRole('dialog',{name:'Review the next brief'});
const value = (p,n)=>label(p,n).inputValue();
const draft = 'ORANGE draft not yet on disk';
const report = {browser:browser.version(),protocol:'file:',same_origin_tabs:true,offline:true,html_sha256:bytesHash(await readFile(html))};

async function open() {
  const p=await context.newPage();
  p.setDefaultTimeout(7500);
  p.on('request',r=>{if(/^https?:/.test(r.url())) external.push(r.url());});
  p.on('pageerror',e=>pageErrors.push(e.message));
  await p.goto(fileUrl);
  assert.equal(p.url(),fileUrl);
  assert.match(await p.locator('.privacy').innerText(),/saved automatically/);
  assert.equal(await value(p,'Handoff title'),'');
  assert.equal(await value(p,'Outgoing owner or shift'),'');
  return p;
}
function expected(m,draftNote=m.note) {
  return {schema:'shiftbrief/v1',title,outgoing:m.outgoing,situation:m.situation,watch:m.watch,health:m.health,
    timeline:[{at:m.at+'Z',label:m.label,note:draftNote}],followups:[{task:m.task,owner:m.owner,priority:'normal',status:'open',due:''}]};
}
async function ui(p,m) {
  assert.equal(await value(p,'Handoff title'),title);
  assert.equal(await value(p,'Outgoing owner or shift'),m.outgoing);
  assert.equal(await value(p,'Current situation'),m.situation);
  assert.equal(await value(p,'What the next shift should watch'),m.watch);
  assert.equal(await p.locator('#metric-pending').innerText(),'1');
  assert.equal(await p.locator('#metric-events').innerText(),'1');
  assert.match(await p.locator('#tasks').innerText(),new RegExp(m.owner));
  assert.match(await p.locator('#events').innerText(),new RegExp(m.label));
}
async function fill(p,m) {
  await label(p,'Handoff title').click();
  await label(p,'Handoff title').fill(title);
  for(const [n,text] of [['Outgoing owner or shift',m.outgoing],['Current situation',m.situation],['What the next shift should watch',m.watch],['Follow-up task',m.task],['Responsible owner',m.owner]]) await label(p,n).fill(text);
  await p.locator('#overview-form select').selectOption(m.health);
  await button(p,'Add follow-up').click();
  for(const [n,text] of [['Event time (UTC)',m.at],['Event label',m.label],['Event note (optional)',m.note]]) await label(p,n).fill(text);
  await button(p,'Add event').click();
  await ui(p,m);
}
async function download(p,dir,want) {
  const dlEvent=p.waitForEvent('download');
  await button(p,'Export JSON').click();
  const dl=await dlEvent;
  assert.equal(await dl.failure(),null);
  assert.equal(dl.suggestedFilename(),'harbor-pump-handoff.json');
  await mkdir(join(runDir,dir));
  const disk=join(runDir,dir,dl.suggestedFilename());
  await dl.saveAs(disk);
  const bytes=await readFile(disk);
  assert.deepEqual(JSON.parse(bytes.toString('utf8')),want);
  assert.match(await p.locator('#save-state').innerText(),/not yet verified/);
  await button(p,'I verified the JSON copy').click();
  assert.match(await p.locator('#save-state').innerText(),/No changes beyond/);
  return {disk,bytes};
}
async function stage(p,disk) {
  const chooser=p.waitForEvent('filechooser');
  await button(p,'Import JSON').click();
  await (await chooser).setFiles(disk);
  await preview(p).waitFor();
  assert.equal(await button(preview(p),'Keep current brief').evaluate(el=>el===el.ownerDocument.activeElement),true);
  return {summary:await p.locator('#replacement-summary').innerText(),risk:await p.locator('#replacement-risk').innerText()};
}
async function replace(p) { await button(preview(p),'Replace brief').click(); }
async function cancel(p) { await button(preview(p),'Keep current brief').click(); await preview(p).waitFor({state:'hidden'}); }

try {
  const a=await open();
  await fill(a,samples.night);
  const old=await download(a,'night',expected(samples.night));
  const b=await open();
  await fill(b,samples.morning);
  await ui(a,samples.night); // The other tab never receives B's edits.
  const newer=await download(b,'morning',expected(samples.morning));
  assert.notEqual(bytesHash(old.bytes),bytesHash(newer.bytes));
  report.backups={basename:'harbor-pump-handoff.json',different_on_disk:true,
    night:{sha256:bytesHash(old.bytes),size:old.bytes.length},morning:{sha256:bytesHash(newer.bytes),size:newer.bytes.length}};

  // Subtle case: board B is already verified, both backups have identical title and counts.
  const oldIntoVerified=await stage(b,old.disk);
  await ui(b,samples.morning);
  if (mode==='rc1') {
    assert.doesNotMatch(oldIntoVerified.summary,/Night \/ BLUE|Morning \/ ORANGE/);
    assert.doesNotMatch(oldIntoVerified.risk,/differs|which copy is newer/);
  } else {
    assert.match(oldIntoVerified.summary,/Night \/ BLUE.*Morning \/ ORANGE/);
    assert.match(oldIntoVerified.risk,/differs.*cannot tell which copy is newer/);
  }
  report.old_into_verified_preview=oldIntoVerified;
  await cancel(b);
  await ui(b,samples.morning);

  // An editor draft must survive cancel and an explicit undo, not just saved fields.
  await button(b,'Edit '+samples.morning.label).click();
  await label(b,'Event note (optional)').fill(draft);
  assert.match(await b.locator('#draft-state').innerText(),/Not included in a JSON export/);
  const oldIntoDirty=await stage(b,old.disk);
  assert.match(oldIntoDirty.risk,/timeline draft/);
  await cancel(b);
  assert.equal(await value(b,'Event note (optional)'),draft);
  await stage(b,old.disk);
  await replace(b);
  await ui(b,samples.night);
  assert.match(await b.locator('#undo-state').innerText(),/unverified work/);
  await button(b,'Restore previous brief').click();
  await button(preview(b),'Restore this brief').click();
  await ui(b,samples.morning);
  assert.equal(await value(b,'Event note (optional)'),draft);
  report.import_cancel_and_restore_keep_draft=true;
  if (mode==='rc2') {
    // Same content is not a difference: first save the draft, then test after restoring pre-draft content later.
    assert.match(oldIntoDirty.risk,/differs.*cannot tell which copy is newer/);
  }

  const reloadPrompt=b.waitForEvent('dialog');
  const reload=b.reload().catch(()=>{});
  const warning=await reloadPrompt;
  assert.equal(warning.type(),'beforeunload');
  await warning.dismiss();
  await reload;
  await ui(b,samples.morning);
  assert.equal(await value(b,'Event note (optional)'),draft);
  const closePrompt=b.waitForEvent('dialog');
  await b.close({runBeforeUnload:true});
  const closeWarning=await closePrompt;
  assert.equal(closeWarning.type(),'beforeunload');
  await closeWarning.dismiss();
  assert.equal(b.isClosed(),false);
  report.dirty_reload_prompt_and_cancel=true;
  report.dirty_close_prompt_and_cancel=true;

  await button(b,'Save event').click();
  const latest=await download(b,'morning-after-undo',expected(samples.morning,draft));
  assert.notEqual(bytesHash(newer.bytes),bytesHash(latest.bytes));
  await b.reload();
  assert.equal(await value(b,'Handoff title'),'');
  assert.equal(await b.locator('#metric-events').innerText(),'0');
  assert.equal(await button(b,'Restore previous brief').isVisible(),false);
  report.clean_reload_started_blank_with_no_undo=true;
  await ui(a,samples.night);
  await Promise.all([a.waitForEvent('close'),a.close({runBeforeUnload:true})]);
  assert.equal(a.isClosed(),true);
  const reopened=await open();
  await stage(reopened,old.disk);
  assert.equal(await value(reopened,'Handoff title'),'');
  await replace(reopened);
  await ui(reopened,samples.night);
  const latestPreview=await stage(reopened,latest.disk);
  if(mode==='rc2') assert.match(latestPreview.risk,/cannot tell which copy is newer/);
  await replace(reopened);
  await ui(reopened,samples.morning);
  assert.match(await reopened.locator('#events').innerText(),new RegExp(draft));
  if(mode==='rc2') {
    const same=await stage(reopened,latest.disk);
    assert.doesNotMatch(same.risk,/differs|which copy is newer/);
    await cancel(reopened);
  }
  assert.deepEqual(await readFile(old.disk),old.bytes);
  assert.deepEqual(await readFile(newer.disk),newer.bytes);
  assert.deepEqual(await readFile(latest.disk),latest.bytes);
  assert.deepEqual(external,[]);
  assert.deepEqual(pageErrors,[]);
  report.close_reopen_old_backup_is_old_latest_backup_restores_new_work=true;
  report.latest_sha256=bytesHash(latest.bytes);
  report.http_requests=0;
  report.app_errors=0;
  const json=JSON.stringify(report,null,2)+'\n';
  await writeFile(join(runDir,'evidence.json'),json);
  process.stdout.write(json);
} finally { await context.close(); await browser.close(); }
