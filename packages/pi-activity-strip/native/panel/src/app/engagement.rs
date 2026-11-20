//! Keyboard ownership, directory interaction and compact surface geometry.

use super::*;

impl App {
    pub(super) fn owns_keyboard(&self) -> bool {
        self.keyboard_active || self.hover_keyboard.active
    }

    /// Allowlisted native facts only. This message never authorizes input or changes timers.
    pub(super) fn observe_keyboard(&self, reason: &str) {
        if let Some(event) = crate::keyboard_observation::normalize(&json!({
            "protocol": 2, "type": "keyboard-observation", "request": self.keyboard_request,
            "origin": if self.keyboard_active { "explicit" } else { "hover" },
            "reason": reason, "nativeMs": monotonic_ms(),
            "deadlineMs": self.hover_keyboard.captured_deadline_ms(),
            "captured": self.hover_keyboard.captured || (self.keyboard_active && self.window_active),
        })) {
            emit(event);
        }
    }

    pub(super) fn acknowledge_hover_keyboard(&mut self) {
        if self.hover_keyboard.acquired(monotonic_ms()) {
            self.observe_keyboard("acquired");
            emit(
                json!({ "protocol": 2, "type": "keyboard-active", "active": true, "revision": self.keyboard_request }),
            );
        }
    }

    pub(super) fn cancel_pending_hover(&mut self) {
        if let Some((token, _)) = self.hover_keyboard.pending.take() {
            emit(json!({ "protocol": 2, "type": "hover-cancel", "token": token }));
        }
    }

    pub(super) fn request_hover_keyboard(&mut self, root: &gtk::Window) {
        if self.keyboard_active
            || !accepts_pointer(
                self.visible,
                self.interactive,
                root.is_mapped(),
                self.pointer.contains_pointer(),
            )
        {
            return;
        }
        if let Some(token) = self
            .hover_keyboard
            .request(self.interaction_epoch, monotonic_ms())
        {
            emit(
                json!({ "protocol": 2, "type": "hover-request", "token": token, "epoch": self.interaction_epoch }),
            );
        }
    }

    pub(super) fn end_engagement(&mut self) {
        self.hovered = None;
        self.brand_hovered = false;
        self.directory_hovered = false;
        self.keyboard_focused = None;
        self.keyboard_active = false;
        self.cancel_pending_hover();
        self.hover_keyboard.clear();
        self.window_active = false;
        self.pending_request = None;
        self.query.clear();
        self.directory_selected = Default::default();
        self.sync_key_capture();
        self.collapse_generation += 1;
        self.brand_generation += 1;
        self.lifetime.invalidate();
    }

    /// The ribbon is tall while a card is open (hovered or in keyboard mode), while the pointer is
    /// on the brand column with the list open, or while a typed number needs the list shown.
    pub(super) fn expanded(&self) -> bool {
        self.visible
            && self.interactive
            && (self.open_card_id.is_some()
                || (self.directory_open
                    && (self.brand_hovered || (self.owns_keyboard() && !self.query.is_empty()))))
    }

    /// The list fills the brand column, top to bottom, whenever the ribbon is expanded; compact,
    /// it is hidden.
    pub(super) fn sync_directory_layout(&self, widgets: &AppWidgets) {
        let shown = self.directory_open && self.expanded();
        self.directory.set_visible(shown);
        widgets.brand.set_valign(if shown {
            gtk::Align::Fill
        } else {
            gtk::Align::Center
        });
    }

    pub(super) fn resize(&self, root: &gtk::Window) {
        let expanded = self.expanded();
        let (height, zone) = surface_state(self.visible, expanded);
        root.set_default_size(1, height);
        root.set_exclusive_zone(zone);
        emit(
            json!({ "protocol": 2, "type": "expanded", "expanded": expanded, "cardId": self.open_card_id, "queryLength": self.query.chars().count() }),
        );
    }

