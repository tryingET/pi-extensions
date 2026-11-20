//! GTK widget lifecycle: construct the card, update it in place and announce activation.

#[cfg(test)]
mod tests;
mod text;

use self::text::{
    ak_accessible_note, ak_chip_class, ak_chip_text, ak_chip_tooltip, ak_folded_count,
    ak_inspector_text, display_repo, duration, pid_row, state_class, state_label, text_or,
    window_chip_text, window_note, window_row,
};
use crate::app::AppMsg;
use crate::protocol::Card;
use relm4::Sender;
use relm4::gtk;
use relm4::gtk::gdk;
use relm4::gtk::glib;
use relm4::gtk::prelude::*;
use std::cell::Cell;
use std::rc::Rc;

/// Rendered AK chips per card. The controller sends live-claim buttons first, then state badges;
/// the card shows the first and folds the rest into the `+N` count. Nothing else in the footer
/// shrinks, so this bound and the bounded timers are what hold the card at its width. The
/// inspector still lists every reference.
const AK_CHIP_SLOTS: usize = 1;

pub struct CardView {
    pub root: gtk::Button,
    pub motion: gtk::EventControllerMotion,
    phase: gtk::Label,
    repo: gtk::Label,
    state: gtk::Label,
    window: gtk::Label,
    tool: gtk::Label,
    elapsed: gtk::Label,
    detail: gtk::Label,
    prompt: gtk::Label,
    reply: gtk::Label,
    path: gtk::Label,
    pid: gtk::Label,
    window_detail: gtk::Label,
    agent: gtk::Label,
    task: gtk::Label,
    activation: gtk::Label,
    inspector: gtk::Grid,
    ak_row: gtk::Box,
    ak_chips: Vec<gtk::Label>,
    ak_clickable: Vec<Rc<Cell<bool>>>,
    ak_overflow: gtk::Label,
}

