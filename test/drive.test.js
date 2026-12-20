const test = require('node:test');
const assert = require('node:assert/strict');
const { driveRequest, initialDrive } = require('../app/drive');
const { visit, timeline, offers, areas } = require('../app/routing');

function fixture() {
  let state = initialDrive();
  // Keep the booking tests independent of wall-clock time. Window tests use real shifts.
  for (const site of state.users) if (site.role !== 'volunteer') site.allDay = true;
  const store = {
    read: () => structuredClone(state),
    update(fn) {
      const copy = this.read();
      fn(copy);
      state = copy;
      return this.read();
    },
  };
  const api = (action, body = {}, token) => driveRequest(store, { ...body, action }, token);
  async function demo(id) {
    const { token } = await api('demo', { id });
    return (action = 'board', body) => api(action, body, token);
  }
  return { api, demo, read: store.read };
}
const bundle = (r) => ({ via: r.option.via, extra: r.option.extra, extraSignature: r.option.signature });
const current = (j) => ({ id: j.id, step: j.step, stop: j.stops[j.step].id });

test('only one claim wins and releasing a bundle restores both locations', async () => {
  const { demo, read } = fixture();
  const dev = await demo('volunteer'),
    tara = await demo('second');
  const route = (await dev()).offers[0];
  assert.deepEqual([route.from, route.minutes, route.option.extra, route.option.units], ['saket', 24, 6, 11]);
  assert.equal(route.option.saved, 18);
  const claim = { ...route, ...bundle(route) };
  await assert.rejects(dev('claim', { ...claim, extra: 0 }), { status: 409 });
  assert.equal(read().requests[0].reserved, 0);
  const results = await Promise.allSettled([dev('claim', claim), tara('claim', claim)]);
  assert.deepEqual(
    results.map((r) => r.status),
    ['fulfilled', 'rejected'],
  );
  assert.equal(results[1].reason.status, 409);
  const job = results[0].value.jobs[0];
  assert.deepEqual(
    read().stock.map((s) => s.available),
    [0, 0, 6, 0],
  );
  await assert.rejects(tara('advance', current(job)), { status: 409 });
  await dev('release', current(job));
  assert.deepEqual(
    read().stock.map((s) => s.available),
    [5, 4, 6, 7],
  );
  assert.ok(read().requests.every((r) => !r.reserved));
});

for (const skip of [true, false]) {
  test('add a detour after collecting jackets, then ' + (skip ? 'skip it' : 'finish it'), async () => {
    const { demo, read } = fixture();
    const dev = await demo('volunteer');
    const route = (await dev()).offers[0];
    const first = (await dev('claim', route)).jobs[0];
    await assert.rejects(dev('advance', { ...current(first), stop: 'green' }), { status: 409 });
    const collected = (await dev('advance', current(first))).jobs[0];
    await assert.rejects(dev('release', current(collected)), { status: 409 });
    const via = (await dev('detour', { ...current(collected), ...bundle(collected) })).jobs[0];
    assert.equal(via.stops[1].id, 'malviya');
    await assert.rejects(dev('advance', current(collected)), { status: 409 });
    const last = (await dev(skip ? 'skip' : 'advance', current(via))).jobs[0];
    assert.equal(current(last).stop, 'green');
    assert.ok(!last.option);
    const pending = await dev('advance', current(last));
    assert.equal(pending.jobs[0].status, 'awaiting');
    assert.equal(read().requests[0].delivered, 0);
    assert.equal(read().requests[0].reserved, 5);
    const green = await demo('green'),
      other = await demo('kalkaji');
    await assert.rejects(other('receive', { id: last.id }), { status: 409 });
    await green('receive', { id: last.id });
    await assert.rejects(green('receive', { id: last.id }), { status: 409 });
    const result = await dev();
    await assert.rejects(dev('advance', current(last)), { status: 409 });
    assert.deepEqual(
      read().requests.map((r) => r.delivered),
      skip ? [5, 0, 0, 0] : [5, 4, 0, 7],
    );
    assert.ok(read().requests.every((r) => !r.reserved));
    assert.equal(result.centres.find((c) => c.id === 'saket').phone, undefined);
  });
}

