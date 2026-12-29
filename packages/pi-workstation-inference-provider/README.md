---
summary: "Pi provider adapter for workstation inference with lifecycle-read-only text paths and scheduler-claimed one-shot audio dispatch."
read_when:
  - "Starting work in this package workspace."
  - "Wiring Pi to workstation baseline-text inference without giving Pi runtime authority."
system4d:
  container: "Monorepo package for a Pi-side provider over workstation-owned inference."
  compass: "Expose workstation inference to Pi while soma stays the runtime authority."
  engine: "Read the contract file copied from soma -> register provider -> health-check read-only -> forward requests."
  fog: "Main risk is accidentally recreating a runtime control plane inside Pi."
---

# @tryinget/pi-workstation-inference-provider

Pi provider adapter for workstation-owned inference endpoints. Ordinary text/provider discovery remains lifecycle-read-only; the explicitly invoked audio path consumes one externally issued scheduler claim.

## Local-first hot path

This package treats the workstation as the primary inference plane. Unrelated legacy canaries use immutable cached contract generations; canonical Soma capacity is read fresh at admission and final serialized dispatch, never stale-while-revalidate permission. Ordinary text health remains cached/nonblocking, and governed audio retains blocking owner checks. Modal or another remote provider is an explicit overflow lane rather than a dependency.

**AK8605 consumer code was landed and locally installed on 2026-11-14. Operator
generations and producer cutover remain pending; installation is not reload.** See the
[exact schema2 interface, dispatch limits and release ordering](docs/project/2026-11-13-soma-capacity-consumer.md).

Design and rollout details:

- [Local-first workstation design packet](docs/project/2026-08-20-local-first-workstation-design-packet.md)
- [Implementation plan](docs/project/2026-08-20-local-first-workstation-implementation-plan.md)
- [Hot-path ADR](docs/adr/2026-08-20-local-first-workstation-hot-path.md)

This package is intentionally **not** a llama.cpp manager. It does not download models, build
runtimes, start services, stop services, warm models, or decide promotion. soma (`127.0.0.1:1200`)
owns the models, the GPU and the capacity numbers.

The audio path is not globally read-only: it mutates only the externally owned scheduler claim through bounded `pre-effect`, `post-effect`, `complete`, or `quarantine` consumer operations. It cannot issue claims, reserve resources, start or stop runtimes, reconcile indeterminate outcomes, or authorize retries.

## What it does

- Reads a small provider contract JSON that a workstation timer copies from soma every two minutes.
- Registers a Pi provider, default id `workstation-inference`, with a provider-local API id `workstation-inference`.
- Delegates internally to Pi's OpenAI-compatible transport for workstation requests only, without owning the shared `openai-completions` transport.
- Maps contract models into Pi model entries.
- Primes and caches read-only health probes; ordinary text uses nonblocking stale-while-revalidate while governed audio remains blocking.
- Provides `/workstation-inference status`, `/workstation-inference hot-path`, and `/workstation-inference contract`.
- Implements the Pi 0.83 one-shot Inkling `audio-send` payload membrane; it requires and consumes an exact externally issued scheduler handoff before one provider dispatch.

## What it must not do

- No model download/build/convert.
- No `llama-server` process ownership.
- No watchdog or runtime lease manager.
- No calls that start, stop, switch or reserve a model.
- No canonical model/catalog authority inside Pi.

## Contract source

An explicit inline or path contract selects the primary source (further contracts named by path are still loaded independently):

1. `PI_WORKSTATION_INFERENCE_CONTRACT_JSON` — inline JSON for tests/manual smoke.
2. `PI_WORKSTATION_INFERENCE_CONTRACT` — path to one contract JSON.

Without either override, the extension reads `phasee/state/workstation-inference-provider.json`. Two more
contracts are merged by model id only where their files are named, in
`PI_WORKSTATION_INFERENCE_CANARY_CONTRACT` and `PI_WORKSTATION_INFERENCE_INKLING_CONTRACT`.

The canonical default path is:

```text
~/ai-society/softwareco/infra/workstation/phasee/state/workstation-inference-provider.json
```

Example contract:

- [`examples/workstation-inference-provider.contract.example.json`](examples/workstation-inference-provider.contract.example.json)

Exact synthetic schema2 fixture:
[`workstation-inference-provider.capacity-v2.example.json`](examples/workstation-inference-provider.capacity-v2.example.json).
Canonical Soma schema1 hints are rejected, even when positive. Schema2 registration
and dispatch require available, observed, consistent safe-integer guaranteed bounds
and fresh source proof, capped at 600 seconds. Unknown/unavailable aliases remain
descriptive, never defaulted into usable models. Export clocks cannot extend proof.
Only explicitly identified unrelated canary sources retain schema1 compatibility.
Canonical aliases belong exclusively to the designated primary source: an optional
schema2 copy cannot replace a missing/invalid primary or an omitted alias. Binding
fingerprints include source identity/role. Both consumers reject contradictory
`id`/`pi_model_id` declarations and ineligible runtime profiles; registration rereads
and re-admits authoritative sources after awaited health work. The final registration
snapshot is atomically published as the dispatch generation, keeping unrelated
legacy canary registrations and immediate requests on the same route. Earlier
in-flight refreshes cannot overwrite it; canonical source/proof fences still apply.

