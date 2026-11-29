// SPDX-License-Identifier: Apache-2.0
// editor/src/node-library/core-packages/ha-shared.ts
//
// The Home Assistant packages' shared compile-hook Python (2026-11-29, Home Assistant into core): one copy of the
// component builder and on-start rules every ha_* entity hook calls, so the messages and the SPEC's rules can't
// drift between seven node types. Ported from ThingStudioExtras' hooks/common.py; the type ids are the built-in ones
// now (thingstudio/ha_*), which is the only change to its logic.
//
// ha device's hook also sizes the discovery message (SPEC §8) by running the board's own build_discovery, imported
// as text from the vendored library: one source of truth, not a second Python copy that could drift from ts_ha.py.
// That import is why module-boundaries.test.ts names this file and this path as an allowed edge outside editor/src.

import type { NodeDescriptor } from "../../compiler/node-descriptor.js";
import tsHaSource from "../../../../device-runtime/src/vendor/thingstudio_ha/ts_ha.py?raw";
import { MQTT_DERIVATION } from "./compile-hooks.js";

export const HA_COMMON = `ID_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-'
COMMAND_TYPES = ('thingstudio/ha_switch', 'thingstudio/ha_number', 'thingstudio/ha_select')  # two-faced: an unwired input means echo (SPEC §3)

SENSOR_UNITS = {
    'temperature': ('°C', '°F', 'K'),
    'humidity': ('%',),
    'battery': ('%',),
    'pressure': ('Pa', 'hPa', 'kPa', 'bar', 'mbar', 'mmHg', 'inHg', 'psi'),
    'illuminance': ('lx',),
    'voltage': ('V', 'mV'),
    'current': ('A', 'mA'),
    'power': ('W', 'kW'),
    'energy': ('Wh', 'kWh', 'MWh'),
    'signal_strength': ('dB', 'dBm'),
    'duration': ('d', 'h', 'min', 's', 'ms'),
}


def _platform(node_type):
    """'thingstudio/ha_binary_sensor' -> 'binary_sensor': the component type and the SPEC's name for the type."""
    p = node_type.split('/')[-1]
    return p[3:] if p.startswith('ha_') else p


def label(node_type):
    """'thingstudio/ha_binary_sensor' -> 'ha binary sensor', as the palette shows it."""
    return 'ha ' + _platform(node_type).replace('_', ' ')


def ha_devices(ctx):
    return [n for n in ctx['flow']['nodes'] if n['type'] == 'thingstudio/ha_device']


def _class(properties):
    value = properties.get('deviceClass') or ''
    return '' if value == 'none' else value


def _text(properties, key):
    return str(properties.get(key) or '').strip()


def _number(value):
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return int(v) if v == int(v) else v


def component(node_type, properties):
    """(the component dict SPEC §4 asks for, or None; the error, or None) for one entity node's properties. The
    entity's own hook reports the error; ha device's size check skips an entity that has one."""
    name = _text(properties, 'name')
    if not name:
        return None, '%s needs a name' % label(node_type)
    p = _platform(node_type)
    comp = {'p': p, 'name': name}
    if p == 'sensor':
        dev_cla = _class(properties)
        unit = _text(properties, 'unit')
        if dev_cla:
            allowed = SENSOR_UNITS.get(dev_cla)
            if allowed and unit not in allowed:
                return None, 'ha sensor %r: a %s sensor\\'s unit must be one of %s' % (name, dev_cla, ', '.join(allowed))
            comp['dev_cla'] = dev_cla
        if unit:
            comp['unit_of_meas'] = unit
        if properties.get('stateClass') not in (None, '', 'none'):
            comp['stat_cla'] = properties['stateClass']
        icon = _text(properties, 'icon')
        if icon:
            comp['ic'] = icon
    elif p in ('binary_sensor', 'switch'):
        if _class(properties):
            comp['dev_cla'] = _class(properties)
    elif p == 'number':
        values = {}
        for key in ('min', 'max', 'step'):
            values[key] = _number(properties.get(key))
            if values[key] is None:
                return None, 'ha number %r: %s must be a number' % (name, key)
        if values['min'] >= values['max']:
            return None, 'ha number %r: min must be below max' % name
        if values['step'] <= 0:
            return None, 'ha number %r: step must be above 0' % name
        comp.update(values)
        comp['mode'] = properties.get('mode') or 'slider'
        unit = _text(properties, 'unit')
        if unit:
            comp['unit_of_meas'] = unit
    elif p == 'select':
        ops = [line.strip() for line in str(properties.get('options') or '').split('\\n') if line.strip()]
        if not ops:
            return None, 'ha select %r needs at least one option, one per line' % name
        for i, op in enumerate(ops):
            if op in ops[:i]:
                return None, 'ha select %r lists %r twice' % (name, op)
        comp['ops'] = ops
    elif p != 'button':
        return None, '%s is not an ha entity node' % node_type
    return comp, None


def _start(node_type, properties, comp):
    """The on-start value (SPEC v1.2 §3), resolved to a flow value, 'restore', or None (unknown); (value, error)."""
    p = _platform(node_type)
    if p == 'switch':
        return {'unknown': None, 'off': False, 'on': True, 'restore': 'restore'}.get(
            properties.get('onStart') or 'unknown'), None
    if p == 'binary_sensor':
        return {'unknown': None, 'off': False, 'on': True}.get(
            properties.get('onStart') or 'unknown'), None
    text = _text(properties, 'onStart') or 'unknown'
    if text == 'unknown':
        return None, None
    if text == 'restore':
        return 'restore', None
    if p == 'number':
        value = _number(text)
        if value is None:
            return None, ('ha number %r: on start %r must be a number in min..max, or unknown or restore'
                          % (comp['name'], text))
        if value < comp['min'] or value > comp['max']:
            return None, ('ha number %r: on start %r is outside min..max (%s..%s)'
                          % (comp['name'], text, comp['min'], comp['max']))
        return value, None
    if text not in comp['ops']:
        return None, "ha select %r: on start %r is not one of the options %r" % (comp['name'], text, list(comp['ops']))
    return text, None


def entity_compile(ctx, node_type, properties):
    """The whole hook of an entity node: needs an ha device, builds its component and its on-start value, and for
    the two-faced nodes works out echo from whether the input is wired (SPEC §3, v1.2)."""
    if not ha_devices(ctx):
        return {'errors': ['%s needs an ha device node in the flow' % label(node_type)]}
    comp, err = component(node_type, properties)
    if err:
        return {'errors': [err]}
    start, err = _start(node_type, properties, comp)
    if err:
        return {'errors': [err]}
    if node_type not in COMMAND_TYPES:
        return {'properties': {'component': comp, 'start': start}}
    wired = ((ctx.get('node') or {}).get('wired') or {}).get('inputs') or [False]
    echo = not wired[0]
    return {'properties': {'component': comp, 'start': start, 'echo': echo}}


def json_size(obj):
    """Bytes of \`obj\` as the board's json.dumps writes it with separators (',', ':'): UTF-8, no escaping beyond
    quotes, backslashes and control characters. Floats are counted as Python writes them; MicroPython's single
    precision floats can write a few characters fewer, never more."""
    if obj is None:
        return 4
    if obj is True:
        return 4
    if obj is False:
        return 5
    if isinstance(obj, (int, float)):
        return len(repr(obj))
    if isinstance(obj, str):
        n = 2
        for ch in obj:
            c = ord(ch)
            if ch in '"\\\\' or c in (8, 9, 10, 12, 13):
                n += 2
            elif c < 0x20:
                n += 6
            elif c < 0x80:
                n += 1
            elif c < 0x800:
                n += 2
            elif c < 0x10000:
                n += 3
            else:
                n += 4
        return n
    if isinstance(obj, (list, tuple)):
        return 2 + sum(json_size(v) for v in obj) + max(len(obj) - 1, 0)
    if isinstance(obj, dict):
        return 2 + sum(json_size(str(k)) + 1 + json_size(v) for k, v in obj.items()) + max(len(obj) - 1, 0)
    raise ValueError('json_size: can\\'t size %r' % (obj,))
`;

