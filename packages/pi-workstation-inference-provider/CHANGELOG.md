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

## [0.7.4](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.7.3...pi-workstation-inference-provider-v0.7.4) (2026-12-29)


### Bug Fixes

* **pi-workstation-inference-provider:** refresh through the workstation soma copy, not lane-op (AK12162) ([83aba60](https://github.com/tryingET/pi-extensions/commit/83aba6081a1017fb5b7a3666e51902e2e298c892))


### Performance Improvements

* **wave1:** fix P0 startup stalls, duplicate footer, hook leaks, and test telemetry isolation ([06510fa](https://github.com/tryingET/pi-extensions/commit/06510fa94376c971b96bb14faed7b2c6df8dd059))

## [0.7.3](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.7.2...pi-workstation-inference-provider-v0.7.3) (2026-11-19)


### Bug Fixes

* **workstation-inference:** omit audio tool fields instead of sending tools: [] (AK8848) ([492d4f6](https://github.com/tryingET/pi-extensions/commit/492d4f6ae60094f3697f2ec584ac2526afb6a008))

## [0.7.2](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.7.1...pi-workstation-inference-provider-v0.7.2) (2026-11-15)


### Bug Fixes

* **inference:** close reviewed capacity boundaries (AK8605 source-only) ([0c56eae](https://github.com/tryingET/pi-extensions/commit/0c56eae6abb9761d61080f5db5bcd5e29f5047d0))
* **inference:** publish coherent registration generations (AK8605 source-only) ([083b9c0](https://github.com/tryingET/pi-extensions/commit/083b9c0d37afda589fc2efb5e63f84d266f1f0a5))
* **inference:** revoke inherited providers after reload binding (AK8605) ([0487537](https://github.com/tryingET/pi-extensions/commit/0487537135d2528dd5d5348cfca24b0656febd9a))

## [0.7.1](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.7.0...pi-workstation-inference-provider-v0.7.1) (2026-10-09)


### Bug Fixes

* **pi-workstation-inference-provider:** keep tools off the audio lane under Pi's transcript context (AK6828) ([f7fbb21](https://github.com/tryingET/pi-extensions/commit/f7fbb21193f0e1f6751f210e972170a5d2d7bc2e))

## [0.7.0](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.6.0...pi-workstation-inference-provider-v0.7.0) (2026-09-27)


### Features

* **workstation-inference-provider:** add opt-in provider-only entrypoint (AK5717) ([f32f17e](https://github.com/tryingET/pi-extensions/commit/f32f17ea8c3e4ef05364e5b79514281fbbaea5bb))

## [0.6.0](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.5.0...pi-workstation-inference-provider-v0.6.0) (2026-09-19)


### Features

* **workstation-inference:** repair parser-leaked newlines in tool arguments ([3ffa9a5](https://github.com/tryingET/pi-extensions/commit/3ffa9a5e5965324b3c8f4a35ea00773cffcaf98c))


### Bug Fixes

* **pi-workstation-inference-provider:** revalidate cached negative health on first request ([2664130](https://github.com/tryingET/pi-extensions/commit/26641308958144e9870655a6ac98944a8fd6d5f9))
* **pi-workstation-inference-provider:** route baseline-text requests through adapter aliases ([2b80570](https://github.com/tryingET/pi-extensions/commit/2b805707c7d5630687b8d6e6fc1c64a275ac9355))

## [0.5.0](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.4.0...pi-workstation-inference-provider-v0.5.0) (2026-08-29)


### Features

* **file-budget:** exception remaining repo debt and ratchet every gate ([89b9faa](https://github.com/tryingET/pi-extensions/commit/89b9faa30bf47ef9f7d17730aa2c771d12bfca4f))


### Bug Fixes

* **monorepo:** isolate install-only release checks ([e83c9bd](https://github.com/tryingET/pi-extensions/commit/e83c9bdefbcf5406e8eb4be6beef7245ed0eb655))
* **orchestrator:** promote governed runtime pins to the 0.84.3 host line ([9b2fda4](https://github.com/tryingET/pi-extensions/commit/9b2fda4721d37cbfbfc161cd79a971addabe58ea))

## [0.4.0](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.3.2...pi-workstation-inference-provider-v0.4.0) (2026-08-22)


### Features

* **provider:** IW9 per-lane health truth - pre-deny known-dead lanes with lane-named errors ([4b7acd0](https://github.com/tryingET/pi-extensions/commit/4b7acd0b882cac58e67f2cf3f4e7797efa2e9a0a))

## [0.3.2](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.3.1...pi-workstation-inference-provider-v0.3.2) (2026-08-22)


### Bug Fixes

* **provider:** propagate partial lane degradation from adapter health bodies ([0d93c77](https://github.com/tryingET/pi-extensions/commit/0d93c77eca0fc50283a0544bb2b19528a6c3e05d))

## [0.3.1](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.3.0...pi-workstation-inference-provider-v0.3.1) (2026-08-22)


### Performance Improvements

* **pi-workstation-inference-provider:** optimize local inference hot path ([#135](https://github.com/tryingET/pi-extensions/issues/135)) ([d82ba66](https://github.com/tryingET/pi-extensions/commit/d82ba661025a3a47b59cfcf8a0d54aed30b0bc3f))

## [0.3.0](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.2.0...pi-workstation-inference-provider-v0.3.0) (2026-08-15)


### Features

* **provider:** add scheduler-governed Inkling audio ([8020862](https://github.com/tryingET/pi-extensions/commit/802086278ee35cf28e5ccebd66e6b105d8e5ec89))


### Bug Fixes

* **provider:** deny unclaimed Inkling requests ([5698877](https://github.com/tryingET/pi-extensions/commit/56988777273b02e88a0346fd3828f989ff7c5d3d))
* **provider:** preserve scheduler revision lexemes ([85386c8](https://github.com/tryingET/pi-extensions/commit/85386c895027fa1411f2047a6876178448c66fd0))
* **provider:** recover Workbench socket PONR on current main (AK-4525) ([b3326a7](https://github.com/tryingET/pi-extensions/commit/b3326a78c20c2d3f94a67dee0e7aa93a39b363bb))
* **release:** normalize package pack JSON under npm 12 ([5b7233b](https://github.com/tryingET/pi-extensions/commit/5b7233bce9ee98cedc95eb8defba91c50b6752d7))

## [0.2.0](https://github.com/tryingET/pi-extensions/compare/pi-workstation-inference-provider-v0.1.0...pi-workstation-inference-provider-v0.2.0) (2026-07-13)


### Features

* adopt engineering-core package surfaces ([c4a28c1](https://github.com/tryingET/pi-extensions/commit/c4a28c12c6077ba5b17909bcde3354bb1249e8d0))
* **extensions:** harden runtime quality across packages ([1ff1eb0](https://github.com/tryingET/pi-extensions/commit/1ff1eb0cf10a3f8f60cf391ccf246b238951a848))
* migrate pi extensions to pi 0.76 ([93dd0e0](https://github.com/tryingET/pi-extensions/commit/93dd0e0fdc9e23b0fc36661cc0e33972f365bf98))


### Bug Fixes

* align extension runtimes with Pi 0.80 ([1702c25](https://github.com/tryingET/pi-extensions/commit/1702c25f9d31bf4f619fdaa6f7a7f898ca5ee48e))

## [0.1.0] - 2026-02-08

### Added

- Initial production-ready scaffold generated from template v2.
