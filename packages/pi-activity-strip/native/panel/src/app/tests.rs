use super::{
    BrandCounts, DirectoryKey, KeyCapture, PendingRequest, RequestTarget, answers_request,
    brand_text, directory_key, engaged_card_id, move_order_item, navigation_target, scroll_to_show,
    short_path,
};
use crate::protocol::Card;
use relm4::gtk::gdk;

fn counts() -> BrandCounts {
    BrandCounts {
        active: 2,
        settled: 3,
    }
}

#[test]
fn the_focused_card_scrolls_into_view_with_the_least_movement() {
    // Row viewport 0..1000.
    assert_eq!(
        scroll_to_show(0.0, 1000.0, 200.0, 440.0),
        0.0,
        "already visible"
    );
    assert_eq!(
        scroll_to_show(0.0, 1000.0, 1500.0, 1740.0),
        740.0,
        "right of view"
    );
    assert_eq!(
        scroll_to_show(800.0, 1000.0, 300.0, 540.0),
        300.0,
        "left of view"
    );
    assert_eq!(
        scroll_to_show(0.0, 200.0, 500.0, 740.0),
        500.0,
        "wider than the view: its start wins"
    );
}

#[test]
fn only_the_answer_to_what_the_open_list_asked_acts_on_it() {
    let pending = PendingRequest {
        session: 3,
        target: RequestTarget::Window(43),
    };
    assert!(answers_request(
        Some(&pending),
        3,
        &RequestTarget::Window(43)
    ));
    assert!(
        !answers_request(Some(&pending), 3, &RequestTarget::Window(44)),
        "an earlier jump to another number"
    );
    assert!(
        !answers_request(Some(&pending), 3, &RequestTarget::Card("card-a".into())),
        "a card's own activation"
    );
    assert!(
        !answers_request(Some(&pending), 4, &RequestTarget::Window(43)),
        "a list opened again since"
    );
    assert!(!answers_request(None, 3, &RequestTarget::Window(43)));
}

#[test]
fn only_ctrl_alt_super_make_a_chord_and_bare_modifiers_are_not_typing() {
    assert!(super::is_typing_modifier(gdk::Key::Shift_L));
    assert!(super::is_typing_modifier(gdk::Key::Shift_R));
    assert!(!super::is_typing_modifier(gdk::Key::Control_L));
    assert!(super::is_chord(gdk::ModifierType::CONTROL_MASK));
    assert!(super::is_chord(gdk::ModifierType::SUPER_MASK));
    assert!(
        !super::is_chord(gdk::ModifierType::SHIFT_MASK),
        "Shift types capitals"
    );
}

#[test]
fn the_window_list_takes_keys_only_while_they_belong_to_it() {
    let key = |capture, key| format!("{:?}", directory_key(capture, key, false));
    assert_eq!(
        format!("{:?}", directory_key(KeyCapture::List, gdk::Key::c, true)),
        "None",
        "Ctrl+C is a shortcut, not a search for c"
    );
    assert_eq!(key(KeyCapture::None, gdk::Key::_4), "None");
    // Keyboard mode on the cards: a digit opens the list, Enter and Escape stay with the cards.
    assert_eq!(key(KeyCapture::Digits, gdk::Key::_4), "Some(Char('4'))");
    assert_eq!(
        key(KeyCapture::Digits, gdk::Key::e),
        "Some(Char('e'))",
        "a letter starts a name search"
    );
    assert_eq!(key(KeyCapture::Digits, gdk::Key::Return), "None");
    assert_eq!(key(KeyCapture::Digits, gdk::Key::Escape), "None");
    assert_eq!(key(KeyCapture::List, gdk::Key::KP_7), "Some(Char('7'))");
    assert_eq!(key(KeyCapture::List, gdk::Key::minus), "Some(Char('-'))");
    assert_eq!(
        key(KeyCapture::List, gdk::Key::space),
        "None",
        "space cannot start a search"
    );
    assert_eq!(
        key(KeyCapture::List, gdk::Key::Return),
        "None",
        "with nothing typed, Enter still reaches the focused card"
    );
    assert_eq!(
        key(KeyCapture::List, gdk::Key::Down),
        "None",
        "with nothing typed, arrows stay outside the directory list"
    );
    assert_eq!(key(KeyCapture::List, gdk::Key::Up), "None");
    assert_eq!(key(KeyCapture::ListTyped, gdk::Key::Return), "Some(Enter)");
    assert_eq!(key(KeyCapture::Digits, gdk::Key::space), "None");
    assert_eq!(
        key(KeyCapture::ListTyped, gdk::Key::space),
        "Some(Char(' '))"
    );
    assert_eq!(key(KeyCapture::ListTyped, gdk::Key::Down), "Some(Move(1))");
    assert_eq!(key(KeyCapture::ListTyped, gdk::Key::Up), "Some(Move(-1))");
    assert_eq!(key(KeyCapture::ListTyped, gdk::Key::Left), "None");
    assert_eq!(key(KeyCapture::ListTyped, gdk::Key::Right), "None");
    assert_eq!(
        key(KeyCapture::List, gdk::Key::BackSpace),
        "Some(Backspace)"
    );
    assert_eq!(key(KeyCapture::List, gdk::Key::Escape), "Some(Escape)");
    assert_eq!(key(KeyCapture::None, gdk::Key::a), "None");
    assert!(matches!(
        directory_key(KeyCapture::ListTyped, gdk::Key::KP_Enter, false),
        Some(DirectoryKey::Enter)
    ));
}

