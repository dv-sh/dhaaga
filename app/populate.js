// Additive fixtures for the local account pilot only. Coordinates and addresses are illustrative.
const { randomUUID } = require('node:crypto');
const { applyAction } = require('./workflow');
const { timeline, detour } = require('./routing');
const districtPairs = [
  ['Hauz Khas', 28.549, 77.2, 'Safdarjung', 28.566, 77.198],
  ['Nehru Place', 28.548, 77.251, 'Govindpuri', 28.535, 77.264],
  ['Defence Colony', 28.573, 77.229, 'Nizamuddin', 28.588, 77.251],
  ['Lodhi Road', 28.59, 77.222, 'Khan Market', 28.601, 77.227],
  ['Connaught Place', 28.633, 77.219, 'Paharganj', 28.647, 77.213],
  ['Karol Bagh', 28.65, 77.19, 'Patel Nagar', 28.646, 77.166],
  ['Rajouri Garden', 28.646, 77.121, 'Tilak Nagar', 28.637, 77.096],
  ['Janakpuri', 28.621, 77.087, 'Uttam Nagar', 28.621, 77.057],
  ['Dwarka Sector 10', 28.582, 77.057, 'Palam', 28.591, 77.083],
  ['Rohini Sector 7', 28.712, 77.119, 'Pitampura', 28.696, 77.132],
  ['Model Town', 28.702, 77.192, 'Azadpur', 28.707, 77.175],
  ['Kamla Nagar', 28.682, 77.204, 'Kashmere Gate', 28.667, 77.228],
  ['Preet Vihar', 28.641, 77.296, 'Laxmi Nagar', 28.63, 77.278],
  ['Mayur Vihar', 28.606, 77.293, 'Trilokpuri', 28.61, 77.31],
  ['Jasola', 28.54, 77.29, 'Sarita Vihar', 28.528, 77.288],
  ['Chhatarpur', 28.506, 77.175, 'Mehrauli', 28.521, 77.18],
];
const names =
  'Aarav Isha Diya Aman Kavya Arjun Riya Neel Ananya Rohan Aditi Sahil Naina Farhan Simran Vihaan Sara Imran Devika Adil Nisha Karan Noor Kriti Ishaan Pooja Arnav Tanvi Ayush Madhav Rhea Varun Muskan Yash Sanya Harsh Prisha Vikram'.split(
    ' ',
  );
const contacts =
  'Veena Manish Farah Viraj Nandini Ravi Shreya Sameer Yasmin Ajay Priti Kunal Divya Arif Mohit Ritu Kiran Anil Anjali Rehan Ankur Anisha Jatin Shaan Priya Faiz Madhuri Sunita Raj Anita Leena Aditya'.split(
    ' ',
  );
