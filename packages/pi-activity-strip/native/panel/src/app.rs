mod cards;
mod dispatch;
mod engagement;
mod policy;
use policy::*;

use crate::card_view::CardView;
use crate::directory_view::{
    DirectoryView, JumpChoice, is_query_char, jump_choice_with_selection, push_query_char,
    step_selection,
};
use crate::hints;
use crate::hover_keyboard::{HoverKeyboard, monotonic_ms};
use crate::interaction::{
    HideAnchor, InteractionLifetime, PointerAnchor, accepts_pointer, is_stationary_reentry,
    surface_state,
};
use crate::protocol::{Card, ViewMessage, WindowEntry, demo_view, emit, emit_error, emit_ready};
use crate::runtime::{apply_theme, duplicate_labels, install_css, now_ms, start_input_reader};
use gtk4_layer_shell::{Edge, KeyboardMode, Layer, LayerShell};
use relm4::gtk;
use relm4::gtk::gdk;
use relm4::gtk::glib;
use relm4::gtk::prelude::*;
use relm4::{Component, ComponentParts, ComponentSender};
use serde_json::json;
use std::cell::Cell;
use std::collections::HashMap;
use std::rc::Rc;
use std::time::Duration;

const COMPACT_HEIGHT: i32 = 84;
/// The ribbon sits on the same rhythm as tiled windows, so it reads as one of them rather than as
/// a bar bolted to the top edge. Matches `gaps` in the compositor's layout.
const OUTER_MARGIN: i32 = 8;
const ORDER_REFRESH_MS: i64 = 15_000;
const BRAND_WIDTH: i32 = 196;

pub struct AppInit {
    pub demo: bool,
    pub click_through: bool,
}

pub struct App {
    cards: HashMap<String, CardView>,
    data: HashMap<String, Card>,
    order: Vec<String>,
    focused_card_id: Option<String>,
    /// The card under the pointer. One at most: a pointer is in one place, and the card it
    /// entered last is the one it is on, whatever order GTK delivers the old card's leave in.
    hovered: Option<String>,
    /// The compositor shortcut that enters keyboard mode, for the progressive hints.
    hotkey: Option<String>,
    /// Niri focus moved while the operator's hand was on the ribbon; follow it once they leave.
    scroll_deferred: bool,
    keyboard_focused: Option<String>,
    /// Explicit/manual keyboard mode; hover must NOT inherit its arrow or unlisted-window powers.
    keyboard_active: bool,
    hover_keyboard: HoverKeyboard,
    /// Set when the panel hides with the pointer inside; consumed by the next body entry.
    pointer_anchor: Option<HideAnchor>,
    hover_capture: Rc<Cell<bool>>,
    interaction_epoch: u64,
    open_card_id: Option<String>,
    revision: u64,
    visible: bool,
    next_order_refresh_at: i64,
    collapse_generation: u64,
    interactive: bool,
    directory: DirectoryView,
    windows: Vec<WindowEntry>,
    directory_open: bool,
    directory_hovered: bool,
    /// The pointer is over the brand column: it expands the ribbon like a card does, showing the
    /// list at full height.
    brand_hovered: bool,
    /// Counts brand hover changes, so a leave only collapses if the pointer did not come back
    /// (or land on a card) within the collapse grace.
    brand_generation: u64,
    /// Counts list openings, so a jump or activation result only acts on the list that asked.
    directory_session: u64,
    pending_request: Option<PendingRequest>,
    lifetime: InteractionLifetime,
    pointer: gtk::EventControllerMotion,
    brand_pointer: gtk::EventControllerMotion,
    keyboard_request: u64,
    /// GTK activity alone is never permission to expand or capture keys.
    window_active: bool,
    query: String,
    /// Card chosen via ↑/↓ after typing a query; cleared whenever the query changes or closes.
    directory_selected: crate::directory_cursor::Cursor<String>,
    /// Read by the window's key controller: which keys belong to the window list right now.
    key_capture: Rc<Cell<KeyCapture>>,
}

/// Keys the window list takes before any card sees them.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum KeyCapture {
    None,
    /// Keyboard mode on the cards: a typed name or number character opens the list; Enter and
    /// Escape stay with the cards.
    Digits,
    /// The list is open with nothing typed: digits, Backspace and Escape are its own; Enter still
    /// reaches the focused card.
    List,
    /// The list is open with digits typed: Enter jumps.
    ListTyped,
}

/// What the open list asked the controller for, so only that answer acts on it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PendingRequest {
    session: u64,
    target: RequestTarget,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum RequestTarget {
    Card(String),
    Window(i64),
}

#[derive(Debug)]
pub enum DirectoryKey {
    /// A letter, digit, `-`, `_`, `.`, `#` or `:` of a name, window #, AK ref or session id.
    Char(char),
    /// Move selection up (`-1`) or down (`+1`) through filtered matches after searching.
    Move(i32),
    Backspace,
    Enter,
    Escape,
}

