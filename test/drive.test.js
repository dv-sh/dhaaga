const test = require('node:test');
const assert = require('node:assert/strict');
const { driveRequest, initialDrive } = require('../app/drive');
const { visit, timeline, offers, areas } = require('../app/routing');

function fixture() {
  let state = initialDrive();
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
    const result = await dev('advance', current(last));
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
