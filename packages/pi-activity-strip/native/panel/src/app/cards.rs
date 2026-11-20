//! Apply controller views and reconcile card widgets, focus and scrolling.

use super::*;

impl App {
    pub(super) fn apply_view(
        &mut self,
        widgets: &mut AppWidgets,
        root: &gtk::Window,
        sender: &ComponentSender<Self>,
        view: ViewMessage,
    ) {
        if view.protocol != 2 || view.message_type != "view" || view.revision <= self.revision {
            return;
        }
        self.revision = view.revision;
        // Data changes revoke two-frame scroll callbacks, NOT keyboard ownership attempts. The
        // latter are bound to the controller's exact admission epoch and a unique pointer token.
        self.lifetime.invalidate();
        // Visibility is controller policy; an empty workspace still has a compact ribbon.
        let should_show = view.visible;
        let visibility_changed = should_show != self.visible;
        if self.visible && !should_show && self.hover_keyboard.inside {
            self.pointer_anchor = Some(HideAnchor::new(
                pointer_surface_position(root)
                    .map_or(PointerAnchor::Unknown, |(x, y)| PointerAnchor::At(x, y)),
            ));
        }
        self.visible = should_show;
        let focus_moved = self.focused_card_id != view.focused_card_id;
        let hotkey_changed = self.hotkey != view.hotkey;
        self.hotkey = view.hotkey.clone();
        // Identity loss or hiding ends everything. A focus move inside the same identity (the
        // controller's own activation echo) is not an app switch: it must not collapse the card
        // under the pointer, only drop a hover request that has not been answered yet.
        if !should_show || view.interaction_epoch != self.interaction_epoch || visibility_changed {
            self.observe_keyboard("source-revoked");
            self.leave_keyboard_mode(widgets, root);
        } else if focus_moved && !self.owns_keyboard() {
            self.cancel_pending_hover();
            self.hover_keyboard.clear();
        }
        if hotkey_changed {
            self.render_directory();
        }
        self.interaction_epoch = view.interaction_epoch;
        self.focused_card_id = view.focused_card_id;
        if self.windows != view.windows {
            self.windows = view.windows;
            self.render_directory();
        }
        let incoming_order: Vec<_> = view
            .sessions
            .iter()
            .map(|card| card.id().to_owned())
            .collect();
        self.data = view
            .sessions
            .into_iter()
            .map(|card| (card.id().to_owned(), card))
            .collect();
        self.order.retain(|id| self.data.contains_key(id));
        for id in incoming_order {
            if !self.order.contains(&id) {
                self.order.push(id);
            }
        }
        if self
            .hovered
            .as_ref()
            .is_some_and(|id| !self.data.contains_key(id))
        {
            self.hovered = None;
        }
        let keyboard_card_removed = self.keyboard_active
            && self
                .keyboard_focused
                .as_ref()
                .is_some_and(|id| !self.data.contains_key(id));
        if keyboard_card_removed {
            self.keyboard_focused = self.order.first().cloned();
        }
        let open_card_removed = self
            .open_card_id
            .as_ref()
            .is_some_and(|id| !self.data.contains_key(id));
        if self.next_order_refresh_at == 0 {
            self.regroup();
            self.next_order_refresh_at = now_ms() + ORDER_REFRESH_MS;
        }
        self.reconcile_card_widgets(&widgets.cards_box, sender);
        if keyboard_card_removed {
            let focus_grabbed = self
                .keyboard_focused
                .as_ref()
                .and_then(|id| self.cards.get(id))
                .is_some_and(|card| card.root.grab_focus());
            if focus_grabbed {
                self.reconcile_engagement(widgets, root, sender);
            } else {
                self.leave_keyboard_mode(widgets, root);
            }
        }
        if open_card_removed {
            self.apply_expansion(widgets, root, None);
        }
        self.reorder_widgets(&widgets.cards_box);
        self.refresh_cards();
        self.update_brand(widgets);
        if focus_moved {
            self.follow_focus(widgets);
        }

        if visibility_changed {
            if should_show {
                root.set_exclusive_zone(COMPACT_HEIGHT);
                root.present();
            } else {
                root.set_exclusive_zone(-1);
                root.set_visible(false);
            }
            emit(
                json!({ "protocol": 2, "type": "visibility-applied", "revision": self.revision, "visible": should_show }),
            );
        }
    }

