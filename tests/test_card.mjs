// Run: node --test tests/test_card.mjs
// Every name, id and coordinate here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

class FakeElement {
  attachShadow() { this.shadowRoot = { addEventListener() {} }; return this.shadowRoot; }
}
const defined = new Map();
globalThis.HTMLElement = FakeElement;
globalThis.window = globalThis;
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
globalThis.customElements = { define: (n, c) => defined.set(n, c), get: (n) => defined.get(n) };
new Function(readFileSync(new URL('../dist/fish-dashboard-card.js', import.meta.url), 'utf8'))();
const fish = globalThis.__fishDashboard;
const Card = defined.get('fish-dashboard-card');

test('sorted by best score, past days dropped, failed downloads are not zeros', () => {
  const st = (fish, forecast, timezone = 'America/Chicago', location = 'Lake') => ({ state: '0', attributes: { fish, forecast, timezone, location, lat: 1, lon: 1 } });
  const f = (score) => ({ score, best_window: '06:00 – 08:00' });
  const hass = { config: { time_zone: 'America/Chicago' }, entities: {}, devices: {}, states: {
    'sensor.a': st('walleye', { '2026-07-01': f(9), '2026-07-02': f(2), '2026-07-03': f(4) }),
    'sensor.b': st('pike', { '2026-07-02': f(6) }),
    'sensor.c': st('carp', {}),
    'sensor.d': st('carp', { '2026-07-03': f(1) }, 'Asia/Shanghai', 'River'),
  } };
  const [lake, river] = fish.readFishing(hass, Object.keys(hass.states), new Date('2026-07-02T18:00:00Z'));
  assert.deepEqual(lake.days, ['2026-07-02', '2026-07-03']);
  assert.deepEqual(lake.rows.map((r) => [r.fish, ...r.scores]), [['Northern pike', 6, null], ['Walleye', 2, 4], ['Carp', null, null]]);
  assert.equal(lake.far, false);
  assert.equal(river.far, true);
  assert.deepEqual(river.days, ['2026-07-03']);
});

test('finds Fishing Assistant sensors, minus hidden and excluded ones', () => {
  const own = { platform: 'fishing_assistant' };
  const hass = { states: { 'sensor.a_pike': {}, 'sensor.b_carp': {}, 'sensor.c': {}, 'sensor.other': {}, 'update.x': {} },
    entities: { 'sensor.a_pike': own, 'sensor.b_carp': own, 'sensor.c': { ...own, hidden: true }, 'update.x': own } };
  assert.deepEqual(fish.findSensors(hass), ['sensor.a_pike', 'sensor.b_carp']);
  assert.deepEqual(fish.findSensors(hass, { exclude: '*_carp' }), ['sensor.a_pike']);
  assert.deepEqual(fish.findSensors(hass, { include: 'sensor.oth*' }), ['sensor.other']);
});

test('drawing: names are escaped, coordinates never shown, good scores outlined', () => {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'UTC' });
  const hass = { config: { time_zone: 'UTC' }, states: { 'sensor.a': { attributes: { fish: 'salmon_chinook', location: '<b>Pond', lat: 12.3456, lon: 65.4321, timezone: 'UTC',
    forecast: { [today]: { score: 7, best_window: '06:00 – 08:00' } } } } } };
  const html = new Card()._draw(hass, {}, ['sensor.a']);
  assert.match(html, /Best this week: <b>Chinook salmon, today, 7 of 10/);
  assert.match(html, /class="s good"/);
  assert.match(html, /&lt;b&gt;Pond/);
  assert.doesNotMatch(html, /12\.3456|65\.4321/);
  assert.match(new Card()._draw(hass, { good: 8 }, ['sensor.a']), /class="s"/);
  assert.match(new Card()._draw(hass, {}, []), /not reporting anything/);
});

// ---- Hour-by-hour chart. The fixture is output of Fishing Assistant's own code for a made-up place and weather.
const fixture = JSON.parse(readFileSync(new URL('./fishing_assistant_hours.json', import.meta.url), 'utf8'));
const { hourly } = globalThis.__fishDashboard;

