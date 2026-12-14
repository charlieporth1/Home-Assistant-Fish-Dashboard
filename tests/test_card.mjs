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
new Function(readFileSync(new URL('../www/fish-dashboard/fish-dashboard-card.js', import.meta.url), 'utf8'))();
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