    pub(super) fn sync_key_capture(&self) {
        self.hover_capture
            .set(self.visible && self.interactive && self.hover_keyboard.active);
        self.key_capture.set(
            if !self.visible || !self.interactive || !self.owns_keyboard() {
                KeyCapture::None
            } else if self.directory_open && !self.query.is_empty() {
                KeyCapture::ListTyped
            } else if self.directory_open {
                KeyCapture::List
            } else if self.owns_keyboard() {
                KeyCapture::Digits
            } else {
                KeyCapture::None
            },
        );
    }

    pub(super) fn handle_directory_key(
        &mut self,
        widgets: &mut AppWidgets,
        root: &gtk::Window,
        key: DirectoryKey,
    ) {
        match key {
            DirectoryKey::Char(digit) => {
                self.open_directory(widgets, root);
                if push_query_char(&mut self.query, digit) {
                    self.directory_selected = Default::default();
                    self.render_directory();
                    self.sync_key_capture();
                    self.resize(root);
                    self.sync_directory_layout(widgets);
                }
            }
            DirectoryKey::Move(direction) => {
                if move_directory_cursor(
                    &self.windows,
                    &self.query,
                    self.allow_unlisted(),
                    &mut self.directory_selected,
                    direction,
                ) {
                    self.render_directory();
                    self.directory.scroll_chosen_into_view();
                }
            }
            DirectoryKey::Backspace => {
                self.query.pop();
                self.directory_selected = Default::default();
                self.render_directory();
                self.sync_key_capture();
                self.resize(root);
                self.sync_directory_layout(widgets);
            }
            DirectoryKey::Enter => {
                match jump_choice_with_selection(
                    &self.windows,
                    &self.query,
                    self.allow_unlisted(),
                    self.directory_selected.borrowed(),
                ) {
                    Some(JumpChoice::Window(window_id)) => {
                        self.pending_request = Some(PendingRequest {
                            session: self.directory_session,
                            target: RequestTarget::Window(window_id),
                        });
                        self.directory
                            .set_status(&format!("Jumping to #{window_id}…"));
                        emit(
                            json!({ "protocol": 2, "type": "jump", "windowId": window_id, "request": self.keyboard_request, "epoch": self.interaction_epoch }),
                        );
                        self.leave_keyboard_mode(widgets, root);
                    }
                    Some(JumpChoice::Card(card_id)) => {
                        self.pending_request = Some(PendingRequest {
                            session: self.directory_session,
                            target: RequestTarget::Card(card_id.clone()),
                        });
                        self.directory.set_status("Opening…");
                        emit(json!({ "protocol": 2, "type": "activate", "cardId": card_id }));
                        self.leave_keyboard_mode(widgets, root);
                    }
                    None => {}
                }
            }
            DirectoryKey::Escape => self.leave_keyboard_mode(widgets, root),
        }
    }

    /// Whether a result answers exactly what the open list asked for. Anything else (a card's own
    /// activation, an earlier jump) leaves the pending request in place.
    pub(super) fn take_own_request(&mut self, target: &RequestTarget) -> bool {
        if self.directory_open
            && answers_request(
                self.pending_request.as_ref(),
                self.directory_session,
                target,
            )
        {
            self.pending_request = None;
            true
        } else {
            false
        }
    }

    pub(super) fn refresh_directory_status(&self) {
        if self.directory_open {
            self.directory.set_prompt(
                &self.windows,
                &self.query,
                self.owns_keyboard(),
                self.allow_unlisted(),
                self.hotkey.as_deref(),
                self.directory_selected.borrowed(),
            );
        }
    }

    pub(super) fn render_directory(&mut self) {
        if self.directory_open {
            let available = self.directory.render(
                &self.windows,
                &self.query,
                self.owns_keyboard(),
                self.allow_unlisted(),
                self.hotkey.as_deref(),
                self.directory_selected.borrowed(),
            );
            self.directory_selected.observe(available);
        }
    }

    pub(super) fn allow_unlisted(&self) -> bool {
        self.keyboard_active
    }

    pub(super) fn open_directory(&mut self, widgets: &AppWidgets, root: &gtk::Window) {
        if self.directory_open || !self.visible || !self.interactive {
            return;
        }
        self.directory_open = true;
        self.directory_session += 1;
        self.query.clear();
        self.directory_selected = Default::default();
        self.render_directory();
        self.sync_key_capture();
        self.resize(root);
        self.sync_directory_layout(widgets);
    }

