---
summary: "Changelog for pi-interaction."
read_when:
  - "Preparing a release or reviewing history."
system4d:
  container: "Release log for this extension package."
  compass: "Track meaningful deltas per version."
  engine: "Document changes at release boundaries."
  fog: "Versioning policy may evolve with team preference."
---

# Changelog

All notable changes to this project should be documented here.

## [0.4.1](https://github.com/tryingET/pi-extensions/compare/pi-interaction-v0.4.0...pi-interaction-v0.4.1) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-editor-registry bumped from file:../pi-editor-registry to 0.3.1

## [0.4.0](https://github.com/tryingET/pi-extensions/compare/pi-interaction-v0.3.3...pi-interaction-v0.4.0) (2026-09-01)


### Features

* **interaction:** add exact editor refine bridge ([ca51045](https://github.com/tryingET/pi-extensions/commit/ca51045f39cb206f8b4ecaed97674a5e017a4cdc))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-editor-registry bumped from file:../pi-editor-registry to 0.3.0
    * @tryinget/pi-interaction-kit bumped from file:../pi-interaction-kit to 0.2.2
    * @tryinget/pi-trigger-adapter bumped from file:../pi-trigger-adapter to 0.2.4

## [0.3.3](https://github.com/tryingET/pi-extensions/compare/pi-interaction-v0.3.2...pi-interaction-v0.3.3) (2026-08-29)


### Bug Fixes

* **monorepo:** isolate install-only release checks ([e83c9bd](https://github.com/tryingET/pi-extensions/commit/e83c9bdefbcf5406e8eb4be6beef7245ed0eb655))
* **orchestrator:** promote governed runtime pins to the 0.84.3 host line ([9b2fda4](https://github.com/tryingET/pi-extensions/commit/9b2fda4721d37cbfbfc161cd79a971addabe58ea))
* **pi-interaction:** preserve publish-ready manifests ([3195381](https://github.com/tryingET/pi-extensions/commit/31953819f8c31ee2a84737b82d84d2ac90696df7))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-editor-registry bumped from file:../pi-editor-registry to 0.2.2
    * @tryinget/pi-interaction-kit bumped from file:../pi-interaction-kit to 0.2.1
    * @tryinget/pi-trigger-adapter bumped from file:../pi-trigger-adapter to 0.2.3

## [0.3.2](https://github.com/tryingET/pi-extensions/compare/pi-interaction-v0.3.1...pi-interaction-v0.3.2) (2026-08-15)


### Bug Fixes

* **release:** normalize package pack JSON under npm 12 ([5b7233b](https://github.com/tryingET/pi-extensions/commit/5b7233bce9ee98cedc95eb8defba91c50b6752d7))


### Performance Improvements

* **pi-interaction:** narrow activation imports ([c89d058](https://github.com/tryingET/pi-extensions/commit/c89d058c349d6681b6e012b89a18a4f6a2ac4691))

## [0.3.1](https://github.com/tryingET/pi-extensions/compare/pi-interaction-v0.3.0...pi-interaction-v0.3.1) (2026-08-15)


### Bug Fixes

* **release:** normalize package pack JSON under npm 12 ([5b7233b](https://github.com/tryingET/pi-extensions/commit/5b7233bce9ee98cedc95eb8defba91c50b6752d7))


### Performance Improvements

* **pi-interaction:** narrow activation imports ([c89d058](https://github.com/tryingET/pi-extensions/commit/c89d058c349d6681b6e012b89a18a4f6a2ac4691))

## [0.3.0](https://github.com/tryingET/pi-extensions/compare/pi-interaction-v0.2.0...pi-interaction-v0.3.0) (2026-07-13)


### Features

* adopt engineering-core package surfaces ([c4a28c1](https://github.com/tryingET/pi-extensions/commit/c4a28c12c6077ba5b17909bcde3354bb1249e8d0))
* **extensions:** harden runtime quality across packages ([1ff1eb0](https://github.com/tryingET/pi-extensions/commit/1ff1eb0cf10a3f8f60cf391ccf246b238951a848))
* migrate pi extensions to pi 0.76 ([93dd0e0](https://github.com/tryingET/pi-extensions/commit/93dd0e0fdc9e23b0fc36661cc0e33972f365bf98))


### Bug Fixes

* align extension runtimes with Pi 0.80 ([1702c25](https://github.com/tryingET/pi-extensions/commit/1702c25f9d31bf4f619fdaa6f7a7f898ca5ee48e))

## [Unreleased]

### Changed

- Split runtime responsibilities into sibling subpackages:
  - `@tryinget/pi-editor-registry`
  - `@tryinget/pi-interaction-kit`
  - `@tryinget/pi-trigger-adapter`
- Umbrella package (`@tryinget/pi-interaction`) now composes/re-exports stable APIs from those subpackages.
- Extension entrypoint now mounts editor ownership through `createEditorRegistry` while preserving existing trigger behavior.
- Added runtime composition helpers: `createInteractionRuntime`, `getInteractionRuntime`, `resetInteractionRuntime`.
- Pre-publish package rename to `@tryinget/pi-interaction` to align first public release with interaction-runtime scope.
- Environment variable namespace now defaults to `PI_INTERACTION_*` while keeping `PI_INPUT_TRIGGERS_*` aliases for migration compatibility.
- Release/security docs now point at the monorepo package path as the canonical publish target and describe the first release-safe workflow.

## [0.2.0] - 2026-03-05

### Added

- TypeBox runtime boundary validation for `registerPickerInteraction` config and sanitized candidate payloads.
- Boundary-focused regression tests for unknown config keys, malformed payloads, malformed candidate IDs, inline overlay fallback signaling, and inline `maxOptions` behavior.
- Repository guard test that blocks `vault-client` internal source-path imports (enforcing package-surface-only usage).

### Changed

- Interaction-helper internals are now modularized under `src/interaction-helper/` while preserving the stable public API from `src/InteractionHelper.js` and extension re-exports.
- Inline overlay picker semantics now report explicit fallback mode details and treat `maxOptions` as a visible-row cap instead of a search-space cap.
- TypeScript validation now runs in strict mode across extension TypeScript and runtime JavaScript modules (`checkJs` enabled for `src/**/*.js`).

### Fixed

- Normalized inline overlay no-match reason reporting to `no-match` for deterministic downstream handling.
- Hardened candidate sanitization to reject malformed candidate IDs through boundary validation instead of silently dropping entries.
- Remediated audit findings by pinning `fast-xml-parser` override to `5.4.2`.

## [0.1.0] - 2026-03-04

### Added

#### Core Components

- **TriggerBroker** (`src/TriggerBroker.js`): Central registry for input triggers
  - `register(trigger, options)` - Register new triggers with validation
  - `unregister(id)` - Remove triggers
  - `list()` - List all registered triggers
  - `diagnostics()` - Get fire counts, errors, status
  - `setEnabled(id, enabled)` - Enable/disable triggers
  - `checkAndFire(context)` - Match and fire triggers

- **TriggerEditor** (`src/TriggerEditor.js`): CustomEditor integration
  - Extends pi's CustomEditor for keystroke watching
  - Provides TriggerAPI to handlers (select, confirm, input, setText, notify)
  - Automatic context building (textBeforeCursor, cursor position, etc.)

- **Extension** (`extensions/input-triggers.ts`):
  - Auto-installs TriggerEditor on session_start
  - Exports `getBroker()` and `resetBroker()` for external extensions

#### Built-in Triggers

| ID | Pattern | Description |
|----|---------|-------------|
| `bash-command-picker` | `!! /` | Common bash commands (git, npm, docker) |
| `file-picker` | `!! .` | File picker demo |

PTX's `$$ /...` prompt-template accelerator surface is owned by `pi-prompt-template-accelerator`, not bundled here as a built-in example trigger.

#### Commands

| Command | Description |
|---------|-------------|
| `/triggers` | List all registered triggers with status |
| `/trigger-enable <id>` | Enable a disabled trigger |
| `/trigger-disable <id>` | Disable a trigger |
| `/trigger-diag` | Show detailed diagnostics (fire count, errors) |
| `/trigger-pick` | Manually trigger picker for any registered trigger |
| `/trigger-reload` | Clear and reload all triggers |

#### Features

- **Priority-based ordering**: Higher priority triggers checked first
- **Debounce**: Configurable delay (default 100ms) before firing
- **Cursor position**: `requireCursorAtEnd` option for precise matching
- **Match types**: Regex, string prefix, or custom function
- **Handler API**: Full access to pi's UI (select, confirm, input, notify)

#### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PI_INPUT_TRIGGERS_ENABLED` | `1` | Set to `0` to disable entire extension |
| `PI_INPUT_TRIGGERS_LEGACY_MODE` | `0` | Set to `1` to skip editor override |
| `PI_INPUT_TRIGGERS_EXAMPLES` | `1` | Set to `0` to disable built-in triggers |

#### Testing

- 16 unit tests in `tests/trigger-broker.test.mjs`
- Coverage: registration, matching, priority, debounce, cursor position
- All tests passing

#### Documentation

- README.md with full API documentation
- README.md for durable package-group truth and `next_session_prompt.md` for the active handoff
- docs/dev/EXTENSION_SOP.md for contribution guidelines
- `next_session_prompt.md` for session handoff
