// ---
// summary: "enriches cross-workspace directory entries with joined AK tasks and memoizes across broker ticks"
// read_when:
//   - "changing directory AK task search enrichment, overflow limits, or lease-expiry memoization"
// ---

import { joinAkTaskChips } from "./ak-tasks.mjs";

/** Directory search carries more joined tasks per window so overflow items stay searchable. */
export const DIRECTORY_MAX_ACTIVE_TASKS = 16;
export const DIRECTORY_MAX_BADGE_TASKS = 16;

/**
 * Enrich cross-workspace directory entries with their cards' joined AK tasks under the exact
 * AK5700 join semantics, using generous search bounds so overflow references remain searchable.
 * Returns `entries` unchanged when AK data has not been read yet (`akTasks === null`).
 * @param {{
 *   entries: import("./workspace-view.mjs").WindowDirectoryEntry[];
 *   cards: Map<string, Record<string, unknown>>;
 *   akTasks: {claims?: import("./contracts.ts").AkTaskClaim[]; deferred?: import("./contracts.ts").AkTaskDeferred[]} | null;
 *   rawSessions?: Array<Record<string, unknown>>;
 *   liveSessionIds?: Set<string> | string[];
 *   nowMs?: number;
 * }} options
 * @returns {import("./workspace-view.mjs").WindowDirectoryEntry[]}
 */
export function enrichDirectoryAkTasks({
  entries,
  cards,
  akTasks,
  rawSessions = [],
  liveSessionIds,
  nowMs = Date.now(),
}) {
  if (!akTasks || entries.length === 0) return entries;
  const liveIds =
    liveSessionIds ??
    new Set(rawSessions.map((session) => String(session.sessionId ?? "")).filter(Boolean));
  const joinedCards = joinAkTaskChips({
    cards: [...cards.values()],
    claims: akTasks.claims ?? [],
    deferred: akTasks.deferred ?? [],
    liveSessionIds: liveIds,
    nowMs,
    maxActiveChips: DIRECTORY_MAX_ACTIVE_TASKS,
    maxBadgeChips: DIRECTORY_MAX_BADGE_TASKS,
  }).cards;
  /** @type {Map<string, import("./contracts.ts").AkTaskChip[]>} */
  const tasksByCardId = new Map();
  for (const card of joinedCards) {
    if (Array.isArray(card.akTasks) && card.akTasks.length > 0) {
      tasksByCardId.set(
        String(card.cardId ?? ""),
        /** @type {import("./contracts.ts").AkTaskChip[]} */ (card.akTasks),
      );
    }
  }
  return entries.map((entry) => {
    const akTasksForEntry = tasksByCardId.get(entry.cardId);
    return akTasksForEntry && akTasksForEntry.length > 0
      ? { ...entry, akTasks: akTasksForEntry }
      : entry;
  });
}

/**
 * Memoizes `enrichDirectoryAkTasks` across high-frequency broker telemetry ticks when neither the
 * directory, the AK poll snapshot, nor the set of live session ids changed — while still evicting
 * on time as soon as any live claim lease expires (`nowMs >= nextLeaseExpiryMs`).
 */
export function createDirectoryAkEnricher() {
  /** @type {{entries: unknown; cards: unknown; akTasks: unknown; liveKey: string; nextExpiryMs: number; result: import("./workspace-view.mjs").WindowDirectoryEntry[]} | null} */
  let cache = null;
  /** @param {Parameters<typeof enrichDirectoryAkTasks>[0]} options */
  return function enrich(options) {
    const {
      entries,
      cards,
      akTasks,
      rawSessions = [],
      liveSessionIds,
      nowMs = Date.now(),
    } = options;
    if (!akTasks || entries.length === 0) {
      cache = null;
      return entries;
    }
    const liveIds =
      liveSessionIds instanceof Set
        ? liveSessionIds
        : liveSessionIds
          ? new Set([...liveSessionIds].map(String))
          : new Set(rawSessions.map((session) => String(session.sessionId ?? "")).filter(Boolean));
    const liveKey = [...liveIds].sort().join("\u001f");
    if (
      cache &&
      cache.entries === entries &&
      cache.cards === cards &&
      cache.akTasks === akTasks &&
      cache.liveKey === liveKey &&
      nowMs < cache.nextExpiryMs
    ) {
      return cache.result;
    }
    let nextExpiryMs = Number.POSITIVE_INFINITY;
    for (const claim of akTasks.claims ?? []) {
      if (claim.leaseExpiresAt > nowMs && claim.leaseExpiresAt < nextExpiryMs) {
        nextExpiryMs = claim.leaseExpiresAt;
      }
    }
    const result = enrichDirectoryAkTasks({
      entries,
      cards,
      akTasks,
      liveSessionIds: liveIds,
      nowMs,
    });
    cache = { entries, cards, akTasks, liveKey, nextExpiryMs, result };
    return result;
  };
}