test('overnight hours, waiting, handling, closing and late tolerance', () => {
  const night = { opens: '22:00', closes: '02:00', grace: true };
  assert.equal(visit(night, 1310, 5).wait, 10);
  assert.equal(visit(night, 1309, 5), null);
  assert.equal(visit(night, 115, 5).end, 120);
  assert.equal(visit(night, 116, 5), null);
  assert.equal(visit(night, 125, 5, true).end, 130);
  assert.equal(visit(night, 126, 5, true), null);
  assert.equal(visit({ ...night, grace: false }, 125, 5, true), null);
  const state = initialDrive();
  const [a, b, dest] = state.users;
  Object.assign(dest, { opens: '07:00', closes: '10:24', allDay: false, grace: true });
  assert.ok(timeline(a.coords, [a, dest], 600));
  assert.equal(timeline(a.coords, [a, b, dest], 600), null);
  assert.equal(offers(state, state.users, a.coords, 600)[0].option, null);
  assert.equal(offers(state, state.users, areas['Lajpat Nagar'], 600)[0].from, 'lajpat');
});

test('centre edits are scoped and stale hours invalidate a route', async () => {
  const { demo, read } = fixture();
  const dev = await demo('volunteer'),
    saket = await demo('saket'),
    green = await demo('green');
  const route = (await dev()).offers[0];
  await assert.rejects(saket('inventory', { id: read().stock[1].id }), { status: 403 });
  await assert.rejects(green('claim', route), { status: 403 });
  await saket('profile', { opens: '12:00', closes: '12:01' });
  await assert.rejects(dev('claim', route), { status: 409 });
  assert.equal(read().jobs.length, 0);
});

test('accounts require two distinct centre phones, and login stays separate from sample data', async () => {
  const { api, read } = fixture();
  const form = {
    role: 'collection',
    name: 'Desk',
    username: 'desk',
    password: 'test-only-password',
    opens: '09:00',
    closes: '18:00',
    coords: [28, 77],
    address: 'Gate',
    person: 'Sample',
    phone: '9000000001',
  };
  await assert.rejects(api('register', { ...form, alternate: '+91 ' + form.phone }), { status: 400 });
  const { token } = await api('register', { ...form, alternate: '9000000002' });
  assert.deepEqual((await api('board', {}, token)).rows, []);
  await api('inventory', { item: 'Jackets', size: 'Children', quantity: 3 }, token);
  await api('logout', {}, token);
  await assert.rejects(api('board', {}, token), { status: 401 });
  const login = await api('login', form);
  const board = await api('board', {}, login.token);
  assert.equal(board.rows[0].available, 3);
  assert.equal(board.user.secret, undefined);
  assert.equal(JSON.stringify(read()).includes(form.password), false);
});

test('only participating centres get contact and ETA, overlapping claims fail', async () => {
  const { demo } = fixture();
  const dev = await demo('volunteer'),
    saket = await demo('saket'),
    green = await demo('green'),
    kalkaji = await demo('kalkaji');
  const route = (await dev()).offers[0];
  const job = (await dev('claim', route)).jobs[0];
  for (const centre of [saket, green]) {
    const [visit] = (await centre()).jobs;
    assert.equal(visit.phone, '0000000011');
    assert.equal(visit.alternate, '0000000012');
    assert.match(visit.stop.arrival, /^\d\d:\d\d$/);
  }
  assert.equal((await kalkaji()).jobs.length, 0);
  await assert.rejects(dev('claim', (await dev()).offers[0]), { status: 409 });
  await dev('release', current(job));
  assert.equal((await saket()).jobs.length, 0);
});

test('volunteer requires a valid primary phone only', async () => {
  const { api } = fixture();
  const reg = { role: 'volunteer', username: 'traveller', password: 'example-pass', name: 'Demo' };
  await assert.rejects(api('register', reg), { status: 400 });
  const { token } = await api('register', { ...reg, phone: '9000000001' });
  assert.equal((await api('board', {}, token)).user.phone, '9000000001');
  await assert.rejects(api('profile', { phone: '9000000001', alternate: '9000000001' }, token), {
    status: 400,
  });
});