    /// After the list moved focus somewhere, nothing on the ribbon may keep the keyboard: the list
    /// closes, and keyboard mode ends exactly as activating a card ends it.
    pub(super) fn finish_directory_jump(&mut self, widgets: &mut AppWidgets, root: &gtk::Window) {
        if self.keyboard_active {
            self.leave_keyboard_mode(widgets, root);
        } else {
            self.dismiss_directory(widgets, root);
        }
    }

    /// Close the list and let the ribbon fall back to compact unless a card is still under the
    /// pointer: the card kept open while the pointer crossed to the list has done its job.
    pub(super) fn dismiss_directory(&mut self, widgets: &mut AppWidgets, root: &gtk::Window) {
        self.close_directory(widgets, root);
        if self.hovered.is_none() && !self.keyboard_active {
            self.apply_expansion(widgets, root, None);
        }
    }

    /// The one way out of keyboard mode. The list closes with it: once the ribbon gives up the
    /// keyboard nothing could type into or dismiss a list left open.
    pub(super) fn leave_keyboard_mode(&mut self, widgets: &mut AppWidgets, root: &gtk::Window) {
        let was_keyboard_active = self.owns_keyboard();
        self.close_directory(widgets, root);
        self.end_engagement();
        self.refresh_cards();
        root.set_keyboard_mode(KeyboardMode::None);
        GtkWindowExt::set_focus(root, None::<&gtk::Widget>);
        // If GTK still owns focus, acknowledge release only on WindowActive(false), after Niri
        // applies None. Otherwise the controller could mistake the in-flight NULL for lost identity.
        if was_keyboard_active && !root.is_active() {
            emit(
                json!({ "protocol": 2, "type": "keyboard-active", "active": false, "revision": self.keyboard_request }),
            );
        }
        self.apply_expansion(widgets, root, None);
        self.resize(root);
        self.sync_directory_layout(widgets);
        self.update_brand(widgets);
        self.flush_deferred_scroll(widgets);
    }

    /// Give the keyboard back without ending what the pointer is doing. An idle or interrupted
    /// hover grab must not collapse the card still under a stationary pointer, nor move the row:
    /// only the typing state goes, and the list's prompt says how to take the keyboard again.
    /// Explicit keyboard mode has no partial release; it leaves through `leave_keyboard_mode`.
    pub(super) fn release_keyboard(&mut self, widgets: &mut AppWidgets, root: &gtk::Window) {
        if self.keyboard_active {
            self.leave_keyboard_mode(widgets, root);
            return;
        }
        let was_owning = self.owns_keyboard();
        self.cancel_pending_hover();
        self.hover_keyboard.clear();
        self.query.clear();
        self.directory_selected = Default::default();
        self.sync_key_capture();
        root.set_keyboard_mode(KeyboardMode::None);
        GtkWindowExt::set_focus(root, None::<&gtk::Widget>);
        if was_owning && !root.is_active() {
            emit(
                json!({ "protocol": 2, "type": "keyboard-active", "active": false, "revision": self.keyboard_request }),
            );
        }
        self.render_directory();
        self.resize(root);
        self.sync_directory_layout(widgets);
        self.update_brand(widgets);
    }

    pub(super) fn flush_deferred_scroll(&mut self, widgets: &AppWidgets) {
        if self.scroll_deferred && !self.pointer.contains_pointer() && !self.owns_keyboard() {
            self.scroll_deferred = false;
            self.scroll_focused_into_view(widgets);
        }
    }

    pub(super) fn close_directory(&mut self, widgets: &AppWidgets, root: &gtk::Window) {
        if !self.directory_open {
            return;
        }
        self.directory_open = false;
        self.pending_request = None;
        self.query.clear();
        self.directory_selected = Default::default();
        self.sync_key_capture();
        self.resize(root);
        self.sync_directory_layout(widgets);
    }
}
