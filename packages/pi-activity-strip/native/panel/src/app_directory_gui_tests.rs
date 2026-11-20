//! End-to-end from virtual Wayland key events to GTK rows and the actual activate message.
//! No live discovery, controller, agent, or host compositor participates.
use super::*;
use crate::protocol::AkTask;

fn fixture_row(i: i64) -> WindowEntry {
    WindowEntry {
        card_id: format!("fixture-tab-{i:02}"),
        label: format!("project-{i:02}"),
        // Distinct tabs can have one window number. Activation must retain the chosen card ID.
        window_id: 100,
        workspace_id: Some(101),
        workspace_idx: Some(1),
        workspace_name: None,
        hidden_tab: i != 0,
        current: i == 0,
        session_ids: vec![format!("private-fixture-{i:02}")],
        ak_tasks: vec![AkTask {
            id: 8924,
            title: "Directory fixture".into(),
            state: "active".into(),
        }],
    }
}

fn match_subtitle(row: &gtk::Widget) -> String {
    let body = row.downcast_ref::<gtk::Button>().unwrap().child().unwrap();
    let label = body.last_child().unwrap().downcast::<gtk::Label>().unwrap();
    assert!(label.has_css_class("directory-match"));
    label.text().to_string()
}

pub(super) fn run() {
    assert_isolated_gui();
    gtk::init().unwrap();
    let app = App::builder()
        .launch(AppInit {
            demo: true,
            click_through: false,
        })
        .detach();
    let root = app.widget();
    let mut view = demo_view();
    view.windows = (0..32).map(fixture_row).collect();
    view.revision += 1;
    app.emit(AppMsg::View(view.clone()));
    pump_until(
        || root.is_mapped() && app.model().revision == view.revision,
        "fixture maps",
    );
    app.emit(AppMsg::FocusStrip(41, view.interaction_epoch));
    pump_until(
        || root.is_active() && app.model().keyboard_active,
        "exclusive input admitted",
    );

    type_keys(&["ak8924"]);
    pump_until(
        || app.model().query == "ak8924" && app.model().directory.root.is_mapped(),
        "AK query received",
    );
    let rows = || app.model().directory.row_widgets();
    let first = rows();
    assert_eq!(first.len(), 32);
    assert!(match_subtitle(&first[0]).contains("AK8924"));
    assert!(first[0].has_css_class("chosen"));
    let scroller = app
        .model()
        .directory
        .root
        .last_child()
        .unwrap()
        .downcast::<gtk::ScrolledWindow>()
        .unwrap();
    let adjustment = scroller.vadjustment();
    pump_until(
        || adjustment.page_size() > 0. && adjustment.upper() > 3. * adjustment.page_size(),
        "real overflow",
    );
    let initial_offset = adjustment.value();
    // Up wraps to the last result; Down wraps to the first. Both edges must be fully visible,
    // not merely styled as chosen somewhere in a clipped list.
    for (key, idx) in [("Up", 31), ("Down", 0)] {
        type_keys(&["-k", key]);
        pump();
        assert!(rows()[idx].has_css_class("chosen"));
        let row = &first[idx];
        let content = row.parent().unwrap();
        let origin = row
            .compute_point(&content, &gtk::graphene::Point::new(0., 0.))
            .unwrap();
        let top = f64::from(origin.y());
        let bottom = top + f64::from(row.height());
        assert!(
            row.height() > 0
                && top >= adjustment.value() - 1.
                && bottom <= adjustment.value() + adjustment.page_size() + 1.,
            "selected row {idx} is clipped"
        );
        if idx == 31 {
            let offset = adjustment.value();
            assert!(offset > initial_offset + 1.);
            view.windows[0].current = false;
            view.windows[1].current = true;
            view.revision += 1;
            app.emit(AppMsg::View(view.clone()));
            pump();
            assert_eq!(app.model().revision, view.revision);
            assert_eq!(rows(), first, "a focus-only tick replaced GTK rows");
            assert!(first[1].has_css_class("current") && first[31].has_css_class("chosen"));
            assert!(
                (adjustment.value() - offset).abs() < 0.5,
                "focus-only tick moved scroll"
            );
        }
    }
    // Operator deliberately chose tab 01; its disappearance must not redirect Enter to tab 00.
    type_keys(&["-k", "Down"]);
    pump();
    assert!(rows()[1].has_css_class("chosen"));
    let retired = view.windows.remove(1);
    view.revision += 1;
    app.emit(AppMsg::View(view.clone()));
    pump();
    assert_eq!(app.model().revision, view.revision);
    // A later tick can advertise the same id again: only the operator can re-arm Enter.
    view.windows.push(retired);
    view.revision += 1;
    app.emit(AppMsg::View(view.clone()));
    pump();
    assert!(!rows().iter().any(|row| row.has_css_class("chosen")));
    type_keys(&["-k", "Return"]);
    pump();
    assert!(
        app.model().keyboard_active && app.model().query == "ak8924",
        "lost manual selection must not activate a replacement"
    );
    type_keys(&["-k", "Escape"]);
    pump_until(|| !app.model().owns_keyboard(), "Escape releases input");

    app.emit(AppMsg::FocusStrip(42, view.interaction_epoch));
    pump_until(
        || root.is_active() && app.model().keyboard_active,
        "second explicit input admitted",
    );
    type_keys(&["sid:private-fixture"]);
    pump_until(
        || app.model().query == "sid:private-fixture",
        "session query received",
    );
    assert_eq!(rows().len(), 32);
    assert!(match_subtitle(&rows()[0]).contains("private-fixture"));
    type_keys(&["-k", "Down"]);
    pump();
    assert!(rows()[1].has_css_class("chosen"));
    // Reorder between selection and Enter. The runner checks *actual stdout NDJSON* for exactly
    // one action across both Enter presses: activate fixture-tab-02, never window #100 or tab 00.
    view.windows.swap(1, 29);
    view.revision += 1;
    app.emit(AppMsg::View(view.clone()));
    pump();
    let moved = rows()[29].clone();
    assert!(moved.has_css_class("chosen"));
    let top = f64::from(
        moved
            .compute_point(&moved.parent().unwrap(), &gtk::graphene::Point::new(0., 0.))
            .unwrap()
            .y(),
    );
    assert!(
        top >= adjustment.value() - 1.
            && top + f64::from(moved.height()) <= adjustment.value() + adjustment.page_size() + 1.,
        "publisher moved chosen row outside viewport"
    );
    type_keys(&["-k", "Return"]);
    pump_until(
        || !app.model().owns_keyboard() && root.keyboard_mode() == KeyboardMode::None,
        "activation releases input",
    );
    root.close();
    drop(app);
    pump();
}