impl CardView {
    pub fn new(id: &str, sender: &Sender<AppMsg>) -> Self {
        let root = gtk::Button::new();
        root.add_css_class("card");
        root.set_focusable(true);
        root.set_can_focus(true);
        root.set_width_request(224);
        root.set_height_request(60);

        let content = gtk::Box::new(gtk::Orientation::Vertical, 0);
        let header = gtk::Box::new(gtk::Orientation::Horizontal, 8);
        let label_box = gtk::Box::new(gtk::Orientation::Vertical, 3);
        label_box.set_hexpand(true);
        let repo = label("card-repo", gtk::Align::Start);
        let phase = label("card-phase", gtk::Align::Start);
        label_box.append(&repo);
        label_box.append(&phase);
        let state = label("card-state", gtk::Align::End);
        header.append(&label_box);
        header.append(&state);

        let footer = gtk::Box::new(gtk::Orientation::Horizontal, 8);
        footer.set_margin_top(5);
        // The Niri window id, so a window an agent or tool names by id can be found on the ribbon.
        // It leads the footer so it sits at the same place on every card and costs the title nothing.
        let window = label("card-window", gtk::Align::Start);
        window.set_ellipsize(relm4::gtk::pango::EllipsizeMode::None);
        window.set_visible(false);
        // AK references ride in the footer as bare task numbers: the header belongs to the folder
        // name, which is what tells cards apart. The titles live in each chip's tooltip.
        let ak_row = gtk::Box::new(gtk::Orientation::Horizontal, 3);
        ak_row.set_valign(gtk::Align::Center);
        ak_row.set_visible(false);
        let tool = label("card-tool", gtk::Align::Start);
        tool.set_hexpand(true);
        let elapsed = label("card-elapsed", gtk::Align::End);
        // The window id and timers are never cut: the tool name gives way to the AK chips first.
        elapsed.set_ellipsize(relm4::gtk::pango::EllipsizeMode::None);
        footer.append(&window);
        footer.append(&ak_row);
        footer.append(&tool);
        footer.append(&elapsed);

        let inspector = gtk::Grid::new();
        inspector.add_css_class("inspector");
        inspector.set_row_spacing(6);
        inspector.set_column_spacing(8);
        inspector.set_margin_top(10);
        inspector.set_visible(false);
        let detail = inspector_row(&inspector, 0, "detail");
        let prompt = inspector_row(&inspector, 1, "prompt");
        let reply = inspector_row(&inspector, 2, "reply");
        let path = inspector_row(&inspector, 3, "path");
        let pid = inspector_row(&inspector, 4, "pid");
        let window_detail = inspector_row(&inspector, 5, "window");
        // Always one short line; a wrapping label would reserve a second line of height for it.
        window_detail.set_wrap(false);
        window_detail.set_lines(-1);
        let agent = inspector_row(&inspector, 6, "agent");
        let task = inspector_row(&inspector, 7, "task");
        let activation = label("activation", gtk::Align::Start);
        activation.set_visible(false);
        inspector.attach(&activation, 0, 8, 2, 1);

        content.append(&header);
        content.append(&footer);
        content.append(&inspector);
        root.set_child(Some(&content));

        let card_id = id.to_owned();
        let tx = sender.clone();
        root.connect_clicked(move |_| {
            let _ = tx.send(AppMsg::Activate(card_id.clone()));
        });

        // AK task chips: an `active` chip reuses the card's own activation, so clicking it focuses
        // the exact Ghostty window of the session holding that task's live claim. Badge states stop
        // propagation instead, so a non-actionable reference never fires anything.
        let mut ak_chips = Vec::with_capacity(AK_CHIP_SLOTS);
        let mut ak_clickable = Vec::with_capacity(AK_CHIP_SLOTS);
        for _slot in 0..AK_CHIP_SLOTS {
            let chip = label("ak-task", gtk::Align::Start);
            chip.set_ellipsize(relm4::gtk::pango::EllipsizeMode::None);
            chip.set_visible(false);
            let clickable = Rc::new(Cell::new(false));
            let click = gtk::GestureClick::new();
            let card_id = id.to_owned();
            let tx = sender.clone();
            let chip_clickable = Rc::clone(&clickable);
            click.connect_released(move |gesture, _, _, _| {
                if chip_clickable.get() {
                    let _ = tx.send(AppMsg::Activate(card_id.clone()));
                }
                gesture.set_state(gtk::EventSequenceState::Claimed);
            });
            chip.add_controller(click);
            ak_row.append(&chip);
            ak_chips.push(chip);
            ak_clickable.push(clickable);
        }
        let ak_overflow = label("ak-overflow", gtk::Align::Start);
        ak_overflow.set_ellipsize(relm4::gtk::pango::EllipsizeMode::None);
        ak_overflow.set_visible(false);
        ak_row.append(&ak_overflow);

        let motion = gtk::EventControllerMotion::new();
        let card_id = id.to_owned();
        let tx = sender.clone();
        motion.connect_enter(move |_, _, _| {
            let _ = tx.send(AppMsg::Hover(card_id.clone(), true));
        });
        let card_id = id.to_owned();
        let tx = sender.clone();
        motion.connect_leave(move |_| {
            let _ = tx.send(AppMsg::Hover(card_id.clone(), false));
        });
        root.add_controller(motion.clone());

        let focus = gtk::EventControllerFocus::new();
        let card_id = id.to_owned();
        let tx = sender.clone();
        focus.connect_enter(move |_| {
            let _ = tx.send(AppMsg::Focus(card_id.clone(), true));
        });
        let card_id = id.to_owned();
        let tx = sender.clone();
        focus.connect_leave(move |_| {
            let _ = tx.send(AppMsg::Focus(card_id.clone(), false));
        });
        root.add_controller(focus);

        let keys = gtk::EventControllerKey::new();
        let card_id = id.to_owned();
        let tx = sender.clone();
        keys.connect_key_pressed(move |_, key, _, modifiers| {
            let direction = if key == gdk::Key::Left {
                -1
            } else if key == gdk::Key::Right {
                1
            } else if key == gdk::Key::Escape {
                let _ = tx.send(AppMsg::Collapse);
                return glib::Propagation::Stop;
            } else if key == gdk::Key::space || key == gdk::Key::KP_Space {
                return glib::Propagation::Stop;
            } else {
                return glib::Propagation::Proceed;
            };
            let manual = modifiers.contains(gdk::ModifierType::SHIFT_MASK);
            let _ = tx.send(AppMsg::Navigate(card_id.clone(), direction, manual));
            glib::Propagation::Stop
        });
        root.add_controller(keys);

        Self {
            root,
            motion,
            phase,
            repo,
            state,
            window,
            tool,
            elapsed,
            detail,
            prompt,
            reply,
            path,
            pid,
            window_detail,
            agent,
            task,
            activation,
            inspector,
            ak_row,
            ak_chips,
            ak_clickable,
            ak_overflow,
        }
    }

