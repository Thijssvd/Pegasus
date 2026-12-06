# Conversation transcript

A DSH Conversation View that reads the current Session as a clean, chronological
transcript. It appears as a **Transcript** tab beside **Chat** in the conversation
header once the Session has messages.

## What it shows

- User prompts and steering messages, with their local time.
- Assistant replies as plain text, including a `Streaming…` marker while a reply
  is still arriving.
- Tool calls as one-line rows with `ok`, `failed`, or `running` state and a
  bounded preview of the call arguments. When another View provides tool
  inspection (Trajectory, with developer tools enabled), the tool name opens
  that inspector.
- Turn errors, slash commands, output-limit stops, and conversation-compaction
  markers.
- A loading notice while Session history opens, and the Host's error message if
  opening history fails.

## Usage

- Open the conversation View tabs and choose **Transcript**. Choose **Chat** to
  return.
- **Copy** puts the whole transcript on the clipboard as plain text, respecting
  the current Thinking and Tools toggles.
- **Thinking** shows or hides assistant reasoning; **Tools** shows or hides tool
  rows.
- **Retry earlier messages** / **Load earlier messages** fetches older history
  when the Session has more; **Beginning of conversation** marks a fully loaded
  Session.

## Limitations

- Only the part of the Session loaded in the browser is transcribed. **Load
  earlier messages** requests older history from the local Host; the visible
  transcript is the current history window, not a re-read of the whole Session
  file.
- The view renders plain text, so Markdown syntax (for example `**bold**` or
  fenced code) appears as written. This keeps the transcript faithful and
  copyable.
- The plugin adds no model requests, writes no session events, and stores no
  data. It subscribes to the Chat assembly the Session already publishes and
  issues only history-page requests when you ask for earlier messages.

## Package layout

- `index.js` — Host half. It registers no Host services; the visible feature is
  Client-only.
- `client.js` — Client half. Registers the `transcript` entry in the
  `conversation.view` slot, renders it with host theme tokens and the Client
  locale service, and holds the English and Dutch UI dictionaries.
- `cordis.patch.yml` — inserts the bundle's Host row.
- `locale/en.json`, `locale/nl.json` — Plugin Manager title and description
  (the runtime dictionaries are in `client.js`).
- `icon.svg` — bundle icon.
