"""Reproduce same-metadata backup selection via real offline downloads and chooser."""
import hashlib,json,os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
html=Path(sys.argv[1] if len(sys.argv)>1 else 'shiftbrief-0.2.0rc2.html').resolve()
output=Path(sys.argv[2] if len(sys.argv)>2 else 'original-cold-files.json')
candidate=len(sys.argv)>3 and sys.argv[3]=='expect-visible-detail'
root=Path.cwd()
Data={}
def browser(pw):
    return pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'))
def new(b,make_mobile=False):
    opts={'viewport':{'width':360,'height':720}} if make_mobile else {}
    c=b.new_context(offline=True,accept_downloads=True,**opts)
    c.route("http**", lambda r:r.abort())
    p=c.new_page()
    signs={'network':[],'page_errors':[]}
    p.on('request',lambda r:signs['network'].append(r.url) if r.url.startswith(('http:','https:')) else None)
    p.on('pageerror',lambda e:signs['page_errors'].append(str(e)))
    p.goto(html.as_uri())
    assert p.get_by_label('Handoff title').input_value()==''
    return c,p,signs
def chooser(p,path):
    with p.expect_file_chooser() as fc: p.locator('#import-open').click()
    fc.value.set_files(str(path))
    dlg=p.get_by_role('dialog',name='Review the next brief')
    dlg.wait_for()
    assert p.evaluate('document.activeElement.id')=='replacement-cancel'
    if candidate:
        detail=dlg.locator('details').first
        detail.locator('summary').click()
    return dlg
def export(p,dest):
    with p.expect_download() as d: p.get_by_role('button',name='Export JSON').click()
    dest.mkdir(exist_ok=True)
    dest = dest / d.value.suggested_filename
    d.value.save_as(dest)
    p.get_by_role('button',name='I verified the JSON copy').click()
    os.utime(dest,ns=(1770000000000000000,1770000000000000000))
    return dest
def describe(path):
    return {'name':path.name,'length':path.stat().st_size,'mtime_ns':path.stat().st_mtime_ns,
            'sha':hashlib.sha256(path.read_bytes()).hexdigest()}
with sync_playwright() as pw:
    writer=browser(pw)
    ctx,p,signs=new(writer)
    for label,v in [('Handoff title','Water Gallery'),('Outgoing owner or shift','Night Dispatch'),('Current situation','Valve pressure stable.'),('What the next shift should watch','Confirm at the top of the hour.'),('Follow-up task','Verify north valve'),('Responsible owner','Avery')]:
        p.get_by_label(label).fill(v)
    p.get_by_role('button',name='Add follow-up').click()
    older=export(p,root/'older')
    p.get_by_role('button',name='Edit Verify north valve').click()
    p.get_by_label('Responsible owner').fill('Blake')
    p.get_by_role('button',name='Save follow-up').click()
    newer=export(p,root/'newer')
    assert not signs['network'] and not signs['page_errors']
    Data['browser_version']=writer.version
    writer.close()
    a,b=map(describe,(older,newer))
    assert {k:a[k] for k in a if k!='sha'} == {k:b[k] for k in b if k!='sha'}
    first,second=map(lambda x:json.loads(x.read_bytes()),(older,newer))
    assert first['followups'][0]['owner']=='Avery' and second['followups'][0]['owner']=='Blake'
    first['followups'][0]['owner']=second['followups'][0]['owner']
    assert first==second and a['sha']!=b['sha']
    Data['files']={'older':a,'newer':b}
    reader=browser(pw)
    ctx,p,signs=new(reader,True)
    d=chooser(p,older)
    old_text=d.inner_text()
    assert p.get_by_label('Handoff title').input_value()==''
    p.keyboard.press('Escape')
    d.wait_for(state='hidden')
    assert p.get_by_label('Handoff title').input_value()==''
    d=chooser(p,newer)
    new_text=d.inner_text()
    assert p.get_by_label('Handoff title').input_value()==''
    d.get_by_role('button',name='Replace brief').click()
    assert p.get_by_label('Handoff title').input_value()=='Water Gallery'
    assert 'Blake' in p.locator('#tasks').inner_text()
    d=chooser(p,older)
    warm_text=d.inner_text()
    assert 'Changed sections: follow-ups' in warm_text
    d.get_by_role('button',name='Keep current brief').click()
    assert 'Blake' in p.locator('#tasks').inner_text()
    assert not signs['network'] and not signs['page_errors']
    Data.update(old_cold=old_text,new_cold=new_text,old_while_current_held=warm_text,chosen_owner='Blake',**signs)
    reader.close()
output.write_text(json.dumps(Data,indent=2)+'\n')
if candidate:
    assert 'Avery' in old_text and 'Blake' not in old_text and 'Blake' in new_text and 'Avery' not in new_text
    assert 'Avery' in warm_text and 'cannot tell which copy is newer' in warm_text
else:
    assert old_text==new_text and 'Avery' not in old_text and 'Blake' not in new_text
print('Two same-name, size, time files proven distinct; cold summary equal:',old_text==new_text)
print('Original warm section-only preview:','Changed sections: follow-ups' in warm_text)
print('Cancel kept board; explicit replace restored exactly Blake; 0 HTTP/JS errors.')
