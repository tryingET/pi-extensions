// summary: Tracks ownership and diagnostics while mounting a custom editor factory.
// read_when:
//   - Adjusting interaction editor mounting or registry diagnostics.

/**
 * Lightweight editor ownership registry for interaction runtime mounting.
 *
 * Note: this helper only mounts an editor factory and records diagnostics.
 * App-level key handling (for example Esc/app.interrupt) remains the host
 * editor's responsibility via pi's CustomEditor wiring.
 */

/**
 * @typedef {{ hasUI?: boolean, ui?: { setEditorComponent?: (factory: Function) => void, notify?: (message: string, level?: "info"|"warning"|"error") => void } }} SessionContextLike
 */

/**
 * @typedef {{
 *   ownerId: string,
 *   mounted: boolean,
 *   mountCount: number,
 *   lastMountedAt?: string,
 * }} EditorRegistryDiagnostics
 */

const SHARED_TRIGGER_EDITOR_UI_SYMBOL = Symbol.for(
  "@tryinget/pi-editor-registry.shared-trigger-editor-ui/v1",
);

function getMountedSharedEditorUis() {
  const store = /** @type {Record<symbol, WeakSet<object> | undefined>} */ (globalThis);
  let set = store[SHARED_TRIGGER_EDITOR_UI_SYMBOL];
  if (!set) {
    set = new WeakSet();
    store[SHARED_TRIGGER_EDITOR_UI_SYMBOL] = set;
  }
  return set;
}

/**
 * @param {{ ownerId?: string }} [options]
 */
export function createEditorRegistry(options = {}) {
  const ownerId = String(options.ownerId ?? "pi-interaction");

  /** @type {EditorRegistryDiagnostics} */
  const state = {
    ownerId,
    mounted: false,
    mountCount: 0,
  };

  return {
    /**
     * @param {{ ctx: SessionContextLike, factory: Function, notifyMessage?: string, sharedTriggerEditor?: boolean }} params
     */
    mount(params) {
      if (!params?.ctx?.hasUI || typeof params.ctx.ui?.setEditorComponent !== "function") {
        return false;
      }

      if (params.sharedTriggerEditor) {
        const mountedUis = getMountedSharedEditorUis();
        if (mountedUis.has(params.ctx.ui)) {
          return false;
        }
        mountedUis.add(params.ctx.ui);
      }

      params.ctx.ui.setEditorComponent(params.factory);
      state.mounted = true;
      state.mountCount += 1;
      state.lastMountedAt = new Date().toISOString();

      if (params.notifyMessage) {
        params.ctx.ui.notify?.(params.notifyMessage, "info");
      }

      return true;
    },
    diagnostics() {
      return { ...state };
    },
  };
}