/** Every entity node's hook body: build its component and its on-start value (SPEC §3, §4). */
export function entityHook(nodeType: string): string {
  return `${HA_COMMON}
def compile(ctx, properties):
    return entity_compile(ctx, '${nodeType}', properties)
`;
}

/** The Python every two-faced entity (switch, number, select) runs: an input publishes the state, the output carries
 * HA's commands and, once at flow start, the on-start value (SPEC v1.2 §3). One copy, like the hook above. */
export const HA_TWO_FACED_PYTHON = `import ts_ha

ts_ha.register(properties['nodeId'], properties['component'], properties.get('start'))
_last = {'value': None, 'started': False}


async def run(msg, properties):
    await ts_ha.publish_state(properties['nodeId'], msg.get('payload'))


async def wait(properties):
    if not _last['started']:
        _last['started'] = True
        value = await ts_ha.start(properties['nodeId'], properties['echo'])
        if value is not None:
            _last['value'] = value
            return
    _last['value'] = await ts_ha.command(properties['nodeId'], properties['echo'])


async def emit(properties):
    return {'payload': _last['value'], 'topic': properties['name']}
`;

/**
 * Named top-level statements of ts_ha.py, so the hook can run the board's own build_discovery. Splitting on a line
 * that starts at column 0 (an import, def, class or assignment: the file has no module-level string literal) and
 * naming each block by what it binds; a missing name throws here rather than producing a hook that fails on the
 * board's behalf at compile time.
 */