    pub(super) fn reconcile_card_widgets(
        &mut self,
        parent: &gtk::Box,
        sender: &ComponentSender<Self>,
    ) {
        let removed: Vec<_> = self
            .cards
            .keys()
            .filter(|id| !self.data.contains_key(*id))
            .cloned()
            .collect();
        for id in removed {
            if let Some(card) = self.cards.remove(&id) {
                parent.remove(&card.root);
            }
        }
        for id in &self.order {
            if !self.cards.contains_key(id) {
                let card = CardView::new(id, sender.input_sender());
                parent.append(&card.root);
                self.cards.insert(id.clone(), card);
            }
        }
    }

    pub(super) fn refresh_cards(&self) {
        let duplicates = duplicate_labels(self.data.values());
        let now = now_ms();
        // Hovering the brand column is an overview: every card shows its details at once.
        let all_open = self.brand_hovered && self.expanded();
        let key_hint = hints::card_hint(self.hotkey.as_deref());
        for (id, view) in &self.cards {
            if let Some(card) = self.data.get(id) {
                view.update(
                    card,
                    self.focused_card_id.as_deref() == Some(id),
                    duplicates.contains(&card.repo_label),
                    now,
                    key_hint.as_deref(),
                );
                view.set_expanded(all_open || self.open_card_id.as_deref() == Some(id));
            }
        }
    }

    pub(super) fn update_brand(&self, widgets: &AppWidgets) {
        let active = self.data.values().filter(|card| card.active()).count();
        let counts = BrandCounts {
            active,
            settled: self.data.len().saturating_sub(active),
        };
        let focused = self
            .focused_card_id
            .as_ref()
            .and_then(|id| self.data.get(id));
        let home = std::env::var("HOME").unwrap_or_default();
        let brand = brand_text(focused, &counts, &home);
        widgets.title.set_text(&brand.title);
        // The last rung of the keyboard hints: in keyboard mode the key map replaces the folder,
        // ellipsized at its end so the first keys always show.
        if self.keyboard_active {
            widgets.eyebrow.set_text(hints::KEYBOARD_EYEBROW);
            widgets.meta.set_text(hints::KEYBOARD_META);
            widgets.meta.set_ellipsize(gtk::pango::EllipsizeMode::End);
        } else {
            widgets.eyebrow.set_text(&brand.eyebrow);
            widgets.meta.set_text(&brand.meta);
            widgets.meta.set_ellipsize(gtk::pango::EllipsizeMode::Start);
        }
        widgets.brand.set_tooltip_text(Some(&hints::brand_tooltip(
            focused.map(|card| card.cwd.as_str()),
            self.hotkey.as_deref(),
        )));
    }

    pub(super) fn regroup(&mut self) {
        let previous: HashMap<_, _> = self
            .order
            .iter()
            .enumerate()
            .map(|(index, id)| (id.clone(), index))
            .collect();
        self.order.sort_by_key(|id| {
            let card = self.data.get(id);
            let group = match card {
                Some(card) if card.monitoring() => 0,
                Some(card) if card.active() => 1,
                _ => 2,
            };
            (group, previous.get(id).copied().unwrap_or(usize::MAX))
        });
    }

    pub(super) fn reorder_widgets(&self, parent: &gtk::Box) {
        let mut previous: Option<gtk::Widget> = None;
        for id in &self.order {
            if let Some(card) = self.cards.get(id) {
                parent.reorder_child_after(&card.root, previous.as_ref());
                previous = Some(card.root.clone().upcast());
            }
        }
    }

    pub(super) fn navigate(&mut self, parent: &gtk::Box, id: &str, direction: i32, manual: bool) {
        let Some(index) = self.order.iter().position(|candidate| candidate == id) else {
            return;
        };
        let Some(target) = navigation_target(index, direction, self.order.len()) else {
            return;
        };
        if manual && target != index {
            move_order_item(&mut self.order, index, target);
            self.reorder_widgets(parent);
            self.next_order_refresh_at = now_ms() + ORDER_REFRESH_MS;
            emit(json!({ "protocol": 2, "type": "moved", "cardId": id, "direction": direction }));
        }
        let focus_id = if manual { id } else { &self.order[target] };
        if let Some(card) = self.cards.get(focus_id) {
            card.root.grab_focus();
        }
    }

