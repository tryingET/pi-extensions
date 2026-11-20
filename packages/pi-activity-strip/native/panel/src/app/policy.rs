//! Pure navigation, query key routing and presentation helpers, plus pointer position.

use super::*;

/// The scroll offset that shows the span `start..end` with the least movement: unchanged when it
/// is already fully visible, otherwise just far enough to bring its nearer edge into view.
pub(super) fn scroll_to_show(value: f64, page: f64, start: f64, end: f64) -> f64 {
    if start < value {
        start
    } else if end > value + page {
        (end - page).min(start)
    } else {
        value
    }
}

/// Whether a result for `target` answers the request the list opened as `session` is waiting on.
pub(super) fn answers_request(
    pending: Option<&PendingRequest>,
    session: u64,
    target: &RequestTarget,
) -> bool {
    pending.is_some_and(|request| request.session == session && &request.target == target)
}

/// GDK's own surface-local pointer position, while this surface has pointer focus.
pub(super) fn pointer_surface_position(root: &gtk::Window) -> Option<(f64, f64)> {
    let pointer = WidgetExt::display(root).default_seat()?.pointer()?;
    let (x, y, _) = root.surface()?.device_position(&pointer)?;
    Some((x, y))
}

/// A physical Shift press prepares a capital query character; it is not an interrupt or an idle
/// extension by itself. Ctrl/Alt/Super remain interrupting shortcut intent in hover mode.
pub(super) fn is_typing_modifier(key: gdk::Key) -> bool {
    matches!(key, gdk::Key::Shift_L | gdk::Key::Shift_R)
}

/// Ctrl, Alt, Super or Meta held: a shortcut, not typing. Shift is typing (capital letters).
pub(super) fn is_chord(modifiers: gdk::ModifierType) -> bool {
    modifiers.intersects(
        gdk::ModifierType::CONTROL_MASK
            | gdk::ModifierType::ALT_MASK
            | gdk::ModifierType::SUPER_MASK
            | gdk::ModifierType::META_MASK,
    )
}

/// The window-list key a press means under the current capture, if it belongs to the list at all.
pub(super) fn directory_key(
    capture: KeyCapture,
    key: gdk::Key,
    chord: bool,
) -> Option<DirectoryKey> {
    // Ctrl, Alt and Super combinations are shortcuts, never search characters.
    if chord {
        return None;
    }
    let typed = key
        .to_unicode()
        .filter(|&ch| is_query_char(ch) && (ch != ' ' || capture == KeyCapture::ListTyped));
    match capture {
        KeyCapture::None => None,
        KeyCapture::Digits => typed.map(DirectoryKey::Char),
        KeyCapture::List | KeyCapture::ListTyped => match key {
            gdk::Key::BackSpace => Some(DirectoryKey::Backspace),
            gdk::Key::Return | gdk::Key::KP_Enter if capture == KeyCapture::ListTyped => {
                Some(DirectoryKey::Enter)
            }
            gdk::Key::Up | gdk::Key::KP_Up if capture == KeyCapture::ListTyped => {
                Some(DirectoryKey::Move(-1))
            }
            gdk::Key::Down | gdk::Key::KP_Down if capture == KeyCapture::ListTyped => {
                Some(DirectoryKey::Move(1))
            }
            gdk::Key::Escape => Some(DirectoryKey::Escape),
            _ => typed.map(DirectoryKey::Char),
        },
    }
}

/// Apply one list arrow; the cursor, not the displayed rank, owns Enter's destination.
pub(super) fn move_directory_cursor(
    windows: &[WindowEntry],
    query: &str,
    allow_unlisted: bool,
    cursor: &mut crate::directory_cursor::Cursor<String>,
    direction: i32,
) -> bool {
    use crate::directory_cursor::Cursor;
    let Some(id) = step_selection(windows, query, allow_unlisted, cursor.borrowed(), direction)
    else {
        // An empty match list makes the arrow inert; it is not evidence of identity loss.
        return false;
    };
    *cursor = Cursor::Card(id);
    true
}

pub(super) fn navigation_target(index: usize, direction: i32, len: usize) -> Option<usize> {
    if len == 0 {
        return None;
    }
    Some((index as i64 + direction as i64).rem_euclid(len as i64) as usize)
}

pub(super) fn move_order_item(order: &mut Vec<String>, index: usize, target: usize) {
    let moved = order.remove(index);
    order.insert(target, moved);
}

pub(super) struct BrandCounts {
    pub(super) active: usize,
    pub(super) settled: usize,
}

#[derive(Debug, PartialEq)]
pub(super) struct BrandText {
    pub(super) eyebrow: String,
    pub(super) title: String,
    pub(super) meta: String,
}

/// The brand block names the focused window's project and folder. Without a focused agent window
/// it falls back to the ribbon's own name and the session counts.
pub(super) fn brand_text(focused: Option<&Card>, counts: &BrandCounts, home: &str) -> BrandText {
    let summary = format!("{} active · {} settled", counts.active, counts.settled);
    match focused {
        Some(card) if !card.repo_label.is_empty() || !card.cwd.is_empty() => BrandText {
            eyebrow: format!("π {}", summary.to_uppercase()),
            title: if card.repo_label.is_empty() {
                short_path(&card.cwd, home)
            } else {
                card.repo_label.clone()
            },
            meta: if card.cwd.is_empty() {
                "—".to_owned()
            } else {
                short_path(&card.cwd, home)
            },
        },
        _ => BrandText {
            eyebrow: "π ACTIVITY".to_owned(),
            title: "Sessions".to_owned(),
            meta: summary,
        },
    }
}

/// A path with the home directory written as `~`.
pub(super) fn short_path(path: &str, home: &str) -> String {
    let home = home.trim_end_matches('/');
    if home.is_empty() {
        return path.to_owned();
    }
    match path.strip_prefix(home) {
        Some("") => "~".to_owned(),
        Some(rest) if rest.starts_with('/') => format!("~{rest}"),
        _ => path.to_owned(),
    }
}

pub(super) fn engaged_card_id(
    hovered: &Option<String>,
    keyboard_active: bool,
    keyboard_focused: &Option<String>,
) -> Option<String> {
    if keyboard_active {
        keyboard_focused.clone()
    } else {
        hovered.clone()
    }
}
