use super::text::*;
use crate::protocol::{AkTask, Card};

fn card(json: serde_json::Value) -> Card {
    serde_json::from_value(json).expect("card")
}

#[test]
fn hidden_tabs_carry_a_marker_and_pid_note() {
    let agent = card(serde_json::json!({ "agentLabel": "Claude Code" }));
    assert_eq!(agent.agent_label, "Claude Code");
    assert_eq!(text_or(&agent.agent_label, "Pi session"), "Claude Code");
    assert_eq!(
        text_or(&card(serde_json::json!({})).agent_label, "Pi session"),
        "Pi session"
    );

    let hidden = card(serde_json::json!({
        "repoLabel": "dspx", "processId": 12345, "surfaceVisible": false
    }));
    assert!(hidden.hidden_tab());
    assert_eq!(display_repo(&hidden, false), "⧉ dspx");
    assert_eq!(display_repo(&hidden, true), "⧉ dspx · 2345");
    assert_eq!(pid_row(&hidden, true), "12345 · hidden tab");

    let visible = card(serde_json::json!({ "repoLabel": "dspx", "surfaceVisible": true }));
    assert!(!visible.hidden_tab());
    assert_eq!(display_repo(&visible, false), "dspx");
    assert_eq!(pid_row(&visible, false), "—");

    let legacy = card(serde_json::json!({ "repoLabel": "dspx" }));
    assert!(
        !legacy.hidden_tab(),
        "controllers without placement never mark tabs hidden"
    );
}

#[test]
fn window_chip_names_the_niri_window_and_the_detail_adds_its_workspace() {
    let visible = card(serde_json::json!({
        "repoLabel": "dspx", "windowId": 43, "workspaceIdx": 2, "surfaceVisible": true
    }));
    assert_eq!(window_chip_text(&visible).as_deref(), Some("#43"));
    assert_eq!(window_row(&visible), "#43 · workspace 2");
    assert_eq!(window_note(&visible), ", window 43");

    let hidden = card(serde_json::json!({
        "repoLabel": "dspx", "windowId": 43, "workspaceIdx": 2, "surfaceVisible": false
    }));
    assert_eq!(
        window_chip_text(&hidden).as_deref(),
        Some("#43"),
        "a hidden tab shows the window hosting it"
    );
    assert_eq!(window_row(&hidden), "host #43 · workspace 2");
    assert_eq!(window_note(&hidden), ", host window 43");

    let unindexed = card(serde_json::json!({ "windowId": 43 }));
    assert_eq!(window_row(&unindexed), "#43");

    let unplaced = card(serde_json::json!({ "repoLabel": "dspx" }));
    assert_eq!(
        window_chip_text(&unplaced),
        None,
        "no chip without a window"
    );
    assert_eq!(window_row(&unplaced), "—");
    assert_eq!(window_note(&unplaced), "");
}

#[test]
fn ak_chip_states_map_to_classes_and_only_active_is_clickable() {
    let active = AkTask {
        id: 5701,
        title: "Show clickable AK-task references".into(),
        state: "active".into(),
    };
    let orphaned = AkTask {
        state: "orphaned".into(),
        ..active.clone()
    };
    let deferred = AkTask {
        state: "deferred".into(),
        ..active.clone()
    };
    assert_eq!(ak_chip_class("active"), "ak-active");
    assert_eq!(ak_chip_class("orphaned"), "ak-orphaned");
    assert_eq!(ak_chip_class("deferred"), "ak-deferred");
    assert_eq!(ak_chip_class("surprise"), "ak-unknown");
    assert!(active.is_active());
    assert!(!orphaned.is_active());
    assert!(!deferred.is_active());
    assert_eq!(ak_chip_text(&active), "AK5701");
    assert_eq!(ak_folded_count(1, 0), 0);
    assert_eq!(ak_folded_count(4, 0), 3);
    assert_eq!(ak_folded_count(4, 21), 24);
    assert!(ak_chip_tooltip(&orphaned).contains("not clickable"));
    assert!(ak_chip_tooltip(&active).contains("focus the claiming session"));
}

#[test]
fn durations_stay_within_five_characters() {
    let at = |seconds: i64| duration(1_000 + seconds * 1000, 1_000);
    assert_eq!(at(65), "1:05");
    assert_eq!(at(59 * 60 + 59), "59:59");
    assert_eq!(at(3600 + 5 * 60), "1h05");
    assert_eq!(at(23 * 3600 + 59 * 60), "23h59");
    assert_eq!(at(3 * 86_400), "3d");
    assert_eq!(at(400 * 86_400), "99d");
}

#[test]
fn ak_inspector_lists_every_reference_with_overflow() {
    let tasks = vec![
        AkTask {
            id: 5701,
            title: "Live claim task".into(),
            state: "active".into(),
        },
        AkTask {
            id: 4220,
            title: "Deferred task".into(),
            state: "deferred".into(),
        },
    ];
    let text = ak_inspector_text(&tasks, 3);
    assert!(text.contains("#5701 [live claim] Live claim task"));
    assert!(text.contains("#4220 [deferred] Deferred task"));
    assert!(text.contains("+3 more"));
    assert_eq!(ak_inspector_text(&[], 0), "—");
    assert!(ak_accessible_note(&tasks).starts_with(". AK task #5701"));
    assert_eq!(ak_accessible_note(&[]), "");
}
