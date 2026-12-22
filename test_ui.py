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
    if(save) window.lastSaved = save.value;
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
    page.clock.set_fixed_time("2027-03-15T12:00:00Z")
    for enabled, day, planned, holiday, expected in [
        (False, "2027-03-14", 180, "", "Prevista"),
        (True, "2027-03-14", 180, "", "Presente"),
        (True, "2027-03-14", 0, "", "Prevista"),
        (True, "2027-03-14", 180, "Festività", "Prevista"),
        (True, "2027-03-15", 180, "", "Prevista"),
    ]:
        page.evaluate(
            """([enabled, value]) => {
                const panel = document.querySelector('presenze-pulizie');
                panel.data.convalida_automatica = enabled;
                panel.edit(value.day, [{id: 'test', value}]);
            }""",
            [enabled, dict(day=day, planned=planned, holiday=holiday, status="Prevista",
                 site="Sede A", start="14:00", end="17:00", note="")],
        )
        assert page.locator("[name=status]").input_value() == expected
        if not enabled or planned == 0:
            page.locator("[name=note]").fill("Solo una nota")
            page.get_by_text("Salva", exact=True).click()
            page.locator("dialog").wait_for(state="hidden")
            saved = page.evaluate("window.lastSaved")
            assert saved["planned"] == planned and saved["status"] == "Prevista", saved
        else:
            page.keyboard.press("Escape")
    page.evaluate("""() => {
        const panel = document.querySelector('presenze-pulizie');
        const day = '2027-03-13';
        const base = {day, site:'Sede A', status:'Prevista', start:'14:00', end:'17:00', planned:180, holiday:'', note:''};
        panel.data.rows[day] = [base, {...base, planned:120}, {...base, holiday:'Festa locale'}]
            .map((value, id) => ({value, id}));
        panel.openDay(day);
    }""")
    choices = page.locator("dialog > section button").all_text_contents()
    assert "3 h previste" in choices[0] and "2 h previste" in choices[1], choices
    assert len(set(choices[:3])) == 3 and "Festa locale" in choices[2], choices
    page.keyboard.press("Escape")
    month("2028-04")
    page.locator("#agenda").click()
    page.locator("#add").click()
    for k, v in [
        ("site", "Sede A"),
        ("start", "09:00"),
        ("end", "11:30"),
        ("note", "a" * 299),
    ]:
        page.locator("[name=" + k + "]").fill(v)
    page.locator("[name=status]").select_option("Permesso")
    page.locator('[aria-label="Entrata"]').select_option("14:00")
    page.locator('[aria-label="Uscita"]').select_option("16:00")
    page.get_by_text("Salva").click()
    note = page.locator("[name=note]")
    assert note.is_visible() and note.input_value() == "a" * 299
    assert "nota" in page.locator("form p").inner_text().lower()
    note.fill("<i>test</i>")
    page.get_by_text("Salva").click()
    assert page.evaluate("window.lastSaved.note") == "<i>test</i>\nPermesso 16:00–17:00 (1 h)"
    assert (
        "P1 - 16-17" in page.locator("#list").inner_text()
        and not page.locator("i i").count()
    )
    page.locator("button.entry").click()
    for label, hours in [("Entrata", [14, 15, 16]), ("Uscita", [15, 16, 17])]:
        options = page.locator(f'[aria-label="{label}"] option')
        assert options.all_text_contents() == [f"{h}:00" for h in hours]
    page.locator("[name=status]").select_option("Ferie")
    page.get_by_text("Salva").click()
    assert "1 gg" in page.locator("#list").inner_text()
    assert page.evaluate("document.querySelector('presenze-pulizie').scrollWidth<=375")
    page.locator("button.entry").click()
    page.on("dialog", lambda d: d.accept())
    page.get_by_text("Elimina", exact=True).click()
    assert "Nessuna giornata" in page.locator("#list").inner_text()
    print("OK mobile, calendar, permissions, leave, delete")
    page.evaluate("""() => {
        const panel=document.querySelector("presenze-pulizie");
        const h=panel.h;
        panel.remove();
        if (window.customCards.length!==5) throw Error("picker");
        for (const k of ["calendar","week","today","summary","sync","calendario"]) {
          const card=document.createElement("cherry-"+k);
          card.setConfig({title:"My "+k});
          card.hass=h;
          document.body.append(card)
        }
    }""")
    card = page.locator("cherry-calendar")
    assert card.locator("header span").inner_text() == "My calendar"
    page.locator("cherry-sync #key").wait_for()
    assert page.locator("cherry-sync details").evaluate("e=>e.open")
    for kind in ["calendar", "week", "today", "summary", "sync", "calendario"]:
        assert page.locator("cherry-" + kind).evaluate("e=>e.scrollWidth<=375"), kind

    def select(m):
        card.locator("#month").evaluate(
            "(el,m)=>{el.value=m;el.dispatchEvent(new Event('change'))}", m
        )

    select("2028-02")
    assert card.locator(".cell").count() == 29
    card.locator("#next").click()
    assert card.locator(".cell").count() == 31
    card.locator("#prev").click()
    card.locator("[data-day='2028-02-29']").click()
    assert card.locator("[name=day]").input_value() == "2028-02-29"
    card.locator("[name=site]").fill("Test")
    card.locator("[name=status]").select_option("Presente")
    page.locator("cherry-summary #month").evaluate(
        "(el)=>{el.value='2028-02';el.dispatchEvent(new Event('change'))}"
    )
    card.get_by_text("Salva", exact=True).click()
    page.locator("cherry-summary .stats").get_by_text(
        "3 h", exact=True
    ).first.wait_for()
    assert card.locator(".done").count() == 1
    card.locator("#only").click()
    assert card.locator(".muted").count() == 28
    with page.expect_download() as info:
        card.locator("#csv").click()
    assert "29/02/2028;Test" in open(info.value.path()).read().replace('"', "")
    select("2026-12")
    page.set_viewport_size({"width": 1080, "height": 920})
    card.evaluate("e=>e.style.width='360px'")
    assert card.evaluate("e=>e.scrollWidth<=360")
    print("OK Lovelace, pairing, leap day, shared refresh, export, compact width")
    browser.close()
