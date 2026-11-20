//! Ordered reducer for panel messages; admission precedes all interaction effects.

use super::*;

impl App {
    pub(super) fn dispatch(
        &mut self,
        widgets: &mut AppWidgets,
        message: AppMsg,
        sender: ComponentSender<Self>,
        root: &gtk::Window,
    ) {
        #[cfg(test)]
        let _dispatch_observation = gui_tests::observe_dispatch(&message, self, root);
        if !self.visible || !self.interactive {
            match &message {
                AppMsg::Hover(..)
                | AppMsg::Focus(..)
                | AppMsg::Navigate(..)
                | AppMsg::Activate(..)
                | AppMsg::DirectoryHover(..)
                | AppMsg::BrandHover(..)
                | AppMsg::BrandSettle(..)
                | AppMsg::CollapseIf(..)
                | AppMsg::DirectoryKey(..)
                | AppMsg::DirectoryActivate(..) => return,
                _ => {}
            }
        }
        match message {
            AppMsg::View(view) => self.apply_view(widgets, root, &sender, view),
            AppMsg::Theme(definitions) => apply_theme(&definitions),
            AppMsg::Tick => {
                // Mapping a surface beneath a stationary pointer is not a fresh keyboard intent.
                // Observe an actual mapped absence before rearming after release/hide.
                if root.is_mapped() && !self.pointer.contains_pointer() {
                    self.hover_keyboard.inside = false;
                    self.pointer_anchor = self
                        .pointer_anchor
                        .and_then(HideAnchor::after_mapped_absence);
                }
                if self.hover_keyboard.expired(monotonic_ms()) {
                    // Idle typing time ends the keyboard grab, not the hover: the card under a
                    // stationary pointer stays open.
                    self.observe_keyboard("idle-expired");
                    self.release_keyboard(widgets, root);
                }
                // Regrouping moves cards. Never under the pointer or the keyboard selection; the
                // next tick after the operator leaves catches up.
                if now_ms() >= self.next_order_refresh_at
                    && !self.pointer.contains_pointer()
                    && !self.owns_keyboard()
                {
                    let focused_at = self.focused_position();
                    self.regroup();
                    self.reorder_widgets(&widgets.cards_box);
                    // Only when regrouping moved the focused card: a row the operator scrolled
                    // by hand stays where they left it.
                    if self.focused_position() != focused_at {
                        self.follow_focus(widgets);
                    }
                    self.next_order_refresh_at = now_ms() + ORDER_REFRESH_MS;
                }
                self.refresh_cards();
                self.update_brand(widgets);
            }
            AppMsg::Hover(id, entered) => {
                if entered {
                    if !self.cards.get(&id).is_some_and(|card| {
                        accepts_pointer(
                            self.visible,
                            self.interactive,
                            card.root.is_mapped(),
                            card.motion.contains_pointer(),
                        )
                    }) {
                        return;
                    }
                    self.hovered = Some(id);
                } else if self.hovered.as_deref() == Some(id.as_str()) {
                    self.hovered = None;
                }
                self.reconcile_engagement(widgets, root, &sender);
            }
            AppMsg::Focus(id, entered) => {
                if entered && self.keyboard_active {
                    // Keyboard selection is the one thing that may move the row: it is where the
                    // operator is looking. Pointer focus never scrolls (see init).
                    self.scroll_card_into_view(widgets, &id);
                    self.keyboard_focused = Some(id);
                } else if !entered && self.keyboard_focused.as_deref() == Some(id.as_str()) {
                    self.keyboard_focused = None;
                }
                self.reconcile_engagement(widgets, root, &sender);
            }
            AppMsg::Navigate(id, direction, manual) => {
                if self.keyboard_active {
                    self.navigate(&widgets.cards_box, &id, direction, manual);
                }
            }
            AppMsg::Activate(id) => {
                emit(json!({ "protocol": 2, "type": "activate", "cardId": id }));
                // Activation returns the keyboard to the exact target, never to a hover grab.
                self.leave_keyboard_mode(widgets, root);
            }
            AppMsg::ActivationResult(id, ok, message) => {
                if let Some(card) = self.cards.get(&id) {
                    card.set_activation(ok, &message);
                }
                if self.take_own_request(&RequestTarget::Card(id)) {
                    if ok {
                        self.finish_directory_jump(widgets, root);
                    } else {
                        self.directory.set_status(&message);
                    }
                }
            }
            AppMsg::FocusStrip(request, epoch) => {
                if epoch == self.interaction_epoch && self.visible && self.interactive {
                    // A shortcut upgrades hover first; only a second explicit shortcut exits.
                    self.cancel_pending_hover();
                    self.hover_keyboard.clear();
                    self.keyboard_request = request;
                    if self.keyboard_active {
                        self.leave_keyboard_mode(widgets, root);
                    } else {
                        self.keyboard_active = true;
                        self.sync_key_capture();
                        self.keyboard_focused = self.keyboard_entry_card(widgets);
                        root.set_keyboard_mode(KeyboardMode::Exclusive);
                        root.present();
                        let focus_grabbed = self
                            .keyboard_focused
                            .as_ref()
                            .and_then(|id| self.cards.get(id))
                            .is_some_and(|first| first.root.grab_focus());
                        if focus_grabbed {
                            self.reconcile_engagement(widgets, root, &sender);
                            self.update_brand(widgets);
                            self.observe_keyboard("acquired");
                            emit(
                                json!({ "protocol": 2, "type": "keyboard-active", "active": true, "revision": self.keyboard_request }),
                            );
                        } else {
                            self.leave_keyboard_mode(widgets, root);
                        }
                    }
                } else {
                    emit(
                        json!({ "protocol": 2, "type": "keyboard-active", "active": false, "revision": request }),
                    );
                }
            }
            AppMsg::HoverGrant(token, epoch, request) => {
                let pointer_valid = accepts_pointer(
                    self.visible,
                    self.interactive,
                    root.is_mapped(),
                    self.pointer.contains_pointer(),
                );
                if !self.keyboard_active
                    && self.hover_keyboard.grant(
                        token,
                        epoch,
                        self.interaction_epoch,
                        pointer_valid,
                        monotonic_ms(),
                    )
                {
                    self.keyboard_request = request;
                    self.sync_key_capture();
                    root.set_keyboard_mode(KeyboardMode::Exclusive);
                    root.present();
                    // GTK still needs a focus widget to route real key events through the root
                    // capture controller. This is NOT explicit/manual card-selection permission.
                    // The card under the pointer if there is one (so Enter opens it), else the
                    // body: never a card the pointer is not on. Neither scrolls the row.
                    let focus_grabbed =
                        match self.hovered.as_ref().and_then(|id| self.cards.get(id)) {
                            Some(card) => card.root.grab_focus(),
                            None => widgets.body.grab_focus(),
                        };
                    if focus_grabbed {
                        self.refresh_directory_status();
                        self.update_brand(widgets);
                        // Capability confirmation comes from the applied compositor focus, not
                        // grab_focus() (which merely selects a GTK widget before Wayland commits).
                        if root.is_active() {
                            self.acknowledge_hover_keyboard();
                        }
                    } else {
                        self.leave_keyboard_mode(widgets, root);
                    }
                } else {
                    emit(json!({ "protocol": 2, "type": "hover-cancel", "token": token }));
                }
            }
            AppMsg::HoverDenied(token) => {
                if self
                    .hover_keyboard
                    .pending
                    .is_some_and(|(pending, _)| pending == token)
                {
                    self.hover_keyboard.clear();
                }
            }
            AppMsg::HoverInterrupt => {
                if self.hover_keyboard.active {
                    // The key belongs to the app below; the pointer is still where it was.
                    self.release_keyboard(widgets, root);
                }
            }
            AppMsg::PointerIntent => self.request_hover_keyboard(root),
            AppMsg::Collapse => {
                self.leave_keyboard_mode(widgets, root);
            }
            AppMsg::WindowActive(active) => {
                if active != root.is_active() {
                    return;
                }
                self.window_active = active;
                if active {
                    if self.keyboard_active {
                        self.observe_keyboard("acquired");
                    }
                    if self.hover_keyboard.active {
                        if accepts_pointer(
                            self.visible,
                            self.interactive,
                            root.is_mapped(),
                            self.pointer.contains_pointer(),
                        ) {
                            self.acknowledge_hover_keyboard();
                        } else {
                            self.leave_keyboard_mode(widgets, root);
                        }
                    }
                    self.refresh_directory_status();
                } else if !self.hover_keyboard.active || self.hover_keyboard.captured {
                    // Explicit mode ends with the keyboard; a hover grab only gives it back.
                    if self.keyboard_active {
                        self.leave_keyboard_mode(widgets, root);
                    } else {
                        self.release_keyboard(widgets, root);
                    }
                    emit(
                        json!({ "protocol": 2, "type": "keyboard-active", "active": false, "revision": self.keyboard_request }),
                    );
                }
            }
            AppMsg::BrandHover(entered) => {
                if entered
                    && !accepts_pointer(
                        self.visible,
                        self.interactive,
                        root.is_mapped(),
                        self.brand_pointer.contains_pointer(),
                    )
                {
                    return;
                }
                self.brand_hovered = entered;
                self.brand_generation += 1;
                // Every card opens (entered) or falls back to the hovered one (left) at once.
                self.refresh_cards();
                if entered {
                    self.resize(root);
                    self.sync_directory_layout(widgets);
                } else {
                    // Collapse only after the same grace as a card, so crossing from the brand to
                    // a card does not flicker the ribbon down and up again.
                    self.reconcile_engagement(widgets, root, &sender);
                    let generation = self.brand_generation;
                    let tx = sender.input_sender().clone();
                    glib::timeout_add_local_once(Duration::from_millis(120), move || {
                        let _ = tx.send(AppMsg::BrandSettle(generation));
                    });
                }
            }
            AppMsg::BrandSettle(generation) => {
                if generation == self.brand_generation {
                    self.resize(root);
                    self.sync_directory_layout(widgets);
                }
            }
            AppMsg::CollapseIf(generation) => {
                if generation == self.collapse_generation
                    && self.hovered.is_none()
                    && !self.brand_hovered
                    && (!self.keyboard_active || self.keyboard_focused.is_none())
                {
                    self.apply_expansion(widgets, root, None);
                }
            }
            AppMsg::InputError(message) => emit_error(message),
            AppMsg::DirectoryHover(entered) => {
                let contains = self.pointer.contains_pointer();
                if entered
                    && !accepts_pointer(self.visible, self.interactive, root.is_mapped(), contains)
                {
                    return;
                }
                if !entered && contains {
                    return;
                } // Not a real region leave.
                self.directory_hovered = entered;
                if entered {
                    let fresh_entry = !self.hover_keyboard.inside;
                    // The compositor re-entering the pointer that sat here at hide is not intent,
                    // even after a mapped Tick cleared `inside`.
                    let stationary = is_stationary_reentry(
                        self.pointer_anchor.take().map(|anchor| anchor.at),
                        pointer_surface_position(root),
                    );
                    self.hover_keyboard.inside = true;
                    self.open_directory(widgets, root);
                    if fresh_entry && !stationary {
                        self.request_hover_keyboard(root);
                    }
                } else {
                    self.pointer_anchor = None;
                    self.hover_keyboard.inside = false;
                    if !self.keyboard_active {
                        self.leave_keyboard_mode(widgets, root);
                    }
                }
            }
            AppMsg::DirectoryKey(key) => {
                if self.owns_keyboard() {
                    self.hover_keyboard.touch(monotonic_ms());
                    self.observe_keyboard("activity");
                    self.handle_directory_key(widgets, root, key);
                }
            }
            AppMsg::DirectoryActivate(card_id) => {
                self.pending_request = Some(PendingRequest {
                    session: self.directory_session,
                    target: RequestTarget::Card(card_id.clone()),
                });
                self.directory.set_status("Opening…");
                emit(json!({ "protocol": 2, "type": "activate", "cardId": card_id }));
                self.leave_keyboard_mode(widgets, root);
            }
            AppMsg::JumpResult(window_id, ok, message) => {
                if self.take_own_request(&RequestTarget::Window(window_id)) {
                    if ok {
                        // The jumped-to window must get the keyboard back at once.
                        self.finish_directory_jump(widgets, root);
                    } else {
                        self.directory.set_status(&message);
                    }
                }
            }
            AppMsg::ParentGone => root.close(),
        }
    }
}