const variants = [
  ['Blankets', ''],
  ...['Jackets', 'Socks', 'Gloves', 'Sweaters', 'Caps', 'Scarves'].flatMap((item) =>
    ['Adult', 'Children'].map((age) => [item, age]),
  ),
];
const phone = (n) => '000000' + String(n).padStart(4, '0');
const byRole = (state, role) => state.users.filter((u) => u.demo && u.role === role);
const hours = [
  ['08:00', '20:00'],
  ['09:30', '21:30'],
  ['17:00', '02:00'],
  ['07:00', '18:30'],
];
const ist = (ms) => new Date(ms + 330 * 60000).toISOString().slice(0, 16);
function populate(state, now = Date.now()) {
  if (state.delhiExpansion === 1) return false;
  const drivers = [];
  names.forEach((name, i) => {
    const u = {
      id: 'winter-v' + i,
      role: 'volunteer',
      name,
      demo: true,
      phone: phone(500 + i * 2),
      alternate: i % 3 ? '' : phone(501 + i * 2),
    };
    drivers.push(u);
    state.users.push(u);
  });
  districtPairs.forEach((entry, i) => {
    for (const offset of [0, 3]) {
      const source = offset === 0,
        n = i * 2 + Number(!source);
      const [area, lat, lon] = entry.slice(offset);
      const suffix = source
        ? ['Collection Hub', 'Winter Depot', 'Community Desk', 'Donation Store']
        : ['Night Shelter', 'Relief Home', 'Family Shelter', 'Community Kitchen'];
      const [opens, closes] = hours[i % hours.length];
      state.users.push({
        id: 'winter-' + n,
        role: source ? 'collection' : 'shelter',
        demo: true,
        name: area + ' ' + suffix[i % 4],
        person: contacts[n],
        address: ['Gate 1, ', 'Block B, ', 'Market entrance, ', 'Community hall, '][n % 4] + area,
        coords: [lat, lon],
        opens,
        closes,
        allDay: i < 6 || i % 3 === 0,
        grace: n % 3 === 1,
        phone: phone(100 + 2 * n),
        alternate: phone(101 + 2 * n),
      });
    }
  });
  const sources = byRole(state, 'collection'),
    shelters = byRole(state, 'shelter');
  const addedStock = [],
    addedRequests = [];
  for (const [supply, sites] of [
    [true, sources],
    [false, shelters],
  ]) {
    sites.forEach((site, i) => {
      const records = supply ? state.stock : state.requests;
      const owner = supply ? 'location' : 'shelter';
      for (let k = 0; k < 8; k++) {
        const [item, size] = variants[(i * 3 + k * (supply ? 5 : 7)) % variants.length];
        if (records.some((r) => r[owner] === site.id && r.item === item && (r.size || '') === size)) continue;
        const qty = 12 + ((i * 11 + k * 17 + (supply ? 3 : 0)) % 37);
        applyAction(state, supply ? '/api/stock' : '/api/requests', {
          [owner]: site.id,
          item,
          size,
          total: qty,
          needed: qty,
          priority: (i + k) % 5 === 0,
        });
        const row = records.at(-1);
        if (!supply && row.priority) row.deadline = ist(now + (3 + ((i * 5 + k) % 46)) * 3600000);
        (supply ? addedStock : addedRequests).push(row);
      }
    });
  }
  // Build actual linked reservations. Never consume stock or demand that predated this expansion.
  const people = byRole(state, 'volunteer');
  function trip(index, status, driver, time) {
    const dest = shelters[index % shelters.length];
    const minute = (Math.floor(time / 60000) + 330) % 1440;
    const ordered = [...sources].sort((a, b) => distance(a, dest) - distance(b, dest));
    function distance(a, b) {
      return Math.hypot(a.coords[0] - b.coords[0], a.coords[1] - b.coords[1]);
    }
    for (const source of ordered) {
      const path = timeline(source.coords, [source, dest], minute);
      if (!path || path.minutes > 75) continue;
      const lines = [];
      const rows = addedRequests.filter((r) => r.shelter === dest.id);
      for (let k = 0; k < rows.length && lines.length < 1 + (index % 3); k++) {
        const request = rows[(k + index) % rows.length];
        const stock = addedStock.find(
          (s) => s.location === source.id && s.item === request.item && s.size === request.size,
        );
        if (!stock) continue;
        const quantity = Math.min(
          2 + ((index + k) % 6),
          stock.available,
          request.needed - request.reserved - request.delivered,
        );
        if (quantity <= 0) continue;
        stock.available -= quantity;
        if (status === 'delivered') request.delivered += quantity;
        else request.reserved += quantity;
        lines.push({
          stock_id: stock.id,
          request_id: request.id,
          site: source.id,
          item: stock.item,
          size: stock.size || '',
          quantity,
          priority: request.priority,
          deadline: request.deadline,
        });
      }
      if (!lines.length) continue;
      const job = {
        id: randomUUID(),
        volunteer: driver.id,
        status,
        from: source.id,
        to: dest.id,
        step: status === 'claimed' ? index % 2 : 1,
        claimedAt: time,
        lines,
        ...path,
      };
      if (status === 'claimed' && index % 3 === 0) {
        const extra = detour(
          { requests: addedRequests, stock: addedStock },
          sources,
          source.coords,
          source,
          dest,
          [],
          minute,
          false,
          { start: time },
          lines,
        );
        if (extra) {
          const l = { ...extra.lines[0], quantity: Math.min(4, extra.lines[0].quantity) };
          addedStock.find((s) => s.id === l.stock_id).available -= l.quantity;
          addedRequests.find((r) => r.id === l.request_id).reserved += l.quantity;
          job.lines.push(l);
          job.via = extra.via;
          job.directMinutes = job.minutes;
          job.minutes = extra.minutes;
          job.stops = extra.stops;
        }
      }
      if (status !== 'claimed') job.handoffAt = time + path.minutes * 60000;
      if (status === 'delivered') job.receivedAt = job.handoffAt + 120000;
      state.jobs.push(job);
      return;
    }
  }
  for (let i = 0; i < 144; i++) {
    // Spread past trips over two weeks at realistic handoff hours.
    const day = Math.floor(i / 12);
    const time =
      Date.parse(ist(now).slice(0, 10) + 'T10:00:00+05:30') - (12 - day) * 86400000 + (i % 12) * 35 * 60000;
    trip(i, 'delivered', people[i % people.length], time);
  }
  for (let i = 0; i < 12; i++) trip(i, 'awaiting', drivers[i + 16], now - 90 * 60000);
  for (let i = 0; i < 16; i++) trip(i, 'claimed', drivers[i], now);
  state.delhiExpansion = 1;
  return true;
}
function summary(s) {
  return {
    volunteers: byRole(s, 'volunteer').length,
    collection: byRole(s, 'collection').length,
    shelters: byRole(s, 'shelter').length,
    stock: s.stock.length,
    requests: s.requests.length,
    available: s.stock.reduce((sum, r) => sum + r.available, 0),
    urgent: s.requests.filter((r) => r.priority && r.needed > r.reserved + r.delivered).length,
    ...Object.fromEntries(
      ['claimed', 'awaiting', 'delivered'].map((k) => [k, s.jobs.filter((j) => j.status === k).length]),
    ),
  };
}
if (require.main === module) {
  const { DatabaseSync } = require('node:sqlite');
  const { initialDrive } = require('./drive');
  const { existsSync } = require('node:fs');
  const file = process.argv[2];
  if (!file || !existsSync(file)) throw Error('Provide an existing local pilot SQLite path.');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout=3000; BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT state FROM drive WHERE id=2').get();
    const s = row ? JSON.parse(row.state) : initialDrive();
    const changed = populate(s);
    if (changed)
      db.prepare(
        'INSERT INTO drive(id,state) VALUES(2,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state',
      ).run(JSON.stringify(s));
    db.exec('COMMIT');
    console.log({ changed, ...summary(s) });
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.close();
  }
}
module.exports = { populate, summary };
