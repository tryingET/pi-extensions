---
summary: "AK9100: what makes a directory jump trustworthy under live telemetry, and where the evidence stops."
read_when:
  - "Changing directory search, streaming selection, or global placement."
  - "Qualifying the native GTK directory or considering a protocol change."
---

# AK9100 — Trust the destination, not the rank

The strip serves two different jobs: let the operator notice work without interrupting it, and take them to one exact terminal when they decide to act. A faster search that occasionally sends Enter to another agent is worse than a slower correct one. Visibility, keyboard capture, session identity and AK custody are four different facts. None grants another.

## Priorities and falsifiable slices

| Priority | Decision and leverage | What would disprove it |
|---|---|---|
| 1 · Protect intent | Track explicit selection by terminal card, not rank or numeric host. Keep it visible after reorder. Disappearance revokes Enter, even if the ID later returns. An edit or new choice explicitly rearms it. | Select B, stream a reorder, then remove B and return it. Enter must not activate a replacement or resurrect B. Invisible sibling tabs sharing a window number do not establish a unique visible target. |
| 2 · Reduce time to identify | AND the terms on a single row; `ws:N` is the visible workspace index. Preserve single-token numeric rules. Exact, prefix and word-boundary labels precede interior substrings. Session details show the matched span, not a misleading prefix. Distinguish current-window outline from Enter's target mark. | Two terms on different rows must not combine. `ws:` or conflicting workspace filters yield no target. Computed text contrast must reach 4.5:1 on the actual ordinary, hovered and chosen surfaces. |
| 3 · Trust partial evidence | A Codex process with conflicting/unindexed rollout evidence stays visible without a borrowed identity. SQL bounds agy BLOBs before transfer. AK failures disclose an allowlisted reason rather than malformed output/stderr. | Same-cwd decoy binds while rollout is unindexed, private sentinel appears in diagnostics, or oversized metadata/payload reaches JS. |
| 4 · Remove repeated work before changing the wire | Resolve placement once per directory calculation against **global** candidates, then group by workspace. No cross-tick cache or authority shared with the focused projection. | Per-workspace hidden-host reads recur; missing/ambiguous candidates, membership, or order differ from the old projection. |
| 5 · Make behavior inspectable | GTK application wiring, dispatch, engagement, card reconciliation and pure key policy now have separate files. Card widget lifecycle is separate from display text and tests. Test real private keys and emitted actions as well as transition logic. | A test that only checks matching text or calls the Rust handler directly cannot prove keyboard dispatch, row identity or scroll behavior. |

## Measured evidence

Synthetic production directory calculation, identical inputs, five workspaces, Node 22.23.4. Median ms, not key-to-paint latency:

| Tabs | Before | After | Protocol-2 frame in separate synthetic projection |
|---:|---:|---:|---:|
| 10 | 0.206 | 0.131 | 4,667 B |
| 50 | 1.323 | 0.823 | 21,955 B |
| 100 | 3.716 | 2.048 | 43,508 B |
| 150 | 6.004 | 3.238 | 65,258 B |

`tests/support/benchmark-window-directory.mjs` replays the placement workload. The work-count test failed at five reads before the change, passed at one afterward; 250 seeded differential snapshots matched, including churn and ambiguity. In the separate 100-tab frame, removing `windows[]` would save 27,044 bytes but only ~0.014 ms of JS serialization. A 15-second live observation with 46 rendered cards found controller/panel CPU at 19.7%/6.8% of a core; separate RSS samples were 143.1/91.8 MiB. The panel reader read 2.92 MiB/s. These are short process samples under uncontrolled load, **not** measurements of directory-specific Rust CPU, GC, backpressure, physical GPU latency, or a sub-100-ms service guarantee.

The private test first showed a real Return key emitting `activate fixture-tab-00` after another tab had been chosen and removed. The fixed test checks actual Wayland Up/Down/Return, stable GTK row widgets across a focus tick, visibility after reorder, selection loss/return, exactly one intentional activation of `fixture-tab-02`, no query sentinels in output and clean teardown. Use `scripts/qualify-directory-gtk.sh` under the approved workstation heavy-job runner with `STAGE`, `NIRI`, `CARGO_TARGET_DIR` and a short private `TMPDIR`. This is the AK8924 acceptance evidence, not proof of activation on an arbitrary operator desktop. For operator safety, do not inject test keys into the host compositor.

## Architectural boundaries and disposition

- **Pi/Claude/Codex/agy/Nodecode:** Pi retains publisher identity/sequence and tombstones; Claude keeps process-only fallback; Codex keeps the descriptor-less fallback only with a proven process birth and unique candidate; agy keeps step type/status when detail is oversized (64 KiB metadata, 1 MiB payload); Nodecode keeps explicit evidence. None invents a claim. AK7943's read-only cadence and AK5700's exact join remain intact.
- **Presentation:** AK8273 made persistent presentation the default. AK7114 focus mode still hides/reclaims its reservation; neither presentation mode grants keyboard ownership. A row reorder isn't permission revocation. Escape continues to release rather than requiring a second press. Shortcuts retain their previous meaning; no speculative global key grabs, MRU tracking, unclaimed-task polling or fuzzy autocorrection of identifiers.
- **Recovery:** retain independent before/after recovery inventory, lock ownership, receipt verification, bounded restart and panel backpressure coalescing. The release smoke and tests cover the package; this pass does not claim to have power-cycled the workstation or upgraded five live harnesses.
- **IPC:** keep private protocol 2 and the paired artifact. AK8925 / deferral 1272 remains for a controlled 100+ tab Rust receiver/drain comparison or a breaking protocol change (2026-12-20). Byte savings alone do not establish latency improvement.
- **Expanded card sizing:** AK9115 / 1276: on GTK 4.24.1 the horizontal card box with wrapped inspector text can report a 400 px minimum but a 292 or 328 px natural height. It predates this change; at 1,264 px width the 1/3/30/100-card controls retained an 84 px exclusive zone. Four attempted layout controls were not adequate fixes. Revisit on a GTK/card-layout change or a clipping report, by 2026-12-04; require warning-free mixed-width/scale geometry without input or reservation regression.
- **Multi-output:** AK9103 / 1274: qualify scale, unplug, focus and single reservation before offering per-output placement. The private GTK fixture is single-output. Revisit 2026-12-04.
- **Attention retrieval and return navigation:** AK9104 / 1275: prove freshness on remote workspaces and provenance on mixed-publisher cards, then qualify bounded facets and explicit return-to-source under reuse. Do not label stale directory rows “waiting now.” Revisit 2026-12-04.

Exact integrated artifact, package checks, activation and remaining dispositions belong in the AK9100 result.
