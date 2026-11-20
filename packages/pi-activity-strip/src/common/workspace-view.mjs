// ---
// summary: "projects tracked sessions onto one Niri workspace as cards with known visibility"
// read_when:
//   - "changing workspace card membership, card visibility, or focused-card selection"
// ---

import { canVerifyTabVisibility, placeSessionWindow } from "./niri-focus.mjs";
import { isPresenceApp } from "./presence-apps.mjs";
import { extractCardSessionIds, projectSessionCards, sessionCardId } from "./session-cards.mjs";
import { parseTerminalTitleBinding } from "./surface-bindings.mjs";
import { canonicalGhosttyTerminalKey } from "./terminal-identity.mjs";

/** @typedef {import("./window-placement.mjs").PlacementOptions} PlacementOptions */
/**
 * @typedef {PlacementOptions & {
 *   env?: NodeJS.ProcessEnv;
 *   readFileSync?: typeof import("node:fs").readFileSync;
 *   existsSync?: typeof import("node:fs").existsSync;
 * }} ResolveOptions
 */

/**
 * Decide whether a placed tab is the one its window is currently showing. A window title naming a
 * different terminal surface, or missing a title this session is known to set, is proof the tab is
 * hidden. Without either signal visibility is unknown, and an unknown tab is never marked hidden:
 * an agent that sets no recognizable title would otherwise look permanently buried.
 * @param {Record<string, unknown>} window
 * @param {Record<string, unknown>} session
 * @param {string} placement
 * @param {ResolveOptions} [options]
 * @returns {"visible" | "hidden" | "unknown"}
 */
export function resolveSurfaceVisibility(window, session, placement, options = {}) {
  if (placement === "title") return "visible";
  // A session that writes its own identity into the terminal title was already matched against
  // every window title. Reaching here means no title matched, so this tab is not the one shown.
  if (canVerifyTabVisibility(session, options)) return "hidden";
  const terminalKey = canonicalGhosttyTerminalKey(session);
  const titled = parseTerminalTitleBinding(window?.title);
  if (titled && terminalKey && titled.terminalKey !== terminalKey) return "hidden";
  return "unknown";
}

/** @typedef {"agent" | "neutral" | "non-agent" | "unknown" | "none"} FocusKind */
/**
 * Classify exact admitted Niri ownership, never app-id/title heuristics. Card ownership alone
 * makes a window "agent"; a focused presence application that owns no exact card is "neutral":
 * the strip stays on screen over it and the window itself, not a card, is the interaction source.
 * @param {Array<Record<string, unknown>>} windows
 * @param {Record<string, unknown>} workspace
 * @param {Array<Record<string, unknown>>} cards
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {FocusKind}
 */
export function classifyWorkspaceFocus(windows, workspace, cards, env = process.env) {
  if (
    windows.some(
      (window) => !Number.isInteger(window?.id) || typeof window?.is_focused !== "boolean",
    )
  )
    return "unknown";
  const focused = windows.filter((window) => window.is_focused === true);
  // Niri retains an active window while an exclusive layer surface owns the keyboard. NULL
  // alone is not ownership: only the controller's pending explicit request can admit it.
  if (focused.length === 0) return windows.length > 0 ? "none" : "unknown";
  if (focused.length !== 1) return "unknown";
  const window = focused[0];
  if (!Number.isInteger(window.id) || window.workspace_id !== workspace.id) return "unknown";
  return classifyAdmittedWindowFocus(Number(window.id), cards, window, env);
}

/** Exact Niri focus events may update eligibility before a slower full projection finishes.
 * Without the window's own facts presence cannot be proven, so the strict result stands.
 * @param {number} windowId @param {Array<Record<string, unknown>>} cards
 * @param {Record<string, unknown> | null} [window] @param {NodeJS.ProcessEnv} [env]
 * @returns {FocusKind}
 */
export function classifyAdmittedWindowFocus(windowId, cards, window = null, env = process.env) {
  if (!Number.isInteger(windowId)) return "unknown";
  const visible = cards.filter(
    (card) => card.windowId === windowId && card.surfaceVisible !== false,
  ).length;
  if (visible === 1) return "agent";
  if (window?.id === windowId && isPresenceApp(window.app_id, env)) return "neutral";
  return visible === 0 ? "non-agent" : "unknown";
}

/**
 * Project the global broker snapshot onto one exact Niri workspace. Membership requires an exact
 * window placement: a visible title, or a hidden tab attributed through its Ghostty host process.
 * Multiple publisher streams bound to the same terminal are aggregated into one stable card; a
 * window may carry several terminal cards because each tab is its own surface, but a card claimed
 * by distinct windows still fails closed. Only a visible tab in the focused window is "current".
 * @param {Array<Record<string, unknown>>} windows
 * @param {Record<string, unknown>} workspace
 * @param {Array<Record<string, unknown>>} sessions
 * @param {ResolveOptions} [options]
 */
