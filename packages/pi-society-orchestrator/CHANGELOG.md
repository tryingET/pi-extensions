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

## [0.13.6](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.13.5...pi-society-orchestrator-v0.13.6) (2026-12-29)


### Bug Fixes

* **orchestrator:** defer Vault resolution until after footer mount and render (AK10454) ([18ee375](https://github.com/tryingET/pi-extensions/commit/18ee375e53e177d653070036ed18715f645eac24))
* **orchestrator:** ignore keywords inside quoted git finalizer operands (AK11064) ([36959c5](https://github.com/tryingET/pi-extensions/commit/36959c5b50067f66d3b75250c215717b37fd987a))
* **orchestrator:** pass --no-optional-locks in git footer status probe (AK7930) ([f9b53a8](https://github.com/tryingET/pi-extensions/commit/f9b53a80d0c3f8ad4c8b1994e8e5c3b10d020635))
* **orchestrator:** reconcile receiver-pinned obligations on context reconstruction (AK10263) ([1c9e2d5](https://github.com/tryingET/pi-extensions/commit/1c9e2d56cc0f3dd141c95caf29da75b8d1f5d73e))


### Performance Improvements

* **wave1:** fix P0 startup stalls, duplicate footer, hook leaks, and test telemetry isolation ([06510fa](https://github.com/tryingET/pi-extensions/commit/06510fa94376c971b96bb14faed7b2c6df8dd059))
* **wave2:** lazy-load heavy imports, cut active tool schema tax, and fix interaction/prompt collisions ([c89a9ad](https://github.com/tryingET/pi-extensions/commit/c89a9ad4d01efbd216df04083d0b5df1bdf13822))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-autonomous-session-control bumped from ^0.8.2 to ^0.8.3
    * @tryinget/pi-autoresearch bumped from file:../pi-autoresearch to 0.5.6
    * @tryinget/pi-vault-client bumped from file:../pi-vault-client to 0.8.1

## [0.13.5](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.13.4...pi-society-orchestrator-v0.13.5) (2026-11-19)


### Bug Fixes

* **canaries:** give vault-client its company through VAULT_CURRENT_COMPANY (AK8895) ([ea655ac](https://github.com/tryingET/pi-extensions/commit/ea655ac22612668f26c0527e7e59fc7533259763))
* **canary:** governed deep-review canary and cognitive-tools test use VAULT_CURRENT_COMPANY (AK8900) ([ed75732](https://github.com/tryingET/pi-extensions/commit/ed757329e656afa24add70c37e95a91cc97d3e0c))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-autonomous-session-control bumped from ^0.8.1 to ^0.8.2
    * @tryinget/pi-autoresearch bumped from file:../pi-autoresearch to 0.5.5
    * @tryinget/pi-vault-client bumped from file:../pi-vault-client to 0.8.0

## [0.13.4](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.13.3...pi-society-orchestrator-v0.13.4) (2026-11-06)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-autonomous-session-control bumped from ^0.8.0 to ^0.8.1

## [0.13.3](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.13.2...pi-society-orchestrator-v0.13.3) (2026-10-14)


### Bug Fixes

* **release:** qualify retained ASC candidates before atomic registry handoff (AK7076) ([a51c425](https://github.com/tryingET/pi-extensions/commit/a51c42526268f731afb0048fddb1951b505c4a5a))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-autonomous-session-control bumped from ^0.7.0 to ^0.8.0

## [0.13.2](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.13.1...pi-society-orchestrator-v0.13.2) (2026-10-10)


### Bug Fixes

* **autoresearch:** preserve exact matrix and per-run protocol provenance (AK6426) ([84c303e](https://github.com/tryingET/pi-extensions/commit/84c303e9757a2d63d2e57a2c7f8b1e0a2f92d7c9))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-autoresearch bumped from file:../pi-autoresearch to 0.5.4

## [0.13.1](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.13.0...pi-society-orchestrator-v0.13.1) (2026-10-10)


### Bug Fixes

* **pi-autoresearch:** run the owner-integration dashboard tests in the orchestrator ([5b0a8e8](https://github.com/tryingET/pi-extensions/commit/5b0a8e87eba04e4f3f3749b5990734e29e77e0be))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-autoresearch bumped from file:../pi-autoresearch to 0.5.3

## [0.13.0](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.12.0...pi-society-orchestrator-v0.13.0) (2026-10-09)


### Features

* **pi-society-orchestrator:** an npm user config that meets the governed policy (AK6828) ([bbd92fd](https://github.com/tryingET/pi-extensions/commit/bbd92fd6995028a2f90a5c97623f283b345d86af))


### Bug Fixes

* **pi-society-orchestrator:** pin the governed runtime to Pi 1.1.0 and every companion (AK6828) ([3160101](https://github.com/tryingET/pi-extensions/commit/3160101b8dd1e8fc49201d2e8174ead25618808d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-autoresearch bumped from file:../pi-autoresearch to 0.5.2
    * @tryinget/pi-vault-client bumped from file:../pi-vault-client to 0.7.2

## [0.12.0](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.11.5...pi-society-orchestrator-v0.12.0) (2026-09-19)


### Features

* add fail-closed task-session core and synthetic host custody ([58a9040](https://github.com/tryingET/pi-extensions/commit/58a904001762498c176ba3a4f2851f77015f1188))
* compose sealed task-session bootstrap and cross-process viewer custody ([26384be](https://github.com/tryingET/pi-extensions/commit/26384bed89e1af081a5e931278dbc23db40f86e9))
* **task-session:** bind public launch to installed separate-worker authority ([39a1cda](https://github.com/tryingET/pi-extensions/commit/39a1cdad0da75646ede1a9ebd583fc976416f973))
* **task-session:** consume owner ABI3 invariant and prepare withdrawal proof ([ce3bac1](https://github.com/tryingET/pi-extensions/commit/ce3bac1ba0747225058f4f804ecf1797544ac7ef))


### Bug Fixes

* **pi-society-orchestrator:** make Level-4 effect receipts and packet verification fail closed ([252bde1](https://github.com/tryingET/pi-extensions/commit/252bde1a7481968a7db8f74b52716ecc207cc14a))
* **release:** build task-session artifacts where release-check packs them ([#213](https://github.com/tryingET/pi-extensions/issues/213)) ([0a85161](https://github.com/tryingET/pi-extensions/commit/0a85161fc5a697258b5b01199e063ed012a3a690))
* **task-session:** match owner full-string patterns and Unicode lengths ([e9e092a](https://github.com/tryingET/pi-extensions/commit/e9e092a740668694775101133d159fb7c509ed6f))

## [0.11.5](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.11.4...pi-society-orchestrator-v0.11.5) (2026-09-03)


### Bug Fixes

* **pi-society-orchestrator:** generate ASC registry owner from lock (AK 5340) ([50d7cbd](https://github.com/tryingET/pi-extensions/commit/50d7cbde24d08bdb2a6bb3b72ec3b23bfe506ae0))

## [0.11.4](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.11.3...pi-society-orchestrator-v0.11.4) (2026-09-03)


### Bug Fixes

* **pi-society-orchestrator:** keep ASC 0.7.0 lock assertion on the publish path (AK 5175) ([2184e48](https://github.com/tryingET/pi-extensions/commit/2184e48868814f9ab219331e3d7d4a894c9ed051))

## [0.11.3](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.11.2...pi-society-orchestrator-v0.11.3) (2026-09-03)


### Bug Fixes

* **pi-society-orchestrator:** pin governed ASC owner to published 0.7.0 (AK 5175) ([02a9306](https://github.com/tryingET/pi-extensions/commit/02a9306266725e0238a7ab94ca7291bec847686e))

## [0.11.2](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.11.1...pi-society-orchestrator-v0.11.2) (2026-09-02)


### Bug Fixes

* **pi-society-orchestrator:** point ASC lock at registry 0.7.0 tarball (AK 5175) ([fc83693](https://github.com/tryingET/pi-extensions/commit/fc83693ce097bb47e6d332efd0ce9932190f3880))

## [0.11.1](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.11.0...pi-society-orchestrator-v0.11.1) (2026-09-01)


### Bug Fixes

* route society runtime reads through AK ([b991958](https://github.com/tryingET/pi-extensions/commit/b991958293bf2696b12d72191206f4d6f8cd65fd))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-autonomous-session-control bumped from ^0.6.0 to ^0.7.0
    * @tryinget/pi-autoresearch bumped from file:../pi-autoresearch to 0.5.1
    * @tryinget/pi-vault-client bumped from file:../pi-vault-client to 0.7.1

## [0.11.0](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.10.1...pi-society-orchestrator-v0.11.0) (2026-08-29)


### Features

* **file-budget:** record owner-scoped exceptions and ratchet orchestrator gate ([ddf1ab3](https://github.com/tryingET/pi-extensions/commit/ddf1ab364ab86742e3ef48870708477b80aad53c))
* **governed-runtime:** exempt the SRI-pinned Pi host line from the release-age gate ([3c2f573](https://github.com/tryingET/pi-extensions/commit/3c2f5730235f151dd4e39bf9454beceacc5bbab3))


### Bug Fixes

* honor fast-xml-parser 5.3.6 override in five host-closure locks ([a4ff737](https://github.com/tryingET/pi-extensions/commit/a4ff737ac4a4620c302b65da2bd20a2ed0585d8c))
* **monorepo:** raise fast-xml-parser security floor ([5bc4017](https://github.com/tryingET/pi-extensions/commit/5bc40171be113473b75429e8519dfc5f30e81e7f))
* **orchestrator:** accept npm 12 registry metadata arrays ([52438ff](https://github.com/tryingET/pi-extensions/commit/52438ff27934b12bb4c1eaec15ff0f3b97de9e9d))
* **orchestrator:** exclude [@tryinget](https://github.com/tryinget) ASC from the lock age floor ([06e1e2c](https://github.com/tryingET/pi-extensions/commit/06e1e2cbbc9ee7599ac65b3b553de277360a4f74))
* **orchestrator:** governed-npm fixture scrubs ambient policy env overrides ([a25c773](https://github.com/tryingET/pi-extensions/commit/a25c7730f714bab233ba222313a782797a4bd0a2))
* **orchestrator:** isolate release tarball install ([1d99fe9](https://github.com/tryingET/pi-extensions/commit/1d99fe93d619338c2b1624ba934a95597a2d46c3))
* **orchestrator:** pin governed ASC registry owner to published 0.5.2 ([d859949](https://github.com/tryingET/pi-extensions/commit/d859949714fbcf23f2fbad8db4bce9817668caa7))
* **orchestrator:** promote governed runtime pins to the 0.84.3 host line ([9b2fda4](https://github.com/tryingET/pi-extensions/commit/9b2fda4721d37cbfbfc161cd79a971addabe58ea))
* **orchestrator:** use canonical society.v2.db ([f9faf1c](https://github.com/tryingET/pi-extensions/commit/f9faf1c3726d80121705aff8e7ae32e856a07d67))
* **pi-society-orchestrator:** fail-closed ASC ^0.5 lock on registry 0.5.1 ([1307942](https://github.com/tryingET/pi-extensions/commit/13079426535d0a8f73a20dcd63707239f754fbbc))
* **pi-society-orchestrator:** prepare local deps before packing ([0213c5a](https://github.com/tryingET/pi-extensions/commit/0213c5af23eb16b782dfacef267f33ec1b59fb12))
* **release:** close local dependency isolation gaps ([f3bbff1](https://github.com/tryingET/pi-extensions/commit/f3bbff1a22b505e1c9ed801ba20390dbb656496c))
* **release:** harden local dependency scratch ([7485c2c](https://github.com/tryingET/pi-extensions/commit/7485c2ce1dfae48a5d3e37ea169750875e4fe83a))
* **release:** isolate local dependency packing ([ea9a464](https://github.com/tryingET/pi-extensions/commit/ea9a4648145a18f73008fbb101cc600f0924e5fa))
* **release:** linearize local dependency traversal ([d0d030f](https://github.com/tryingET/pi-extensions/commit/d0d030fb98d915449fb6260313a797e2a7b5a611))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @tryinget/pi-autonomous-session-control bumped from ^0.5.0 to ^0.6.0
    * @tryinget/pi-autoresearch bumped from file:../pi-autoresearch to 0.5.0
    * @tryinget/pi-vault-client bumped from file:../pi-vault-client to 0.7.0

## [0.10.1](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.10.0...pi-society-orchestrator-v0.10.1) (2026-08-22)


### Bug Fixes

* **orchestrator:** repair telemetry/KES dogfood against the real adapter contract ([72fa469](https://github.com/tryingET/pi-extensions/commit/72fa469ec4100a44bd6690dd979b72a1ab9770ef))

## [0.10.0](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.9.0...pi-society-orchestrator-v0.10.0) (2026-08-22)


### Features

* **orchestrator:** add Agent Kernel custody for release evidence ([#139](https://github.com/tryingET/pi-extensions/issues/139)) ([b7a14ec](https://github.com/tryingET/pi-extensions/commit/b7a14ec1517537a3a1454d2640f067910f27cb4b))
* **orchestrator:** consume negative-only execution memory ([3fb5f20](https://github.com/tryingET/pi-extensions/commit/3fb5f200597f53a74786ad5288b98bd230682e45))
* **orchestrator:** expose direction controller readback ([53481db](https://github.com/tryingET/pi-extensions/commit/53481dbcd9c9ce56075a1f5f55f2821e0a8da3f0))
* **orchestrator:** gate D2E transfer completion ([a04b007](https://github.com/tryingET/pi-extensions/commit/a04b0074f55ecea1fc5063d8e6b7ae2962b63d41))
* **orchestrator:** integrate D2E transfer gate ([b00f3ec](https://github.com/tryingET/pi-extensions/commit/b00f3ec463c6ed120002f397143bba203338be23))
* **pi-society-orchestrator:** checkpoint terminal loop KES ([dec3f93](https://github.com/tryingET/pi-extensions/commit/dec3f93c68916e24cb09508161079d35b900deb9))
* **pi-society-orchestrator:** replace footer routing with fast mode and Git status ([8944cd8](https://github.com/tryingET/pi-extensions/commit/8944cd88a5068e51e0b425990ea505075fa3e578))
* **pi-society-orchestrator:** verify telemetry review KES handoff ([#131](https://github.com/tryingET/pi-extensions/issues/131)) ([d38a469](https://github.com/tryingET/pi-extensions/commit/d38a46950894435f8411a88ddbe7c7b0fba3b2af))
* preflight governed deep review runtime ([1a65188](https://github.com/tryingET/pi-extensions/commit/1a651888ef4038a1520cf42986c9541e02b12d6d))


### Bug Fixes

* **asc:** fail closed on proc snapshot churn ([97ee000](https://github.com/tryingET/pi-extensions/commit/97ee000377be9e6249ec6faa6fa5d20f5d8737c9))
* **asc:** fence shared capacity recovery ([d5f33c5](https://github.com/tryingET/pi-extensions/commit/d5f33c58178a0977126dbea726d749bdc82f9b75))
* **ci:** prepare governed materialization policy ([91dd9bf](https://github.com/tryingET/pi-extensions/commit/91dd9bf6264e5cfb5e5ef602e21d65555501b966))
* close governed deep-review provenance gaps ([c70967a](https://github.com/tryingET/pi-extensions/commit/c70967acd34dd321f889ca48f97ce0f5e0c31e7e))
* harden governed preflight owner attestation ([a0a72e4](https://github.com/tryingET/pi-extensions/commit/a0a72e4c7ee8ae77420048e77ed61777f9aa0235))
* harden installed runtime composition ([8852cbf](https://github.com/tryingET/pi-extensions/commit/8852cbf79004c50035408225fd6cd18b021cba2d))
* materialize pinned Pi host peers ([d353f15](https://github.com/tryingET/pi-extensions/commit/d353f15676c5d5d95eebc9105c46ee84c36ef07d))
* **orchestrator:** adopt ASC 0.3 ([9f452b2](https://github.com/tryingET/pi-extensions/commit/9f452b289cc75c2063fae97958b6ab466694978c))
* **orchestrator:** classify pre-spawn dispatch failures as confirmed_no_effects ([5e6e061](https://github.com/tryingET/pi-extensions/commit/5e6e0611a5e014987ec9c3987312ab8cfe61d766))
* **orchestrator:** close execution-memory consumer gaps ([695726e](https://github.com/tryingET/pi-extensions/commit/695726e0c30dc9bb68e994e46103896d02dbf11f))
* **orchestrator:** derive npm age proof from effective before; never write before= ([542bed3](https://github.com/tryingET/pi-extensions/commit/542bed3d12797712f6a5300202e29b202ca0dfda))
* **orchestrator:** harden governed runtime materialization proof ([e0854d9](https://github.com/tryingET/pi-extensions/commit/e0854d9f340d72445368ea91bb326ba3f27f8de2))
* **orchestrator:** resolve ambient company for cognitive tools; stop test pollution of live loop-run state ([6f47553](https://github.com/tryingET/pi-extensions/commit/6f4755391ff3e511688c284a8028757d39bcb91f))
* **orchestrator:** restore ASC ^0.5.0 dep pin reverted by release-merge race ([c89598d](https://github.com/tryingET/pi-extensions/commit/c89598d294ca5c965a8b55366742712b73e5f591))
* **orchestrator:** route candidate cleanup through lifecycle v2 ([e6e36f2](https://github.com/tryingET/pi-extensions/commit/e6e36f242768fc597c2a9b0dbe37ee8e30877ab8))
* **orchestrator:** verify complete D2E commit history ([b665590](https://github.com/tryingET/pi-extensions/commit/b6655903b42b5c2238cd0d4332af30db2fc0d955))
* **pi-society-orchestrator:** prove declared ASC registry range before release readiness ([5052cf9](https://github.com/tryingET/pi-extensions/commit/5052cf9b9ca43f4dc6a74b2a0e8c891ad21c4a7f))
* **pi-society-orchestrator:** provision governed-npm policy fixture in tests ([b545eed](https://github.com/tryingET/pi-extensions/commit/b545eeda947154c57a799f815fda997b6d71a268))
* **pi-society-orchestrator:** restore registry typebox pin in package lock ([fbd5e05](https://github.com/tryingET/pi-extensions/commit/fbd5e058e98ab478080e20abece61f9e3e969b22))
* **release:** CI-portable release checks and orchestrator ASC dep pin ([ea76ff9](https://github.com/tryingET/pi-extensions/commit/ea76ff95e5d41480cc02651a63c1f6299bcbb3f1))
* **release:** complete ASC registry cutover to ^0.4.0 ([39180ba](https://github.com/tryingET/pi-extensions/commit/39180ba4657142341568c7ffac4bd267d474bdb7))
* **release:** normalize package pack JSON under npm 12 ([5b7233b](https://github.com/tryingET/pi-extensions/commit/5b7233bce9ee98cedc95eb8defba91c50b6752d7))
* **release:** unblock ASC ^0.4.0 bootstrap via sanctioned transitional bundled bridge ([ab95c2b](https://github.com/tryingET/pi-extensions/commit/ab95c2ba9d25395b6ee7c724da6afc0888279a2a))
* verify import-only Pi host peers ([edb96b4](https://github.com/tryingET/pi-extensions/commit/edb96b46eabe59f0269a65b875c8f468c29a2cbe))
* **visible-loop:** govern deep-review workflow dispatch ([f5384ff](https://github.com/tryingET/pi-extensions/commit/f5384ff524a92e78ea9af07c4d5c634bb31356d1))

## [0.9.0](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.8.0...pi-society-orchestrator-v0.9.0) (2026-08-21)


### Features

* **orchestrator:** add Agent Kernel custody for release evidence ([#139](https://github.com/tryingET/pi-extensions/issues/139)) ([b7a14ec](https://github.com/tryingET/pi-extensions/commit/b7a14ec1517537a3a1454d2640f067910f27cb4b))

## [0.8.0](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.7.1...pi-society-orchestrator-v0.8.0) (2026-08-20)


### Features

* **pi-society-orchestrator:** verify telemetry review KES handoff ([#131](https://github.com/tryingET/pi-extensions/issues/131)) ([d38a469](https://github.com/tryingET/pi-extensions/commit/d38a46950894435f8411a88ddbe7c7b0fba3b2af))


### Bug Fixes

* **orchestrator:** derive npm age proof from effective before; never write before= ([542bed3](https://github.com/tryingET/pi-extensions/commit/542bed3d12797712f6a5300202e29b202ca0dfda))

## [0.7.1](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.7.0...pi-society-orchestrator-v0.7.1) (2026-08-16)


### Bug Fixes

* **asc:** fail closed on proc snapshot churn ([97ee000](https://github.com/tryingET/pi-extensions/commit/97ee000377be9e6249ec6faa6fa5d20f5d8737c9))
* **asc:** fence shared capacity recovery ([d5f33c5](https://github.com/tryingET/pi-extensions/commit/d5f33c58178a0977126dbea726d749bdc82f9b75))
* **orchestrator:** classify pre-spawn dispatch failures as confirmed_no_effects ([5e6e061](https://github.com/tryingET/pi-extensions/commit/5e6e0611a5e014987ec9c3987312ab8cfe61d766))

## [0.7.0](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.6.0...pi-society-orchestrator-v0.7.0) (2026-08-15)


### Features

* **orchestrator:** consume negative-only execution memory ([3fb5f20](https://github.com/tryingET/pi-extensions/commit/3fb5f200597f53a74786ad5288b98bd230682e45))
* **orchestrator:** expose direction controller readback ([53481db](https://github.com/tryingET/pi-extensions/commit/53481dbcd9c9ce56075a1f5f55f2821e0a8da3f0))
* **orchestrator:** gate D2E transfer completion ([a04b007](https://github.com/tryingET/pi-extensions/commit/a04b0074f55ecea1fc5063d8e6b7ae2962b63d41))
* **orchestrator:** integrate D2E transfer gate ([b00f3ec](https://github.com/tryingET/pi-extensions/commit/b00f3ec463c6ed120002f397143bba203338be23))
* **pi-society-orchestrator:** checkpoint terminal loop KES ([dec3f93](https://github.com/tryingET/pi-extensions/commit/dec3f93c68916e24cb09508161079d35b900deb9))
* **pi-society-orchestrator:** replace footer routing with fast mode and Git status ([8944cd8](https://github.com/tryingET/pi-extensions/commit/8944cd88a5068e51e0b425990ea505075fa3e578))
* preflight governed deep review runtime ([1a65188](https://github.com/tryingET/pi-extensions/commit/1a651888ef4038a1520cf42986c9541e02b12d6d))


### Bug Fixes

* close governed deep-review provenance gaps ([c70967a](https://github.com/tryingET/pi-extensions/commit/c70967acd34dd321f889ca48f97ce0f5e0c31e7e))
* harden governed preflight owner attestation ([a0a72e4](https://github.com/tryingET/pi-extensions/commit/a0a72e4c7ee8ae77420048e77ed61777f9aa0235))
* harden installed runtime composition ([8852cbf](https://github.com/tryingET/pi-extensions/commit/8852cbf79004c50035408225fd6cd18b021cba2d))
* materialize pinned Pi host peers ([d353f15](https://github.com/tryingET/pi-extensions/commit/d353f15676c5d5d95eebc9105c46ee84c36ef07d))
* **orchestrator:** adopt ASC 0.3 ([9f452b2](https://github.com/tryingET/pi-extensions/commit/9f452b289cc75c2063fae97958b6ab466694978c))
* **orchestrator:** close execution-memory consumer gaps ([695726e](https://github.com/tryingET/pi-extensions/commit/695726e0c30dc9bb68e994e46103896d02dbf11f))
* **orchestrator:** harden governed runtime materialization proof ([e0854d9](https://github.com/tryingET/pi-extensions/commit/e0854d9f340d72445368ea91bb326ba3f27f8de2))
* **orchestrator:** resolve ambient company for cognitive tools; stop test pollution of live loop-run state ([6f47553](https://github.com/tryingET/pi-extensions/commit/6f4755391ff3e511688c284a8028757d39bcb91f))
* **orchestrator:** route candidate cleanup through lifecycle v2 ([e6e36f2](https://github.com/tryingET/pi-extensions/commit/e6e36f242768fc597c2a9b0dbe37ee8e30877ab8))
* **orchestrator:** verify complete D2E commit history ([b665590](https://github.com/tryingET/pi-extensions/commit/b6655903b42b5c2238cd0d4332af30db2fc0d955))
* **pi-society-orchestrator:** prove declared ASC registry range before release readiness ([5052cf9](https://github.com/tryingET/pi-extensions/commit/5052cf9b9ca43f4dc6a74b2a0e8c891ad21c4a7f))
* **pi-society-orchestrator:** provision governed-npm policy fixture in tests ([b545eed](https://github.com/tryingET/pi-extensions/commit/b545eeda947154c57a799f815fda997b6d71a268))
* **release:** complete ASC registry cutover to ^0.4.0 ([39180ba](https://github.com/tryingET/pi-extensions/commit/39180ba4657142341568c7ffac4bd267d474bdb7))
* **release:** normalize package pack JSON under npm 12 ([5b7233b](https://github.com/tryingET/pi-extensions/commit/5b7233bce9ee98cedc95eb8defba91c50b6752d7))
* **release:** unblock ASC ^0.4.0 bootstrap via sanctioned transitional bundled bridge ([ab95c2b](https://github.com/tryingET/pi-extensions/commit/ab95c2ba9d25395b6ee7c724da6afc0888279a2a))
* verify import-only Pi host peers ([edb96b4](https://github.com/tryingET/pi-extensions/commit/edb96b46eabe59f0269a65b875c8f468c29a2cbe))
* **visible-loop:** govern deep-review workflow dispatch ([f5384ff](https://github.com/tryingET/pi-extensions/commit/f5384ff524a92e78ea9af07c4d5c634bb31356d1))

## [0.6.0](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.5.1...pi-society-orchestrator-v0.6.0) (2026-08-15)


### Features

* **orchestrator:** consume negative-only execution memory ([3fb5f20](https://github.com/tryingET/pi-extensions/commit/3fb5f200597f53a74786ad5288b98bd230682e45))
* **pi-society-orchestrator:** checkpoint terminal loop KES ([dec3f93](https://github.com/tryingET/pi-extensions/commit/dec3f93c68916e24cb09508161079d35b900deb9))
* **pi-society-orchestrator:** replace footer routing with fast mode and Git status ([8944cd8](https://github.com/tryingET/pi-extensions/commit/8944cd88a5068e51e0b425990ea505075fa3e578))


### Bug Fixes

* harden installed runtime composition ([8852cbf](https://github.com/tryingET/pi-extensions/commit/8852cbf79004c50035408225fd6cd18b021cba2d))
* **orchestrator:** close execution-memory consumer gaps ([695726e](https://github.com/tryingET/pi-extensions/commit/695726e0c30dc9bb68e994e46103896d02dbf11f))
* **orchestrator:** harden governed runtime materialization proof ([e0854d9](https://github.com/tryingET/pi-extensions/commit/e0854d9f340d72445368ea91bb326ba3f27f8de2))
* **orchestrator:** resolve ambient company for cognitive tools; stop test pollution of live loop-run state ([6f47553](https://github.com/tryingET/pi-extensions/commit/6f4755391ff3e511688c284a8028757d39bcb91f))
* **orchestrator:** route candidate cleanup through lifecycle v2 ([e6e36f2](https://github.com/tryingET/pi-extensions/commit/e6e36f242768fc597c2a9b0dbe37ee8e30877ab8))
* **pi-society-orchestrator:** prove declared ASC registry range before release readiness ([5052cf9](https://github.com/tryingET/pi-extensions/commit/5052cf9b9ca43f4dc6a74b2a0e8c891ad21c4a7f))
* **release:** complete ASC registry cutover to ^0.4.0 ([39180ba](https://github.com/tryingET/pi-extensions/commit/39180ba4657142341568c7ffac4bd267d474bdb7))
* **release:** normalize package pack JSON under npm 12 ([5b7233b](https://github.com/tryingET/pi-extensions/commit/5b7233bce9ee98cedc95eb8defba91c50b6752d7))
* **release:** unblock ASC ^0.4.0 bootstrap via sanctioned transitional bundled bridge ([ab95c2b](https://github.com/tryingET/pi-extensions/commit/ab95c2ba9d25395b6ee7c724da6afc0888279a2a))

## [0.5.1](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.5.0...pi-society-orchestrator-v0.5.1) (2026-08-01)


### Bug Fixes

* **orchestrator:** adopt ASC 0.3 ([9f452b2](https://github.com/tryingET/pi-extensions/commit/9f452b289cc75c2063fae97958b6ab466694978c))

## [0.5.0](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.4.0...pi-society-orchestrator-v0.5.0) (2026-08-01)


### Features

* **orchestrator:** expose direction controller readback ([53481db](https://github.com/tryingET/pi-extensions/commit/53481dbcd9c9ce56075a1f5f55f2821e0a8da3f0))
* **orchestrator:** gate D2E transfer completion ([a04b007](https://github.com/tryingET/pi-extensions/commit/a04b0074f55ecea1fc5063d8e6b7ae2962b63d41))
* **orchestrator:** integrate D2E transfer gate ([b00f3ec](https://github.com/tryingET/pi-extensions/commit/b00f3ec463c6ed120002f397143bba203338be23))
* preflight governed deep review runtime ([1a65188](https://github.com/tryingET/pi-extensions/commit/1a651888ef4038a1520cf42986c9541e02b12d6d))


### Bug Fixes

* close governed deep-review provenance gaps ([c70967a](https://github.com/tryingET/pi-extensions/commit/c70967acd34dd321f889ca48f97ce0f5e0c31e7e))
* harden governed preflight owner attestation ([a0a72e4](https://github.com/tryingET/pi-extensions/commit/a0a72e4c7ee8ae77420048e77ed61777f9aa0235))
* materialize pinned Pi host peers ([d353f15](https://github.com/tryingET/pi-extensions/commit/d353f15676c5d5d95eebc9105c46ee84c36ef07d))
* **orchestrator:** verify complete D2E commit history ([b665590](https://github.com/tryingET/pi-extensions/commit/b6655903b42b5c2238cd0d4332af30db2fc0d955))
* verify import-only Pi host peers ([edb96b4](https://github.com/tryingET/pi-extensions/commit/edb96b46eabe59f0269a65b875c8f468c29a2cbe))
* **visible-loop:** govern deep-review workflow dispatch ([f5384ff](https://github.com/tryingET/pi-extensions/commit/f5384ff524a92e78ea9af07c4d5c634bb31356d1))

## [0.4.0](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.3.0...pi-society-orchestrator-v0.4.0) (2026-07-13)


### Features

* add fail-closed loop continuation checkpoints ([de0c6b6](https://github.com/tryingET/pi-extensions/commit/de0c6b69f85c5632ae370233666a57adf1d395a8))
* add matrix executor and self continuation ([35d0f6b](https://github.com/tryingET/pi-extensions/commit/35d0f6b993deadf25fe6ff73ece26410e9879df7))
* adopt engineering-core package surfaces ([c4a28c1](https://github.com/tryingET/pi-extensions/commit/c4a28c12c6077ba5b17909bcde3354bb1249e8d0))
* bind loop continuation to ASC effect receipts ([4b94648](https://github.com/tryingET/pi-extensions/commit/4b94648a2889c04809bd2e725f3f89aa1f5cd5ad))
* **cleanup:** close exact candidate peer processes ([9f6a5b1](https://github.com/tryingET/pi-extensions/commit/9f6a5b11546e918ef80a076b5337212c2cdb5bcf))
* **extensions:** harden runtime quality across packages ([1ff1eb0](https://github.com/tryingET/pi-extensions/commit/1ff1eb0cf10a3f8f60cf391ccf246b238951a848))
* migrate pi extensions to pi 0.76 ([93dd0e0](https://github.com/tryingET/pi-extensions/commit/93dd0e0fdc9e23b0fc36661cc0e33972f365bf98))
* **orchestrator:** add finalizer closeout receipt ([a3d0fea](https://github.com/tryingET/pi-extensions/commit/a3d0fea5f7851beda8477dc285968cf89487cf3b))
* **orchestrator:** add Level-4 candidate closeout packet ([388ff27](https://github.com/tryingET/pi-extensions/commit/388ff27bf93780fc3bbec3d44a3c0b9dd0e6dfca))
* **orchestrator:** expose Level-4 packet inventory ([e406b52](https://github.com/tryingET/pi-extensions/commit/e406b527d2c9552864ed89e1580b80b45ad57f7b))
* **orchestrator:** forward model context to ASC subagent for child extension selection ([6c3c72a](https://github.com/tryingET/pi-extensions/commit/6c3c72a911a289168ddf7b245a5770825f13613b))
* **orchestrator:** render discovery posture without active wave ([6e8b0b7](https://github.com/tryingET/pi-extensions/commit/6e8b0b7dc8e8dd3a1e128b33b561458e7c721578))
* **orchestrator:** route Level-4 cleanup to cleanup tool ([7d4413c](https://github.com/tryingET/pi-extensions/commit/7d4413ce8d17150dc874170d872cf9f503f4c60d))
* **orchestrator:** surface cleanup registry status ([2c6aa22](https://github.com/tryingET/pi-extensions/commit/2c6aa2264213571b33074eee6f64ca4e96c5257a))
* **orchestrator:** surface Level-4 cleanup closeout packet ([b629c6c](https://github.com/tryingET/pi-extensions/commit/b629c6cc5f2375d6a19b7eb45a16822b9cfaeb73))
* **orchestrator:** surface post-fan-in promotion handoff ([82074cf](https://github.com/tryingET/pi-extensions/commit/82074cf8d83370a0aaf16591016bba8ed8ab778c))
* **orchestrator:** validate candidate peer registry cleanup ([75708d5](https://github.com/tryingET/pi-extensions/commit/75708d544d1dcd5edd641713e10831ee026fd6ed))
* prune loop checkpoints after seven days ([caeda34](https://github.com/tryingET/pi-extensions/commit/caeda34ebd9ae80cfb3c45121397149b47081c02))
* retry provable pre-spawn loop failures ([7382b10](https://github.com/tryingET/pi-extensions/commit/7382b10b779f743bf5b880241aa3842cd9146851))


### Bug Fixes

* align extension runtimes with Pi 0.80 ([1702c25](https://github.com/tryingET/pi-extensions/commit/1702c25f9d31bf4f619fdaa6f7a7f898ca5ee48e))
* enforce workflow concurrency and cancellation ([df146d3](https://github.com/tryingET/pi-extensions/commit/df146d3c7089b48d69bb181184b0269b9b7275f3))
* **orchestrator:** emit safe candidate peer lane names ([172d7a4](https://github.com/tryingET/pi-extensions/commit/172d7a4fe3084045fcacdd5ed3dedde4ae81b9fb))
* **orchestrator:** fail closed on missing cognitive tools ([33e2329](https://github.com/tryingET/pi-extensions/commit/33e2329f14426f884661f3f0b189274f8760ee23))
* **orchestrator:** gate level4 cleanup packets on exact ids ([9b8dd57](https://github.com/tryingET/pi-extensions/commit/9b8dd57eff7f99f46d904c3980b8a7b5b0b3f291))
* **release:** harden publish workflow package checks ([a55740c](https://github.com/tryingET/pi-extensions/commit/a55740cd55c2e6bfff84968de2793460db5e7acb))

## [0.3.0](https://github.com/tryingET/pi-extensions/compare/pi-society-orchestrator-v0.2.0...pi-society-orchestrator-v0.3.0) (2026-07-11)


### Features

* add fail-closed loop continuation checkpoints ([de0c6b6](https://github.com/tryingET/pi-extensions/commit/de0c6b69f85c5632ae370233666a57adf1d395a8))
* add matrix executor and self continuation ([35d0f6b](https://github.com/tryingET/pi-extensions/commit/35d0f6b993deadf25fe6ff73ece26410e9879df7))
* bind loop continuation to ASC effect receipts ([4b94648](https://github.com/tryingET/pi-extensions/commit/4b94648a2889c04809bd2e725f3f89aa1f5cd5ad))
* **extensions:** harden runtime quality across packages ([1ff1eb0](https://github.com/tryingET/pi-extensions/commit/1ff1eb0cf10a3f8f60cf391ccf246b238951a848))
* migrate pi extensions to pi 0.76 ([93dd0e0](https://github.com/tryingET/pi-extensions/commit/93dd0e0fdc9e23b0fc36661cc0e33972f365bf98))
* **orchestrator:** forward model context to ASC subagent for child extension selection ([6c3c72a](https://github.com/tryingET/pi-extensions/commit/6c3c72a911a289168ddf7b245a5770825f13613b))
* **orchestrator:** render discovery posture without active wave ([6e8b0b7](https://github.com/tryingET/pi-extensions/commit/6e8b0b7dc8e8dd3a1e128b33b561458e7c721578))
* prune loop checkpoints after seven days ([caeda34](https://github.com/tryingET/pi-extensions/commit/caeda34ebd9ae80cfb3c45121397149b47081c02))
* retry provable pre-spawn loop failures ([7382b10](https://github.com/tryingET/pi-extensions/commit/7382b10b779f743bf5b880241aa3842cd9146851))


### Bug Fixes

* align extension runtimes with Pi 0.80 ([1702c25](https://github.com/tryingET/pi-extensions/commit/1702c25f9d31bf4f619fdaa6f7a7f898ca5ee48e))
* enforce workflow concurrency and cancellation ([df146d3](https://github.com/tryingET/pi-extensions/commit/df146d3c7089b48d69bb181184b0269b9b7275f3))
* **orchestrator:** fail closed on missing cognitive tools ([33e2329](https://github.com/tryingET/pi-extensions/commit/33e2329f14426f884661f3f0b189274f8760ee23))

## [Unreleased]

## [0.2.0] - 2026-05-17

### Changed

- Routed runtime `sqlite3`, `dolt`, and `rocs-cli` read paths through async, timeout-bound supervised helpers instead of synchronous runtime `execFileSync` calls.
- Tightened cognitive-tool lookup by name so non-cognitive prompt templates cannot be injected into dispatch or loop execution.
- Made explicit `societyDb` targeting outrank ambient `AK_DB` for `ak`-backed runtime calls.
- Expanded `society_query` read-only gating to allow valid read-only `WITH ... SELECT ...` diagnostics while still rejecting mutating or stacked SQL.
- Isolated `npm run release:check` installs behind a temporary `NPM_CONFIG_PREFIX` so routine release validation does not mutate the default global npm package space.
- Routed `cognitive_dispatch` evidence recording through a shared `ak`-first helper instead of a bespoke direct SQL insert.
- Centralized evidence-write behavior behind `recordEvidence(...)`, keeping SQL fallback explicit while aligning `runAk(...)` with the configured `SOCIETY_DB` / `AK_DB` target.
- Migrated `ontology_context` and `/ontology` from raw ontology SQL reads to a shared `rocs-cli` adapter that resolves ROCS build/index artifacts against the configured ontology repo.
- Replaced package-local `docs/dev/` usage with `docs/project/` + `docs/adr/` nomenclature and updated package handoff/README links accordingly.
- Clarified monorepo AK task/work-item guidance in AGENTS/README: use the repo-root `ak` wrapper (or `../.ak` from this package) instead of treating a package folder as an independent repo root.
- Updated the package template in parallel so new monorepo package scaffolds inherit the same docs placement and AK-wrapper guidance.
- Moved `/evidence` off raw sqlite reads onto `ak evidence search` and isolated `society_query` behind a dedicated bounded diagnostic-exception helper.
- Gated Level-4 post-integration cleanup packets so cleanup dry-runs require exact peer run ids with valid candidate-peer registry sidecars, executable cleanup/fallback commands require exact peer ids, worktrees, branches, and successful integration closeout, and Level-4 reports surface compact registry-sidecar readiness.
- Made Level-4 cleanup reports explicitly distinguish blocked, dry-run-ready, and execute-ready cleanup posture so destructive cleanup readiness is visible without reading raw tool details.
- Added a Level-4 post-fan-in promotion handoff packet/report section that carries measured-packet fan-in, owner review, finalizer-token request, AK evidence, and post-closeout cleanup sequencing as one visible owner-gated tail.
- Added a post-fan-in finalizer closeout receipt to make `review_blocked`, `committed_cleaned`, and `failed_closed` outcomes auditable across validation, finalizer apply, evidence handoff, and cleanup handoff without executing owner-gated mutations.

## [0.1.0] - 2026-02-08

### Added

- Initial production-ready scaffold generated from template v2.
