//! Pure compact-card, inspector and accessibility text, independent of GTK and input ownership.

use super::AK_CHIP_SLOTS;
use crate::protocol::{AkTask, Card};

pub(super) fn display_repo(card: &Card, duplicate: bool) -> String {
    let marker = if card.hidden_tab() { "⧉ " } else { "" };
    if duplicate && card.pid > 0 {
        format!(
            "{}{} · {:04}",
            marker,
            text_or(&card.repo_label, "Pi session"),
            card.pid % 10_000
        )
    } else {
        format!("{}{}", marker, text_or(&card.repo_label, "Pi session"))
    }
}

pub(super) fn pid_row(card: &Card, hidden_tab: bool) -> String {
    let pid = if card.pid > 0 {
        card.pid.to_string()
    } else {
        "—".to_owned()
    };
    if hidden_tab {
        format!("{pid} · hidden tab")
    } else {
        pid
    }
}

/// Compact chip text: the bare Niri window id, as agents and tools print it.
pub(super) fn window_chip_text(card: &Card) -> Option<String> {
    card.window_id.map(|id| format!("#{id}"))
}

/// Inspector row: the window id and the workspace number the operator sees. A hidden tab has no
/// window of its own, so its id is marked as the window hosting it.
pub(super) fn window_row(card: &Card) -> String {
    let Some(window_id) = card.window_id else {
        return "—".to_owned();
    };
    let window = if card.hidden_tab() {
        format!("host #{window_id}")
    } else {
        format!("#{window_id}")
    };
    match card.workspace_idx {
        Some(workspace) => format!("{window} · workspace {workspace}"),
        None => window,
    }
}

/// Appended to the card's tooltip and accessible label when the window is known.
pub(super) fn window_note(card: &Card) -> String {
    match card.window_id {
        Some(id) if card.hidden_tab() => format!(", host window {id}"),
        Some(id) => format!(", window {id}"),
        None => String::new(),
    }
}

pub(super) fn state_label(state: &str) -> &str {
    match state {
        "success" => "done",
        "thinking" | "tool" | "waiting" | "error" | "idle" => state,
        _ => "idle",
    }
}

pub(super) fn state_class(state: &str) -> &str {
    match state {
        "thinking" | "tool" | "waiting" | "success" | "error" => state,
        _ => "idle",
    }
}

/// CSS class for one AK chip state. Unknown states render as a muted, non-clickable chip.
pub(super) fn ak_chip_class(state: &str) -> &'static str {
    match state {
        "active" => "ak-active",
        "deferred" => "ak-deferred",
        "orphaned" => "ak-orphaned",
        _ => "ak-unknown",
    }
}

/// References beyond the rendered chips: those the card has no slot for plus the controller's own
/// overflow.
pub(super) fn ak_folded_count(joined: usize, overflow: u32) -> u32 {
    overflow.saturating_add(joined.saturating_sub(AK_CHIP_SLOTS) as u32)
}

/// Compact chip text: the task number as it is written in commits, `AK5701`, so it never reads as
/// the `#43` window chip beside it. The title is in the tooltip and the inspector.
pub(super) fn ak_chip_text(task: &AkTask) -> String {
    format!("AK{}", task.id)
}

pub(super) fn ak_chip_tooltip(task: &AkTask) -> String {
    match task.state.as_str() {
        "active" => format!(
            "AK task #{} — {}. Click to focus the claiming session's Ghostty window.",
            task.id, task.title
        ),
        "orphaned" => format!(
            "AK task #{} — {}. Claim outlives its session (lease not expired); not clickable.",
            task.id, task.title
        ),
        "deferred" => format!(
            "AK task #{} — {}. Deferred by AK; not clickable.",
            task.id, task.title
        ),
        _ => format!("AK task #{} — {}", task.id, task.title),
    }
}

/// Inspector row: every joined reference with its state, plus the overflow count.
pub(super) fn ak_inspector_text(tasks: &[AkTask], overflow: u32) -> String {
    if tasks.is_empty() && overflow == 0 {
        return "—".to_owned();
    }
    let mut lines: Vec<String> = tasks
        .iter()
        .map(|task| {
            format!(
                "#{} [{}] {}",
                task.id,
                match task.state.as_str() {
                    "active" => "live claim",
                    "orphaned" => "claim outlives session",
                    "deferred" => "deferred",
                    _ => "unknown",
                },
                task.title
            )
        })
        .collect();
    if overflow > 0 {
        lines.push(format!("+{overflow} more"));
    }
    lines.join("\n")
}

/// Appended to the card's tooltip and accessible label when AK references exist.
pub(super) fn ak_accessible_note(tasks: &[AkTask]) -> String {
    match tasks.first() {
        Some(task) if task.is_active() => format!(
            ". AK task #{} {} (click the chip to focus the claiming session)",
            task.id, task.title
        ),
        Some(task) => format!(
            ". AK task #{} {} (badge only, not clickable)",
            task.id, task.title
        ),
        None => String::new(),
    }
}

pub(super) fn text_or<'a>(value: &'a str, fallback: &'a str) -> &'a str {
    if value.is_empty() { fallback } else { value }
}

/// Elapsed time in at most five characters (`59:59`, `23h59`, `99d`), so a long-running session
/// never widens the card's footer.
pub(super) fn duration(now_ms: i64, anchor_ms: i64) -> String {
    let seconds = now_ms.saturating_sub(anchor_ms.max(1)) / 1000;
    let minutes = seconds / 60;
    let hours = minutes / 60;
    if hours == 0 {
        format!("{}:{:02}", minutes, seconds % 60)
    } else if hours < 24 {
        format!("{}h{:02}", hours, minutes % 60)
    } else {
        format!("{}d", (hours / 24).min(99))
    }
}