export function resolveWorkspaceView(windows, workspace, sessions, options = {}) {
  if (!Number.isInteger(workspace?.id)) return null;
  const candidates = placeWorkspaceCandidates(windows, [workspace], sessions, options);
  return projectWorkspace(windows, workspace, candidates.get(workspace.id) ?? [], options);
}

/** @typedef {{cardId: string; session: Record<string, unknown>; window: Record<string, unknown>; placement: string}} Candidate */

/**
 * Place each record against ALL windows: even a window on another workspace can contradict an
 * otherwise unique title or host. The result lives only for this call; the controller may learn
 * bindings between its focused-view and directory passes against the very same input arrays.
 * @param {Array<Record<string, unknown>>} windows
 * @param {Array<Record<string, unknown>>} workspaces
 * @param {Array<Record<string, unknown>>} sessions
 * @param {ResolveOptions} options
 */
function placeWorkspaceCandidates(windows, workspaces, sessions, options) {
  /** @type {Map<unknown, Candidate[]>} */
  const byWorkspace = new Map(workspaces.map(({ id }) => [id, []]));
  if (byWorkspace.size === 0) return byWorkspace;
  for (const session of sessions) {
    const placed = placeSessionWindow(windows, session, options);
    if (!placed) continue;
    const bucket = byWorkspace.get(placed.window.workspace_id);
    if (!bucket) continue;
    const cardId = sessionCardId(session);
    if (cardId) bucket.push({ ...placed, cardId, session: { ...session, cardId } });
  }
  return byWorkspace;
}

/**
 * @param {Array<Record<string, unknown>>} windows
 * @param {Record<string, unknown>} workspace
 * @param {Candidate[]} candidates
 * @param {ResolveOptions} options
 */
function projectWorkspace(windows, workspace, candidates, options) {
  /** @type {Map<unknown, Set<string>>} */
  const cardIdsByWindow = new Map();
  for (const candidate of candidates) {
    const ids = cardIdsByWindow.get(candidate.window.id) ?? new Set();
    ids.add(candidate.cardId);
    cardIdsByWindow.set(candidate.window.id, ids);
  }
  /** @type {Map<unknown, Set<string>>} */
  const allowedCardsByWindow = new Map();
  for (const [windowId, ids] of cardIdsByWindow) {
    const terminalIds = [...ids].filter((cardId) => cardId.startsWith("terminal:"));
    if (terminalIds.length > 0) allowedCardsByWindow.set(windowId, new Set(terminalIds));
    else if (ids.size === 1) allowedCardsByWindow.set(windowId, ids);
  }

  /** @type {Map<string, Array<{session: Record<string, unknown>; window: Record<string, unknown>; placement: string}>>} */
  const groups = new Map();
  for (const candidate of candidates) {
    if (!allowedCardsByWindow.get(candidate.window.id)?.has(candidate.cardId)) continue;
    const group = groups.get(candidate.cardId) ?? [];
    group.push(candidate);
    groups.set(candidate.cardId, group);
  }

  // The number the operator sees in the workspace list, not Niri's internal workspace id.
  const workspaceIdx = Number.isInteger(workspace.idx) ? Number(workspace.idx) : null;
  const projectedSessions = [];
  for (const [cardId, group] of groups) {
    const windowIds = new Set(group.map((candidate) => candidate.window.id));
    if (windowIds.size !== 1) continue;
    const [card] = projectSessionCards(group.map((candidate) => candidate.session));
    if (!card) continue;
    const window = group[0]?.window;
    const placement = group.some((candidate) => candidate.placement === "title")
      ? "title"
      : (group[0]?.placement ?? "title");
    const visibility = resolveSurfaceVisibility(
      window,
      group[0]?.session ?? card,
      placement,
      options,
    );
    projectedSessions.push({
      ...card,
      cardId,
      // A hidden tab has no window of its own, so this is the window hosting it.
      windowId: window?.id,
      workspaceIdx,
      placement,
      // Only a tab proven to sit behind another one is marked hidden.
      surfaceVisible: visibility !== "hidden",
    });
  }
  // The focused window shows exactly one tab. Several candidates mean the compositor cannot tell
  // us which, so nothing is marked current rather than marking the wrong one.
  const focusedCandidates = projectedSessions.filter(
    (session) =>
      session.surfaceVisible &&
      windows.some((window) => window?.id === session.windowId && window?.is_focused === true),
  );
  const focusedCard = focusedCandidates.length === 1 ? focusedCandidates[0] : null;
  const focusedWindows = windows.filter((window) => window?.is_focused === true);
  const focusWindow =
    focusedWindows.length === 1 &&
    Number.isInteger(focusedWindows[0]?.id) &&
    focusedWindows[0].workspace_id === workspace.id
      ? Number(focusedWindows[0].id)
      : null;
  return {
    workspace,
    focusKind: classifyWorkspaceFocus(windows, workspace, projectedSessions, options.env),
    focusWindowId: focusWindow,
    sessions: projectedSessions,
    focusedSessionId: focusedCard ? String(focusedCard.sessionId ?? "") || null : null,
    focusedCardId: focusedCard ? String(focusedCard.cardId ?? "") || null : null,
  };
}

