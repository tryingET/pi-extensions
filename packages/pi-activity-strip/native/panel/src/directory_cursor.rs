//! An invalidated explicit choice must never turn back into permission to jump.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) enum Cursor<T> {
    #[default]
    Automatic,
    Card(T),
    Revoked,
}

impl<T> From<Option<T>> for Cursor<T> {
    fn from(id: Option<T>) -> Self {
        id.map_or(Self::Automatic, Self::Card)
    }
}

impl Cursor<String> {
    pub fn borrowed(&self) -> Cursor<&str> {
        match self {
            Self::Automatic => Cursor::Automatic,
            Self::Card(id) => Cursor::Card(id),
            Self::Revoked => Cursor::Revoked,
        }
    }
    pub fn observe(&mut self, target_available: bool) {
        if !target_available && matches!(self, Self::Card(_)) {
            *self = Self::Revoked;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::Cursor;
    #[test]
    fn only_a_new_operator_choice_rearms_a_retired_cursor() {
        let mut cursor = Cursor::Card("tab".to_owned());
        cursor.observe(true);
        assert_eq!(cursor.borrowed(), Cursor::Card("tab"));
        cursor.observe(false);
        cursor.observe(true);
        assert_eq!(cursor.borrowed(), Cursor::Revoked);
    }
}
