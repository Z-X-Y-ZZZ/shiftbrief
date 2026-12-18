"""Exercise keyboard and dialog-clearing in a plain private mobile-width tab."""
import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
html=Path(sys.argv[1]).resolve()
p=Path.cwd()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'))
    context=b.new_context(offline=True,viewport={'width':360,'height':720})
    page=context.new_page()
    page.goto(html.as_uri())
    trigger=page.locator('#import-open')
    dialog=page.locator('#replacement')
    detail=page.locator('#replacement-file')
    content=page.locator('#replacement-content')
    def open_file(path):
        with page.expect_file_chooser() as task:
            trigger.focus()
            page.keyboard.press('Enter')
        task.value.set_files(str(path))
        dialog.wait_for()
        assert page.evaluate('document.activeElement.id')=='replacement-cancel'
        assert detail.is_visible()
        assert detail.get_attribute('open') is None
    open_file(p/'older/water-gallery.json')
    detail.locator('summary').focus()
    page.keyboard.press('Enter')
    assert detail.get_attribute('open') is not None
    page.keyboard.press('Tab')
    assert page.evaluate('document.activeElement.id')=='replacement-content'
    assert content.evaluate('el => el.clientWidth <= el.parentElement.clientWidth')
    assert 'Avery' in content.inner_text()
    page.keyboard.press('Escape')
    dialog.wait_for(state='hidden')
    assert page.evaluate('document.activeElement.id')=='import-open'
    assert content.text_content()==''
    assert page.get_by_label('Handoff title').input_value()==''
    open_file(p/'newer/water-gallery.json')
    assert 'Blake' in content.text_content() and 'Avery' not in content.text_content()
    page.keyboard.press('Enter')
    dialog.wait_for(state='hidden')
    assert page.get_by_label('Handoff title').input_value()==''
    page.get_by_role('button',name='Load rehearsal').click()
    dialog.wait_for()
    assert not detail.is_visible() and content.text_content()==''
    page.keyboard.press('Escape')
    b.close()
print('Keyboard: default protection, inspect toggle, scroll focus, Escape/Enter cancellation, no stale file in rehearsal.')
