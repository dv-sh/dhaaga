// Synthetic, independent dispatch waves. No drive data or writes.
const { offers, destinations } = require('./routing');
const start = Date.parse('2026-12-20T16:00:00+05:30');
function generator(seed) {
  return (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed * n) / 4294967296);
  };
}
function wave(rand) {
  const point = () => [28.51 + rand(700) / 10000, 77.18 + rand(650) / 10000];
  const centre = (id, role) => ({
    id,
    role,
    coords: point(),
    opens: '10:00',
    closes: rand(3) ? '19:00' : '16:45',
  });
  const centres = Array.from({ length: 6 }, (_, i) => centre('c' + i, 'collection'));
  const state = { requests: [], stock: [] };
  for (let i = 0; i < 4; i++) {
    const shelter = 's' + i;
    centres.push(centre(shelter, 'shelter'));
    const a = rand(6),
      b = (a + 1 + rand(5)) % 6;
    for (const source of [a, b]) {
      const id = state.requests.length,
        item = 'lot' + id,
        needed = 1 + rand(9);
      const priority = rand(3) === 0;
      const deadline = priority ? '2026-12-20T16:' + (25 + rand(35)) : undefined;
      state.requests.push({ id, item, shelter, needed, priority, deadline, reserved: 0, delivered: 0 });
      state.stock.push({ id, item, location: 'c' + source, available: needed });
    }
  }
  const ends = Object.keys(destinations);
  const drivers = Array.from({ length: 5 }, () => ({
    origin: point(),
    plan: { mode: rand(4) ? 'motor' : 'cycle', start, end: ends[rand(ends.length)], budget: 15 + rand(41) },
  }));
  // Each lot has exactly one matching source. Removing used lots cannot create a new bundle.
  const candidates = drivers.map((d) =>
    offers(state, centres, d.origin, 960, d.plan).flatMap((r) => {
      const options = [r];
      if (r.option)
        options.unshift({
          ...r,
          lines: [...r.lines, ...r.option.lines],
          minutes: r.option.minutes,
          via: r.option.via,
        });
      return options.map((o) => ({
        mask: o.lines.reduce((m, l) => m | (1 << l.request_id), 0),
        units: o.lines.reduce((n, l) => n + l.quantity, 0),
        urgent: o.lines.reduce((n, l) => n + (l.priority ? l.quantity : 0), 0),
        deadlines: o.lines.filter((l) => l.deadline).length,
        extra: o.journey.added + o.minutes - r.minutes,
        minutes: o.minutes,
        approach: o.stops[0].ride,
        trips: 1,
        detours: Number(!!o.via),
      }));
    }),
  );
  return { state, candidates };
}
const blank = () => ({
  mask: 0,
  units: 0,
  urgent: 0,
  deadlines: 0,
  extra: 0,
  minutes: 0,
  trips: 0,
  detours: 0,
});
function add(a, b) {
  const c = blank();
  for (const k in c) c[k] = a[k] + b[k];
  c.mask = a.mask | b.mask;
  return c;
}
function greedy(candidates, near) {
  let picked = blank();
  for (const list of candidates) {
    const options = list.filter((o) => !(o.mask & picked.mask) && (!near || !o.detours));
    if (near) options.sort((a, b) => a.approach - b.approach || a.extra - b.extra);
    if (options.length) picked = add(picked, options[0]);
  }
  return picked;
}
function better(a, b) {
  return (
    !b ||
    a.urgent > b.urgent ||
    (a.urgent === b.urgent && (a.units > b.units || (a.units === b.units && a.extra < b.extra)))
  );
}
// Dynamic programming over the 8-bit set of delivered request lines.
function batch(candidates) {
  let states = new Map([[0, blank()]]);
  for (const list of candidates) {
    const next = new Map(states);
    for (const [mask, current] of states) {
      for (const trip of list) {
        if (mask & trip.mask) continue;
        const candidate = add(current, trip);
        if (better(candidate, next.get(candidate.mask))) next.set(candidate.mask, candidate);
      }
    }
    states = next;
  }
  return [...states.values()].reduce((a, b) => (better(a, b) ? a : b));
}
function simulate(seed = 42, waves = 40) {
  if (!Number.isInteger(seed) || seed < 1 || seed > 999999) seed = 42;
  if (![10, 20, 40, 80].includes(waves)) waves = 40;
  const rand = generator(seed);
  const totals = [blank(), blank(), blank()];
  let demand = 0,
    urgent = 0,
    deadlines = 0;
  for (let i = 0; i < waves; i++) {
    const { state, candidates } = wave(rand);
    for (const r of state.requests) {
      demand += r.needed;
      if (r.priority) {
        urgent += r.needed;
        deadlines++;
      }
    }
    const results = [greedy(candidates, true), greedy(candidates, false), batch(candidates)];
    results.forEach((r, i) => (totals[i] = add(totals[i], r)));
  }
  const rows = totals.map(({ mask, ...r }, i) => ({
    ...r,
    name: ['Nearest pickup', 'Dhaaga', 'Batch optimizer'][i],
    unmet: demand - r.units,
    missed: deadlines - r.deadlines,
  }));
  return { seed, waves, volunteers: waves * 5, requests: waves * 8, demand, urgent, deadlines, rows };
}
if (require.main === module)
  console.log(JSON.stringify(simulate(Number(process.argv[2]), Number(process.argv[3])), null, 2));
module.exports = { simulate };