Contracts must use credential-free loopback HTTP and a recognized workstation authority. If a contract has `generated_at` plus `refresh_after_seconds` (or the legacy `stale_after_seconds`), `/workstation-inference status` reports the refresh warning. Ordinary runtime requests fail closed on missing/invalid/unhealthy contracts through the package's custom stream handler; audio is stricter and rejects stale contract authority.

Transport ownership membrane: this package must never register its custom `streamSimple` under shared built-in API ids such as `openai-completions`. Workstation models use `api: "workstation-inference"`; the stream handler then delegates internally to OpenAI-compatible transport after it has resolved the selected workstation contract and model.

### Baseline aliases and thinking effort

For ordinary `family: "baseline-text"` requests, the HTTP model stays the selected
`pi_model_id` (or normalized `id`), including `baseline-text-visible` and canary
aliases. `upstream_model` describes the underlying artifact; it is **not** the
adapter-facing request model. Sending that raw ID bypasses workstation's alias
normalization, losing thinking-off defaults and effort-to-budget translation.
Other contract families and claim-governed audio retain their upstream routing.

Pi forwards the contract-declared effort levels; the workstation adapter owns
native model translation and thinking-token budgets. Do not replace this with a
Pi-local copy of Aeon's effort map. In particular, an adapter can accept `high`
even when the underlying model's chat template cannot. Visible aliases rely on
the adapter's non-thinking default. Available levels remain contract-owned;
this routing fix does not add `max` to contracts that do not expose it.

`tests/workstation-inference-routing.test.mjs` exercises the real Pi transport
against synthetic SSE, covering the effort ladder, visible and canary aliases,
other-family routing, fragmented tool arguments, and tool-result continuation.
These hermetic tests are not a substitute for live Pi/model verification.

### First-request health recovery

Healthy or not-yet-observed ordinary endpoints keep the nonblocking health hot
path. After a cached negative result (including a startup health timeout), the
next request instead awaits one shared, bounded health revalidation, even if
the negative cache TTL has not expired. A recovered endpoint serves that same
request; there is no need to submit the prompt twice. A fresh timeout, HTTP
failure, or known-dead selected lane still blocks inference. Concurrent callers
share the probe, and cancelling one waiter does not cancel the others.

The health timeout remains 1,500 ms by default; this is not a timeout increase,
fail-open switch, model warm-up, or automatic retry of an inference request.
Explicit/governed blocking health remains blocking. Tests cover both fresh and
expired cached failures, recovery, persistent failures, cancellation, and
zero provider dispatch when the refreshed check still fails.

A workstation timer writes the file every two minutes. By hand:

```bash
cd /home/tryinget/ai-society/softwareco/infra/workstation
python3 scripts/scheduler/pi_provider_contract.py          # --print shows it and writes nothing
```

It only reads soma and writes `phasee/state/workstation-inference-provider.json`. When soma is down, the old
file stays and its capacity proof runs out after ten minutes at most. `authority: "workstation/lane-op"` in
the file is a fixed word of the format; the program of that name is gone.

## Explicit provider-only entrypoint (AK5717)

Cold model-only hosts can opt in to the **file**, not the package directory:

```text
/absolute/path/to/pi-workstation-inference-provider/extensions/workstation-inference-provider-only.ts
```

For Pi's SDK, use `DefaultResourceLoader` with `noExtensions: true` and
`additionalExtensionPaths: [absoluteEntrypointPath]`. Disable unrelated resources,
use private host configuration, reject loader errors, and transfer its pending
provider registrations to a network-disabled `ModelRuntime.create()`. Resolve the
exact provider/model pair; the host must not substitute another model. No
`AgentSession` or agent loop is needed. Loading this explicit path is the opt-in;
it is **not** added to `pi.extensions`, but is included in the publish file list.
Do not co-load the full lifecycle entrypoint in that worker.

