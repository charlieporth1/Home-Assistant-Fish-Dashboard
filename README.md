# Fish Dashboard

A standalone Home Assistant dashboard for [Fishing Assistant](https://github.com/bairnhard/fishing_assistant): which fish score best this week, when to go, and the weather, sun and moon behind it.

It is the Fishing page of Weather Hub (`../ha-weather-dashbaord`) as its own project. It does not need Weather Hub, and both can be installed together.

## What it shows

| Section | Contents |
|---|---|
| Scores | Each place: the best day this week, then every fish with 7 days of scores (0 to 10) and its next best hours. Best fish first; scores of 6 or more are outlined. Select a score to open its sensor |
| Hour by hour | One fish's score for every hour of a day. Step back into the past or forward into the forecast |
| Weather for fishing | Temperature, wind, air pressure, cloud, rain and thunder now; 7-day forecast; weather alerts |
| Sun and moon | Dawn to dusk, moonrise, moon overhead, moonset, moon phase, next new and full moon; air pressure over 3 days |
| History and alerts | Daily scores over 90 days for three fish; on/off switches for the fishing alert automations |

New fish and places added in Fishing Assistant appear by themselves.

## Reading the scores

- Fishing Assistant uses **air temperature** in place of water temperature, so scores sit near 0 in a cold winter. They say nothing about ice fishing or ice safety.
- It downloads weather separately for every fish, and some downloads time out. Those fish show dashes, not 0, until a later update (it tries every 30 minutes).
- A warning appears when a place's time zone is more than 4 hours from Home Assistant's. That usually means a wrong coordinate, such as a missing minus sign.

## Hour by hour

Pick a place, a fish and a day. The arrows move one day, the date box jumps to any day, and the left and right arrow keys move by hour, on into the next day. Select an hour for its weather and what else counts.

- **Past:** from recorded hourly weather, as far back as Home Assistant has it (September 7, 2026 here). Hours without a recording show a dash.
- **Future:** about 6 days. Google covers the first 24 hours; after that the National Weather Service forecast leaves out cloud, rain amount and air pressure, so those are estimated and the chart says so.
- **UV and wind direction:** shown for this moment, under every hour, and for the hour you select. Arrows point the way the wind blows. Neither changes the score, because Fishing Assistant's formula does not use them.
- Hourly UV is forecast for the first 24 hours only. After that the chart gives the day's highest UV instead.
- **On a phone:** slide a finger across the chart to move through the hours; sliding up or down scrolls the page. UV numbers and wind arrows show for every other hour.
- A day when the recorded weather never changed (October 4, 2026 here) gets a warning: its sensors were probably stuck.
- Fishing Assistant publishes only daily averages. The chart repeats its formula for each hour, and the tests compare it with Fishing Assistant's own output. The weather comes from your own weather entities rather than Open-Meteo, so a day's hours may not average to exactly its daily score.
- Past scores are recalculated from what the weather was. They are not the forecast shown at the time.
- Every place uses the same weather entities. A spot far from home needs its own card with nearby ones.
- Nothing is sent to a new service. Sun and moon times are worked out in the browser.
- Fishing Assistant's formula could change in an update. The chart would need the same change.

```yaml
type: custom:fish-dashboard-hourly
fish: walleye                  # shown first (Fishing Assistant's own name)
place: Home                    # shown first
good: 6                        # height of the dashed line
now: weather.home_2            # UV and wind at this moment
forecast: [weather.home_2, weather.home_airport]   # first one with a value for an hour wins
past:                          # sensors with long-term statistics; the first three are needed
  temperature: sensor.home_temperature_2
  wind: sensor.home_wind_speed_2
  cloud: sensor.home_cloud_coverage
  pressure: sensor.home_atmospheric_pressure
  precipitation: sensor.home_precipitation_intensity
  uv: sensor.home_uv_index_2
  wind_direction: sensor.openweathermap_wind_bearing   # degrees the wind comes from
```

## Needs

- Home Assistant with the Fishing Assistant integration
- The Weather Alerts card (`custom:weatheralerts-alert-card`) for the alerts box. Remove that card from the YAML if you do not use it

Everything else is built into Home Assistant. The entity names in `dashboards/fish-dashboard.yaml` belong to this installation; change them for another one. The score card itself finds its sensors without any names.

## Install

```bash
scripts/deploy.sh
```

This connects to the server over Tailscale with your SSH key and needs passwordless `sudo` there. It:

1. copies the card to `www/fish-dashboard/` and the dashboard to `fish-dashboard.yaml`
2. adds the `fish-dashboard` dashboard to `configuration.yaml` and the card to `.storage/lovelace_resources`, each with a dated `.bak-…` copy first
3. runs Home Assistant's configuration check, and puts the old file back if it fails
4. restarts Home Assistant if the configuration or the card changed. A change to the dashboard YAML alone needs no restart

Then open `/fish-dashboard/fishing`, or **Fishing** in the sidebar.

| Variable | Use |
|---|---|
| `HA_HOST`, `HA_CONTAINER`, `HA_CONFIG_DIR` | Install somewhere else |
| `NO_RESTART=1` | Install, but leave the restart to you |

### By hand

Copy the two files as above, add the resource `/local/fish-dashboard/fish-dashboard-card.js` (JavaScript module), add this to `configuration.yaml` and restart:

```yaml
lovelace:
  dashboards:
    fish-dashboard:
      mode: yaml
      filename: fish-dashboard.yaml
      title: Fishing
      icon: mdi:fish
      show_in_sidebar: true
```

## Use the card in another dashboard

```yaml
type: custom:fish-dashboard-card
```

| Option | Default | Use |
|---|---|---|
| `good` | `6` | Scores from here up are outlined |
| `title`, `icon` | none | Heading above the places |
| `include` | all Fishing Assistant sensors | Show only these sensors; `*` works as a wildcard |
| `exclude` | none | Leave these sensors out, such as `sensor.my_river_*` |

## Tests

```bash
node --test tests/test_card.mjs
python3 tests/test_install.py
```

## Remove

Delete the `fish-dashboard` block from `configuration.yaml`, the card under **Settings → Dashboards → Resources**, then `fish-dashboard.yaml` and `www/fish-dashboard/` from the config folder, and restart.