test('sun and moon events match Fishing Assistant', () => {
  const clock = (s) => (s ? +s.slice(0, 2) + +s.slice(3) / 60 : null);
  const names = { sunrise: 'sunrise', sunset: 'sunset', moonrise: 'moonrise', moonset: 'moonset', overhead: 'moon_transit', underfoot: 'moon_underfoot' };
  for (const [date, theirs] of Object.entries(fixture.astro)) {
    const ours = hourly.skyEvents(hourly.hoursOfDay(date, fixture.tz), fixture.tz, fixture.lat, fixture.lon);
    for (const [a, b] of Object.entries(names)) {
      const want = clock(theirs[b]);
      if (want == null) { assert.equal(ours[a], undefined, `${date} ${a}`); continue; }
      // Within three minutes of the hour, the two may land on either side of it.
      const ok = [want - 0.05, want, want + 0.05].map((x) => Math.floor((x + 24) % 24));
      assert.ok(ok.includes(ours[a]), `${date} ${a}: ${ours[a]}, not ${theirs[b]}`);
    }
    assert.equal(ours.phaseChange, theirs.moon_phase != null, `${date} moon quarter`);
  }
});

test('hourly scores match Fishing Assistant', () => {
  let before = null;
  for (const h of fixture.hours) {
    const a = fixture.astro[h.date];
    const at = (s) => (s ? +s.slice(0, 2) : undefined);
    const sky = { sunrise: at(a.sunrise), sunset: at(a.sunset), moonrise: at(a.moonrise), moonset: at(a.moonset), overhead: at(a.moon_transit), underfoot: at(a.moon_underfoot), phaseChange: a.moon_phase != null };
    const w = { ...h, trend: before == null ? null : h.pressure - before };
    before = h.pressure;
    for (const [key, want] of Object.entries(h.scores)) {
      const [f, body] = key.split('/');
      assert.ok(Math.abs(hourly.scoreHour(h.hour, w, sky, f, body) - want) < 0.00501, `${h.date} ${h.hour} ${key}`);
    }
  }
});

test('days have 23 or 25 hours when the clocks change', () => {
  const n = (d) => hourly.hoursOfDay(d, 'America/Chicago').length;
  assert.deepEqual([n('2026-03-08'), n('2026-07-01'), n('2026-11-01')], [23, 24, 25]);
  assert.equal(hourly.addDays('2026-12-31', 1), '2027-01-01');
});

test('forecasts: units converted, first entity wins, gaps in a forecast are marked rough', () => {
  const hass = { states: {
    'weather.a': { attributes: { temperature_unit: '°F', wind_speed_unit: 'mph', pressure_unit: 'inHg', precipitation_unit: 'in' } },
    'weather.b': { attributes: { temperature_unit: '°F', wind_speed_unit: 'mph' } } } };
  const m = hourly.readForecasts(hass, ['weather.a', 'weather.b'], {
    'weather.a': { forecast: [{ datetime: '2026-07-01T12:00:00+00:00', temperature: 68, wind_speed: 10, cloud_coverage: 30, pressure: 30, precipitation: 0.1 }] },
    'weather.b': { forecast: [{ datetime: '2026-07-01T07:00:00-05:00', temperature: 10, wind_speed: 1 },
      { datetime: '2026-07-01T08:00:00-05:00', temperature: 50, wind_speed: 0, condition: 'partlycloudy', precipitation_probability: 80 }, { datetime: '2026-07-01T09:00:00-05:00' }] } });
  assert.equal(m.size, 2);
  const [a, b] = [...m.values()];
  assert.ok(Math.abs(a.temp - 20) < 1e-9 && Math.abs(a.wind - 16.09344) < 1e-9 && Math.abs(a.pressure - 1015.917) < 1e-3 && Math.abs(a.precip - 2.54) < 1e-9 && !a.rough);
  assert.deepEqual([b.temp, b.cloud, b.precip, b.pressure, b.rough], [10, 50, 0.5, null, true]);
});