    pub fn update(
        &self,
        card: &Card,
        focused: bool,
        duplicate_label: bool,
        now_ms: i64,
        key_hint: Option<&str>,
    ) {
        let hidden_tab = card.hidden_tab();
        self.repo.set_text(&display_repo(card, duplicate_label));
        self.phase.set_text(text_or(&card.phase, "Idle"));
        let real_event_at = if card.last_event_at > 0 {
            card.last_event_at
        } else {
            card.updated_at
        };
        let stalled = card.stalled(now_ms);
        self.state.set_text(if stalled {
            "stalled"
        } else {
            state_label(&card.state)
        });
        self.tool.set_text(text_or(
            if card.tool_name.is_empty() {
                &card.tool_target
            } else {
                &card.tool_name
            },
            "monitoring",
        ));
        self.elapsed.set_text(&format!(
            "{} · {}",
            duration(now_ms, card.agent_started_at.unwrap_or(card.started_at)),
            duration(now_ms, real_event_at)
        ));
        self.detail.set_text(text_or(&card.detail, "Ready"));
        self.prompt
            .set_text(text_or(&card.last_prompt_preview, "—"));
        self.reply.set_text(text_or(&card.assistant_preview, "—"));
        self.path.set_text(text_or(&card.cwd, "—"));
        self.pid.set_text(&pid_row(card, hidden_tab));
        match window_chip_text(card) {
            Some(text) => {
                self.window.set_text(&text);
                self.window.set_visible(true);
            }
            None => self.window.set_visible(false),
        }
        self.window_detail.set_text(&window_row(card));
        self.agent
            .set_text(text_or(&card.agent_label, "Pi session"));
        self.task
            .set_text(&ak_inspector_text(&card.ak_tasks, card.ak_task_overflow));
        self.apply_ak_tasks(card);

        for class in [
            "state-idle",
            "state-thinking",
            "state-tool",
            "state-waiting",
            "state-success",
            "state-error",
            "current",
            "stalled",
            "hidden-tab",
        ] {
            self.root.remove_css_class(class);
        }
        if hidden_tab {
            self.root.add_css_class("hidden-tab");
        }
        self.root.add_css_class(&format!(
            "state-{}",
            if stalled {
                "waiting"
            } else {
                state_class(&card.state)
            }
        ));
        if focused {
            self.root.add_css_class("current");
        }
        if stalled {
            self.root.add_css_class("stalled");
        }
        let pid_note = if card.pid > 0 {
            format!("pid {}", card.pid)
        } else {
            "no pid".to_owned()
        };
        let ak_note = ak_accessible_note(&card.ak_tasks);
        let window_note = window_note(card);
        let mut tooltip = format!(
            "{} {} ({}{}{}){}",
            if hidden_tab { "Present" } else { "Focus" },
            text_or(&card.repo_label, "Pi session"),
            pid_note,
            window_note,
            if hidden_tab { ", hidden tab" } else { "" },
            ak_note
        );
        // The first rung of the keyboard hints: every card names the shortcut.
        if let Some(hint) = key_hint {
            tooltip.push('\n');
            tooltip.push_str(hint);
        }
        self.root.set_tooltip_text(Some(&tooltip));
        let accessible_label = format!(
            "{}{}, {}, {}{}",
            text_or(&card.repo_label, "Pi session"),
            window_note,
            if stalled {
                "stalled"
            } else {
                text_or(&card.phase, "idle")
            },
            if hidden_tab {
                "hidden tab, press Enter to present it in its Ghostty window"
            } else {
                "press Enter to focus its Ghostty window"
            },
            ak_note
        );
        self.root
            .update_property(&[gtk::accessible::Property::Label(&accessible_label)]);
        self.root
            .update_state(&[gtk::accessible::State::Selected(Some(focused))]);
    }

