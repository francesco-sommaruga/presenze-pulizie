"""Local calendar policy. Synchronization and database formats stay unchanged."""

MONTH_CLOSED = "Non è possibile modificare questo mese perché il cedolino è già stato generato."

def check_open(rows, row, value, today):
    # Check both dates, including deletes and attempts to move a closed day.
    values = [head["value"] for head in rows.get(row, [])] + [value]
    if any(v and v["day"][:7] < today[:7] for v in values):
        raise ValueError(MONTH_CLOSED)
    if value and value["day"] < today and value["status"] == "Prevista":
        return dict(value, status="Presente")
    return value

def finish_days(db, rows, today, rollover):
    done = []
    for row, heads in rows.items():
        if len(heads) != 1:
            continue
        v = heads[0]["value"]
        if not v or v["status"] != "Prevista" or not v["planned"] or v.get("holiday"):
            continue
        d = v["day"]
        if not (today[:7] == d[:7] and d < today or d == rollover):
            continue
        db.write(row, [heads[0]["id"]], dict(v, status="Presente"))
        done.append(d)
    return done
