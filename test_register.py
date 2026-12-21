import asyncio, tempfile, sys
from pathlib import Path
from aiohttp import ClientSession

sys.path.insert(0, str(Path(__file__).parent / "custom_components/presenze_pulizie"))
from ledger import Ledger
from sync import Sync


async def test(root):
    a, b = Ledger(root / "a"), Ledger(root / "b")
    a.pair(b.public)
    b.pair(a.public)
    async with ClientSession() as session:
        x = Sync(a, "127.0.0.1", "127.0.0.1", session, asyncio.to_thread)
        y = Sync(b, "127.0.0.1", "127.0.0.1", session, asyncio.to_thread)
        # Bind the second simulated node on a different IP, with matching source IP
        from aiohttp import TCPConnector

        async with ClientSession(
            connector=TCPConnector(local_addr=("127.0.0.2", 0))
        ) as session2:
            y.local = "127.0.0.2"
            y.session = session2
            x.peer = y.local
            await x.poll()
            assert x.error
            v = dict(
                day="2026-12-10",
                start="09:15",
                end="11:00",
                planned=180,
                site="A",
                holiday="",
                status="Prevista",
                note="A",
            )
            assert a.seed([v]) == 1 and a.seed([v]) == 0
            assert b.seed([v]) == 1 and a.version() == b.version()
            await y.poll()
            assert b.version() == a.version() and y.last
            k = next(iter(a.rows()))
            parents = [a.rows()[k][0]["id"]]
            await y.close()
            a.write(k, parents, dict(v, status="Presente"))
            b.write(k, parents, None)
            await x.poll()
            assert x.error
            await y.poll()
            assert a.version() == b.version() and len(a.rows()[k]) == 2
            try:
                a.write(k, parents, v)
            except ValueError:
                pass
            else:
                raise AssertionError()
            a.write(k, [e["id"] for e in a.rows()[k]], v)
            await x.poll()
            assert b.version() == a.version() and len(b.rows()[k]) == 1
            assert Ledger(root / "b").rows() == b.rows()
            b.pair(Ledger(root / "c").public)
            await x.poll()
            assert x.error and a.version() == b.version()
            await y.close()
            await x.close()
            print(
                "OK offline, exchange, conflict, stale edit, resolution, persistence, wrong key"
            )


with tempfile.TemporaryDirectory() as d:
    asyncio.run(test(Path(d)))
