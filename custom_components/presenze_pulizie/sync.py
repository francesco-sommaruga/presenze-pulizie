import asyncio
import time
import secrets
from aiohttp import web, ClientTimeout, ClientError
from cryptography.fernet import InvalidToken

PORT = 18764
LIMIT = 16 * 1024 * 1024
BAD = (
    InvalidToken,
    ValueError,
    TypeError,
    KeyError,
    AttributeError,
    OverflowError,
    RecursionError,
)


class Sync:
    def __init__(self, ledger, local, peer, session, run):
        self.db = ledger
        self.local = local
        self.peer = peer
        self.session = session
        self.run = run
        self.lock = asyncio.Lock()
        self.polling = asyncio.Lock()
        self.runner = None
        self.last = 0
        self.error = ""

    async def receive(self, request):
        if request.remote != self.peer or not self.db.cipher:
            raise web.HTTPForbidden()
        try:
            async with asyncio.timeout(10):
                body = await request.read()
            async with self.lock:
                if not self.db.cipher:
                    raise web.HTTPForbidden()
                n, v = await self.run(self.db.unpack, body, "request")
                same = v == self.db.version()
                out = await self.run(self.db.pack, "response", n, not same)
                if same:
                    self.last = int(time.time())
                return web.Response(body=out)
        except BAD:
            raise web.HTTPForbidden() from None

    async def close(self):
        if self.runner:
            await self.runner.cleanup()
            self.runner = None

    async def poll(self):
        if self.polling.locked():
            return
        async with self.polling:
            if not self.db.cipher:
                await self.close()
                return
            if not self.runner:
                app = web.Application(client_max_size=LIMIT)
                app.router.add_post("/v1/register", self.receive)
                runner = web.AppRunner(app, access_log=None, shutdown_timeout=3)
                await runner.setup()
                try:
                    await web.TCPSite(runner, self.local, PORT).start()
                except OSError:
                    await runner.cleanup()
                    self.error = "Interfaccia NetBird o porta non disponibile"
                    return
                self.runner = runner
            try:
                for full in (False, True):
                    nonce = secrets.token_hex(16)
                    async with self.lock:
                        key = self.db.cipher
                        if not key:
                            return
                        body = await self.run(self.db.pack, "request", nonce, full)
                    url = f"http://{self.peer}:{PORT}/v1/register"
                    async with self.session.post(
                        url,
                        data=body,
                        timeout=ClientTimeout(total=8),
                        allow_redirects=False,
                        auto_decompress=False,
                    ) as resp:
                        if (
                            resp.status != 200
                            or not resp.content_length
                            or resp.content_length > LIMIT
                        ):
                            raise ValueError()
                        reply = await resp.read()
                    async with self.lock:
                        if key is not self.db.cipher:
                            return
                        _, v = await self.run(self.db.unpack, reply, "response", nonce)
                        if v == self.db.version():
                            self.last = int(time.time())
                            self.error = ""
                            return
            except (ClientError, OSError, TimeoutError, *BAD):
                self.error = "Nodo non raggiungibile o chiavi da verificare"
