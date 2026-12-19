---
summary: "Changelog for scaffold evolution."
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

## [0.3.3](https://github.com/tryingET/pi-extensions/compare/pi-prompt-template-execution-v0.3.2...pi-prompt-template-execution-v0.3.3) (2026-12-19)


### Performance Improvements

* **wave1:** fix P0 startup stalls, duplicate footer, hook leaks, and test telemetry isolation ([06510fa](https://github.com/tryingET/pi-extensions/commit/06510fa94376c971b96bb14faed7b2c6df8dd059))

## [0.3.2](https://github.com/tryingET/pi-extensions/compare/pi-prompt-template-execution-v0.3.1...pi-prompt-template-execution-v0.3.2) (2026-11-06)


### Bug Fixes

* **prompt-template-execution:** fall back to the active model before effects ([cf78270](https://github.com/tryingET/pi-extensions/commit/cf78270caab295502c1e6b93ee3d7d87afec9590))

## [0.3.1](https://github.com/tryingET/pi-extensions/compare/pi-prompt-template-execution-v0.3.0...pi-prompt-template-execution-v0.3.1) (2026-09-01)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-model-selection bumped from file:../pi-model-selection to 0.3.1

## [0.3.0](https://github.com/tryingET/pi-extensions/compare/pi-prompt-template-execution-v0.2.0...pi-prompt-template-execution-v0.3.0) (2026-08-29)


### Features

* **file-budget:** exception remaining repo debt and ratchet every gate ([89b9faa](https://github.com/tryingET/pi-extensions/commit/89b9faa30bf47ef9f7d17730aa2c771d12bfca4f))
* **pi-prompt-template-execution:** make non-expansion explicit via expandPromptTemplates:false ([ce86b12](https://github.com/tryingET/pi-extensions/commit/ce86b1208ec13a1d9e6b434291735bb9e4485e38))


### Bug Fixes

* **orchestrator:** promote governed runtime pins to the 0.84.3 host line ([9b2fda4](https://github.com/tryingET/pi-extensions/commit/9b2fda4721d37cbfbfc161cd79a971addabe58ea))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-model-selection bumped from file:../pi-model-selection to 0.3.0

## [0.2.0](https://github.com/tryingET/pi-extensions/compare/pi-prompt-template-execution-v0.1.0...pi-prompt-template-execution-v0.2.0) (2026-07-13)


### Features

* adopt engineering-core package surfaces ([c4a28c1](https://github.com/tryingET/pi-extensions/commit/c4a28c12c6077ba5b17909bcde3354bb1249e8d0))
* **extensions:** harden runtime quality across packages ([1ff1eb0](https://github.com/tryingET/pi-extensions/commit/1ff1eb0cf10a3f8f60cf391ccf246b238951a848))
* migrate pi extensions to pi 0.76 ([93dd0e0](https://github.com/tryingET/pi-extensions/commit/93dd0e0fdc9e23b0fc36661cc0e33972f365bf98))


### Bug Fixes

* align extension runtimes with Pi 0.80 ([1702c25](https://github.com/tryingET/pi-extensions/commit/1702c25f9d31bf4f619fdaa6f7a7f898ca5ee48e))

## [0.1.0] - 2026-02-08

### Added

- Initial production-ready scaffold generated from template v2.
