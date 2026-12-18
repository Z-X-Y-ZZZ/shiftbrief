const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {mkdtemp,readFile,writeFile,unlink,access,rm}=require('node:fs/promises');
const {join,resolve}=require('node:path');
const {tmpdir}=require('node:os');
const {pathToFileURL}=require('node:url');

const [file, policy] = process.argv.slice(2);
if (!file || !['rc2','hardened'].includes(policy)) throw Error('Usage: node missing-source.cjs HTML rc2|hardened');
const html=resolve(file);
const hash=b=>createHash('sha256').update(b).digest('hex');
const url=pathToFileURL(html).href;
const b=(p,name)=>p.getByRole('button',{name,exact:true});
const label=(p,name)=>p.getByLabel(name,{exact:true});
const title='Ventilation transfer';
const task='Check louver at station B';
const event='Raised damper manually';
const note='Witness note 17';
const expected={schema:'shiftbrief/v1',title,outgoing:'Warehouse shift 2',situation:'Airflow restored on branch B.',
 watch:'Recheck station B at 05:00 UTC.',health:'monitoring',
 timeline:[{at:'2025-08-12T04:20Z',label:event,note}],
 followups:[{task,owner:'Operator Delta',priority:'normal',status:'open',due:''}]};

async function save(p,path) {
  const wait=p.waitForEvent('download'); await b(p,'Export JSON').click();
  const dl=await wait; assert.equal(await dl.failure(),null);
  await dl.saveAs(path);
  const bytes=await readFile(path);
  assert.deepEqual(JSON.parse(bytes.toString('utf8')),expected);
  return bytes;
}
async function importFile(p,path,valid) {
  const wait=p.waitForEvent('filechooser'); await b(p,'Import JSON').click(); await (await wait).setFiles(path);
  if(valid) await p.getByRole('dialog',{name:'Review the next brief'}).waitFor();
  else await p.getByRole('status').getByText('not valid JSON', {exact:false}).waitFor();
}
function state(p) {return p.locator('#save-state').innerText();}
async function value(p) {
  assert.equal(await label(p,'Handoff title').inputValue(),title);
  assert.equal(await label(p,'Outgoing owner or shift').inputValue(),expected.outgoing);
  assert.match(await p.locator('#tasks').innerText(),/Check louver.*Operator Delta/s);
  assert.match(await p.locator('#events').innerText(),/Raised damper manually.*Witness note 17/s);
}
// Observe a real Chromium lifecycle. No dialog handler is registered unless
// attempting this particular close. Dirty confirmation is never auto-accepted.
async function closeOutcome(p,cancelWarning=false) {
  return new Promise((ok, bad)=>{
    const expiry=setTimeout(()=>{cleanup();bad(Error('No close or beforeunload event'));},4500);
    const cleanup=()=>{clearTimeout(expiry);p.off('close',closed);p.off('dialog',warning);};
    const closed=()=>{cleanup();ok('closed-without-prompt');};
    const warning=async d=>{
      cleanup();
      try{assert.equal(d.type(),'beforeunload');if(cancelWarning) await d.dismiss();else await d.accept();ok('beforeunload');}
      catch(e){bad(e);}
    };
    p.on('close',closed);p.on('dialog',warning);
    p.close({runBeforeUnload:true}).catch(e=>{cleanup();bad(e);});
  });
}