#[test]
fn brand_names_the_focused_windows_project_and_folder() {
    let card: Card = serde_json::from_value(serde_json::json!({
        "repoLabel": "pi-activity-strip",
        "cwd": "/home/op/ai-society/softwareco/owned/pi-extensions/packages/pi-activity-strip"
    }))
    .expect("card");
    let brand = brand_text(Some(&card), &counts(), "/home/op");
    assert_eq!(brand.title, "pi-activity-strip");
    assert_eq!(
        brand.meta,
        "~/ai-society/softwareco/owned/pi-extensions/packages/pi-activity-strip"
    );
    assert_eq!(brand.eyebrow, "π 2 ACTIVE · 3 SETTLED");
}

#[test]
fn brand_falls_back_to_counts_without_a_focused_window() {
    let brand = brand_text(None, &counts(), "/home/op");
    assert_eq!(brand.title, "Sessions");
    assert_eq!(brand.meta, "2 active · 3 settled");

    let unlabelled: Card = serde_json::from_value(serde_json::json!({})).expect("card");
    assert_eq!(
        brand_text(Some(&unlabelled), &counts(), "/home/op").title,
        "Sessions"
    );
}

#[test]
fn short_path_abbreviates_only_the_whole_home_directory() {
    assert_eq!(short_path("/home/op/repo", "/home/op"), "~/repo");
    assert_eq!(short_path("/home/op", "/home/op/"), "~");
    assert_eq!(
        short_path("/home/operator/repo", "/home/op"),
        "/home/operator/repo"
    );
    assert_eq!(short_path("/srv/repo", ""), "/srv/repo");
}

#[test]
fn stale_gtk_focus_does_not_retain_expansion_outside_keyboard_mode() {
    let focused = Some("card-a".to_owned());
    assert_eq!(engaged_card_id(&None, false, &focused), None);
    assert_eq!(engaged_card_id(&None, true, &focused), focused);
}

#[test]
fn pointer_hover_retains_expansion_without_keyboard_mode() {
    let hovered = Some("card-a".to_owned());
    assert_eq!(
        engaged_card_id(&hovered, false, &Some("card-b".to_owned())),
        Some("card-a".to_owned())
    );
}

#[test]
fn explicit_keyboard_mode_takes_precedence_over_pointer_hover() {
    let hovered = Some("card-a".to_owned());
    assert_eq!(
        engaged_card_id(&hovered, true, &Some("card-b".to_owned())),
        Some("card-b".to_owned())
    );
}

#[test]
fn keyboard_navigation_wraps_in_both_directions() {
    assert_eq!(navigation_target(0, -1, 4), Some(3));
    assert_eq!(navigation_target(3, 1, 4), Some(0));
    assert_eq!(navigation_target(1, 1, 4), Some(2));
    assert_eq!(navigation_target(0, 1, 0), None);
}

#[test]
fn wrapped_manual_movement_relocates_instead_of_swapping_endpoints() {
    let mut order = vec!["a".into(), "b".into(), "c".into(), "d".into()];
    move_order_item(&mut order, 0, 3);
    assert_eq!(order, ["b", "c", "d", "a"]);
    move_order_item(&mut order, 3, 0);
    assert_eq!(order, ["a", "b", "c", "d"]);
}

#[test]
fn space_keys_are_separators_not_search_starters() {
    for key in [gdk::Key::space, gdk::Key::KP_Space] {
        for capture in [KeyCapture::Digits, KeyCapture::List] {
            assert!(
                directory_key(capture, key, false).is_none(),
                "{capture:?}: {key:?} started a search"
            );
        }
        assert!(matches!(
            directory_key(KeyCapture::ListTyped, key, false),
            Some(DirectoryKey::Char(' '))
        ));
    }
}

#[test]
fn unmatched_arrows_neither_grant_nor_revoke_enter_authority() {
    use crate::directory_cursor::Cursor;
    use crate::directory_search::{JumpChoice, jump_choice_with_selection};
    let number = "9317";
    for (explicit, mut cursor, expected) in [
        (true, Cursor::Automatic, Some(JumpChoice::Window(9317))),
        (false, Cursor::Automatic, None),
        (true, Cursor::Revoked, None),
    ] {
        let original = cursor.clone();
        for direction in [-1, 1] {
            assert!(!super::move_directory_cursor(
                &[],
                number,
                explicit,
                &mut cursor,
                direction
            ));
            assert_eq!(
                jump_choice_with_selection(&[], number, explicit, cursor.borrowed()),
                expected
            );
            assert_eq!(cursor, original);
        }
    }
}