#[derive(Debug)]
pub enum AppMsg {
    View(ViewMessage),
    Theme(String),
    Tick,
    Hover(String, bool),
    Focus(String, bool),
    Navigate(String, i32, bool),
    Activate(String),
    ActivationResult(String, bool, String),
    FocusStrip(u64, u64),
    HoverGrant(u64, u64, u64),
    HoverDenied(u64),
    HoverInterrupt,
    PointerIntent,
    Collapse,
    CollapseIf(u64),
    WindowActive(bool),
    ParentGone,
    InputError(String),
    DirectoryHover(bool),
    BrandHover(bool),
    BrandSettle(u64),
    DirectoryKey(DirectoryKey),
    DirectoryActivate(String),
    JumpResult(i64, bool, String),
}

#[relm4::component(pub)]
impl Component for App {
    type Init = AppInit;
    type Input = AppMsg;
    type Output = ();
    type CommandOutput = ();

    view! {
        root = gtk::Window {
            set_title: Some("Pi Activity Strip"),
            set_decorated: false,
            set_resizable: true,
            set_default_size: (1, COMPACT_HEIGHT),
            set_visible: false,

            #[name = "body"]
            gtk::Box {
                add_css_class: "band",
                set_orientation: gtk::Orientation::Horizontal,
                set_spacing: 0,

                // "You are here": the project and folder of the focused window. The labels fill a
                // fixed width instead of sizing it, so moving focus never shifts the cards beside it.
                #[name = "brand"]
                gtk::Box {
                    add_css_class: "brand",
                    set_orientation: gtk::Orientation::Vertical,
                    set_width_request: BRAND_WIDTH,
                    // Set explicitly so the window list's expanding rows cannot widen the brand
                    // and push the cards aside.
                    set_hexpand: false,
                    set_valign: gtk::Align::Center,

                    #[name = "eyebrow"]
                    gtk::Label {
                        add_css_class: "brand-eyebrow",
                        set_label: "π ACTIVITY",
                        set_halign: gtk::Align::Fill,
                        set_xalign: 0.0,
                        set_ellipsize: gtk::pango::EllipsizeMode::End,
                        set_max_width_chars: 1,
                    },
                    #[name = "title"]
                    gtk::Label {
                        add_css_class: "brand-title",
                        set_label: "Sessions",
                        set_halign: gtk::Align::Fill,
                        set_xalign: 0.0,
                        set_ellipsize: gtk::pango::EllipsizeMode::End,
                        set_max_width_chars: 1,
                    },
                    // Ellipsized at the start: the deepest folder is the part that tells you where you are.
                    #[name = "meta"]
                    gtk::Label {
                        add_css_class: "meta",
                        set_label: "Waiting for sessions…",
                        set_halign: gtk::Align::Fill,
                        set_xalign: 0.0,
                        set_ellipsize: gtk::pango::EllipsizeMode::Start,
                        set_max_width_chars: 1,
                    },
                },

                #[name = "scroller"]
                gtk::ScrolledWindow {
                    add_css_class: "cards-panel",
                    set_hexpand: true,
                    set_vexpand: true,
                    set_policy: (gtk::PolicyType::Automatic, gtk::PolicyType::Never),
                    #[name = "cards_box"]
                    gtk::Box {
                        set_orientation: gtk::Orientation::Horizontal,
                        set_spacing: 8,
                        set_halign: gtk::Align::Start,
                        set_valign: gtk::Align::Center,
                        set_margin_top: 8,
                        set_margin_bottom: 8,
                    }
                }
            }
        }
    }

