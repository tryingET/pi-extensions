import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("triggerEditorFactory builds TriggerEditor without statically importing pi-coding-agent or pi-tui", async () => {
  const factoryPath = new URL("../src/triggerEditorFactory.js", import.meta.url);
  const source = readFileSync(factoryPath, "utf8");
  assert.doesNotMatch(source, /from\s+["']@earendil-works\/pi-coding-agent["']/);
  assert.doesNotMatch(source, /from\s+["']@earendil-works\/pi-tui["']/);

  const { createTriggerEditorClass } = await import(factoryPath.href);
  class FakeBaseEditor {
    constructor(tui, theme, keybindings) {
      this.tui = tui;
      this.theme = theme;
      this.keybindings = keybindings;
      this.text = "";
      this.state = { lines: [""], cursorLine: 0, cursorCol: 0 };
    }
    getText() {
      return this.text;
    }
    setText(t) {
      this.text = t;
    }
    insertTextAtCursor(t) {
      this.text += t;
    }
    undo() {}
    handleInput() {}
  }
  class FakeSelectList {}

  const CustomTriggerEditor = createTriggerEditorClass(FakeBaseEditor, FakeSelectList);
  const editor = new CustomTriggerEditor({}, {}, {}, {}, {}, { cwd: "/tmp", sessionKey: "s1" });
  assert.ok(editor instanceof FakeBaseEditor);
  editor.setText("hello");
  assert.equal(editor.getText(), "hello");
  assert.equal(editor.getMutationGeneration(), 1);
});

test("createEditorRegistry deduplicates shared TriggerEditor mount on the same ctx.ui", async () => {
  const { createEditorRegistry } = await import("../src/editorRegistry.js");
  let mountCalls = 0;
  const ctx = {
    hasUI: true,
    ui: {
      setEditorComponent() {
        mountCalls += 1;
      },
    },
  };
  const regA = createEditorRegistry({ ownerId: "owner-a" });
  const regB = createEditorRegistry({ ownerId: "owner-b" });

  assert.equal(regA.mount({ ctx, factory: () => ({}), sharedTriggerEditor: true }), true);
  assert.equal(regB.mount({ ctx, factory: () => ({}), sharedTriggerEditor: true }), false);
  assert.equal(mountCalls, 1);
});