Bootstrap reads existing sources and queues only admissible provider metadata.
One registration-only `session_start` handler revokes this consumer's inherited
provider after Pi binds the runtime, then re-reads and reconciles current sources.
Pi1.1 factory-time `unregisterProvider` alone only filters the new queue; it cannot
revoke the old runtime. Invalid/missing/all-excluded catalogs queue no registration;
the bound handler reports the error **after** revocation, rather than throwing away
the cleanup path during extension loading. A bare loader's empty error list is
therefore not capacity permission: cold queue-transfer hosts must require the exact
model in a **fresh** ModelRuntime. Do not use queue transfer to reload an existing
runtime; use the supported bound lifecycle described in the
[capacity boundary](docs/project/2026-11-13-soma-capacity-consumer.md#pi11-old-to-new-reload).

There is no startup health priming/network, audio cleanup, timer, scheduler/service
lifecycle action, tool, command, UI operation or exec. Invalid sources remain
independent: an explicitly supplied unrelated legacy canary can still register.
Only contract models without audio declarations, a runtime profile, or the reserved
Inkling identity are registered. Registration never grants audio permission.

Invocation delegates to the shared capacity-fenced workstation stream, preserving contract
model mapping, baseline aliases, other-family upstream routing, thinking controls,
and inherited payload hooks. Admission inspects message content and actual wire
fields, not arbitrary text, tool schemas, or tool-call arguments. Complete v1 audio
markers in the **latest user text** are rejected using the shared marker parser;
quoted prefix literals and historical markers remain ordinary evidence. Final
validation rejects route changes, native audio, and unsupported images, including
hook/sampling overrides. Shared
armed audio is rejected without consuming or cleaning it. Contract changes detected
after registration require a fresh bootstrap; detected refresh errors fail closed.
Canonical dispatch rereads authoritative bindings after hooks and serialization;
legacy canary TTL observation remains cached. Already-sent requests are not revoked.

Ordinary invocation retains existing health behavior: a background probe for an
unknown/stale endpoint, blocking bounded revalidation after a cached failure, and
known-dead-lane rejection. **No startup network** does not mean no invocation I/O.
Contract credentials are resolved by the shared stream at invocation; registration
uses inert key metadata rather than executing Pi config-value expressions.

Pi 0.84.3/0.84.4 image input is `{ type: "image", data: base64, mimeType: "image/png" }`.
The newer documentation's `source` shape is not supported by those installed
serializers and is rejected rather than silently losing bytes. Images require an
image-capable contract model, including after inherited hooks. Final wire image
blocks must be `image_url` objects with a valid inline image MIME/base64 URL
and optional `auto`/`low`/`high` detail. Remote image URLs are not admitted.
Provider hooks and custom fetch functions remain trusted in-process code, not a
security sandbox.

The intended baseline-multimodal integration target is a `family: "baseline-text"`
contract whose selected alias advertises `input: ["text", "image"]`. Other ordinary
families remain registered with existing upstream routing, but the shared stream
may return `message.model = upstream_model`, not the selected alias. An AIconvo-style
worker requiring exact returned identity will reject those responses. This patch
does not fix that shared limitation or claim general AIconvo compatibility.

Core bootstrap/alias/host acceptance and new review scenarios bind executable `Given`/`When`/`Then` steps on
Node's test runner, with observable step diagnostics; this is Gherkin-style TDD,
not a Cucumber dependency or a Gherkin parser.

[Acceptance evidence and proof limits](docs/project/2026-09-12-ak5717-provider-only-evidence.md)
cover hermetic fake-SSE transport and real host loading only: no AIconvo integration,
installation/reload, live model, latency, quality, or canary claims.

## Commands

```text
/workstation-inference status
/workstation-inference refresh
/workstation-inference contract
/workstation-inference help
```

`status` reads the contract and probes the configured health URL. `refresh` runs the workstation script above once, then does the same.

Inkling audio input was retired together with its runtime and the local-ai-control-plane; the package refuses that model id and points to soma.

## Runtime dependencies

This audio path requires Pi 0.83.x host payload callbacks. The package expects Pi host runtime APIs and declares them as peer dependencies:

- `@earendil-works/pi-coding-agent`
- `@earendil-works/pi-ai`

When using UI APIs (`ctx.ui`), guard interactive-only behavior with `ctx.hasUI` so `pi -p`
non-interactive runs stay stable.

## Package checks

Run from package directory:

```bash
npm install
npm run check
```

Run from monorepo root through the canonical package gate:

```bash
bash ./scripts/package-quality-gate.sh ci packages/pi-workstation-inference-provider
```

### Provider module split

Provider registration/commands, contract loading, streaming, audio turns, scheduler parsing,
inherited authority, and governed HTTP transport are split into bounded modules. The unchanged
`workstation-scheduler-json.ts` scanner remains the sole exact-lexeme handoff canonicalizer.

## Live package activation

Install the package into Pi from the package directory containing this package's `package.json`:

```bash
pi install /home/tryinget/ai-society/softwareco/owned/pi-extensions/packages/pi-workstation-inference-provider
```

Then in Pi:

1. run `/reload`
2. run `/workstation-inference status`
3. select a `workstation-inference/...` model only after the contract is healthy

## Copier lifecycle policy

- Keep `.copier-answers.yml` committed.
- Do not edit `.copier-answers.yml` manually.
- Run update/recopy from a clean destination repo.
- After recopy, re-apply local deltas intentionally and run `npm run check`.