test('a day joins recorded and forecast hours, and leaves unknown hours empty', () => {
  const spot = { tz: 'America/Chicago', lat: 45, lon: -93, fish: 'walleye', body: 'lake' };
  const t = hourly.hoursOfDay('2026-07-01', spot.tz);
  const w = { temp: 15, wind: 4, cloud: 60, pressure: 1010, precip: 0.5 };
  const rows = hourly.readDay(spot, '2026-07-01', new Map([[t[5], w], [t[6], w]]), new Map([[t[6], { ...w, temp: -30 }], [t[7], w]]));
  assert.deepEqual(rows.map((r, i) => (r.score == null ? null : i)).filter((x) => x != null), [5, 6, 7]);
  assert.deepEqual([rows[5].past, rows[6].past, rows[7].past, rows[6].weather.temp], [true, true, false, 15]);
  assert.equal(hourly.bestHours(rows).from, rows[5]);
  assert.equal(hourly.bestHours(rows.slice(0, 7)), null);
  assert.ok(hourly.readDay({ ...spot, fish: 'unicorn' }, '2026-07-01', new Map([[t[5], w]]), new Map()).every((r) => r.score == null));
});

test('UV and wind direction: read from forecasts, named, and never part of the score', () => {
  const hass = { states: { 'weather.a': { attributes: {} } } };
  const hour = { datetime: '2026-07-01T12:00:00+00:00', temperature: 15, wind_speed: 10 };
  const read = (extra) => [...hourly.readForecasts(hass, ['weather.a'], { 'weather.a': { forecast: [{ ...hour, ...extra }] } })][0];
  const [t, w] = read({ uv_index: 0, wind_bearing: 225 });
  assert.deepEqual([w.uv, w.bearing, read({})[1].uv, read({})[1].bearing], [0, 225, null, null]);
  const score = (x) => hourly.readDay({ tz: 'UTC', lat: 45, lon: -93, fish: 'walleye', body: 'lake' }, '2026-07-01', new Map(), new Map([[t, x]]))[12].score;
  assert.equal(score(w), score({ ...w, uv: 11, bearing: 10 }));
  assert.deepEqual([0, 2.4, 2.5, 5.5, 8, 11].map(hourly.uvLevel), ['low', 'low', 'moderate', 'high', 'very high', 'extreme']);
  assert.deepEqual([0, 360, 337.4, 22.6, 225, 270, -90].map(hourly.compass), ['north', 'north', 'northwest', 'northeast', 'southwest', 'west', 'west']);
  const daily = hourly.readDailyUv(['a', 'b'], { a: { forecast: [{ datetime: '2026-07-01T12:00:00Z', uv_index: 7 }, { datetime: '2026-07-02T12:00:00Z' }] },
    b: { forecast: [{ datetime: '2026-07-01T12:00:00Z', uv_index: 1 }, { datetime: '2026-07-02T12:00:00Z', uv_index: 3 }] } }, 'America/Chicago');
  assert.deepEqual([...daily], [['2026-07-01', 7], ['2026-07-02', 3]]);
});

test('a day of stuck sensors is recognized', () => {
  const rows = (f) => Array.from({ length: 8 }, (_, i) => ({ past: true, weather: { temp: f(i), wind: 5, cloud: 50, pressure: 1010 } }));
  assert.deepEqual([hourly.isStuck(rows(() => 9)), hourly.isStuck(rows((i) => i)), hourly.isStuck(rows(() => 9).slice(0, 3)), hourly.isStuck([])], [true, false, false, false]);
});

test('a finger on the hourly chart picks the hour under it, and stays inside the day', () => {
  const at = (x) => hourly.hourAt(x, 40, 240, 24);
  assert.deepEqual([at(40), at(49), at(51), at(165), at(279)], [0, 0, 1, 12, 23]);
  assert.deepEqual([at(-100), at(280), at(999)], [0, 23, 23]);
  assert.equal(hourly.hourAt(279, 40, 240, 23), 22); // the day the clocks go forward
});

test('cards added from the card picker start with a setup they accept', () => {
  const hass = { states: { 'sensor.a': {}, 'weather.lake': {} } };
  for (const C of defined.values()) new C().setConfig(C.getStubConfig(hass));
  assert.deepEqual(defined.get('fish-dashboard-hourly').getStubConfig(hass).forecast, ['weather.lake']);
});
