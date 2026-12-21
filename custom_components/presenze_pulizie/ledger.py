"""Append-only attendance register. A write replaces only revisions seen by the editor."""

import base64
import hashlib
import json
import os
import sqlite3
import uuid
from contextlib import closing
from datetime import date, time
from pathlib import Path
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric.x25519 import (
    X25519PrivateKey,
    X25519PublicKey,
)
from cryptography.hazmat.primitives.kdf.hkdf import HKDF


def check(ok):
    if not ok:
        raise ValueError("Dati non validi")


def day_id(day):
    return uuid.uuid5(uuid.NAMESPACE_URL, "presenze-pulizie/day/" + day).hex


def validate(v):
    if v is None:
        return
    check(
        isinstance(v, dict)
        and set(v)
        == {"day", "site", "status", "start", "end", "planned", "holiday", "note"}
    )
    check(date.fromisoformat(v["day"]).isoformat() == v["day"])
    for k, n in (("site", 60), ("holiday", 100), ("note", 300)):
        check(isinstance(v[k], str) and len(v[k]) <= n)
    check(
        v["status"]
        in (
            "Prevista",
            "Presente",
            "Permesso",
            "Ferie",
            "Assente",
            "Festività",
            "Riposo",
        )
    )
    check(type(v["planned"]) is int and 0 <= v["planned"] <= 1440)
    if v["status"] in ("Festività", "Riposo"):
        check(v["planned"] == 0 and v["start"] == v["end"] == "")
        return
    check(v["site"].strip())
    for k in ("start", "end"):
        check(
            len(v[k]) == 5
            and time.fromisoformat(v[k]).isoformat(timespec="minutes") == v[k]
        )
    check(v["start"] < v["end"])


def encode(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"))


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


class Ledger:
    def __init__(self, path):
        self.path = Path(path)
        self.path.touch(mode=0o600, exist_ok=True)
        with closing(sqlite3.connect(path)) as db, db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY, body TEXT NOT NULL)"
            )
            db.execute(
                "CREATE TABLE IF NOT EXISTS keys(id INTEGER PRIMARY KEY, secret BLOB, peer TEXT)"
            )
            db.execute("INSERT OR IGNORE INTO keys VALUES(1,?, '')", (os.urandom(32),))
            secret, self.peer = db.execute(
                "SELECT secret,peer FROM keys WHERE id=1"
            ).fetchone()
            self.events = dict(db.execute("SELECT id,body FROM events"))
        for body in self.events.values():
            if "rate" in (json.loads(body)["value"] or {}):
                raise ValueError(
                    "Registro 1.x rilevato. Conservare il database e migrare prima di avviare Cherry."
                )
        self.key = X25519PrivateKey.from_private_bytes(secret)
        self.public = self.key.public_key().public_bytes_raw().hex()
        self.cipher = self.derive(self.peer)

    def derive(self, peer):
        if not peer:
            return None
        check(len(peer) == 64 and peer == peer.lower() and peer != self.public)
        shared = self.key.exchange(
            X25519PublicKey.from_public_bytes(bytes.fromhex(peer))
        )
        raw = HKDF(
            algorithm=hashes.SHA256(), length=32, salt=None, info=b"presenze-pulizie-v1"
        ).derive(shared)
        return Fernet(base64.urlsafe_b64encode(raw))

    def pair(self, peer):
        cipher = self.derive(peer)
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("UPDATE keys SET peer=? WHERE id=1", (peer,))
        self.peer, self.cipher = peer, cipher

    def rows(self, include_deleted=False):
        heads = {}
        events = {i: json.loads(s) for i, s in self.events.items()}
        removed = {p for e in events.values() for p in e["parents"]}
        for i, e in sorted(events.items()):
            if i not in removed:
                heads.setdefault(e["row"], []).append(
                    {"id": i, "value": e["value"], "local": e["author"] == self.public}
                )
        return {
            k: v
            for k, v in heads.items()
            if include_deleted or len(v) > 1 or v[0]["value"] is not None
        }

    def write(self, row, parents, value):
        if row:
            current = self.rows().get(row, [])
            if not current or sorted(parents) != [e["id"] for e in current]:
                raise ValueError(
                    "Presenza modificata altrove. Riaprila prima di salvare."
                )
        else:
            check(not parents and value is not None)
            validate(value)
            row = day_id(value["day"])
            existing = self.rows(True).get(row, [])
            if existing and (len(existing) > 1 or existing[0]["value"] is not None):
                raise ValueError("Giornata già registrata. Aprila dal calendario.")
            parents = [e["id"] for e in existing]
        event = dict(row=row, parents=parents, value=value, author=self.public)
        self.merge([event])

    def seed(self, values):
        check(isinstance(values, list) and 0 < len(values) <= 1500)
        existing = self.rows(True)
        batch = {}
        for value in values:
            validate(value)
            row = day_id(value["day"])
            check(row not in batch)
            if row in existing:
                continue
            batch[row] = dict(
                row=row, parents=[], value=value, author=digest("import-v2")
            )
        self.merge(list(batch.values()))
        return len(batch)

    def merge(self, items):
        check(isinstance(items, list))
        pending = {}
        for e in items:
            check(
                isinstance(e, dict) and set(e) == {"row", "parents", "value", "author"}
            )
            check(uuid.UUID(hex=e["row"]).hex == e["row"])
            check(isinstance(e["author"], str) and len(e["author"]) == 64)
            check(isinstance(e["parents"], list) and len(e["parents"]) <= 32)
            validate(e["value"])
            if e["value"] is not None:
                check(e["row"] == day_id(e["value"]["day"]))
            s = encode(e)
            i = digest(s)
            if i not in self.events:
                pending[i] = s
        for s in pending.values():
            e = json.loads(s)
            for p in e["parents"]:
                parent = pending.get(p) or self.events.get(p)
                check(parent and json.loads(parent)["row"] == e["row"])
        if pending:
            with closing(sqlite3.connect(self.path)) as db, db:
                db.executemany("INSERT INTO events VALUES(?,?)", pending.items())
            self.events.update(pending)

    def version(self):
        return digest("".join(sorted(self.events)))

    def pack(self, kind, nonce, full):
        data = [json.loads(s) for s in self.events.values()] if full else []
        return self.cipher.encrypt(encode([kind, nonce, self.version(), data]).encode())

    def unpack(self, body, kind, nonce=None):
        tag, n, ver, data = json.loads(self.cipher.decrypt(body, ttl=180))
        check(tag == kind and (nonce is None or nonce == n))
        self.merge(data)
        return n, ver
