// Daily Delhi windows. Elapsed minutes may cross midnight.
const { itemKey } = require('./scheduler');
const areas = {
  Saket: [28.5245, 77.2066],
  'Hauz Khas': [28.5494, 77.2001],
  'Lajpat Nagar': [28.5677, 77.2433],
};
const minute = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
const clock = (value) =>
  [Math.floor(value / 60) % 24, value % 60].map((n) => String(n).padStart(2, '0')).join(':');
const delhiNow = () => (Math.floor(Date.now() / 60000) + 330) % 1440;
const MAX_WAIT = 10,
  MAX_EXTRA = 15;
function travel(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a[0] - b[0]) * rad) / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((a[1] - b[1]) * rad) / 2) ** 2;
  const km = 12742 * Math.asin(Math.sqrt(Math.min(h, 1)));
  // Straight-line distance with road allowance, assumed average speed 20 km/h.
  return Math.max(1, Math.ceil(km * 1.3 * 3));
}

function visit(site, arrival, service, late = false) {
  if (site.allDay) return { end: arrival + service, wait: 0 };
  const opens = minute(site.opens),
    closes = minute(site.closes);
  for (let day = -1; day <= 2; day++) {
    const start = day * 1440 + opens,
      end = day * 1440 + closes + (closes <= opens ? 1440 : 0);
    const wait = Math.max(0, start - arrival);
    if (wait <= MAX_WAIT && arrival + wait + service <= end + (late && site.grace ? 10 : 0)) {
      return { end: arrival + wait + service, wait, slack: end - arrival - wait - service };
    }
  }
  return null;
}

function timeline(origin, sites, now, late = false) {
  let at = now,
    prev = origin;
  const stops = [];
  for (const site of sites) {
    const ride = travel(prev, site.coords);
    const arrival = at + ride,
      service = site.role === 'collection' ? 5 : 3;
    const window = visit(site, arrival, service, late);
    if (!window) return null;
    at = window.end;
    stops.push({
      id: site.id,
      ride,
      wait: window.wait,
      slack: window.slack,
      service,
      arrival: clock(arrival + window.wait),
      finish: clock(at),
    });
    prev = site.coords;
  }
  return { minutes: at - now, stops };
}

function pack(state, site, shelter, base = []) {
  const lines = [];
  const demands = state.requests
    .filter((r) => r.shelter === shelter.id)
    .sort((a, b) => Number(b.priority) - Number(a.priority));
  for (const req of demands) {
    let need = req.needed - req.reserved - req.delivered;
    for (const line of base) if (line.request_id === req.id) need -= line.quantity;
    for (const stock of state.stock) {
      if (need <= 0) break;
      if (stock.location !== site.id || itemKey(stock) !== itemKey(req)) continue;
      const used = lines.filter((l) => l.stock_id === stock.id).reduce((sum, l) => sum + l.quantity, 0);
      const quantity = Math.min(stock.available - used, need);
      if (quantity <= 0) continue;
      lines.push({
        stock_id: stock.id,
        request_id: req.id,
        site: site.id,
        item: req.item,
        size: req.size || '',
        priority: req.priority,
        quantity,
      });
      need -= quantity;
    }
  }
  return lines;
}

function score(lines) {
  return {
    urgent: lines.reduce((n, l) => n + (l.priority ? l.quantity : 0), 0),
    units: lines.reduce((n, l) => n + l.quantity, 0),
  };
}

function detour(state, sites, origin, first, shelter, base, now, alreadyCollected = false) {
  const before = alreadyCollected ? [] : [first];
  const direct = timeline(origin, [...before, shelter], now);
  if (!direct) return null;
  const choices = [];
  for (const other of sites) {
    if (other.id === first.id) continue;
    const route = timeline(origin, [...before, other, shelter], now);
    if (!route || route.minutes - direct.minutes > MAX_EXTRA) continue;
    const lines = pack(state, other, shelter, base);
    if (!lines.length) continue;
    const extra = route.minutes - direct.minutes;
    // Counterfactual for this exact load, assuming another volunteer at the same origin.
    const separate = alreadyCollected ? null : timeline(origin, [other, shelter], now);
    const saved = separate ? separate.minutes - extra : 0;
    choices.push({ ...route, lines, extra, saved, via: other.id, ...score(lines) });
  }
  return (
    choices.sort(
      (a, b) =>
        b.urgent - a.urgent ||
        b.units / Math.max(1, b.extra) - a.units / Math.max(1, a.extra) ||
        a.extra - b.extra,
    )[0] || null
  );
}

function offers(state, centres, origin, now) {
  const sources = centres.filter((c) => c.role === 'collection');
  const result = [];
  for (const shelter of centres.filter((c) => c.role === 'shelter')) {
    for (const site of sources) {
      const lines = pack(state, site, shelter);
      if (!lines.length) continue;
      const route = timeline(origin, [site, shelter], now);
      if (!route) continue;
      result.push({
        ...route,
        from: site.id,
        to: shelter.id,
        lines,
        ...score(lines),
        option: detour(state, sources, origin, site, shelter, lines, now),
      });
    }
  }
  return result.sort(
    (a, b) => Number(b.urgent > 0) - Number(a.urgent > 0) || a.minutes - b.minutes || b.units - a.units,
  );
}
module.exports = { areas, offers, delhiNow, timeline, detour, visit };