    fn apply_ak_tasks(&self, card: &Card) {
        let chips = &card.ak_tasks;
        for (index, chip) in self.ak_chips.iter().enumerate() {
            let clickable = self.ak_clickable.get(index).map(Rc::as_ref);
            match (chips.get(index), clickable) {
                (Some(task), Some(flag)) => {
                    chip.set_visible(true);
                    chip.set_text(&ak_chip_text(task));
                    for class in ["ak-active", "ak-deferred", "ak-orphaned"] {
                        chip.remove_css_class(class);
                    }
                    chip.add_css_class(ak_chip_class(&task.state));
                    chip.set_tooltip_text(Some(&ak_chip_tooltip(task)));
                    flag.set(task.is_active());
                }
                _ => {
                    chip.set_visible(false);
                    chip.set_tooltip_text(None);
                    if let Some(flag) = clickable {
                        flag.set(false);
                    }
                }
            }
        }
        self.ak_row.set_visible(!chips.is_empty());
        let overflow = ak_folded_count(chips.len(), card.ak_task_overflow);
        self.ak_overflow.set_visible(overflow > 0);
        self.ak_overflow.set_text(&format!("+{overflow}"));
    }

    pub fn set_expanded(&self, expanded: bool) {
        self.root
            .update_state(&[gtk::accessible::State::Expanded(Some(expanded))]);
        self.root
            .set_height_request(if expanded { 252 } else { 60 });
        self.inspector.set_visible(expanded);
        if expanded {
            self.root.add_css_class("open");
        } else {
            self.root.remove_css_class("open");
        }
    }

    pub fn set_activation(&self, ok: bool, message: &str) {
        self.activation.set_text(message);
        self.activation.set_visible(true);
        self.activation.remove_css_class("success");
        self.activation.remove_css_class("error");
        self.activation
            .add_css_class(if ok { "success" } else { "error" });
        self.root
            .update_property(&[gtk::accessible::Property::Description(message)]);
        self.root
            .announce(message, gtk::AccessibleAnnouncementPriority::Medium);
    }
}

fn label(class: &str, align: gtk::Align) -> gtk::Label {
    let value = gtk::Label::new(None);
    value.add_css_class(class);
    value.set_halign(align);
    value.set_ellipsize(relm4::gtk::pango::EllipsizeMode::End);
    value.set_xalign(if align == gtk::Align::End { 1.0 } else { 0.0 });
    value
}

fn inspector_row(grid: &gtk::Grid, row: i32, key: &str) -> gtk::Label {
    let key_label = label("inspector-key", gtk::Align::Start);
    key_label.set_text(key);
    key_label.set_width_chars(7);
    let value = label("inspector-value", gtk::Align::Start);
    value.set_wrap(true);
    value.set_lines(2);
    value.set_hexpand(true);
    grid.attach(&key_label, 0, row, 1, 1);
    grid.attach(&value, 1, row, 1, 1);
    value
}
