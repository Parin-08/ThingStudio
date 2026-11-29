# SPDX-License-Identifier: Apache-2.0
# device-runtime/test/test_ts_ha.py
#
# ts_ha (src/vendor/thingstudio_ha/ts_ha.py), the board side of interfaces/home-assistant/SPEC.md, under the real
# MicroPython unix port: the SPEC's conformance vectors (vectors/discovery.json, vectors/values.json), and the wire
# behaviour ts_ha itself owns -- availability and the will, the discovery message and the removed-entity record,
# states, commands, on start and restore, HA's own online/offline. `runtime` is the real module, so runtime.settings
# is the real settings store; `ts_mqtt` is the double in test/doubles/ (the real client needs a broker, and what
# these tests pin down is what ts_ha asks of the client).
#
# Not here: the ha_* packages' compile hooks and node setup. Those are TypeScript core packages now, so their tests
# are editor/test/node-ha.test.ts (the hook's own json_size check against the board's json.dumps is one of them).
#
# Two things this file has to do carefully:
#   - THINGSTUDIO_SETTINGS_PATH is pointed at /tmp before runtime is imported, same hook style as
#     test_device_settings.
#   - a redeploy's `asyncio.run(runtime.cancel_running())` runs INSIDE each test's own event loop, not as a
#     separate asyncio.run() before it: on MicroPython 1.29.0's unix port a second asyncio.run() after one that
#     awaited sleep_ms() segfaults as soon as the later run creates a task (learnings/micropython-device-runtime.md).
#
#   cd device-runtime/test && micropython test_ts_ha.py

import os
import sys

import minitest

minitest.add_src_to_path()

_HERE = __file__.rsplit("/", 1)[0] if "/" in __file__ else "."
_VENDOR = _HERE + "/../src/vendor/thingstudio_ha"
_DOUBLES = _HERE + "/doubles"
_VECTORS = _HERE + "/../../interfaces/home-assistant/vectors"
_REAL_MQTT = _HERE + "/../src/vendor/thingstudio_mqtt/ts_mqtt.py"

for _path in (_VENDOR, _DOUBLES):
    if _path not in sys.path:
        sys.path.insert(0, _path)

_PATH = "/tmp/ts_ha_test_settings.json"
try:
    os.putenv("THINGSTUDIO_SETTINGS_PATH", _PATH)
except AttributeError:
    os.environ["THINGSTUDIO_SETTINGS_PATH"] = _PATH

import asyncio  # noqa: E402
import json  # noqa: E402

import device_settings  # noqa: E402
import runtime  # noqa: E402
import ts_ha  # noqa: E402
import ts_mqtt  # noqa: E402

CHIP = "c0ffee"
BASE = "thingstudio/" + CHIP
DEVICE_ID = "ts_" + CHIP
RECORD = "/tmp/ts_ha_test_record.json"
ts_ha.RECORD_FILE = RECORD


# -- helpers -------------------------------------------------------------------------------------------------------

def _eq(name, got, want):
    if got != want:
        raise AssertionError("%s\n    got  %r\n    want %r" % (name, got, want))


def _same(name, got, want):
    """Strict compare for command values: True is not 1, and IGNORED is not anything."""
    ok = (got is want) if want is ts_ha.IGNORED else (got is not ts_ha.IGNORED and got == want
                                                      and type(got) is type(want))
    if not ok:
        raise AssertionError("%s\n    got  %r\n    want %r" % (name, got, want))


def _remove(path):
    for p in (path, path + ".tmp", path + ".corrupt"):
        try:
            os.remove(p)
        except OSError:
            pass


async def _teardown():
    """A deploy tearing the last flow down and starting clean, as the listener does."""
    await runtime.cancel_running()
    ts_mqtt.reset()
    device_settings._reset_cache_for_tests()
    _remove(_PATH)
    _remove(RECORD)


def _load(name):
    with open(_VECTORS + "/" + name) as f:
        return json.load(f)


def _client():
    return ts_mqtt.ensure_client("broker.lan", 1883, "home", "pw", "password", "", "")


def _flow():
    """ha device plus a sensor, a switch and a button, set up as a flow starts (entities may come first)."""
    ts_ha.register("temp", {"p": "sensor", "name": "Temperature"})
    ts_ha.register("lamp", {"p": "switch", "name": "Lamp"})
    ts_ha.register("bell", {"p": "button", "name": "Bell"})
    c = _client()
    ts_ha.configure_device(c, "dev", "kitchen", model="ESP32-C3", area="Kitchen", chip=CHIP)
    return c