    pub(super) fn reconcile_engagement(
        &mut self,
        widgets: &mut AppWidgets,
        root: &gtk::Window,
        sender: &ComponentSender<Self>,
    ) {
        if !self.visible || !self.interactive {
            return;
        }
        if let Some(id) =
            engaged_card_id(&self.hovered, self.keyboard_active, &self.keyboard_focused)
        {
            self.collapse_generation += 1;
            self.apply_expansion(widgets, root, Some(id));
            return;
        }
        self.collapse_generation += 1;
        let generation = self.collapse_generation;
        let tx = sender.input_sender().clone();
        glib::timeout_add_local_once(Duration::from_millis(120), move || {
            let _ = tx.send(AppMsg::CollapseIf(generation));
        });
    }

    pub(super) fn apply_expansion(
        &mut self,
        widgets: &mut AppWidgets,
        root: &gtk::Window,
        card_id: Option<String>,
    ) {
        if self.open_card_id == card_id {
            return;
        }
        self.open_card_id = if self.visible && self.interactive {
            card_id
        } else {
            None
        };
        self.refresh_cards();
        self.resize(root);
        self.sync_directory_layout(widgets);
    }

    /// Scroll the card row so the focused window's card is fully in view, as Niri focus moves
    /// between windows. Runs once layout has placed the card, so its position in the row is known.
    pub(super) fn scroll_focused_into_view(&self, widgets: &AppWidgets) {
        if let Some(id) = self.focused_card_id.clone() {
            self.scroll_card_into_view(widgets, &id);
        }
    }

    /// Follow Niri focus along the row, but never under the operator's hand: while the pointer is
    /// on the ribbon or it holds the keyboard the scroll waits, and runs once they leave.
    pub(super) fn follow_focus(&mut self, widgets: &AppWidgets) {
        if self.pointer.contains_pointer() || self.owns_keyboard() {
            self.scroll_deferred = true;
        } else {
            self.scroll_deferred = false;
            self.scroll_focused_into_view(widgets);
        }
    }

    /// Where explicit keyboard mode starts: the card under the pointer, else the focused window's
    /// card, else the first card already on screen, so entering never jumps the row to its start.
    pub(super) fn keyboard_entry_card(&self, widgets: &AppWidgets) -> Option<String> {
        let present = |id: &&String| self.cards.contains_key(*id);
        if let Some(id) = self.hovered.as_ref().filter(present) {
            return Some(id.clone());
        }
        if let Some(id) = self.focused_card_id.as_ref().filter(present) {
            return Some(id.clone());
        }
        let adjustment = widgets.scroller.hadjustment();
        let (left, right) = (
            adjustment.value(),
            adjustment.value() + adjustment.page_size(),
        );
        self.order
            .iter()
            .find(|id| {
                self.cards.get(*id).is_some_and(|card| {
                    card.root
                        .compute_point(&widgets.cards_box, &gtk::graphene::Point::new(0.0, 0.0))
                        .is_some_and(|origin| {
                            let start = f64::from(origin.x());
                            start >= left - 1.0
                                && start + f64::from(card.root.width()) <= right + 1.0
                        })
                })
            })
            .or(self.order.first())
            .cloned()
    }

    /// Bring one card fully into view with the least movement, once layout has placed it.
    pub(super) fn scroll_card_into_view(&self, widgets: &AppWidgets, id: &str) {
        if !self.visible || !self.interactive {
            return;
        }
        let lifetime = self.lifetime.clone();
        let ticket = lifetime.ticket();
        let Some(card) = self.cards.get(id) else {
            return;
        };
        let row = widgets.cards_box.clone();
        let scroller = widgets.scroller.clone();
        // Measured on the second frame after the change: the first one lays the row out, so the
        // card's position is final, and a panel that is not shown yet simply waits until it is.
        let frames = Cell::new(0u8);
        card.root.add_tick_callback(move |card, _clock| {
            if !lifetime.accepts(ticket, card.is_mapped(), card.is_sensitive()) {
                return glib::ControlFlow::Break;
            }
            frames.set(frames.get() + 1);
            if frames.get() < 2 {
                return glib::ControlFlow::Continue;
            }
            if let Some(origin) = card.compute_point(&row, &gtk::graphene::Point::new(0.0, 0.0)) {
                let start = f64::from(origin.x());
                let end = start + f64::from(card.width());
                let adjustment = scroller.hadjustment();
                adjustment.set_value(scroll_to_show(
                    adjustment.value(),
                    adjustment.page_size(),
                    start,
                    end,
                ));
            }
            glib::ControlFlow::Break
        });
    }

    pub(super) fn focused_position(&self) -> Option<usize> {
        let id = self.focused_card_id.as_ref()?;
        self.order.iter().position(|candidate| candidate == id)
    }
}
