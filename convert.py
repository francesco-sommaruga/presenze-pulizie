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
                legacy = (v["start"], v["end"], v["planned"]) == ("14:00", "16:00", 180)
                end = 17 * 60 if legacy else minutes(v["end"])
                if not (minutes(v["start"]) <= a * 60 < b * 60 <= end and count == b - a):
                    raise ValueError(f"Permesso non valido per {v['day']}")
                actual = end - minutes(v["start"]) - count * 60
        if actual != round(float(r["Ore lavorate"].replace(",", ".")) * 60):
            raise ValueError(f"Ore incoerenti per {v['day']}")
        result.append(v)
    if len(set(v["day"] for v in result)) != len(result):
        raise ValueError("Date duplicate")
    return result


if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf-8-sig") as src:
        json.dump(convert(src), sys.stdout)
