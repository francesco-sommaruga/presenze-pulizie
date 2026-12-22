"""Run with python test_calendar_rules.py, without importing Home Assistant."""
import runpy
from pathlib import Path

scope = runpy.run_path(str(Path(__file__).parent / "custom_components/presenze_pulizie/calendar_rules.py"))
finish,guard=scope['finish_days'],scope['check_open']
class Fake:
    def write(self,k,p,v):
        assert v['status']=='Presente'
        assert p==[k]
days=['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06','2026-12-07','2026-12-08','2026-12-22','2026-12-23','2026-12-31','2027-01-01']
rows={d:[dict(value=dict(day=d,status=st,planned=180),id=d)] for d,st in zip(days,['Prevista','Prevista','Ferie','Riposo','Assente','Permesso','Festività','Presente','Prevista']+['Prevista']*4)}
rows[days[8]]*=2
assert finish(Fake(),rows,days[9],None)==[days[1]]
assert finish(Fake(),rows,days[-1],None)==[]
assert finish(Fake(),rows,days[-1],days[-2])==[days[-2]]
for d,v in [(days[0],None),(days[0],dict(day=days[2])),('',dict(day=days[0]))]:
    for enabled in (False, True):
        try:
            guard(rows, d, v, days[9], auto_confirm=enabled)
        except ValueError as exc:
            assert str(exc) == scope["MONTH_CLOSED"]
        else:
            raise AssertionError("Mese chiuso modificabile")
for st in ['Ferie','Permesso','Assente','Prevista']:
    assert guard(rows,days[1],dict(day=days[1],status=st,planned=180),days[9],auto_confirm=True)['status']==('Presente' if st=='Prevista' else st)

past = dict(day=days[1], status="Prevista", planned=180, note="Solo una nota")
assert guard(rows, days[1], past, days[9]) == past
assert guard(rows, days[1], past, days[9], auto_confirm=False) == past
manual = dict(past, status="Presente")
assert guard(rows, days[1], manual, days[9], auto_confirm=False) == manual

periods = [dict(sede="Sede A", dal=days[1], al=days[2])]
for site in ["Sede A", "Sede B"]:
    row = dict(day=days[1], site=site, status="Prevista", planned=180)
    test_rows = {days[1]: [dict(id=days[1], value=row)]}
    result = finish(Fake(), test_rows, days[9], None, periods)
    assert result == ([] if site == "Sede A" else [days[1]])
    confirmed = guard(test_rows, days[1], row, days[9], periods, auto_confirm=True)
    assert confirmed["status"] == ("Prevista" if site == "Sede A" else "Presente")
assert guard({}, "", dict(day=days[2], site="Sede A", status="Prevista", planned=180), days[9], periods, auto_confirm=True)["status"] == "Prevista"

for planned, holiday in [(0, ""), (180, "Festività")]:
    row = dict(day=days[1], status="Prevista", planned=planned, holiday=holiday)
    test_rows = {days[1]: [dict(id=days[1], value=row)]}
    assert guard(test_rows, days[1], row, days[9], auto_confirm=True)["status"] == "Prevista"
    assert finish(Fake(), test_rows, days[9], None) == []
print("OK")