def _by_topic(c):
    return [(p[1], p[2], p[3], p[4]) for p in c.published]


# -- the SPEC's vectors (SPEC §9) ----------------------------------------------------------------------------------

def test_vectors_discovery():
    """SPEC §4 and §7: the message, its topic, and the record left behind."""
    for case in _load("discovery.json")["cases"]:
        topic, payload, after = ts_ha.build_discovery(case["chipId"], case["prefix"], case["device"],
                                                      case["components"], case.get("record"))
        _eq("discovery %r: topic" % (case["name"],), topic, case["topic"])
        _eq("discovery %r: payload" % (case["name"],), payload, case["payload"])
        _eq("discovery %r: record after" % (case["name"],), after, case["recordAfter"])


def test_vectors_values():
    """SPEC §3: state payloads, and command payloads as flow values."""
    values = _load("values.json")
    for case in values["state"]:
        try:
            got = ts_ha.state_payload(case["p"], case["value"], case.get("options"))
        except ValueError:
            got = "ERROR"
        _eq("state %s %r" % (case["p"], case["value"]), got, case["payload"])

    for case in values["command"]:
        component = {"p": case["p"]}
        for key in ("min", "max", "step"):
            if key in case:
                component[key] = case[key]
        if "options" in case:
            component["ops"] = case["options"]
        got = ts_ha.command_value(case["p"], case["payload"], component)
        want = ts_ha.IGNORED if case["value"] == "IGNORED" else case["value"]
        _same("command %s %r" % (case["p"], case["payload"]), got, want)
        if isinstance(case["payload"], str):
            # the board's client may hand a payload over as bytes rather than text
            again = ts_ha.command_value(case["p"], case["payload"].encode(), component)
            _same("command %s %r as bytes" % (case["p"], case["payload"]), again, want)


# -- the wire, SPEC §2-§7 -------------------------------------------------------------------------------------------

async def _first_connect():
    await _teardown()
    c = _flow()
    _eq("will is set at setup, before connecting", c.will, (BASE + "/availability", b"offline", True, 1))
    _eq("nothing published before connecting", c.published, [])
    await c.ensure_connected("dev")
    topics = [p[0] for p in _by_topic(c)]
    topics = topics[:2] + sorted(topics[2:])
    _eq("first connect: online, discovery, then None for unreported states (not the button)", topics,
        [BASE + "/availability", "homeassistant/device/" + DEVICE_ID + "/config",
         BASE + "/lamp/state", BASE + "/temp/state"])
    _eq("online is retained QoS 1", _by_topic(c)[0], (BASE + "/availability", b"online", True, 1))
    disc = _by_topic(c)[1]
    _eq("discovery is retained QoS 1", disc[2:], (True, 1))
    payload = json.loads(disc[1])
    _eq("discovery has no dev.sw while the runtime version is undocumented (#25)", "sw" in payload["dev"], False)
    _eq("discovery lists the three entities", sorted(payload["cmps"]), ["bell", "lamp", "temp"])
    _eq("None states are retained QoS 0", _by_topic(c)[2][1:], (b"None", True, 0))
    _eq("device-level publishes are under the ha device node id", set(p[0] for p in c.published), {"dev"})


def test_first_connect():
    asyncio.run(_first_connect())


async def _state_before_first_connect():
    """A startup node reports a state as the flow starts, before WiFi and the broker are up: it is kept, goes out
    once connected, and the first connect sends no None over it (SPEC §3/§5)."""
    await _teardown()
    c = _flow()
    await ts_ha.publish_state("lamp", False)
    topics = [p[0] for p in _by_topic(c)]
    _eq("a state reported before the first connect: online, discovery, None only for the unreported sensor, "
        "then the state", topics,
        [BASE + "/availability", "homeassistant/device/" + DEVICE_ID + "/config", BASE + "/temp/state",
         BASE + "/lamp/state"])
    _eq("the early state is the value, not None", _by_topic(c)[-1], (BASE + "/lamp/state", b"OFF", True, 0))


def test_state_before_first_connect():
    asyncio.run(_state_before_first_connect())


