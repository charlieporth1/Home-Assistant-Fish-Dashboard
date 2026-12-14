/**
 * Fish Dashboard: one zero-dependency Home Assistant card that shows Fishing Assistant's scores.
 *
 *   type: custom:fish-dashboard-card
 *
 * No network requests of its own: everything comes from the `hass` object.
 */
const VERSION = '1.0.0';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const asArray = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

const globToRegExp = (glob) => new RegExp(
  `^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);

const deviceName = (hass, id) => {
  const dev = hass.devices?.[hass.entities?.[id]?.device_id];
  return dev ? dev.name_by_user || dev.name || '' : '';
};

/** Every Fishing Assistant sensor, minus hidden ones and the `exclude` globs. */
const findSensors = (hass, config = {}) => {
  const include = asArray(config.include).map(globToRegExp);
  const exclude = asArray(config.exclude).map(globToRegExp);
  return Object.keys(hass.states).filter((id) => id.startsWith('sensor.')
    && (include.length ? include.some((r) => r.test(id)) : hass.entities?.[id]?.platform === 'fishing_assistant')
    && !hass.entities?.[id]?.hidden && !exclude.some((r) => r.test(id))).sort();
};

const FISH_NAMES = {
  muskellunge: 'Muskie', pike: 'Northern pike', salmon_atlantic: 'Atlantic salmon', salmon_chinook: 'Chinook salmon',
};
const fishName = (f) => FISH_NAMES[f] || String(f || '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const zoneOffset = (tz, now) => {
  const at = (timeZone) => new Date(now.toLocaleString('en-US', { timeZone })).getTime();
  try { return (at(tz) - at('UTC')) / 3600000; } catch { return null; }
};

/**
 * Fishing Assistant scores by place. A failed download leaves a score of 0 with no forecast behind it,
 * so only the forecast counts as data.
 */
const readFishing = (hass, ids, now = new Date()) => {
  const places = new Map();
  for (const id of ids) {
    const a = hass.states[id]?.attributes || {};
    const name = deviceName(hass, id) || a.location || 'Fishing spot';
    const key = `${name}|${a.lat}|${a.lon}`;
    if (!places.has(key)) places.set(key, { name, body: a.body_type || '', tz: a.timezone, rows: [] });
    const p = places.get(key);
    p.tz ||= a.timezone;
    p.body ||= a.body_type || '';
    p.rows.push({ id, fish: fishName(a.fish || hass.states[id]?.attributes?.friendly_name || id), forecast: a.forecast || {}, next: a.next_top_window });
  }
  return [...places.values()].map((p) => {
    let today;
    try { today = now.toLocaleDateString('en-CA', { timeZone: p.tz }); } catch { today = now.toLocaleDateString('en-CA'); }
    const days = [...new Set(p.rows.flatMap((r) => Object.keys(r.forecast)))].filter((d) => d >= today).sort().slice(0, 7);
    const rows = p.rows.map((r) => {
      const scores = days.map((d) => (Number.isFinite(r.forecast[d]?.score) ? r.forecast[d].score : null));
      const have = scores.filter((s) => s != null);
      return { ...r, scores, windows: days.map((d) => r.forecast[d]?.best_window || ''), best: have.length ? Math.max(...have) : -1, sum: have.reduce((x, y) => x + y, 0) };
    }).sort((x, y) => y.best - x.best || y.sum - x.sum || x.fish.localeCompare(y.fish));
    const here = zoneOffset(hass.config?.time_zone, now);
    const there = zoneOffset(p.tz, now);
    return { ...p, today, days, rows, far: here != null && there != null && Math.abs(here - there) > 4 };
  });
};

const STYLE = `
:host{display:block;container-type:inline-size}
ha-card{padding:16px;color:var(--primary-text-color);box-sizing:border-box;height:100%}
h2{font-size:16px;font-weight:500;margin:0 0 12px;display:flex;gap:8px;align-items:center}
h2 .count{margin-left:auto;font-size:12px;font-weight:400;color:var(--secondary-text-color)}
ha-icon{--mdc-icon-size:20px;color:var(--secondary-text-color);flex:none}
button{font:inherit;color:inherit;background:none;border:0;padding:0;text-align:inherit;cursor:pointer}
button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px;border-radius:4px}
.muted{color:var(--secondary-text-color)}
.empty{color:var(--secondary-text-color);font-size:14px}
.scroll{overflow-x:auto;margin:0 -16px;padding:0 16px}
table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}
th,td{padding:8px 12px;border-bottom:1px solid var(--divider-color);text-align:right;vertical-align:middle;white-space:nowrap}
thead th{font-weight:500;font-size:12px;color:var(--secondary-text-color);vertical-align:bottom;white-space:normal;min-width:64px}
th:first-child,td:first-child{text-align:left;position:sticky;left:0;background:var(--ha-card-background,var(--card-background-color,#fff));padding-left:0}
tbody th{font-weight:400}
.waters{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,600px),1fr));gap:24px 32px}
.waters section{min-width:0}
.best{display:block;font-size:14px;margin:0 0 12px;width:100%}
.best b{font-weight:500}
.warnbox{display:flex;gap:8px;font-size:14px;margin:0 0 12px}
.warnbox ha-icon{color:var(--warning-color,#ffa600)}
.fish th,.fish td{padding:4px 2px}
.fish thead th{min-width:44px;text-align:center;font-weight:400}
.fish thead th:first-child{text-align:left}
.fish th:first-child{padding-right:12px}
.fish td:last-child,.fish thead th:last-child{text-align:right;padding-left:12px}
.fish .s{display:block;width:100%;min-width:40px;line-height:28px;border-radius:4px;text-align:center;background:color-mix(in srgb,#2a78d6 calc(var(--s)*6%),transparent)}
.fish .s.good{font-weight:700;outline:2px solid var(--primary-text-color);outline-offset:-2px}
.scale{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:16px;font-size:12px;color:var(--secondary-text-color)}
.scale i{width:96px;height:10px;border-radius:4px;background:linear-gradient(90deg,transparent,color-mix(in srgb,#2a78d6 60%,transparent));border:1px solid var(--divider-color)}
`;

const RENDER_MS = 2000;

class FishDashboardCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._html = null;
    this.shadowRoot.addEventListener('click', (ev) => this._click(ev));
    this._onVisibility = () => { if (!document.hidden) this._schedule(); };
  }

  static getStubConfig() { return { good: 6 }; }

  setConfig(config) {
    if (config.good != null && !Number.isFinite(config.good)) throw new Error('fish-dashboard-card: "good" must be a number');
    this._config = config;
    this._html = null;
    this._last = 0;
    this._schedule();
  }

  set hass(hass) {
    const prev = this._hass;
    this._hass = hass;
    if (prev && this._html != null && prev.entities === hass.entities && prev.devices === hass.devices && prev.locale === hass.locale
      && Object.keys(prev.states).length === Object.keys(hass.states).length
      && !this._ids.some((id) => prev.states[id] !== hass.states[id])) return;
    this._schedule();
  }

  get hass() { return this._hass; }

  connectedCallback() {
    document.addEventListener('visibilitychange', this._onVisibility);
    this._schedule();
  }

  disconnectedCallback() {
    document.removeEventListener('visibilitychange', this._onVisibility);
    clearTimeout(this._timer);
    this._timer = null;
  }

  getCardSize() { return 12; }

  getGridOptions() { return { columns: 'full', rows: 'auto' }; }

  // At most one redraw every two seconds, and none while the tab is hidden.
  _schedule() {
    if (!this._config || !this._hass || !this.isConnected || document.hidden || this._timer) return;
    const wait = RENDER_MS - (Date.now() - (this._last || 0));
    if (wait <= 0) { this._render(); return; }
    this._timer = setTimeout(() => { this._timer = null; if (!document.hidden) this._render(); }, wait);
  }

  _render() {
    this._last = Date.now();
    this._ids = findSensors(this._hass, this._config);
    let body = this.shadowRoot.querySelector('#body');
    if (!body) {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card><div id="body"></div></ha-card>`;
      body = this.shadowRoot.querySelector('#body');
    }
    const html = this._draw(this._hass, this._config, this._ids);
    if (html === this._html) return;
    // Redrawing replaces the buttons and tables, so put focus and sideways scrolling back.
    const focusKey = this.shadowRoot.activeElement?.dataset?.key;
    const scroll = [...body.querySelectorAll('.scroll')].map((n) => n.scrollLeft);
    this._html = html;
    body.innerHTML = html;
    body.querySelectorAll('.scroll').forEach((n, i) => { n.scrollLeft = scroll[i] || 0; });
    if (focusKey) [...body.querySelectorAll('[data-key]')].find((n) => n.dataset.key === focusKey)?.focus();
  }

  _click(ev) {
    const entityId = ev.target.closest?.('[data-entity]')?.dataset.entity;
    if (entityId) this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }));
  }

  _head(title, icon, count) {
    return title ? `<h2>${icon ? `<ha-icon icon="${esc(icon)}"></ha-icon>` : ''}${esc(title)}${count ? `<span class="count">${esc(count)}</span>` : ''}</h2>` : '';
  }

  // Every fish for the next seven days, best first.
  _draw(hass, config, ids) {
    const head = this._head(config.title, config.icon);
    if (!ids.length) return `${head}<div class="empty">Fishing Assistant is not reporting anything.</div>`;
    const good = config.good ?? 6;
    const lang = hass.locale?.language || hass.language || 'en';
    const hour12 = { 12: true, 24: false }[hass.locale?.time_format];
    const hours = (w) => {
      const h = [...String(w).matchAll(/(\d\d):(\d\d)/g)].map((m) => new Date(2000, 0, 1, +m[1], +m[2]));
      if (h.length !== 2) return '';
      return new Intl.DateTimeFormat(lang, { hour: 'numeric', ...(hour12 === false ? { minute: '2-digit' } : {}), hour12 }).formatRange(h[0], h[1]);
    };
    const day = (d, opts) => new Date(`${d}T12:00`).toLocaleDateString(lang, opts);
    const waters = readFishing(hass, ids).map((p) => {
      const dayName = (d) => (d === p.today ? 'Today' : day(d, { weekday: 'short' }));
      const blank = p.rows.filter((r) => r.best < 0).length;
      const top = p.rows[0];
      let best = `<div class="best empty">No forecast right now. Fishing Assistant could not get its weather data.</div>`;
      if (top.best === 0) best = '<div class="best">Every fish scores 0 all week.</div>';
      if (top.best > 0) {
        const i = top.scores.indexOf(top.best);
        const same = p.rows.filter((r) => r.scores[i] === top.best).length - 1;
        const when = hours(top.windows[i]);
        best = `<button class="best" data-entity="${esc(top.id)}" data-key="best${esc(p.name)}">Best this week: <b>${esc(top.fish)}${same ? ` and ${same} more` : ''}, ${
          p.days[i] === p.today ? 'today' : esc(day(p.days[i], { weekday: 'long' }))}, ${top.best} of 10</b>${when ? ` (${esc(when)})` : ''}</button>`;
      }
      const far = p.far ? `<div class="warnbox"><ha-icon icon="mdi:map-marker-alert"></ha-icon><span>This spot is set to the ${esc(p.tz)} time zone, so these scores are for the wrong place. Set it up again in Fishing Assistant with the right coordinates.</span></div>` : '';
      const cell = (r, i) => {
        const s = r.scores[i];
        if (s == null) return '<td class="muted" style="text-align:center" aria-label="No data">–</td>';
        const tip = `${r.fish}, ${day(p.days[i], { weekday: 'long', month: 'short', day: 'numeric' })}: ${s} of 10${r.windows[i] ? `, best ${hours(r.windows[i])}` : ''}`;
        return `<td><button class="s${s >= good ? ' good' : ''}" style="--s:${Math.max(0, Math.min(10, s))}" title="${esc(tip)}" aria-label="${esc(tip)}" data-entity="${esc(r.id)}" data-key="${esc(r.id + i)}">${s}</button></td>`;
      };
      const next = (r) => {
        const [, when, w] = /^(\w+): (.*)$/.exec(r.next || '') || [];
        return when && hours(w) ? `${when} ${hours(w)}` : '–';
      };
      return `<section>${this._head(p.name, p.body === 'river' ? 'mdi:waves' : 'mdi:fish', `${p.rows.length} fish${blank ? `, ${blank} without data` : ''}`)}${far}${p.far ? '' : best}${
        p.days.length ? `<div class="scroll"><table class="fish"><thead><tr><th scope="col">Fish</th>${p.days.map((d) => `<th scope="col">${esc(dayName(d))}<br>${esc(day(d, { day: 'numeric' }))}</th>`).join('')}<th scope="col">Next best hours</th></tr></thead><tbody>${
          p.rows.map((r) => `<tr><th scope="row">${esc(r.fish)}</th>${p.days.map((_, i) => cell(r, i)).join('')}<td class="muted">${esc(next(r))}</td></tr>`).join('')}</tbody></table></div>` : ''}</section>`;
    }).join('');
    return `${head}<div class="waters">${waters}</div><div class="scale"><span>0 poor</span><i></i><span>10 best</span><span>Outlined: ${good} or higher</span></div>`;
  }
}

if (!customElements.get('fish-dashboard-card')) customElements.define('fish-dashboard-card', FishDashboardCard);

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === 'fish-dashboard-card')) {
  window.customCards.push({ type: 'fish-dashboard-card', name: 'Fish Dashboard', description: 'Fishing Assistant scores for the next seven days, best fish first.' });
}

// Exposed for the Node tests.
globalThis.__fishDashboard = { findSensors, readFishing, fishName, VERSION };