const TS_HA_BLOCKS: ReadonlyMap<string, string> = (() => {
  const blocks = new Map<string, string>();
  let lines: string[] = [];
  const flush = (): void => {
    const text = lines.join("\n").trimEnd();
    if (text === "") return;
    const first = lines.find((l) => l !== "" && !l.startsWith("#"))?.trim() ?? "";
    const name = first.match(/^(?:def |class )?([A-Za-z_][A-Za-z0-9_]*)/)?.[1];
    if (name && text !== "") blocks.set(name, text);
  };
  for (const line of tsHaSource.split("\n")) {
    if (/^[A-Za-z_]/.test(line)) {
      flush();
      lines = [line];
    } else {
      lines.push(line);
    }
  }
  flush();
  return blocks;
})();

function tsHaBlock(name: string): string {
  const block = TS_HA_BLOCKS.get(name);
  if (block === undefined) {
    throw new Error(`device-runtime/src/vendor/thingstudio_ha/ts_ha.py has no top-level "${name}": the ha device ` +
      `compile hook's discovery size check needs it`);
  }
  return block;
}

/** What ha device's hook needs from the board's library: the discovery builder and the two constants it reads. */
export const TS_HA_DISCOVERY = [tsHaBlock("BUNDLE_VERSION"), tsHaBlock("COMMANDABLE"), tsHaBlock("build_discovery")]
  .join("\n\n");

/** ha device's hook: the flow's HA nodes as a set, and the discovery message's size, for the credentials core's
 * own WiFi/MQTT derivation resolves (mqtt-usage.ts's `_ts_uses_mqtt` decides `deferToMqtt`). */
export const HA_DEVICE_HOOK = `${MQTT_DERIVATION}
${HA_COMMON}
${TS_HA_DISCOVERY}

DISCOVERY_LIMIT = 4096   # SPEC §8
WORST_CHIP_ID = 'f' * 16  # machine.unique_id() as hex: 6 bytes on the ESP32s, up to 8 on other boards
WORST_HOSTNAME = 'x' * 32  # MicroPython's longest hostname, for a device left unnamed (the board names it)


def _discovery_size(ctx, properties, prefix):
    """The discovery message's size as ts_ha.build_discovery makes it on the board, for this flow's valid entities
    (an entity with an error reports it itself). Worst case for what only the board knows (chip id, hostname). Not
    counted: the short stubs for entities a previous flow announced and this one dropped (SPEC §7)."""
    components = {}
    for n in ctx['flow']['nodes']:
        if n['type'].startswith('thingstudio/ha_') and n['type'] != 'thingstudio/ha_device':
            comp, err = component(n['type'], n.get('properties') or {})
            if comp is not None:
                components[str(n['id'])] = comp
    target = ctx.get('target') or {}
    info = {'name': str(properties.get('deviceName') or '') or WORST_HOSTNAME,
            'model': target.get('boardName') or target.get('label') or '',
            'runtime': '', 'area': properties.get('area') or '', 'bundle': BUNDLE_VERSION}
    topic, payload, after = build_discovery(WORST_CHIP_ID, prefix, info, components, None)
    return json_size(payload), len(components)


def compile(ctx, properties):
    errors = []
    warnings = []
    nodes = ctx['flow']['nodes']
    devices = ha_devices(ctx)
    if len(devices) > 1:
        errors.append('a flow can have only one ha device node (this one has %d)' % len(devices))
    ha_nodes = [n for n in nodes if n['type'].startswith('thingstudio/ha_')]
    for n in ha_nodes:
        nid = str(n['id'])
        if not nid or len(nid) > 32 or any(ch not in ID_CHARS for ch in nid):
            errors.append('node id %r can\\'t be used in MQTT topics -- use letters, digits, _ and - (at most 32)' % nid)
    if len(ha_nodes) == len(devices):
        warnings.append('ha device has no entities -- add ha sensor, ha switch and so on')

    settings, err = _ts_mqtt(ctx, properties, 'ha device')
    if err:
        errors.append(err)
    if errors:
        return {'errors': errors}
    prefix = str(properties.get('prefix') or 'homeassistant').strip().strip('/') or 'homeassistant'
    size, count = _discovery_size(ctx, properties, prefix)
    if size > DISCOVERY_LIMIT:
        return {'errors': ['ha device: the discovery message would be up to %d bytes for %d entities, over the 4 KB '
                           '(%d bytes) the board can build and send (SPEC §8) -- remove entities or shorten their '
                           'names, or split them across two boards' % (size, count, DISCOVERY_LIMIT)]}
    settings['prefix'] = prefix
    return {'warnings': warnings, 'properties': settings}
`;

/** The palette styling every ha package shares (the bundle's own colours), so the seven descriptors state it once. */
export const HA_STYLE: Pick<NodeDescriptor, "color" | "bgcolor" | "group"> = {
  color: "#18bcf2",
  bgcolor: "#0b4a63",
  group: "home assistant",
};
