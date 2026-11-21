// ---
// summary: adapts intercom actions onto the stable peer-messaging runtime and tracks inbound protocol state
// read_when:
//   - changing intercom actions, replies, pending messages, or peer protocol supervision
// ---
import { randomUUID } from "node:crypto";

import {
  type DeliveryResult,
  type PeerAskNoReplyError,
  type PeerAttachment,
  type PeerMessage,
  type PeerMessagingRuntime,
  type PeerPresence,
  type PeerReplyContract,
  peerAskOutcome,
} from "./contracts.ts";
import {
  buildAmbiguousTargetReason,
  escapeToolString,
  formatAttachments,
  formatMessageBody,
  formatPeerTarget,
  isAmbiguousTargetReason,
} from "./intercom-peer-format.ts";
import { formatPendingInboundLine, pendingInboundDetails } from "./intercom-pending-inbox.ts";
import {
  formatPeerProtocolSnapshot,
  PeerProtocolLedger,
  type PeerProtocolSnapshot,
} from "./intercom-protocol-ledger.ts";
import { ReplyTracker } from "./intercom-reply-tracker.ts";
import {
  buildIdentityProof,
  formatIntercomSessionList,
  formatIntercomStatus,
} from "./intercom-status-format.ts";
import {
  checkHopLimit,
  DEFAULT_MAX_HOPS,
  formatReplyContract,
  formatReplyContractExample,
  MAX_ALLOWED_HOPS_CEILING,
  pinFileAttachments,
  validateReplyContract,
} from "./mycel-hygiene.ts";

export const INTERCOM_TOOL_NAME = "intercom";
export interface IntercomToolRequest {
  action: string;
  to?: string;
  message?: string;
  attachments?: PeerAttachment[];
  replyTo?: string;
  expectsReply?: boolean;
  hops?: number;
  maxHops?: number;
  replyContract?: PeerReplyContract;
  timeoutMs?: number;
  peerRunId?: string;
  questId?: string;
  waitFor?: "ack" | "final" | "both";
}

export interface IntercomIncomingMessage {
  from: PeerPresence;
  message: PeerMessage;
  replyCommand?: string;
  bodyText: string;
}

export interface IntercomToolResponse {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
  details?: Record<string, unknown>;
}

export interface IntercomAdapterOptions {
  now?: () => number;
  onIncomingMessage?: (entry: IntercomIncomingMessage) => void;
}

function createPeerMessage(
  text: string,
  options: {
    attachments?: PeerAttachment[];
    replyTo?: string;
    expectsReply?: boolean;
    hops?: number;
    maxHops?: number;
    replyContract?: PeerReplyContract;
    now: () => number;
  },
): PeerMessage {
  return {
    id: randomUUID(),
    timestamp: options.now(),
    replyTo: options.replyTo,
    ...(options.expectsReply !== undefined ? { expectsReply: options.expectsReply } : {}),
    ...(options.hops !== undefined ? { hops: options.hops } : {}),
    ...(options.maxHops !== undefined ? { maxHops: options.maxHops } : {}),
    ...(options.replyContract !== undefined ? { replyContract: options.replyContract } : {}),
    content: {
      text,
      attachments: pinFileAttachments(options.attachments),
    },
  } satisfies PeerMessage;
}

function textResult(
  text: string,
  options: { isError?: boolean; details?: Record<string, unknown> } = {},
): IntercomToolResponse {
  return {
    content: [{ type: "text", text }],
    isError: options.isError,
    details: options.details,
  } satisfies IntercomToolResponse;
}

export class IntercomCompatibleAdapter {
  private readonly now: () => number;
  private readonly onIncomingMessage?: (entry: IntercomIncomingMessage) => void;
  private readonly replyTracker = new ReplyTracker();
  private readonly peerProtocolLedger = new PeerProtocolLedger();
  private readonly peerProtocolWaiters = new Set<() => void>();
  private peerProtocolVersion = 0;

  constructor(options: IntercomAdapterOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.onIncomingMessage = options.onIncomingMessage;
  }

  clear(): void {
    this.replyTracker.clear();
    this.peerProtocolLedger.clear();
  }