test('missing stock reopens demand and can be replaced at the second stop', async () => {
  const { demo, read } = fixture();
  const dev = await demo('volunteer'),
    malviya = await demo('malviya');
  const r = (await dev()).offers[0];
  const j = (await dev('claim', { ...r, ...bundle(r) })).jobs[0];
  await malviya('inventory', { item: 'Jackets', size: 'Adult', quantity: 2 });
  await assert.rejects(dev('advance', { ...current(j), counts: [6] }), { status: 400 });
  const first = (await dev('advance', { ...current(j), counts: [3] })).jobs[0];
  assert.equal(read().stock[0].available, 0);
  assert.equal(read().requests[0].reserved, 3);
  assert.equal(first.replacement.lines[0].quantity, 2);
  const body = { ...current(first), signature: first.replacement.signature };
  await dev('replace', body);
  assert.equal(read().requests[0].reserved, 5);
  await assert.rejects(dev('replace', body), { status: 409 });
});

test('zero collection closes trip and a partial one suggests a new source', async () => {
  for (const amount of [0, 3]) {
    const { demo, read } = fixture();
    const dev = await demo('volunteer'),
      malviya = await demo('malviya');
    const j = (await dev('claim', (await dev()).offers[0])).jobs[0];
    await malviya('inventory', { item: 'Jackets', size: 'Adult', quantity: 5 });
    const result = await dev('advance', { ...current(j), counts: [amount] });
    assert.equal(read().requests[0].reserved, amount);
    if (amount) assert.equal(result.jobs[0].option.lines.find((l) => l.item === 'Jackets').quantity, 2);
    else assert.equal(result.jobs.length, 0);
  }
});

test('journey limit applies to onward travel, mode and detours', async () => {
  const { demo } = fixture(),
    dev = await demo('volunteer');
  const plan = { end: 'Connaught Place', budget: 9, mode: 'motor' };
  const route = (await dev('board', { plan })).offers[0];
  assert.equal(route.journey.added, 9);
  assert.ok(!route.option);
  assert.equal((await dev('board', { plan: { ...plan, budget: 8 } })).offers.length, 0);
  const walking = (await dev('board', { plan: { ...plan, mode: 'walk', budget: 180 } })).offers[0];
  assert.ok(walking.minutes > route.minutes);
  const trip = (await dev('claim', { ...route, plan })).jobs[0];
  assert.ok(!trip.option);
});

test('urgent deadline blocks risky additions, then expired stock leaves offers', async () => {
  const { demo } = fixture(),
    dev = await demo('volunteer'),
    green = await demo('green');
  const row = (await green()).rows[0];
  const set = (minutes, version) =>
    green('inventory', {
      id: row.id,
      quantity: 5,
      priority: true,
      version,
      deadline: new Date(Date.now() + (330 + minutes) * 60000).toISOString().slice(0, 16),
    });
  await set(33, 0);
  const direct = (await dev()).offers[0];
  assert.equal(direct.from, 'saket');
  assert.ok(!direct.option);
  await set(20, 1);
  assert.ok(!(await dev()).offers.some((r) => r.from === 'saket'));
  await assert.rejects(dev('claim', direct), { status: 409 });
});

