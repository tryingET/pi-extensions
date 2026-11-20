/// Enough digits for any Niri window id; a longer number is a typo, not a window.
pub(crate) const MAX_WINDOW_DIGITS: usize = 9;
/// Long enough for a full 36-char UUID, `session-<uuid>`, or `#agy:<uuid>`, yet bounded.
pub const MAX_QUERY_CHARS: usize = 64;
/// Minimum compact length for bare (unprefixed) UUID/hex session-id prefix matches.
const MIN_BARE_SESSION_PREFIX: usize = 3;
/// Minimum compact length for bare (unprefixed) session-id substring matches anywhere in an id.
const MIN_BARE_SESSION_SUBSTRING: usize = 4;
/// Minimum length for bare AK task title matches so 1-char typing stays crisp on project names.
const MIN_TASK_TITLE_CHARS: usize = 2;

/// Parse structural filters once. An incomplete or malformed reserved filter is never
/// reinterpreted as a project name (and cannot authorize an unlisted window jump).
pub(crate) struct DirectoryQuery {
    pub(crate) workspace: Option<i64>,
    pub(crate) terms: Vec<ParsedQuery>,
}

impl DirectoryQuery {
    pub(crate) fn new(text: &str) -> Option<Self> {
        if text.chars().count() > MAX_QUERY_CHARS {
            return None;
        }
        let mut workspace = None;
        let mut terms = Vec::new();
        for token in text.split_ascii_whitespace() {
            if token
                .get(..3)
                .is_some_and(|s| s.eq_ignore_ascii_case("ws:"))
            {
                let digits = &token[3..];
                if !digits.bytes().all(|b| b.is_ascii_digit()) {
                    return None;
                }
                let n = parse_positive_id(digits)?;
                if workspace.replace(n).is_some_and(|prev| prev != n) {
                    return None;
                }
            } else {
                terms.push(ParsedQuery::new(token));
            }
        }
        (workspace.is_some() || !terms.is_empty()).then_some(Self { workspace, terms })
    }
}

/// Pre-parsed query facts computed once per search pass instead of per directory entry.
pub(crate) struct ParsedQuery {
    pub(crate) needle: String,
    pub(crate) win_digits: Option<String>,
    pub(crate) win_number: Option<i64>,
    pub(crate) ak_bare: bool,
    pub(crate) ak_digits: Option<String>,
    pub(crate) ak_number: Option<i64>,
    pub(crate) ak_title_needle: Option<String>,
    pub(crate) session_stripped: String,
    pub(crate) session_compact: String,
    pub(crate) session_explicit: bool,
    pub(crate) session_can_prefix: bool,
    pub(crate) session_can_substring: bool,
}

impl ParsedQuery {
    pub(crate) fn new(query: &str) -> Self {
        let needle = query.to_lowercase();
        let win_digits = window_number_digits(&needle).map(str::to_owned);
        let win_number = win_digits.as_deref().and_then(parse_positive_id);
        let ak_bare = matches!(needle.as_str(), "ak" | "ak-" | "ak:");
        let ak_digits = needle
            .strip_prefix("ak")
            .and_then(|rest| {
                let d = rest
                    .strip_prefix('-')
                    .or_else(|| rest.strip_prefix(':'))
                    .unwrap_or(rest);
                (!d.is_empty() && d.chars().all(|c| c.is_ascii_digit())).then(|| d.to_owned())
            })
            .or_else(|| win_digits.clone());
        let ak_number = ak_digits.as_deref().and_then(parse_positive_id);
        let ak_title_needle = match needle
            .strip_prefix("ak:")
            .or_else(|| needle.strip_prefix("ak-"))
        {
            Some(r) if !r.is_empty() && !r.chars().all(|c| c.is_ascii_digit()) => Some(r.into()),
            _ if needle.chars().count() >= MIN_TASK_TITLE_CHARS => Some(needle.clone()),
            _ => None,
        };
        let (stripped, session_explicit) = strip_session_prefix(&needle);
        let session_stripped = stripped.to_owned();
        let session_compact: String = session_stripped.chars().filter(|c| *c != '-').collect();
        let min_prefix = if session_explicit {
            1
        } else if session_compact.chars().all(|c| c.is_ascii_digit()) {
            MIN_BARE_SESSION_SUBSTRING
        } else if session_compact.chars().all(|c| c.is_ascii_hexdigit()) {
            MIN_BARE_SESSION_PREFIX
        } else {
            2
        };
        let min_sub = if session_explicit {
            1
        } else {
            MIN_BARE_SESSION_SUBSTRING
        };
        Self {
            session_can_prefix: !session_compact.is_empty() && session_compact.len() >= min_prefix,
            session_can_substring: !session_compact.is_empty() && session_compact.len() >= min_sub,
            needle,
            win_digits,
            win_number,
            ak_bare,
            ak_digits,
            ak_number,
            ak_title_needle,
            session_stripped,
            session_compact,
            session_explicit,
        }
    }
}

