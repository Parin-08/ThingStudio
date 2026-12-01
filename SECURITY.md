# Security

## Reporting a problem

Report a security problem privately, not in a public issue or discussion:

- **GitHub:** [report a vulnerability](https://github.com/mkarliner/ThingStudio/security/advisories/new) (the
  repository's Security tab).
- **Email:** info@thingstudio.net.

Say what's affected, how to reproduce it, and the ThingStudio version. Expect a first reply within a week. Once a
fix is out, the advisory credits you unless you'd rather it didn't.

## Supported versions

Fixes go into the latest release only.

## Scope

In scope:

- The backend: its HTTP and WebSocket API, the files it keeps in `~/.thingstudio`, and anything that lets a web page
  or another machine reach it.
- The editor and compiler, including custom-node packages and compile hooks escaping their sandbox.
- The board link: USB serial and the WiFi transport, its authentication and discovery.
- WiFi provisioning and the board's setup access point.
- Installers, release packages, the firmware catalogue and CI.
- ThingStudio Web (web.thingstudio.net) and the docs site.

Known limits, out of scope unless you find a way past them:

- Anyone with physical access to a board, or to its USB port, can read and control it.
- Secrets in a deployed flow are stored on the board's flash.
- A flow or custom node you deploy runs with full access to the board. Opening a flow or package must not harm your
  computer; deploying one means trusting it.
- Services a flow talks to (MQTT brokers, HTTP endpoints) are as secure as the flow's settings for them.

The design and its reasoning: `docs/security-policy.md` and `docs/thingstudio-design-doc.md` §9.
