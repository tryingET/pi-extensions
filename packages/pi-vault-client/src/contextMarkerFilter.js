// summary: reference-preserving context filter for stripping prepared-execution markers without breaking sameMessages.
// read_when:
//   - changing how vaultCommands strips hidden prepared-execution markers on context hooks.
export function stripContextPreparedExecutionMarkers(messages, stripMarkers) {
  let anyChanged = false;
  let nextMessages = null;
  for (let i = 0; i < messages.length; i += 1) {
    const message = messages[i];
    let replacement = message;
    if (message && message.role === "user") {
      if (typeof message.content === "string") {
        const stripped = stripMarkers(message.content);
        if (stripped !== message.content) {
          replacement = { ...message, content: stripped };
        }
      } else if (Array.isArray(message.content)) {
        let blockChanged = false;
        let nextContent = null;
        for (let j = 0; j < message.content.length; j += 1) {
          const item = message.content[j];
          let nextItem = item;
          if (item?.type === "text" && typeof item.text === "string") {
            const stripped = stripMarkers(item.text);
            if (stripped !== item.text) {
              nextItem = { ...item, text: stripped };
              blockChanged = true;
            }
          }
          if (blockChanged) {
            if (!nextContent) nextContent = message.content.slice(0, j);
            nextContent.push(nextItem);
          }
        }
        if (blockChanged && nextContent) {
          replacement = { ...message, content: nextContent };
        }
      }
    }
    if (replacement !== message) {
      if (!nextMessages) nextMessages = messages.slice(0, i);
      anyChanged = true;
    }
    if (nextMessages) {
      nextMessages.push(replacement);
    }
  }
  return anyChanged && nextMessages ? { messages: nextMessages } : undefined;
}
