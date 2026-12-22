"""Converte il CSV del registro in un elenco JSON per il comando amministrativo seed."""

import csv, json, sys, re
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "custom_components/presenze_pulizie"))
from ledger import validate


def convert(source):
    result = []
    for r in csv.DictReader(source, delimiter=";"):
        status = r["Stato"]
        v = dict(
            day=datetime.strptime(r["Data"], "%d/%m/%Y").date().isoformat(),
            site=r["Sede"],
            status="Permesso" if status.startswith("Permesso") else status,
            start=r["Entrata"],
            end=r["Uscita"],
            planned=round(float(r["Ore previste"].replace(",", ".")) * 60),
            holiday=r["Festività"],
            note=r["Note"],
        )
        validate(v)

        def minutes(t):
            return int(t[:2]) * 60 + int(t[-2:])

        actual = (
            minutes(v["end"]) - minutes(v["start"])
            if v["status"] in ("Presente", "Permesso")
            else 0
        )
        if v["status"] == "Permesso":
            match = re.search(r"(?:^|\n)Permesso (\d\d):00–(\d\d):00 \((\d+) h\)$", v["note"])
            if match:
                a, b, count = map(int, match.groups())
                if v["start"] == "14:00" and v["end"] == "17:00":
                    # Older releases wrote the interval against the whole shift.
                    if not (14 <= a < b <= 17 and count == b - a):
                        raise ValueError(f"Permesso non valido per {v['day']}")
                    actual -= count * 60
                # New rows already store actual working hours.
        if actual != round(float(r["Ore lavorate"].replace(",", ".")) * 60):
            raise ValueError(f"Ore incoerenti per {v['day']}")
        result.append(v)
    if len(set(v["day"] for v in result)) != len(result):
        raise ValueError("Date duplicate")
    return result


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8-sig") as src:
        json.dump(convert(src), sys.stdout)