  handleIncomingMessage(from: PeerPresence, message: PeerMessage): void {
    const receivedAt = this.now();
    this.replyTracker.recordIncomingMessage(from, message, receivedAt);
    this.peerProtocolLedger.recordIncomingMessage(from, message, receivedAt);
    this.notifyPeerProtocolWaiters();

    const exampleReply = formatReplyContractExample(message.replyContract);
    const suppressReplyHint =
      message.expectsReply === false || (Boolean(message.replyTo) && message.expectsReply !== true);
    const entry = {
      from,
      message,
      replyCommand: suppressReplyHint
        ? undefined
        : `intercom({ action: "reply", to: ${escapeToolString(from.id)}, replyTo: ${escapeToolString(message.id)}, message: ${escapeToolString(exampleReply)} })`,
      bodyText: formatMessageBody(message),
    } satisfies IntercomIncomingMessage;

    this.onIncomingMessage?.(entry);
  }

  async execute(
    runtime: PeerMessagingRuntime,
    request: IntercomToolRequest,
    observationSignal?: AbortSignal,
  ): Promise<IntercomToolResponse> {
    switch (request.action) {
      case "list":
        return this.list(runtime);
      case "send":
        return this.send(runtime, request);
      case "ask":
        return this.ask(runtime, request, observationSignal);
      case "reply":
        return this.reply(runtime, request);
      case "pending":
        return this.pending();
      case "peer_status":
        return this.peerProtocolStatus(request, "peer");
      case "peer_watch":
        return this.peerProtocolWatch(request, "peer", observationSignal);
      case "quest_status":
        return this.peerProtocolStatus(request, "quest");
      case "quest_watch":
        return this.peerProtocolWatch(request, "quest", observationSignal);
      case "status":
        return this.status(runtime);
      default:
        return textResult(`Unknown action: ${request.action}`, { isError: true });
    }
  }

  private notifyPeerProtocolWaiters(): void {
    this.peerProtocolVersion += 1;
    const waiters = [...this.peerProtocolWaiters];
    this.peerProtocolWaiters.clear();
    for (const waiter of waiters) {
      waiter();
    }
  }

  private resolvePeerProtocolRunId(
    request: IntercomToolRequest,
    vocabulary: "peer" | "quest",
  ): { runId?: string; error?: string } {
    const peerRunId = request.peerRunId?.trim();
    const questId = request.questId?.trim();

    if (vocabulary === "peer") {
      if (peerRunId) return { runId: peerRunId };
      if (questId) return { runId: questId };
      return { error: "Missing 'peerRunId' parameter" };
    }

    if (questId) return { runId: questId };
    if (peerRunId) return { runId: peerRunId };
    return { error: "Missing 'questId' parameter" };
  }

  private peerProtocolStatus(
    request: IntercomToolRequest,
    vocabulary: "peer" | "quest",
  ): IntercomToolResponse {
    const resolved = this.resolvePeerProtocolRunId(request, vocabulary);
    if (!resolved.runId) {
      return textResult(resolved.error ?? "Missing peer protocol run id", { isError: true });
    }

    const snapshot = this.peerProtocolLedger.snapshot(resolved.runId, vocabulary, this.now());
    return textResult(formatPeerProtocolSnapshot(snapshot, vocabulary), {
      details: { ...snapshot },
    });
  }

  private peerProtocolWatchConditionMet(
    snapshot: PeerProtocolSnapshot,
    waitFor: "ack" | "final" | "both",
  ): boolean {
    if (snapshot.state === "protocol_violation") return true;
    if (waitFor === "ack") return snapshot.ackCount > 0;
    if (waitFor === "final") return snapshot.finalCount > 0;
    return snapshot.ackCount > 0 && snapshot.finalCount > 0;
  }

