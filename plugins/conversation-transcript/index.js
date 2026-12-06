/**
 * Host half of the Conversation transcript bundle.
 *
 * The capability is a Client Conversation View, so this entry owns no Host
 * services; it exists so the bundle has a patch row the Loader can mount and
 * Plugin Manager can list. The Client module in `client.js` registers the view.
 */
export function apply() {}
