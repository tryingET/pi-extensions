// summary: Exports TriggerEditor bound to the default host CustomEditor and SelectList classes.
// read_when:
//   - Importing TriggerEditor directly without passing host classes explicitly.

import { CustomEditor } from "@earendil-works/pi-coding-agent";
import { SelectList } from "@earendil-works/pi-tui";
import { createTriggerEditorClass } from "./triggerEditorFactory.js";

export const TriggerEditor = createTriggerEditorClass(CustomEditor, SelectList);
export { createTriggerEditorClass };
