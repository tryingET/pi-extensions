use crate::directory_cursor::Cursor;
#[cfg(test)]
pub use crate::directory_query::MAX_QUERY_CHARS;
use crate::directory_query::{
    DirectoryQuery, ParsedQuery, compact_query_tail, parse_positive_id, window_number_digits,
};
pub use crate::directory_query::{is_query_char, push_query_char};
use crate::protocol::{AkTask, WindowEntry};

/// What Enter does with the typed query.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum JumpChoice {
    /// A number: exactly that Niri window, listed or not.
    Window(i64),
    /// A listed entry (name, AK task, or session id), opened like clicking its row.
    Card(String),
}

/// Why a directory entry matched the current query, ordered from strongest to weakest tier.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum MatchKind {
    Workspace,
    WindowExact,
    AkTaskExactActive(AkTask),
    AkTaskExactBadge(AkTask),
    Label,
    AkTaskPrefixActive(AkTask),
    AkTaskPrefixBadge(AkTask),
    // The matched region for presentation only; never an activation identity.
    SessionId(String),
    AkTaskTitleActive(AkTask),
    AkTaskTitleBadge(AkTask),
    WindowPrefix,
}

impl MatchKind {
    fn rank(&self) -> u8 {
        match self {
            Self::Workspace | Self::WindowExact => 0,
            Self::AkTaskExactActive(_) => 1,
            Self::AkTaskExactBadge(_) => 2,
            Self::Label => 3,
            Self::AkTaskPrefixActive(_) => 4,
            Self::AkTaskPrefixBadge(_) => 5,
            Self::SessionId(_) => 6,
            Self::AkTaskTitleActive(_) => 7,
            Self::AkTaskTitleBadge(_) => 8,
            Self::WindowPrefix => 9,
        }
    }
}

#[derive(Clone, Debug)]
pub struct FilteredEntry<'a> {
    pub entry: &'a WindowEntry,
    pub match_kind: Option<MatchKind>,
}

/// Entries matching the query, ranked by match tier (ties keep the controller's alphabetical
/// order); all entries unchanged when nothing is typed.
pub fn filter_entries_with_matches<'a>(
    windows: &'a [WindowEntry],
    query: &str,
) -> Vec<FilteredEntry<'a>> {
    if query.is_empty() {
        return windows
            .iter()
            .map(|entry| FilteredEntry {
                entry,
                match_kind: None,
            })
            .collect();
    }
    let Some(plan) = DirectoryQuery::new(query) else {
        return Vec::new();
    };
    let mut ranked: Vec<_> = windows
        .iter()
        .enumerate()
        .filter_map(|(index, entry)| {
            let (score, kind) = match_plan(entry, &plan)?;
            Some((
                score,
                index,
                FilteredEntry {
                    entry,
                    match_kind: Some(kind),
                },
            ))
        })
        .collect();
    ranked.sort_unstable_by_key(|(rank, index, _)| (*rank, *index));
    ranked.into_iter().map(|(_, _, item)| item).collect()
}

/// Entries matching the query (project name, window number, AK task, or session id); all of them
/// when nothing is typed.
#[cfg(test)]
pub fn filter_entries<'a>(windows: &'a [WindowEntry], query: &str) -> Vec<&'a WindowEntry> {
    filter_entries_with_matches(windows, query)
        .into_iter()
        .map(|item| item.entry)
        .collect()
}

/// Resolve Enter's target directly from an already-computed filtered list (single pass).
pub fn resolve_choice_from_shown(
    windows: &[WindowEntry],
    shown: &[FilteredEntry<'_>],
    query: &str,
    allow_unlisted: bool,
    selected_card_id: Cursor<&str>,
) -> Option<JumpChoice> {
    if query.is_empty() {
        return None;
    }
    if selected_card_id == Cursor::Revoked {
        return None;
    }
    if let Cursor::Card(selected) = selected_card_id {
        // An explicit choice is not a hint. Never substitute another row (or an
        // unlisted numeric window) just because a publisher retired the chosen card.
        return shown
            .iter()
            .any(|item| item.entry.card_id == selected)
            .then(|| JumpChoice::Card(selected.to_owned()));
    }
    if let Some(digits) = window_number_digits(query) {
        let number = parse_positive_id(digits);
        if let Some(id) = number
            && windows.iter().any(|entry| entry.window_id == id)
        {
            return Some(JumpChoice::Window(id));
        }
        if let Some(item) = shown.iter().find(|item| {
            matches!(
                item.match_kind,
                Some(
                    MatchKind::AkTaskExactActive(_)
                        | MatchKind::AkTaskExactBadge(_)
                        | MatchKind::Label
                        | MatchKind::SessionId(_)
                )
            )
        }) {
            return Some(JumpChoice::Card(item.entry.card_id.clone()));
        }
        return number.filter(|_| allow_unlisted).map(JumpChoice::Window);
    }
    shown
        .first()
        .map(|item| JumpChoice::Card(item.entry.card_id.clone()))
}

/// What Enter does when the operator may also have stepped through filtered matches with ↑/↓.
pub fn jump_choice_with_selection<'s>(
    windows: &[WindowEntry],
    query: &str,
    allow_unlisted: bool,
    selected_card_id: impl Into<Cursor<&'s str>>,
) -> Option<JumpChoice> {
    if query.is_empty() {
        return None;
    }
    let selected_card_id = selected_card_id.into();
    let shown = filter_entries_with_matches(windows, query);
    resolve_choice_from_shown(windows, &shown, query, allow_unlisted, selected_card_id)
}

