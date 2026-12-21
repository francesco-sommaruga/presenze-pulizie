from playwright.sync_api import sync_playwright
import json, os, sys

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width": 375, "height": 750}, locale="it-IT")
    page.set_default_timeout(2500)
    page.on("pageerror", lambda e: print(e))
    page.set_content(
        "<style>body{margin:0;height:100vh}</style><presenze-pulizie></presenze-pulizie>"
    )
    page.add_script_tag(path="custom_components/presenze_pulizie/panel.js")
    values = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else []
    page.evaluate(
        """values => {
    const data={public:'abc',peer:'',rows:{}};
    for (const v of values)data.rows[v.day]=[{value:v,id:v.day}];
    document.querySelector('presenze-pulizie').hass={callWS:async ({save})=>{
    if(save){if(save.value)data.rows[save.value.day]=[{value:save.value,id:'1'}];else delete data.rows[save.row]}
    return structuredClone(data)}}}""",
        values,
    )

    def month(m):
        page.locator("#month").evaluate(
            "(el,m)=>{el.value=m;el.dispatchEvent(new Event('change'))}", m
        )

    if values:
        month("2026-12")
        text = page.locator("#list").inner_text()
        assert "11 h" in text and "39 h" in text and "5 gg" in text and "8 h" in text, (
            text
        )
        page.screenshot(path=os.path.join(os.path.dirname(sys.argv[1]), "test.png"))
        page.get_by_text("Settimane", exact=True).click()
        assert "28 dic" in page.locator("#list").inner_text()
        month("2027-01")
        page.get_by_text("Riepilogo", exact=True).click()
        assert "759 h" in page.locator("#list").inner_text()
        page.get_by_text("Calendario", exact=True).click()
    month("2028-04")
    page.locator("#add").click()
    for k, v in [
        ("site", "Sede A"),
        ("start", "09:00"),
        ("end", "11:30"),
        ("note", "<i>test</i>"),
    ]:
        page.locator("[name=" + k + "]").fill(v)
    page.locator("select").select_option("Permesso")
    page.get_by_text("Salva").click()
    assert (
        "2 h 30 min" in page.locator("#list").inner_text()
        and not page.locator("i i").count()
    )
    page.locator("button.entry").click()
    page.locator("select").select_option("Ferie")
    page.get_by_text("Salva").click()
    assert "1 gg" in page.locator("#list").inner_text()
    assert page.evaluate("document.querySelector('presenze-pulizie').scrollWidth<=375")
    page.locator("button.entry").click()
    page.on("dialog", lambda d: d.accept())
    page.get_by_text("Elimina", exact=True).click()
    assert "Nessuna giornata" in page.locator("#list").inner_text()
    print("OK mobile, calendar, permissions, leave, delete")
    browser.close()
