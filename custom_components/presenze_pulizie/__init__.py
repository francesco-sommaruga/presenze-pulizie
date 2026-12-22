from ipaddress import IPv4Address, IPv4Network
from datetime import timedelta
from pathlib import Path
import voluptuous as vol
from homeassistant.components import frontend, panel_custom, websocket_api as ws
from homeassistant.components.http import StaticPathConfig
from homeassistant.const import EVENT_HOMEASSISTANT_STOP
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.event import async_track_time_interval
from .ledger import Ledger
from .sync import Sync

DOMAIN = "presenze_pulizie"


def private_ip(value):
    ip = IPv4Address(value)
    if not any(
        ip in IPv4Network(net)
        for net in ("100.64.0.0/10", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
    ):
        raise vol.Invalid("Indicare un IPv4 privato o NetBird")
    return str(ip)


CONFIG_SCHEMA = vol.Schema(
    {
        vol.Required(DOMAIN): {
            vol.Optional("pannello", default=True): bool,
            vol.Optional("cartella_documenti"): vol.Match(r"^[A-Za-z0-9_-]{10,100}$"),
            vol.Required("ip_locale"): vol.All(str, private_ip),
            vol.Required("ip_remoto"): vol.All(str, private_ip),
        }
    },
    extra=vol.ALLOW_EXTRA,
)


async def async_setup(hass, config):
    ip = config[DOMAIN]["ip_locale"]
    peer = config[DOMAIN]["ip_remoto"]
    if ip == peer:
        raise ValueError("Gli indirizzi dei due nodi devono essere diversi")
    run = hass.async_add_executor_job
    db = await run(Ledger, hass.config.path("presenze_pulizie.sqlite3"))
    sync = Sync(db, ip, peer, async_get_clientsession(hass), run)

    @ws.websocket_command(
        {
            vol.Required("type"): DOMAIN + "/registro",
            vol.Optional("save"): dict,
            vol.Optional("seed"): list,
            vol.Optional("pair"): str,
        }
    )
    @ws.require_admin
    @ws.async_response
    async def command(hass, connection, msg):
        try:
            async with sync.lock:
                added = 0
                if "seed" in msg:
                    added = await run(db.seed, msg["seed"])
                elif "pair" in msg:
                    await run(db.pair, msg["pair"].strip())
                    sync.last = 0
                    sync.error = ""
                elif "save" in msg:
                    s = msg["save"]
                    await run(db.write, s["row"], s["parents"], s["value"])
                result = dict(
                    added=added,
                    document_folder=config[DOMAIN].get("cartella_documenti"),
                    rows=await run(db.rows),
                    public=db.public,
                    peer=db.peer,
                    last=sync.last,
                    error=sync.error,
                    ip=peer,
                )
            if "save" in msg or "pair" in msg or "seed" in msg:
                hass.async_create_task(sync.poll())
            connection.send_result(msg["id"], result)
        except (ValueError, TypeError, KeyError, AttributeError) as exc:
            connection.send_error(
                msg["id"],
                "invalid",
                str(exc) if isinstance(exc, ValueError) else "Dati non validi",
            )

    ws.async_register_command(hass, command)
    url = "/presenze-pulizie-ui/panel.js"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(url, str(Path(__file__).with_name("panel.js")), False)]
    )
    module = url + "?v=2.1.2"
    frontend.add_extra_js_url(hass, module)
    if config[DOMAIN].get("pannello", True):
        await panel_custom.async_register_panel(
            hass,
            "presenze-pulizie",
            "presenze-pulizie",
            sidebar_title="Cherry · Presenze",
            sidebar_icon="mdi:fruit-cherries",
            module_url=module,
            require_admin=True,
        )

    async def tick(now):
        await sync.poll()

    cancel = async_track_time_interval(hass, tick, timedelta(seconds=30))

    async def stop(event):
        cancel()
        await sync.close()

    hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STOP, stop)
    hass.async_create_task(sync.poll())
    return True