/// The physical window jump leaves its visible tab frontmost. A hidden sibling is
/// not a second Enter destination simply because it shares that window number.
pub(crate) fn chosen_index(
    shown: &[FilteredEntry<'_>],
    choice: Option<&JumpChoice>,
) -> Option<usize> {
    match choice? {
        JumpChoice::Card(id) => shown.iter().position(|item| &item.entry.card_id == id),
        JumpChoice::Window(id) => shown
            .iter()
            .position(|item| item.entry.window_id == *id && !item.entry.hidden_tab),
    }
}

/// Move selection up (`-1`) or down (`+1`) through the filtered list with wraparound.
pub fn step_selection<'s>(
    windows: &[WindowEntry],
    query: &str,
    allow_unlisted: bool,
    current_selected: impl Into<Cursor<&'s str>>,
    direction: i32,
) -> Option<String> {
    if query.is_empty() {
        return None;
    }
    let shown = filter_entries_with_matches(windows, query);
    if shown.is_empty() {
        return None;
    }
    let choice = resolve_choice_from_shown(
        windows,
        &shown,
        query,
        allow_unlisted,
        current_selected.into(),
    );
    let current = chosen_index(&shown, choice.as_ref());
    let next = match current {
        Some(index) => {
            (index as i64 + i64::from(direction)).rem_euclid(shown.len() as i64) as usize
        }
        None if direction >= 0 => 0,
        None => shown.len() - 1,
    };
    Some(shown[next].entry.card_id.clone())
}

#[cfg(test)]
pub fn jump_choice(
    windows: &[WindowEntry],
    query: &str,
    allow_unlisted: bool,
) -> Option<JumpChoice> {
    jump_choice_with_selection(windows, query, allow_unlisted, None)
}

/// Classify the strongest match of `query` against one directory entry.
#[cfg(test)]
pub fn match_entry(entry: &WindowEntry, query: &str) -> Option<MatchKind> {
    if query.is_empty() {
        return None;
    }
    match_plan(entry, &DirectoryQuery::new(query)?).map(|(_, kind)| kind)
}

/// AND across fields of the *same card*. Compare weakest term first, then the sum;
/// term order cannot reshuffle results. Rows already display their label/window/workspace,
/// so spend the optional second line on otherwise invisible AK/session evidence.
fn match_plan(entry: &WindowEntry, plan: &DirectoryQuery) -> Option<((u8, u16), MatchKind)> {
    if plan.workspace.is_some() && plan.workspace != entry.workspace_idx {
        return None;
    }
    if plan.terms.is_empty() {
        return Some(((0, 0), MatchKind::Workspace));
    }
    let label = entry.label.to_lowercase();
    let mut weakest = 0;
    let mut sum = 0;
    let mut evidence = None;
    for term in &plan.terms {
        let kind = match_parsed(entry, &label, term)?;
        let mut strength = kind.rank() * 4;
        if matches!(kind, MatchKind::Label) {
            strength += label_distance(&label, &term.needle);
        }
        weakest = weakest.max(strength);
        sum += u16::from(strength);
        let visible = matches!(
            kind,
            MatchKind::Label | MatchKind::WindowPrefix | MatchKind::WindowExact
        );
        let priority = (visible, strength);
        if evidence.as_ref().is_none_or(|(old, _)| priority < *old) {
            evidence = Some((priority, kind));
        }
    }
    evidence.map(|(_, kind)| ((weakest, sum), kind))
}

/// Break label ties by exact name, prefix, word boundary, then arbitrary substring.
fn label_distance(label: &str, needle: &str) -> u8 {
    if label == needle {
        0
    } else if label.starts_with(needle) {
        1
    } else if label
        .match_indices(needle)
        .any(|(i, _)| label[..i].ends_with(|c: char| !c.is_alphanumeric()))
    {
        2
    } else {
        3
    }
}

fn match_parsed(entry: &WindowEntry, label: &str, parsed: &ParsedQuery) -> Option<MatchKind> {
    if parsed.win_number == Some(entry.window_id) {
        return Some(MatchKind::WindowExact);
    }
    let ak_match = match_ak_task_id(&entry.ak_tasks, parsed);
    if let Some(kind @ (MatchKind::AkTaskExactActive(_) | MatchKind::AkTaskExactBadge(_))) =
        ak_match
    {
        return Some(kind);
    }
    if label.contains(&parsed.needle) {
        return Some(MatchKind::Label);
    }
    if let Some(kind) = ak_match {
        return Some(kind);
    }
    if let Some(preview) = parsed.session_preview(&entry.session_ids) {
        return Some(MatchKind::SessionId(preview));
    }
    if let Some(kind) = match_ak_task_title(&entry.ak_tasks, parsed) {
        return Some(kind);
    }
    if let Some(digits) = parsed.win_digits.as_deref()
        && entry.window_id.to_string().starts_with(digits)
    {
        return Some(MatchKind::WindowPrefix);
    }
    None
}