/**
 * Project the global broker snapshot onto the one focused Niri workspace.
 * @param {Array<Record<string, unknown>>} windows
 * @param {Array<Record<string, unknown>>} workspaces
 * @param {Array<Record<string, unknown>>} sessions
 * @param {ResolveOptions} [options]
 */
export function resolveFocusedWorkspaceView(windows, workspaces, sessions, options = {}) {
  const workspace = resolveFocusedNiriWorkspace(workspaces);
  return workspace ? resolveWorkspaceView(windows, workspace, sessions, options) : null;
}

/**
 * @typedef {{
 *   cardId: string;
 *   label: string;
 *   windowId: number;
 *   workspaceId: number;
 *   workspaceIdx: number | null;
 *   workspaceName: string | null;
 *   hiddenTab: boolean;
 *   current: boolean;
 *   sessionIds?: string[];
 *   akTasks?: import("./contracts.ts").AkTaskChip[];
 * }} WindowDirectoryEntry
 */

/**
 * Every agent window on every workspace, for the ribbon's window list. It reuses the per-workspace
 * card projection, so an entry exists exactly when that workspace would show the card. Ordered
 * alphabetically by project name, then by window number; each entry carries its workspace.
 * @param {Array<Record<string, unknown>>} windows
 * @param {Array<Record<string, unknown>>} workspaces
 * @param {Array<Record<string, unknown>>} sessions
 * @param {ResolveOptions} [options]
 * @returns {{entries: WindowDirectoryEntry[]; cards: Map<string, Record<string, unknown>>}}
 */
export function resolveWindowDirectory(windows, workspaces, sessions, options = {}) {
  const ordered = workspaces
    .filter((workspace) => Number.isInteger(workspace?.id))
    .sort(
      (a, b) =>
        String(a.output ?? "").localeCompare(String(b.output ?? "")) ||
        Number(a.idx ?? 0) - Number(b.idx ?? 0),
    );
  /** @type {WindowDirectoryEntry[]} */
  const entries = [];
  /** @type {Map<string, Record<string, unknown>>} */
  const cards = new Map();
  const candidates = placeWorkspaceCandidates(windows, ordered, sessions, options);
  for (const workspace of ordered) {
    const view = projectWorkspace(windows, workspace, candidates.get(workspace.id) ?? [], options);
    const placed = view.sessions
      .filter((card) => Number.isInteger(card.windowId))
      .sort((a, b) => Number(a.windowId) - Number(b.windowId));
    for (const card of placed) {
      const cardId = String(card.cardId ?? "");
      if (!cardId || cards.has(cardId)) continue;
      cards.set(cardId, card);
      const sessionIds = Array.isArray(card.sessionIds)
        ? card.sessionIds.map(String).filter(Boolean)
        : extractCardSessionIds([card]);
      entries.push({
        cardId,
        label: String(card.repoLabel || "session"),
        windowId: Number(card.windowId),
        workspaceId: Number(workspace.id),
        workspaceIdx: Number.isInteger(card.workspaceIdx) ? Number(card.workspaceIdx) : null,
        workspaceName: typeof workspace.name === "string" ? workspace.name : null,
        hiddenTab: card.surfaceVisible === false,
        current: cardId === view.focusedCardId,
        ...(sessionIds.length > 0 ? { sessionIds } : {}),
      });
    }
  }
  entries.sort(
    (a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: "base" }) || a.windowId - b.windowId,
  );
  return { entries, cards };
}

/** @param {Array<Record<string, unknown>>} workspaces */
export function resolveFocusedNiriWorkspace(workspaces) {
  const matches = workspaces.filter(
    (workspace) =>
      workspace?.is_focused === true &&
      Number.isInteger(workspace?.id) &&
      (typeof workspace?.name === "string" || Number.isInteger(workspace?.idx)),
  );
  return matches.length === 1 ? matches[0] : null;
}
