# AI Changelog

Changes made by Claude (AI), newest first.

## 1.4.0 (2026-12-14): Icon and HACS support

**Request:** Give both plugins an icon, and publish both to HACS.

- New icon in `images/` (SVG and PNG), shown in the README. HACS has no icon setting for dashboard cards, so its list keeps a standard one.
- Installable with HACS as a custom repository: `hacs.json`, and the card moved from `www/` to `dist/`. Its address on a server set up with the deploy script is unchanged.
- Both cards now start with a working setup when added from the card picker.
- `scripts/deploy.sh` no longer contains a server address. It reads `HA_HOST` and `HA_CONFIG_DIR`, or `scripts/deploy.local`, which git ignores.
- GitHub runs HACS validation and the tests on every push.
- **Testing:** card and installer tests pass. The deploy script was run against a stand-in server folder, not the real server.
- **Not deployed** to the server: nothing on the dashboard itself changed.
- **Later the same day:** replaced place, county, station and webcam names in the published files with placeholders. The real dashboard is now `dashboards/fish-dashboard.local.yaml`, which git ignores and `scripts/deploy.sh` uses when present.

## 1.3.0 (2026-12-14): Works on phones

**Request:** Make both dashboards work on mobile.

- All 7 days of scores fit on a phone screen; scores, buttons and the date box are larger for fingers.
- Sliding a finger across the hourly chart picks the hour. Sliding up or down still scrolls the page.
- On narrow screens, UV numbers and wind arrows show for every other hour so they do not overlap.
- **Testing:** card and installer tests pass. In a local Home Assistant, the page was checked at 375 pixels, with checks at 320 and 430, sideways and desktop widths. Scrolling, sliding and tapping were tested with simulated touches in Chrome, not on a real phone.
- **Deployed** to the server on 2026-12-14 with one restart for both dashboards. The live page was not viewed while signed in.

## 1.2.0 (2026-12-13): UV and wind direction

**Request:** Add UV indicators and wind direction to both fishing dashboards.

- The hourly chart shows UV and wind for this moment, a UV row and a wind arrow row under the hours, and both in the selected hour's details. They do not change the score.
- Past values come from recorded UV (Google) and wind direction (OpenWeatherMap). The forecast has hourly UV for 24 hours, then only each day's highest; wind direction covers the whole forecast.
- A day whose recorded weather never changed now gets a warning. October 4, 2026 is one.
- **Testing:** card and installer tests pass. Rendered in a local Home Assistant at desktop and phone widths, light and dark, with a copy of the recorded weather and made-up forecasts.
- **Deployed** to the server on 2026-12-13 with one restart for both dashboards. The live page was not viewed while signed in.

## 1.1.0 (2026-12-13): Hour-by-hour chart, first deployment

**Request:** An hourly chart for both fishing dashboards that can go into the future and the past; deploy both to the server.

- New card `custom:fish-dashboard-hourly`.
- The hourly fishing chart: choose a place, fish and day; step by day or hour, or jump to a date. The past uses recorded weather, the future about 6 days of forecasts.
- Repeats Fishing Assistant's hourly formula, which it uses but does not publish. Nothing is sent to a new service.
- **Testing:** hourly scores, sun and moon events match the output of Fishing Assistant's own code for 16 days of made-up weather (`tests/fishing_assistant_hours.json`). Rendered in a local Home Assistant at desktop and phone widths with a copy of the recorded weather and made-up forecasts. Fixed from that: coordinates in the weather service's entity name reached the chart's note, and the highest bar was drawn too short.
- **Deployed** to the server on 2026-12-13 with one restart for both dashboards; configuration check passed. The live page was not viewed while signed in.

## 1.0.0 (2026-12-13): Port from Weather Hub

**Request:** Port the fishing dashboard to `../ha-fish-dashboard`.

- Moved a copy of Weather Hub 1.2.0's Fishing page into its own project: card (`custom:fish-dashboard-card`), dashboard, installer, tests and README. Weather Hub is unchanged.
- The card holds only the fishing part of the hub card. Weather Hub's other cards were replaced with built-in Home Assistant cards; the air pressure graph is now `history-graph` instead of `mini-graph-card`.
- Fixed while porting: each place's table keeps its own sideways scroll position when scores update.
- **Testing:** card and installer tests pass. Rendered on a local test Home Assistant at desktop and phone widths with made-up scores, next to the Weather Hub card.