test('guest preview lists up to three trips without contact details and signing up for sample routes hides personal info', async () => {
  const { api, demo, read } = fixture();
  const plan = { end: 'Connaught Place', mode: 'motor', budget: 15 };
  const result = await api('preview', { plan });
  const { trips, ...summary } = result;
  assert.deepEqual(summary, { count: 2, minutes: 9, sample: true });
  assert.equal(trips.length, 2);
  assert.equal(trips[0].from, 'Saket Collection Centre');
  for (const trip of trips)
    assert.deepEqual(Object.keys(trip).sort(), ['added', 'from', 'items', 'minutes', 'to']);
  assert.equal(read().sessions.length, 0);
  assert.equal((await api('preview', { plan: { ...plan, budget: 1 } })).count, 0);
  const { token } = await api('register', {
    role: 'volunteer',
    name: 'Private',
    phone: '9000000001',
    username: 'guest',
    password: 'test-password',
    previewSample: true,
  });
  const { offers } = await api('board', { plan }, token);
  assert.equal(offers.length, result.count);
  await api('claim', { ...offers[0], plan, load: [2] }, token);
  const saket = await demo('saket');
  const view = await saket();
  assert.equal(view.jobs[0].volunteer, 'Sample volunteer');
  assert.equal(view.jobs[0].phone, undefined);
  await assert.rejects(api('switchDrive', { sample: false }, token), { status: 409 });
});
test('small loads only reserve selected quantities and leave the remainder claimable', async () => {
  const { demo, read } = fixture();
  const dev = await demo('volunteer'),
    tara = await demo('second');
  const r = (await dev()).offers[0];
  for (const load of [[0], [-1], [1.1], [6], []])
    await assert.rejects(dev('claim', { ...r, load }), { status: 400 });
  await assert.rejects(dev('claim', { ...r, ...bundle(r), load: [2], extraLoad: [0, 0] }), { status: 400 });
  assert.equal(read().stock[0].available, 5);
  const j = (await dev('claim', { ...r, ...bundle(r), load: [2], extraLoad: [0, 3] })).jobs[0];
  assert.deepEqual(
    j.lines.map((l) => l.quantity),
    [2, 3],
  );
  assert.deepEqual(
    read().stock.map((s) => s.available),
    [3, 4, 6, 4],
  );
  assert.equal(read().stock[0].total, 5);
  const next = (await tara()).offers.find((o) => o.from === 'saket');
  await tara('claim', next);
  assert.equal(read().requests[0].reserved, 5);
  await dev('release', current(j));
  assert.deepEqual(
    read().stock.map((s) => s.available),
    [2, 4, 6, 7],
  );
});
test('benchmark replays identical waves without touching drive records', async () => {
  const { api, read } = fixture(),
    before = read();
  const a = await api('simulate', { waves: 10, seed: 51 });
  assert.deepEqual(a, await api('simulate', { waves: 10, seed: 51 }));
  assert.notDeepEqual(a, await api('simulate', { waves: 10, seed: 52 }));
  for (const r of a.rows) {
    assert.equal(r.units + r.unmet, a.demand);
    assert.equal(r.deadlines + r.missed, a.deadlines);
    assert.ok(r.trips <= a.volunteers && r.urgent <= a.urgent);
    assert.ok(a.rows[2].urgent >= r.urgent);
  }
  assert.deepEqual(read(), before);
});

test('profile changes persist, remain scoped and roll back invalid preferences', async () => {
  const { api, demo } = fixture();
  const login = { username: 'profile-test', password: 'sample-password' };
  const { token } = await api('register', { ...login, role: 'volunteer', name: 'Sam', phone: '9000000001' });
  const edits = {
    name: 'Sam D',
    phone: '9000000002',
    alternate: '9000000003',
    home: 'Hauz Khas',
    mode: 'cycle',
    budget: 12,
  };
  await api('profile', edits, token);
  await assert.rejects(api('profile', { ...edits, name: 'Should roll back', budget: 181 }, token), {
    status: 400,
  });
  await api('logout', {}, token);
  const session = await api('login', login);
  const { user } = await api('board', {}, session.token);
  assert.equal(user.name, edits.name);
  assert.equal(user.phone, edits.phone);
  assert.deepEqual(user.preferences, { home: 'Hauz Khas', mode: 'cycle', budget: 12 });
  assert.equal(user.secret, undefined);
  const dev = await demo('volunteer'),
    centre = await demo('saket');
  await centre('profile', { name: 'New desk', allDay: true, opens: '08:00', closes: '17:30' });
  assert.equal((await dev()).centres.find((c) => c.id === 'saket').name, 'New desk');
  assert.equal((await dev()).user.preferences, undefined);
});

test('demo contacts can change mid-trip for volunteers and both centres', async () => {
  const { demo } = fixture();
  const dev = await demo('volunteer'),
    saket = await demo('saket'),
    green = await demo('green');
  await dev('claim', (await dev()).offers[0]);
  await dev('profile', { phone: '0000000081', alternate: '' });
  const hours = { opens: '08:00', closes: '20:00', allDay: true };
  for (const [account, id, phone] of [
    [saket, 'saket', '0000000082'],
    [green, 'green', '0000000083'],
  ]) {
    const view = await account('profile', { ...hours, phone });
    assert.equal(view.jobs[0].phone, '0000000081');
    assert.equal(view.jobs[0].alternate, '');
    await assert.rejects(account('profile', { ...hours, phone, alternate: phone }), { status: 400 });
    await assert.rejects(account('profile', { ...hours, phone, alternate: '' }), { status: 400 });
    assert.equal((await dev()).centres.find((c) => c.id === id).phone, phone);
  }
});