    fn init(
        init: Self::Init,
        root: Self::Root,
        sender: ComponentSender<Self>,
    ) -> ComponentParts<Self> {
        install_css();
        if !gtk4_layer_shell::is_supported() {
            emit_error("Wayland compositor does not support wlr-layer-shell.");
            std::process::exit(1);
        }
        root.init_layer_shell();
        root.set_namespace(Some("pi-activity-strip"));
        root.set_layer(Layer::Top);
        root.set_anchor(Edge::Top, true);
        root.set_anchor(Edge::Left, true);
        root.set_anchor(Edge::Right, true);
        root.set_margin(Edge::Top, OUTER_MARGIN);
        root.set_margin(Edge::Left, OUTER_MARGIN);
        root.set_margin(Edge::Right, OUTER_MARGIN);
        root.set_exclusive_zone(-1);
        root.set_keyboard_mode(KeyboardMode::None);
        if init.click_through {
            root.connect_realize(|window| {
                if let Some(surface) = window.surface() {
                    surface.set_input_region(Some(&gtk::cairo::Region::create()));
                }
            });
        }

        let tx = sender.input_sender().clone();
        root.connect_is_active_notify(move |window| {
            let _ = tx.send(AppMsg::WindowActive(window.is_active()));
        });

        let directory = DirectoryView::new(sender.input_sender());
        let key_capture = Rc::new(Cell::new(KeyCapture::None));
        let hover_capture = Rc::new(Cell::new(false));
        let hover = gtk::EventControllerMotion::new();
        let brand_hover = gtk::EventControllerMotion::new();
        let model = App {
            cards: HashMap::new(),
            data: HashMap::new(),
            order: Vec::new(),
            focused_card_id: None,
            hovered: None,
            hotkey: None,
            scroll_deferred: false,
            keyboard_focused: None,
            keyboard_active: false,
            hover_keyboard: HoverKeyboard::default(),
            pointer_anchor: None,
            hover_capture: Rc::clone(&hover_capture),
            interaction_epoch: 0,
            open_card_id: None,
            revision: 0,
            visible: false,
            next_order_refresh_at: 0,
            collapse_generation: 0,
            interactive: !init.click_through,
            directory,
            windows: Vec::new(),
            directory_open: false,
            directory_hovered: false,
            brand_hovered: false,
            brand_generation: 0,
            directory_session: 0,
            pending_request: None,
            lifetime: InteractionLifetime::default(),
            pointer: hover.clone(),
            brand_pointer: brand_hover.clone(),
            keyboard_request: 0,
            window_active: false,
            query: String::new(),
            directory_selected: Default::default(),
            key_capture: Rc::clone(&key_capture),
        };
        let widgets = view_output!();
        widgets.body.set_can_target(!init.click_through);
        // GTK's viewport scrolls whatever takes focus into view. Focus on this panel only routes
        // keys, so a hover grab must never move the row under a stationary pointer; the row
        // scrolls only where the code below asks it to.
        if let Some(viewport) = widgets.scroller.child().and_downcast::<gtk::Viewport>() {
            viewport.set_scroll_to_focus(false);
        }
        // A key-routing focus target that is not a card, for a hover grab with no card under the
        // pointer: focusing a card there would draw its focus ring on a card nobody pointed at.
        widgets.body.set_focusable(true);
        widgets.body.set_focus_on_click(false);
        widgets.brand.append(&model.directory.root);

        // The body is ONE region (including brand, cards and directory). Entry requests controller
        // permission; child crossings do not drop/regrab ownership.
        let tx = sender.input_sender().clone();
        hover.connect_enter(move |_, _, _| {
            let _ = tx.send(AppMsg::DirectoryHover(true));
        });
        let tx = sender.input_sender().clone();
        hover.connect_leave(move |_| {
            let _ = tx.send(AppMsg::DirectoryHover(false));
        });
        widgets.body.add_controller(hover);
        let click = gtk::GestureClick::new();
        click.set_propagation_phase(gtk::PropagationPhase::Capture);
        let tx = sender.input_sender().clone();
        click.connect_pressed(move |_, _, _, _| {
            let _ = tx.send(AppMsg::PointerIntent);
        });
        widgets.body.add_controller(click);

        let tx = sender.input_sender().clone();
        brand_hover.connect_enter(move |_, _, _| {
            let _ = tx.send(AppMsg::BrandHover(true));
        });
        let tx = sender.input_sender().clone();
        brand_hover.connect_leave(move |_| {
            let _ = tx.send(AppMsg::BrandHover(false));
        });
        widgets.brand.add_controller(brand_hover);

        // Captured before any card sees it, and only while the list (or keyboard mode) is live:
        // see `directory_key` for which keys belong to the list in which state.
        let keys = gtk::EventControllerKey::new();
        keys.set_propagation_phase(gtk::PropagationPhase::Capture);
        let tx = sender.input_sender().clone();
        keys.connect_key_pressed(move |_, key, _, modifiers| {
            let chord = is_chord(modifiers);
            let message = match directory_key(key_capture.get(), key, chord) {
                Some(message) => message,
                None => {
                    if hover_capture.get() && !is_typing_modifier(key) {
                        // Interrupting keys release hover; they are NOT replayed or injected into
                        // the underlying application. Subsequent typing belongs to that app.
                        let _ = tx.send(AppMsg::HoverInterrupt);
                        return glib::Propagation::Stop;
                    }
                    return glib::Propagation::Proceed;
                }
            };
            let _ = tx.send(AppMsg::DirectoryKey(message));
            glib::Propagation::Stop
        });
        widgets.root.add_controller(keys);

        let tick_tx = sender.input_sender().clone();
        let _tick_source = glib::timeout_add_seconds_local(1, move || {
            let _ = tick_tx.send(AppMsg::Tick);
            glib::ControlFlow::Continue
        });
        #[cfg(test)]
        gui_tests::configure_tick_source(_tick_source);

        if init.demo {
            let _ = sender.input_sender().send(AppMsg::View(demo_view()));
        } else {
            start_input_reader(sender.input_sender().clone());
        }
        emit_ready();
        ComponentParts { model, widgets }
    }

    fn update_with_view(
        &mut self,
        widgets: &mut Self::Widgets,
        message: Self::Input,
        sender: ComponentSender<Self>,
        root: &Self::Root,
    ) {
        self.dispatch(widgets, message, sender, root);
    }
}

#[cfg(test)]
#[path = "app_gui_tests.rs"]
mod gui_tests;

#[cfg(test)]
mod tests;