async def _states_and_commands():
    await _teardown()
    c = _flow()
    await c.ensure_connected("dev")
    del c.published[:]
    await ts_ha.publish_state("temp", 21.5)
    _eq("a state is published retained QoS 0, as bytes, under the entity's node id", c.published,
        [("temp", BASE + "/temp/state", b"21.5", True, 0)])

    del c.published[:]
    task = asyncio.create_task(ts_ha.command("lamp", True))
    await asyncio.sleep(0)
    _eq("a command entity subscribes to its /set topic, QoS 1, under its own node id", c.subs.get("lamp"),
        {BASE + "/lamp/set": 1})
    c.deliver(BASE + "/lamp/set", b"on")  # not valid for a switch: ignored
    c.deliver(BASE + "/lamp/set", b"ON")
    _eq("the first valid command is the value", await task, True)
    _eq("with echo, the accepted command goes back as the state", c.published,
        [("lamp", BASE + "/lamp/state", b"ON", True, 0)])

    c.deliver(BASE + "/temp/state", b"99")
    _eq("a node gets only its own subscriptions' messages", c.queues.get("lamp"), [])

    del c.published[:]
    task = asyncio.create_task(ts_ha.command("bell", True))
    await asyncio.sleep(0)
    c.deliver(BASE + "/bell/set", b"PRESS")
    _eq("a button press is True", await task, True)
    _eq("a button has no state to echo", c.published, [])


def test_states_and_commands():
    asyncio.run(_states_and_commands())


async def _on_start_and_restore():
    """SPEC v1.2 §3: on start. A two-faced node's start value goes out from its own start() (with echo it is also
    published as the state); a binary sensor's start value goes out on the first connect; restore reads the last
    published state back from the settings store."""
    await _teardown()
    ts_ha.register("temp", {"p": "sensor", "name": "Temperature"})
    ts_ha.register("door", {"p": "binary_sensor", "name": "Door"}, True)
    c = _client()
    ts_ha.configure_device(c, "dev", "kitchen", model="ESP32-C3", area="Kitchen", chip=CHIP)
    await c.ensure_connected("dev")
    _eq("the door starts on, under its own node id",
        [p for p in c.published if p[1] == BASE + "/door/state"],
        [("door", BASE + "/door/state", b"ON", True, 0)])
    _eq("the un-started sensor still gets its None",
        [p for p in c.published if p[1] == BASE + "/temp/state"],
        [("dev", BASE + "/temp/state", b"None", True, 0)])
    _eq("no on start: nothing to start from", ts_ha.start_value("temp"), None)

    await _teardown()
    ts_ha.register("lamp", {"p": "switch", "name": "Lamp"}, "restore")
    c = _client()
    ts_ha.configure_device(c, "dev", "kitchen", chip=CHIP)
    _eq("restore with nothing stored yet starts unknown", ts_ha.start_value("lamp"), None)
    runtime.settings.set("lamp", True)  # the previous flow's last published state
    _eq("restore reads the last published state back", ts_ha.start_value("lamp"), True)
    value = await ts_ha.start("lamp", True)
    _eq("the start value is emitted as if HA had sent it", value, True)
    _eq("with echo, the start value is published as the state",
        [p for p in c.published if p[1] == BASE + "/lamp/state"],
        [("lamp", BASE + "/lamp/state", b"ON", True, 0)])
    await c.ensure_connected("dev")
    _eq("the first connect sends no None over a reported start",
        [p[1] for p in c.published if p[1].endswith("/state")], [BASE + "/lamp/state"])
    _eq("publish_state keeps the value for restore",
        (runtime.settings.get("lamp"), ts_ha.start_value("lamp")), (True, True))

    await _teardown()
    ts_ha.register("lamp", {"p": "switch", "name": "Lamp"}, False)
    c = _client()
    ts_ha.configure_device(c, "dev", "kitchen", chip=CHIP)
    value = await ts_ha.start("lamp", False)
    _eq("without echo, the start value is emitted only", (value, c.published), (False, []))
    await c.ensure_connected("dev")
    _eq("the first connect still sends None: the flow reports the state",
        [p[1] for p in c.published if p[1].endswith("/state")], [BASE + "/lamp/state"])
    _eq("on start off resolves to the flow value False", ts_ha.start_value("lamp"), False)


def test_on_start_and_restore():
    asyncio.run(_on_start_and_restore())