/// Append a typed character: letters, digits, and separators of project names, AK refs, and ids.
pub fn push_query_char(query: &mut String, character: char) -> bool {
    if !is_query_char(character)
        || query.chars().count() >= MAX_QUERY_CHARS
        || (character == ' ' && (query.is_empty() || query.ends_with(' ')))
    {
        return false;
    }
    query.push(character);
    true
}

pub fn is_query_char(character: char) -> bool {
    character.is_alphanumeric() || matches!(character, ' ' | '-' | '_' | '.' | '#' | ':')
}

pub(crate) fn window_number_digits(query: &str) -> Option<&str> {
    let query = query.trim_matches(' ');
    let digits = query.strip_prefix('#').unwrap_or(query);
    if !digits.is_empty() && digits.chars().all(|c| c.is_ascii_digit()) {
        Some(digits)
    } else {
        None
    }
}

pub(crate) fn parse_positive_id(digits: &str) -> Option<i64> {
    if digits.len() > MAX_WINDOW_DIGITS {
        return None;
    }
    digits.parse::<i64>().ok().filter(|id| *id > 0)
}

pub(crate) fn strip_session_prefix(needle: &str) -> (&str, bool) {
    let trimmed = needle.strip_prefix('#').unwrap_or(needle);
    for prefix in [
        "session-",
        "session:",
        "sid:",
        "id:",
        "pi:",
        "claude:",
        "codex:",
        "agy:",
        "agy-",
        "nodecode:",
    ] {
        if let Some(rest) = trimmed.strip_prefix(prefix) {
            return (rest, true);
        }
    }
    (needle, false)
}

pub(crate) fn compact_query_tail(query: &str, max_chars: usize) -> String {
    let count = query.chars().count();
    if count <= max_chars {
        return query.to_owned();
    }
    let tail: String = query.chars().skip(count - (max_chars - 1)).collect();
    format!("…{tail}")
}

impl ParsedQuery {
    /// Show the actual ID fragment that satisfied this term (including an originally
    /// hyphenated ID). A later prefix outranks an earlier substring, as in single-term search.
    pub(crate) fn session_preview(&self, ids: &[String]) -> Option<String> {
        if self.session_explicit && self.session_stripped.is_empty() {
            return ids.first().map(|id| id_excerpt(id, 0));
        }
        if !self.session_can_prefix && !self.session_can_substring {
            return None;
        }
        let mut substring = None;
        for id in ids {
            let lower = id.to_lowercase();
            let compact = lower.replace('-', "");
            if self.session_can_prefix
                && (lower.starts_with(&self.session_stripped)
                    || compact.starts_with(&self.session_compact))
            {
                return Some(id_excerpt(id, 0));
            }
            if self.session_can_substring && substring.is_none() {
                // Map the normalized match position back into the original string before
                // truncating. Unicode lowercase expansions or removed hyphens change offsets.
                let hit = lower
                    .find(&self.session_stripped)
                    .map(|i| (lower[..i].chars().count(), false))
                    .or_else(|| {
                        compact
                            .find(&self.session_compact)
                            .map(|i| (compact[..i].chars().count(), true))
                    });
                if let Some((prefix_len, omit_hyphens)) = hit {
                    let start = id
                        .chars()
                        .enumerate()
                        .flat_map(|(idx, c)| {
                            c.to_lowercase()
                                .filter(move |v| !omit_hyphens || *v != '-')
                                .map(move |_| idx)
                        })
                        .nth(prefix_len)
                        .unwrap_or(0);
                    substring = Some((id, start));
                }
            }
        }
        substring.map(|(id, start)| id_excerpt(id, start))
    }
}

fn id_excerpt(id: &str, match_start: usize) -> String {
    if id.chars().take(19).count() <= 18 {
        return id.to_owned();
    }
    let start = if match_start > 8 { match_start - 2 } else { 0 };
    let mut chars = id.chars().skip(start);
    let excerpt: String = chars.by_ref().take(16).collect();
    format!(
        "{}{excerpt}{}",
        if start > 0 { "…" } else { "" },
        if chars.next().is_some() { "…" } else { "" }
    )
}
