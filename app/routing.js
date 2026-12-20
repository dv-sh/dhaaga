// Daily Delhi windows. Elapsed minutes may cross midnight.
const { itemKey } = require('./scheduler');
const initialAreas = {
  Saket: [28.5245, 77.2066],
  'Hauz Khas': [28.5494, 77.2001],
  'Lajpat Nagar': [28.5677, 77.2433],
};
const destinations = {
  ...initialAreas,
  'Connaught Place': [28.6328, 77.2197],
  'IIT Delhi': [28.545, 77.1926],
  'Green Park': [28.558, 77.207],
  Kalkaji: [28.539, 77.259],
};
const areas = destinations;
const speeds = { walk: 5, cycle: 14, motor: 20 };
function fits(lines, minutes, buffer = 0, start = Date.now()) {
  return lines.every(
    (l) => !l.deadline || Date.parse(l.deadline + '+05:30') >= start + (minutes + buffer) * 60000,
  );
}
const minute = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
const clock = (value) =>
  [Math.floor(value / 60) % 24, value % 60].map((n) => String(n).padStart(2, '0')).join(':');
const delhiNow = () => (Math.floor(Date.now() / 60000) + 330) % 1440;
const MAX_WAIT = 10,
  MAX_EXTRA = 15;
function travel(a, b, mode = 'motor') {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a[0] - b[0]) * rad) / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((a[1] - b[1]) * rad) / 2) ** 2;
  const km = 12742 * Math.asin(Math.sqrt(Math.min(h, 1)));
  // Straight-line distance with road allowance, mode-specific average speed.
  return Math.max(1, Math.ceil((km * 1.3 * 60) / speeds[mode]));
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

function timeline(origin, sites, now, late = false, mode = 'motor') {
  let at = now,
    prev = origin;
  const stops = [];
  for (const site of sites) {
    const ride = travel(prev, site.coords, mode);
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
        deadline: req.deadline,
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

function detour(
  state,
  sites,
  origin,
  first,
  shelter,
  base,
  now,
  alreadyCollected = false,
  plan = {},
  reserved = [],
) {
  const before = alreadyCollected ? [] : [first];
  const direct = timeline(origin, [...before, shelter], now, false, plan.mode);
  if (!direct) return null;
  const choices = [];
  for (const other of sites) {
    if (other.id === first.id) continue;
    const route = timeline(origin, [...before, other, shelter], now, false, plan.mode);
    if (!route || route.minutes - direct.minutes > MAX_EXTRA) continue;
    const lines = pack(state, other, shelter, base);
    if (
      !lines.length ||
      !fits([...base, ...reserved, ...lines], route.minutes, 5, plan.start) ||
      extraOverBudget(route.minutes - direct.minutes, plan)
    )
      continue;
    const extra = route.minutes - direct.minutes;
    // Counterfactual for this exact load, assuming another volunteer at the same origin.
    const separate = alreadyCollected ? null : timeline(origin, [other, shelter], now, false, plan.mode);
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

function extraOverBudget(extra, plan) {
  return plan.end && plan.added + extra > plan.budget;
}
function offers(state, centres, origin, now, plan = {}) {
  const sources = centres.filter((c) => c.role === 'collection');
  const result = [];
  for (const shelter of centres.filter((c) => c.role === 'shelter')) {
    for (const site of sources) {
      const lines = pack(state, site, shelter);
      if (!lines.length) continue;
      const route = timeline(origin, [site, shelter], now, false, plan.mode);
      if (!route) continue;
      const onward = plan.end ? travel(shelter.coords, destinations[plan.end], plan.mode) : 0;
      const normal = plan.end ? travel(origin, destinations[plan.end], plan.mode) : 0;
      const added = route.minutes + onward - normal;
      if (plan.end && added > plan.budget) continue;
      const feasible = lines.filter((l) => fits([l], route.minutes, 0, plan.start));
      if (!feasible.length) continue;
      const journey = { ...plan, added, normal, onward };
      result.push({
        ...route,
        from: site.id,
        to: shelter.id,
        lines: feasible,
        journey,
        ...score(feasible),
        option: detour(state, sources, origin, site, shelter, feasible, now, false, journey),
      });
    }
  }
  return result.sort(
    (a, b) =>
      Number(b.urgent > 0) - Number(a.urgent > 0) ||
      a.journey.added - b.journey.added ||
      a.minutes - b.minutes ||
      b.units - a.units,
  );
}
module.exports = { destinations, speeds, fits, areas, offers, delhiNow, timeline, detour, visit };
