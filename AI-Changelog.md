# AI Changelog

Changes made by Claude (AI), newest first.

## 1.0.0 (2026-12-13): Port from Weather Hub

**Request:** Port the fishing dashboard to `../ha-fish-dashboard`.

- Moved a copy of Weather Hub 1.2.0's Fishing page into its own project: card (`custom:fish-dashboard-card`), dashboard, installer, tests and README. Weather Hub is unchanged.
- The card holds only the fishing part of the hub card. Weather Hub's other cards were replaced with built-in Home Assistant cards; the air pressure graph is now `history-graph` instead of `mini-graph-card`.
- Fixed while porting: each place's table keeps its own sideways scroll position when scores update.
- **Testing:** card and installer tests pass. Rendered on a local test Home Assistant at desktop and phone widths with made-up scores, next to the Weather Hub card.
- **Not deployed** to the server.
