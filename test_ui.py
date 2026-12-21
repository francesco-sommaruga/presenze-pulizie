from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width": 375, "height": 750}, locale="it-IT")
    page.set_default_timeout(3000)
    page.on("pageerror", lambda e: print(e))
    page.set_content("<presenze-pulizie></presenze-pulizie>")
    page.add_script_tag(path="custom_components/presenze_pulizie/panel.js")
    page.evaluate("""() => {
    const data={public:'abc',peer:'',rows:{}};
    document.querySelector('presenze-pulizie').hass={callWS:async ({save})=>{
    if(save)data.rows=save.value?{row:[{value:save.value,id:'1'}]}:{};
    return structuredClone(data)}}}""")
    page.get_by_text("Nuova presenza").click()
    for k, v in [
        ("start", "09:00"),
        ("end", "11:30"),
        ("rate", "12.50"),
        ("note", "<i>test</i>"),
    ]:
        page.locator("[name=" + k + "]").fill(v)
    page.get_by_text("Salva").click()
    assert (
        "31,25" in page.locator("#list").inner_text() and not page.locator("i").count()
    )
    page.get_by_text("Modifica", exact=True).click()
    page.locator("[name=paid]").check()
    page.get_by_text("Salva").click()
    assert "Pagato" in page.locator("#list").inner_text()
    assert page.evaluate("document.querySelector('presenze-pulizie').scrollWidth<=375")
    page.get_by_text("Modifica", exact=True).click()
    page.on("dialog", lambda d: d.accept())
    page.get_by_text("Elimina", exact=True).click()
    assert "Nessuna presenza" in page.locator("#list").inner_text()
    print("OK mobile, create, total, escape, paid, delete")
    browser.close()
