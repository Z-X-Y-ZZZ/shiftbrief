"""Independent 'retained file' path; no monkeypatching production DOM or storage."""
import json,os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path.cwd()
html=Path(sys.argv[1]).resolve()
source=root/'newer/water-gallery.json'
evidence={}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'))
    ctx=browser.new_context(offline=True,accept_downloads=True)
    def launch():
        p=ctx.new_page()
        p.goto(html.as_uri())
        p.set_default_timeout(6000)
        assert p.get_by_label('Handoff title').input_value()==''
        return p
    def choose(p):
        with p.expect_file_chooser() as fc:
            p.locator('#import-open').click()
        fc.value.set_files(str(source))
        p.get_by_role('button',name='Replace brief').click()
        assert 'Blake' in p.locator('#tasks').inner_text()
    p=launch()
    choose(p)
    verify=p.locator('#confirm-source')
    assert verify.is_visible()
    evidence['status_unchecked']=p.locator('#save-state').inner_text()
    with p.expect_event('dialog') as response:
        p.close(run_before_unload=True)
    dlg=response.value
    assert dlg.type=='beforeunload'
    dlg.dismiss()
    assert not p.is_closed()
    p.get_by_label('Follow-up task').fill('Draft task, not on disk')
    assert not verify.is_visible()
    p.get_by_role('button',name='Clear follow-up draft').click()
    assert verify.is_visible()
    p.get_by_label('Current situation').fill('Different, not on disk.')
    assert not verify.is_visible()
    p.get_by_label('Current situation').fill('Valve pressure stable.')
    assert verify.is_visible()
    # The test operator actually validates the retained file has the same data.
    retained=json.loads(source.read_bytes())
    assert retained['followups'][0]['owner']=='Blake'
    actual=json.loads((root/'older/water-gallery.json').read_bytes())
    assert actual['followups'][0]['owner']!='Blake' and actual!=retained
    verification_label=verify.inner_text()
    verify.click()
    evidence['verification_label']=verification_label
    evidence['status_checked']=p.locator('#save-state').inner_text()
    assert not verify.is_visible()
    unexpected=[]
    def handle(dialog):
        unexpected.append(dialog.type)
        dialog.accept()
    p.on('dialog',handle)
    with p.expect_event('close'): p.close(run_before_unload=True)
    assert unexpected==[]
    p=launch()
    choose(p)
    assert p.locator('#confirm-source').is_visible() # Previous manual check was tab-only.
    p.close()
    browser.close()
evidence.update(unchecked_prompt=True,verified_clean_prompt=False,
                local_change_must_export=True,draft_must_resolve=True,
                reopening_blank_and_verification_tab_only=True)
(root/'retention-peer.json').write_text(json.dumps(evidence,indent=2)+'\n')
print(json.dumps(evidence))