(async()=>{
 const run=await mkdtemp(join(tmpdir(),'shiftbrief-recovery-'));
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 const ctx=await browser.newContext({offline:true,acceptDownloads:true});
 const requests=[], errors=[];
 const newTab=async()=>{
  const p=await ctx.newPage();p.setDefaultTimeout(6000);
  p.on('request',r=>{if(/^https?:/.test(r.url())) requests.push(r.url());});
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);assert.equal(p.url(),url);
  assert.equal(await label(p,'Handoff title').inputValue(),'');
  return p;
 };
 try {
  const incoming=join(run,'download-from-temporary-location.json');
  const broken=join(run,'incomplete.json');
  await writeFile(broken,'{"schema":"shiftbrief/v1","title":"Cut off transfer"');
  const a=await newTab();
  await label(a,'Handoff title').click();await label(a,'Handoff title').fill(title);
  await label(a,'Outgoing owner or shift').fill(expected.outgoing);
  await label(a,'Current situation').fill(expected.situation);
  await label(a,'What the next shift should watch').fill(expected.watch);
  await label(a,'Follow-up task').fill(task);await label(a,'Responsible owner').fill('Operator Delta');await b(a,'Add follow-up').click();
  await label(a,'Event time (UTC)').fill('2025-08-12T04:20');await label(a,'Event label').fill(event);
  await label(a,'Event note (optional)').fill(note);await b(a,'Add event').click();
  const saved=await save(a,incoming);
  await b(a,'I verified the JSON copy').click();
  assert.equal(await closeOutcome(a),'closed-without-prompt');

  const p=await newTab();
  await importFile(p,broken,false);
  assert.equal(await label(p,'Handoff title').inputValue(),'');
  await importFile(p,incoming,true);
  await unlink(incoming); // Picked and parsed, then removable/temporary copy disappears.
  await assert.rejects(access(incoming),{code:'ENOENT'});
  await b(p,'Replace brief').click();
  await value(p);
  const afterImport=await state(p);
  await importFile(p,broken,false);
  await value(p);assert.equal(await state(p),afterImport);
  const observed=await closeOutcome(p,true);
  const output={chromium:browser.version(),html_sha256:hash(await readFile(html)),file_protocol:true,offline:true,
   original_backup_sha256:hash(saved),bytes_saved:saved.length,corrupt_import_kept_snapshot:true,
   source_absent_after_user_preview:true,loaded_board_matches_saved_copy:true,
   import_status:afterImport,close_outcome:observed};
  if(policy==='rc2') {
    assert.match(afterImport,/No changes beyond the loaded or verified copy/);
    assert.equal(observed,'closed-without-prompt');
    const q=await newTab();
    assert.equal(await label(q,'Handoff title').inputValue(),'');
    await assert.rejects(access(incoming),{code:'ENOENT'});
    output.reopen_started_blank_without_available_source=true;
  } else {
    assert.match(afterImport,/Imported snapshot.*retained copy/i);
    assert.equal(observed,'beforeunload');
    assert.equal(p.isClosed(),false);await value(p);
    const retained=join(run,'verified-retained-copy.json');
    const replacement=await save(p,retained);
    assert.deepEqual(replacement,saved);
    await b(p,'I verified the JSON copy').click();
    assert.equal(await closeOutcome(p),'closed-without-prompt');
    const q=await newTab();
    await importFile(q,retained,true);await b(q,'Replace brief').click();await value(q);
    assert.deepEqual(await readFile(retained),saved);
    const source='I checked the retained JSON matches this brief';
    assert.equal(await b(q,source).isVisible(),true);
    await label(q,'Current situation').fill('Edited during review');
    assert.equal(await b(q,source).isVisible(),false);
    await label(q,'Current situation').fill(expected.situation);
    await b(q,'Edit '+event).click();
    await label(q,'Event note (optional)').fill('Uncommitted review note');
    assert.equal(await b(q,source).isVisible(),false);
    await b(q,'Cancel timeline edit').click();
    assert.equal(await b(q,source).isVisible(),true);
    const requestsBefore=requests.length;
    let extraDownloads=0;q.on('download',()=>extraDownloads++);
    assert.deepEqual(await readFile(retained),saved);
    await b(q,source).click();
    assert.match(await q.getByRole('status').innerText(),/verified by you.*does not monitor/);
    assert.equal(await closeOutcome(q),'closed-without-prompt');
    assert.equal(extraDownloads,0);
    assert.equal(requests.length,requestsBefore);
    output.manual_retained_source_acknowledged_without_download=true;
    output.manual_source_ack_not_available_after_edit_or_draft=true;
    output.verified_reexport_sha256=hash(replacement);
    output.retained_copy_reopened_after_close=true;
  }
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  output.http_requests=0;output.app_errors=0;
  console.log(JSON.stringify(output,null,2));
 } finally {await ctx.close();await browser.close();await rm(run,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