test('mid-trip edits protect both stops and show each part of the delivery separately', async () => {
  const { demo } = fixture();
  const dev = await demo('volunteer'),
    green = await demo('green'),
    saket = await demo('saket');
  const trip = (await dev()).offers[0];
  const booked = (await dev('claim', { ...trip, ...bundle(trip), load: [3] })).jobs[0];
  const stock = (await saket()).rows[0];
  assert.equal(stock.waitingPickup, 3);
  assert.equal(stock.available, 2);
  const update = await saket('inventory', { id: stock.id, previous: 2, quantity: 0, version: 0 });
  assert.equal(update.rows[0].waitingPickup, 3);
  assert.equal(update.rows[0].available, 0);
  const next = (await dev('advance', current(booked))).jobs[0];
  const [jackets, caps] = (await green()).rows;
  assert.equal(jackets.onTheWay, 3);
  assert.equal(jackets.waitingPickup, 0);
  assert.equal(caps.waitingPickup, 4);
  assert.equal(caps.onTheWay, 0);
  const change = { id: jackets.id, version: 0, priority: true };
  await assert.rejects(green('inventory', { ...change, quantity: 2 }), { status: 409 });
  const increased = await green('inventory', { ...change, quantity: 10 });
  assert.equal(increased.rows[0].needed, 10);
  assert.equal(increased.rows[0].reserved, 3);
  assert.equal((await dev()).jobs[0].lines[0].quantity, 3);
  const last = (await dev('advance', current(next))).jobs[0];
  await dev('advance', current(last));
  const pending = (await green()).rows[0];
  assert.equal(pending.waitingConfirmation, 3);
  assert.equal(pending.onTheWay, 0);
  assert.equal(pending.delivered, 0);
  const done = (await green('receive', { id: booked.id })).rows[0];
  assert.equal(done.delivered, 3);
  assert.equal(done.waitingConfirmation, 0);
  assert.equal(done.reserved, 0);
  await assert.rejects(green('inventory', { ...change, version: 1, quantity: 2 }), { status: 409 });
});

test('history records each actual pickup, scoped item counts, delivery and confirmation', async () => {
  const { demo } = fixture();
  const dev = await demo('volunteer'),
    saket = await demo('saket'),
    green = await demo('green'),
    other = await demo('kalkaji');
  const r = (await dev()).offers[0];
  const booked = (await dev('claim', { ...r, ...bundle(r) })).jobs[0];
  const first = (await dev('advance', { ...current(booked), counts: [4] })).jobs[0];
  const pickup = (await saket()).history[0];
  assert.equal(pickup.status, 'picked');
  assert.deepEqual(
    pickup.lines.map((l) => l.quantity),
    [4],
  );
  assert.equal(pickup.shortages[0].quantity, 1);
  assert.equal(pickup.phone, undefined);
  const next = (await dev('advance', current(first))).jobs[0];
  const waiting = await dev('advance', current(next));
  assert.equal(waiting.history[0].status, 'awaiting');
  const receipt = (await green('receive', { id: next.id })).history[0];
  assert.equal(receipt.status, 'delivered');
  assert.deepEqual(
    receipt.events.map((e) => e.label),
    [
      'Booked',
      'Picked up at Saket Collection Centre',
      'Picked up at Malviya Nagar Desk',
      'Delivered',
      'Confirmed',
    ],
  );
  assert.ok(receipt.events.every((e) => Number.isFinite(e.time)));
  assert.equal((await other()).history.length, 0);
  assert.equal((await saket()).history[0].lines.length, 1);
});
test('a cancellation stays in history without leaving an active booking', async () => {
  const { demo } = fixture();
  const dev = await demo('volunteer');
  const r = (await dev()).offers[0];
  const booked = (await dev('claim', r)).jobs[0];
  const after = await dev('release', current(booked));
  assert.equal(after.jobs.length, 0);
  assert.equal(after.history[0].events.at(-1).label, 'Cancelled');
});
