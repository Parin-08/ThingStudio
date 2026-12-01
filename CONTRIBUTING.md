# Contributing to ThingStudio

Bug reports, board reports, docs fixes and code are all welcome. This page says how to build ThingStudio, how to
run the tests, and how a change gets in.

## Build from source

You need Python 3.11 or later, Node.js 22.12 or later, `make` and `git`. In the repository folder:

```sh
make
thingstudio-backend
```

`make` builds the editor and the user guide, installs the backend into `.venv`, and puts `thingstudio-backend` on
your `PATH`. It rebuilds only what changed, and says what's missing if a tool is too old. The header of the
`Makefile` lists the other targets.

To work on the editor with hot reload, start the backend, then run `npm run dev` in `editor/`.

## Run the tests

```sh
make test
```

This runs the editor typecheck and tests, the backend tests and the wire-protocol checks: the same as CI.

Some changes need more:

- **`device-runtime/src`:** run the MicroPython unix-port tests. They need a MicroPython build;
  `device-runtime/test/README.md` says how to make one.
- **`docs/user-guide/`:** run `python3 tools/docs_lint.py`, and read `docs/working-notes/docs-style-guide.md`
  first.
- **Anything that runs on a board:** try it on a real board. `test/hil/` has the hardware-in-the-loop rig.

## How a change gets in

1. **Open an issue first**, before writing code. Say what you want to change and why. A typo or a broken link can
   go straight to a pull request.
2. **Say if you used AI.** AI-assisted contributions are welcome; say which tool and how you used it in the issue
   or pull request. The project rules in `AGENTS.md` and `CLAUDE.md` apply to people and AI agents alike.
3. **Show it working on hardware.** A new node or board definition needs evidence from a real board: the board
   and chip, the MicroPython version, the flow you ran, and what happened (console output, a photo or a short
   video).
4. **Keep the pull request to one change**, with tests where the code has them, and the user guide updated if
   users will see the difference.

Before you start, read the parts of the repo your change touches:

- `docs/thingstudio-design-doc.md`: the design. Read it before proposing an architecture change.
- `AGENTS.md`: the project rules.
- `docs/node-conventions.md`: how a built-in node is put together.
- `interfaces/`: the specs between subsystems. A change to one of these needs agreement in the issue first.
- `docs/security-policy.md`: its first table says whether your change has security implications.

New dependencies (npm, PyPI, GitHub Actions, vendored files) need agreement in the issue before they go in.

## Review

ThingStudio has one maintainer, Mike Karliner. Expect a first reply to an issue or pull request within a couple of
days, and within a week at most. Review checks that the change fits the design and the project rules, that the
tests pass, and that hardware changes have been seen working on a board. A pull request that skipped the issue may
be asked to start one.

## Other ways to help

- [Discussions](https://github.com/mkarliner/ThingStudio/discussions): questions, what you're building, and
  onboarding reports from a blank board.
- Issues labelled [good first issue](https://github.com/mkarliner/ThingStudio/labels/good%20first%20issue) are
  small and self-contained.

## Conduct and security

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md). To report a security problem, follow
[SECURITY.md](SECURITY.md); don't open a public issue.
