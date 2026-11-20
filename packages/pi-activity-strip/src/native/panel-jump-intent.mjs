// ---
// summary: "verifies that a fresh workspace view still matches an accepted jump intent's exact source"
// read_when:
//   - "changing jump-intent source-proof matching for agent or neutral windows"
// ---

import {
  selectionContradictsSource,
  sourceIdentity,
  visibleCardsForWindow,
} from "./interaction-context.mjs";

/**
 * Check that a freshly resolved workspace view still matches the exact admitted source
 * (workspace, window, card/neutral identity) captured when a jump intent was accepted.
 * @param {{
 *   view: import("./panel-projection.mjs").WorkspaceView | null;
 *   sourceWorkspaceId: unknown;
 *   sourceWindowId: number;
 *   sourceKind: "agent" | "neutral" | null;
 *   context: string;
 *   neutralSource: ReturnType<typeof import("./panel-neutral-source.mjs").createNeutralSource>;
 * }} options
 */
export function matchesJumpSource({
  view,
  sourceWorkspaceId,
  sourceWindowId,
  sourceKind,
  context,
  neutralSource,
}) {
  if (!view || view.workspace?.id !== sourceWorkspaceId) return false;
  if (selectionContradictsSource(view.workspace, sourceWindowId)) return false;
  const kind = view.focusKind ?? "unknown";
  const owned = visibleCardsForWindow(view.sessions, sourceWindowId);
  if (sourceKind === "neutral") {
    return (
      (kind === "none" || (kind === "neutral" && view.focusWindowId === sourceWindowId)) &&
      neutralSource.holds(sourceWorkspaceId, sourceWindowId, view.sessions) &&
      neutralSource.context(sourceWorkspaceId, sourceWindowId) === context
    );
  }
  if (!["agent", "none"].includes(kind)) return false;
  return (
    owned.length === 1 &&
    (view.focusKind !== "agent" || view.focusedCardId === owned[0]?.cardId) &&
    sourceIdentity(sourceWorkspaceId, sourceWindowId, owned[0]) === context
  );
}