async def _settings_writes():
    """SPEC v1.2 (restore): only an entity whose on start is restore keeps its state, and only when the value
    changes -- sensors and everything else never write settings, however often they publish."""
    await _teardown()
    writes = [0]
    real_set = device_settings.set

    def counting_set(key, value):
        writes[0] += 1
        return real_set(key, value)

    device_settings.set = counting_set
    try:
        ts_ha.register("temp", {"p": "sensor", "name": "Temperature"})
        ts_ha.register("door", {"p": "binary_sensor", "name": "Door"})
        ts_ha.register("lamp", {"p": "switch", "name": "Lamp"}, "restore")
        c = _client()
        ts_ha.configure_device(c, "dev", "kitchen", chip=CHIP)
        for value in (21, 21.5, 21, "hot", 21):
            await ts_ha.publish_state("temp", value)
            await ts_ha.publish_state("door", True)
        _eq("a sensor publishing repeatedly causes no settings write", (runtime.settings.keys(), writes[0]), ([], 0))
        baseline = writes[0]
        await ts_ha.publish_state("lamp", True)
        _eq("a restore entity writes on its first state", writes[0], baseline + 1)
        await ts_ha.publish_state("lamp", True)
        await ts_ha.publish_state("lamp", True)
        _eq("re-publishing the same value writes nothing", writes[0], baseline + 1)
        await ts_ha.publish_state("lamp", False)
        _eq("a changed value writes again", (writes[0], runtime.settings.get("lamp")), (baseline + 2, False))

        await _teardown()
        ts_ha.register("lamp", {"p": "switch", "name": "Lamp"}, "restore")
        c = _client()
        ts_ha.configure_device(c, "dev", "kitchen", chip=CHIP)
        runtime.settings.set("lamp", True)  # the previous flow's stored state
        before = writes[0]
        value = await ts_ha.start("lamp", True)
        _eq("restore starts from the stored value", value, True)
        _eq("publishing the start value back writes nothing new", writes[0], before)
    finally:
        device_settings.set = real_set


def test_settings_writes():
    asyncio.run(_settings_writes())


async def _ha_restart_and_reconnect():
    await _teardown()
    c = _flow()
    task = asyncio.create_task(ts_ha.ha_status("dev"))
    await asyncio.sleep(0)
    _eq("ha device connects, then subscribes to <prefix>/status, QoS 0", c.subs.get("dev"),
        {"homeassistant/status": 0})
    c.deliver("homeassistant/status", b"online")
    _eq("HA's birth message is returned", await task, "online")
    _eq("discovery goes out again later (SPEC §6)", ts_ha._device.republish is not None, True)
    ts_ha._device.stop()

    del c.published[:]
    c.reconnect()
    task = asyncio.create_task(ts_ha.ha_status("dev"))
    for _ in range(5):
        await asyncio.sleep(0)
    _eq("after a reconnect: online and discovery again, no None states this time", [p[1] for p in c.published],
        [BASE + "/availability", "homeassistant/device/" + DEVICE_ID + "/config"])
    c.deliver("homeassistant/status", b"offline")
    _eq("HA going offline is returned", await task, "offline")


def test_ha_restart_and_reconnect():
    asyncio.run(_ha_restart_and_reconnect())


async def _redeploy():
    await _teardown()
    _flow()
    await _teardown()
    c = _flow()  # would raise ValueError if the old device, components or on-start values survived
    _eq("after a redeploy a new flow sets up cleanly", ts_ha._device.client is c, True)


def test_redeploy():
    asyncio.run(_redeploy())


def test_double_matches_the_real_client():
    """test/doubles/ts_mqtt.py stands in for the real client, so a method renamed there and not here must not pass
    silently (the compile-time and broker-facing sides of ts_mqtt are editor/test/ts-mqtt.test.ts's)."""
    with open(_REAL_MQTT) as f:
        source = f.read()
    for name in ("ensure_client", "stop", "set_will", "on_connect", "ensure_connected", "publish", "subscribe",
                 "unsubscribe", "wait_message"):
        if "def %s(" % name not in source:
            raise AssertionError("the real ts_mqtt has no def %s( any more -- update test/doubles/ts_mqtt.py" % name)


minitest.run(
    [
        test_vectors_discovery,
        test_vectors_values,
        test_first_connect,
        test_state_before_first_connect,
        test_states_and_commands,
        test_on_start_and_restore,
        test_settings_writes,
        test_ha_restart_and_reconnect,
        test_redeploy,
        test_double_matches_the_real_client,
    ]
)