/// Format the directory status line directly from an already-computed filtered list and choice.
pub fn format_status_from_shown(
    shown: &[FilteredEntry<'_>],
    query: &str,
    choice: Option<&JumpChoice>,
    manual: bool,
    can_type: bool,
    hotkey: Option<&str>,
) -> String {
    if !can_type {
        // The keyboard was handed back (hover timeout); a click or the shortcut takes it again.
        return crate::hints::pointer_prompt(hotkey);
    }
    if query.is_empty() {
        return "Type name, #, AK, or id · ⏎".to_owned();
    }
    let display_query = compact_query_tail(query, 14);
    match choice {
        Some(JumpChoice::Window(_)) => {
            let shown_num = query.strip_prefix('#').unwrap_or(query);
            format!("#{shown_num}▏ ⏎ jump · ⌫ edit")
        }
        Some(JumpChoice::Card(card_id)) => {
            let item = shown.iter().find(|item| item.entry.card_id == *card_id);
            let label = item.map(|i| i.entry.label.as_str()).unwrap_or("match");
            match item.and_then(|i| i.match_kind.as_ref()) {
                Some(
                    MatchKind::AkTaskExactActive(task)
                    | MatchKind::AkTaskExactBadge(task)
                    | MatchKind::AkTaskPrefixActive(task)
                    | MatchKind::AkTaskPrefixBadge(task)
                    | MatchKind::AkTaskTitleActive(task)
                    | MatchKind::AkTaskTitleBadge(task),
                ) => format!("{display_query}▏ ⏎ AK{} · {label}", task.id),
                _ => format!("{display_query}▏ ⏎ {label}"),
            }
        }
        None if manual => "Selection gone · ↑↓ choose".to_owned(),
        None => format!("{display_query}▏ no match"),
    }
}

#[cfg(test)]
pub fn status_text(
    windows: &[WindowEntry],
    query: &str,
    can_type: bool,
    allow_unlisted: bool,
    hotkey: Option<&str>,
) -> String {
    status_text_with_selection(windows, query, can_type, allow_unlisted, hotkey, None)
}

pub fn status_text_with_selection<'s>(
    windows: &[WindowEntry],
    query: &str,
    can_type: bool,
    allow_unlisted: bool,
    hotkey: Option<&str>,
    selected_card_id: impl Into<Cursor<&'s str>>,
) -> String {
    let selected_card_id = selected_card_id.into();
    if !can_type || query.is_empty() {
        return format_status_from_shown(&[], query, None, false, can_type, hotkey);
    }
    let shown = filter_entries_with_matches(windows, query);
    let choice =
        resolve_choice_from_shown(windows, &shown, query, allow_unlisted, selected_card_id);
    format_status_from_shown(
        &shown,
        query,
        choice.as_ref(),
        selected_card_id != Cursor::Automatic,
        can_type,
        hotkey,
    )
}

fn match_ak_task_id(tasks: &[AkTask], parsed: &ParsedQuery) -> Option<MatchKind> {
    if tasks.is_empty() {
        return None;
    }
    if parsed.ak_bare {
        return tasks
            .iter()
            .find(|task| task.is_active())
            .cloned()
            .map(MatchKind::AkTaskPrefixActive)
            .or_else(|| tasks.first().cloned().map(MatchKind::AkTaskPrefixBadge));
    }
    let digits = parsed.ak_digits.as_deref()?;
    let ordered = tasks
        .iter()
        .filter(|task| task.is_active())
        .chain(tasks.iter().filter(|task| !task.is_active()));
    let mut prefix_match = None;
    for task in ordered {
        if parsed.ak_number == Some(task.id) {
            return Some(if task.is_active() {
                MatchKind::AkTaskExactActive(task.clone())
            } else {
                MatchKind::AkTaskExactBadge(task.clone())
            });
        }
        if prefix_match.is_none() && task.id.to_string().starts_with(digits) {
            prefix_match = Some(if task.is_active() {
                MatchKind::AkTaskPrefixActive(task.clone())
            } else {
                MatchKind::AkTaskPrefixBadge(task.clone())
            });
        }
    }
    prefix_match
}

fn match_ak_task_title(tasks: &[AkTask], parsed: &ParsedQuery) -> Option<MatchKind> {
    let title_needle = parsed.ak_title_needle.as_deref()?;
    if tasks.is_empty() {
        return None;
    }
    tasks
        .iter()
        .filter(|task| task.is_active())
        .find(|task| task.title.to_lowercase().contains(title_needle))
        .cloned()
        .map(MatchKind::AkTaskTitleActive)
        .or_else(|| {
            tasks
                .iter()
                .filter(|task| !task.is_active())
                .find(|task| task.title.to_lowercase().contains(title_needle))
                .cloned()
                .map(MatchKind::AkTaskTitleBadge)
        })
}

#[cfg(test)]
#[path = "directory_search_tests.rs"]
mod tests;