  private async peerProtocolWatch(
    request: IntercomToolRequest,
    vocabulary: "peer" | "quest",
    observationSignal?: AbortSignal,
  ): Promise<IntercomToolResponse> {
    const resolved = this.resolvePeerProtocolRunId(request, vocabulary);
    if (!resolved.runId) {
      return textResult(resolved.error ?? "Missing peer protocol run id", { isError: true });
    }

    const waitFor = request.waitFor ?? "final";
    const timeoutMs = request.timeoutMs ?? 30_000;
    const deadline = Date.now() + timeoutMs;

    while (true) {
      const observedVersion = this.peerProtocolVersion;
      const snapshot = this.peerProtocolLedger.snapshot(resolved.runId, vocabulary, this.now());
      if (this.peerProtocolWatchConditionMet(snapshot, waitFor)) {
        return textResult(formatPeerProtocolSnapshot(snapshot, vocabulary), {
          details: {
            ...snapshot,
            timedOut: false,
            observationEnded: "condition_met",
            executionAffected: false,
            waitFor,
          },
        });
      }

      if (observationSignal?.aborted) {
        return textResult(
          `Observation cancelled for ${resolved.runId}; execution was not cancelled and remains ${snapshot.executionHealth.state}.\n${formatPeerProtocolSnapshot(snapshot, vocabulary)}`,
          {
            details: {
              ...snapshot,
              timedOut: false,
              observationEnded: "cancelled",
              executionAffected: false,
              waitFor,
            },
          },
        );
      }

      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) {
        return textResult(
          `Observation ended after timeout while waiting for ${waitFor} on ${resolved.runId}; execution was not cancelled and remains ${snapshot.executionHealth.state}.\n${formatPeerProtocolSnapshot(snapshot, vocabulary)}`,
          {
            details: {
              ...snapshot,
              timedOut: true,
              observationEnded: "timeout",
              executionAffected: false,
              waitFor,
            },
          },
        );
      }

      await this.waitForPeerProtocolChange(remainingMs, observedVersion, observationSignal);
    }
  }

  private waitForPeerProtocolChange(
    timeoutMs: number,
    observedVersion: number,
    observationSignal?: AbortSignal,
  ): Promise<void> {
    if (this.peerProtocolVersion !== observedVersion || observationSignal?.aborted) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.peerProtocolWaiters.delete(finish);
        observationSignal?.removeEventListener("abort", finish);
        resolve();
      };
      const timer = setTimeout(finish, timeoutMs);
      this.peerProtocolWaiters.add(finish);
      observationSignal?.addEventListener("abort", finish, { once: true });
      if (this.peerProtocolVersion !== observedVersion || observationSignal?.aborted) finish();
    });
  }

  private async list(runtime: PeerMessagingRuntime): Promise<IntercomToolResponse> {
    try {
      const status = await runtime.status();
      const peers = await runtime.listPeers();
      const pendingMessages = this.replyTracker.listPending();
      const formatted = formatIntercomSessionList(status, peers, pendingMessages, this.now());
      return textResult(formatted.text, {
        isError: formatted.isError,
        details: formatted.details,
      });
    } catch (error) {
      return textResult(`Failed to list sessions: ${this.getErrorMessage(error)}`, {
        isError: true,
      });
    }
  }

  private async send(
    runtime: PeerMessagingRuntime,
    request: IntercomToolRequest,
  ): Promise<IntercomToolResponse> {
    if (!request.to || !request.message) {
      return textResult("Missing 'to' or 'message' parameter", { isError: true });
    }

    if (request.replyContract && request.expectsReply === false) {
      return textResult(
        "Cannot combine replyContract with expectsReply: false; use action 'ask' for contracted replies.",
        { isError: true, details: { delivered: false, reason: "invalid_contract_on_inform" } },
      );
    }

    const hopCheck = checkHopLimit(request.hops, request.maxHops);
    if (!hopCheck.ok) {
      return textResult(`Message to "${request.to}" was not delivered: ${hopCheck.reason}`, {
        isError: true,
        details: { delivered: false, reason: hopCheck.reason },
      });
    }

    try {
      const delivery = await runtime.send({
        to: request.to,
        message: createPeerMessage(request.message, {
          attachments: request.attachments,
          replyTo: request.replyTo,
          expectsReply: request.expectsReply,
          hops: request.hops,
          maxHops: request.maxHops,
          replyContract: request.replyContract,
          now: this.now,
        }),
      });

      if (!delivery.delivered) {
        const reason = await this.resolveDeliveryFailureReason(runtime, request.to, delivery);
        const targetLabel = request.replyTo ? "Reply" : "Message";
        return textResult(`${targetLabel} to "${request.to}" was not delivered: ${reason}`, {
          isError: true,
          details: {
            delivered: false,
            messageId: delivery.messageId,
            reason,
          },
        });
      }

      const successText = request.replyTo
        ? `Reply sent to ${request.to}`
        : `Message sent to ${request.to}`;
      return textResult(successText, {
        details: {
          delivered: true,
          messageId: delivery.messageId,
          replyTo: request.replyTo,
        },
      });
    } catch (error) {
      return textResult(`Failed to send: ${this.getErrorMessage(error)}`, { isError: true });
    }
  }

  private async ask(
    runtime: PeerMessagingRuntime,
    request: IntercomToolRequest,
    signal?: AbortSignal,
  ): Promise<IntercomToolResponse> {
    if (!request.to || !request.message) {
      return textResult("Missing 'to' or 'message' parameter", { isError: true });
    }

    const hopCheck = checkHopLimit(request.hops, request.maxHops);
    if (!hopCheck.ok) {
      return textResult(`Ask to "${request.to}" refused: ${hopCheck.reason}`, {
        isError: true,
        details: { outcome: "hop_limit", reason: hopCheck.reason, to: request.to },
      });
    }

    let questionId: string | undefined;
    try {
      const outboundMessage = createPeerMessage(request.message, {
        attachments: request.attachments,
        replyTo: request.replyTo,
        expectsReply: true,
        hops: request.hops,
        maxHops: request.maxHops,
        replyContract: request.replyContract,
        now: this.now,
      });
      questionId = outboundMessage.id;
      const reply = await runtime.ask({
        to: request.to,
        message: outboundMessage,
        timeoutMs: request.timeoutMs,
        signal,
      });
      const askerContractCheck = validateReplyContract(request.replyContract, reply.content.text);
      if (!askerContractCheck.ok) {
        return textResult(
          `Reply from ${request.to} violated replyContract: ${askerContractCheck.reason}`,
          {
            isError: true,
            details: {
              outcome: "contract_violation",
              messageId: reply.id,
              replyTo: reply.replyTo,
              reason: askerContractCheck.reason,
            },
          },
        );
      }
      const replyText = `${reply.content.text}${formatAttachments(reply.content.attachments)}`;

      return textResult(`**Reply from ${request.to}:**\n${replyText}`, {
        details: {
          messageId: reply.id,
          replyTo: reply.replyTo,
          timestamp: reply.timestamp,
        },
      });
    } catch (error) {
      const outcome = peerAskOutcome(error);
      if (outcome === "no_reply") {
        // The broker confirmed delivery of the question; only the reply is missing.
        const noReply = error as PeerAskNoReplyError;
        return textResult(noReply.message, {
          isError: true,
          details: {
            outcome: "no_reply",
            reason: noReply.reason,
            messageId: noReply.messageId,
            to: request.to,
          },
        });
      }
      if (outcome === "ask_in_flight") {
        return textResult(
          "Not sent: another ask from this session is still waiting for its reply. Send to more peers instead, or ask again after that reply.",
          { isError: true, details: { outcome: "ask_in_flight", to: request.to } },
        );
      }
      // Cancelled or failed questions may still reach the peer; the id lets a late reply be matched.
      if (outcome === "cancelled") {
        return textResult(`Ask to ${request.to} cancelled.`, {
          isError: true,
          details: { outcome: "cancelled", messageId: questionId, to: request.to },
        });
      }
      const reason = await this.resolveActionFailureReason(runtime, request.to, error);
      return textResult(`Failed: ${reason}`, {
        isError: true,
        details: questionId
          ? { outcome: "send_failed", messageId: questionId, to: request.to }
          : undefined,
      });
    }
  }

  private async reply(
    runtime: PeerMessagingRuntime,
    request: IntercomToolRequest,
  ): Promise<IntercomToolResponse> {
    if (!request.message) {
      return textResult("Missing 'message' parameter", { isError: true });
    }

    try {
      const target = this.replyTracker.resolveReplyTarget({
        to: request.to,
        replyTo: request.replyTo,
      });
      const contractCheck = validateReplyContract(target.message.replyContract, request.message);
      if (!contractCheck.ok) {
        const expected = formatReplyContract(target.message.replyContract);
        const suffix =
          expected && !contractCheck.reason.includes(expected) ? ` (expected: ${expected})` : "";
        return textResult(`Reply refused before sending: ${contractCheck.reason}${suffix}`, {
          isError: true,
          details: {
            delivered: false,
            replyTo: target.message.id,
            reason: contractCheck.reason,
          },
        });
      }
      const parentHops = target.message.hops;
      const effectiveMax = Math.min(
        Math.max(1, target.message.maxHops ?? DEFAULT_MAX_HOPS),
        MAX_ALLOWED_HOPS_CEILING,
      );
      if (parentHops !== undefined && parentHops >= effectiveMax) {
        const reason = `Cannot reply to message already at/over hop limit (${parentHops}/${effectiveMax}); wait for operator input to reset relay depth.`;
        return textResult(`Reply refused before sending: ${reason}`, {
          isError: true,
          details: {
            delivered: false,
            replyTo: target.message.id,
            reason,
          },
        });
      }
      const nextHops = parentHops !== undefined ? parentHops + 1 : undefined;
      const delivery = await runtime.send({
        to: target.from.id,
        message: createPeerMessage(contractCheck.normalized, {
          replyTo: target.message.id,
          hops: nextHops,
          maxHops: target.message.maxHops !== undefined ? effectiveMax : undefined,
          now: this.now,
        }),
      });

      if (!delivery.delivered) {
        const reason = await this.resolveDeliveryFailureReason(runtime, target.from.id, delivery);
        return textResult(
          `Reply to "${formatPeerTarget(target.from, { includeShortId: false })}" was not delivered: ${reason}`,
          {
            isError: true,
            details: {
              delivered: false,
              messageId: delivery.messageId,
              reason,
              replyTo: target.message.id,
            },
          },
        );
      }

      this.replyTracker.markReplied(target.message.id);
      return textResult(
        `Reply sent to ${formatPeerTarget(target.from, { includeShortId: false })}`,
        {
          details: {
            delivered: true,
            messageId: delivery.messageId,
            replyTo: target.message.id,
          },
        },
      );
    } catch (error) {
      return textResult(`Failed to reply: ${this.getErrorMessage(error)}`, { isError: true });
    }
  }

  private pending(): IntercomToolResponse {
    const pendingMessages = this.replyTracker.listPending();
    if (pendingMessages.length === 0) {
      return textResult("No unresolved inbound messages.");
    }

    const now = this.now();
    const lines = pendingMessages.map((entry) => `- ${formatPendingInboundLine(entry, now)}`);

    return textResult(`**Pending inbound messages:**\n${lines.join("\n")}`, {
      details: {
        pendingInboundCount: pendingMessages.length,
        pendingInboundMessages: pendingInboundDetails(pendingMessages, now),
      },
    });
  }

  private async status(runtime: PeerMessagingRuntime): Promise<IntercomToolResponse> {
    try {
      const status = await runtime.status();
      const peers = await runtime.listPeers();
      const identityProof = buildIdentityProof(status, peers);
      const now = this.now();
      const pendingMessages = this.replyTracker.listPending();
      return textResult(formatIntercomStatus(status, identityProof, pendingMessages, now), {
        details: {
          ...status,
          identityProof,
          pendingInboundCount: pendingMessages.length,
          pendingInboundMessages: pendingInboundDetails(pendingMessages, now),
        },
      });
    } catch (error) {
      return textResult(`Failed to get status: ${this.getErrorMessage(error)}`, { isError: true });
    }
  }

  private async resolveDeliveryFailureReason(
    runtime: PeerMessagingRuntime,
    to: string,
    delivery: DeliveryResult,
  ): Promise<string> {
    if (!isAmbiguousTargetReason(delivery.reason)) {
      return delivery.reason ?? "Session may not exist or has disconnected.";
    }

    try {
      const peers = await runtime.listPeers();
      return buildAmbiguousTargetReason(
        to,
        peers,
        delivery.reason ?? `Multiple peers matched "${to}". Use the exact session id instead.`,
      );
    } catch {
      return delivery.reason ?? "Session may not exist or has disconnected.";
    }
  }

  private async resolveActionFailureReason(
    runtime: PeerMessagingRuntime,
    to: string,
    error: unknown,
  ): Promise<string> {
    const message = this.getErrorMessage(error);
    if (!isAmbiguousTargetReason(message)) {
      return message;
    }

    try {
      const peers = await runtime.listPeers();
      return buildAmbiguousTargetReason(to, peers, message);
    } catch {
      return message;
    }
  }

  private getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}

export function createIntercomCompatibleAdapter(
  options: IntercomAdapterOptions = {},
): IntercomCompatibleAdapter {
  return new IntercomCompatibleAdapter(options);
}
