const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { locations: delhi } = require('../app/delhi-demo');

async function startServer(context, database) {
  const server = spawn(process.execPath, [join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: '0', BLANKET_RUN_DB: database },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(server, 'exit');
  context.after(async () => {
    server.kill();
    await closed;
  });
  const address = await Promise.race([
    once(server.stdout, 'data').then(([data]) => String(data).trim().split(' ').pop()),
    closed.then(([code]) => { throw new Error(`Local server exited with code ${code}`); }),
  ]);
  return async (path, body) => {
    const response = await fetch(address + path, body === undefined ? {} : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };
}

test('only one claim wins and stock stays consistent through revision and delivery', async (context) => {
  const folder = await mkdtemp(join(tmpdir(), 'blanket-run-'));
  const database = join(folder, 'test.sqlite');
  try {
    await context.test('two server processes share a drive', async (drive) => {
      const first = await startServer(drive, database);
      const second = await startServer(drive, database);
      let result = await first('/api/stock', { location: 'Test desk', item: 'Blankets', total: 30 });
      assert.equal(result.status, 200);
      const stock = result.data.stock.find(({ location }) => location === 'Test desk');
      result = await first('/api/requests', { shelter: 'Test shelter', item: 'Blankets', needed: 20 });
      assert.equal(result.status, 200);
      const request = result.data.requests.find(({ shelter }) => shelter === 'Test shelter');
      result = await first('/api/pickups', { stock_id: stock.id, request_id: request.id, quantity: 20, travel_minutes: 11 });
      assert.equal(result.status, 200);
      const pickup = result.data.pickups.find(({ stock_id }) => stock_id === stock.id);
      assert.equal(pickup.minutes, 19);
      const route = '/api/pickups/' + pickup.id;

      const volunteers = ['Asha', 'Kabir'];
      const claims = await Promise.all([
        first(route + '/claim', { volunteer: volunteers[0] }),
        second(route + '/claim', { volunteer: volunteers[1] }),
      ]);
      assert.deepEqual(claims.map(({ status }) => status).sort(), [200, 409]);
      const winner = claims.findIndex(({ status }) => status === 200);
      assert.equal(claims[winner].data.pickups.find(({ id }) => id === pickup.id).volunteer, volunteers[winner]);
      assert.equal((await first(route + '/deliver', { volunteer: volunteers[1 - winner] })).status, 403);

      const invalid = await first(route + '/revise', { quantity: 12, needed: 11 });
      assert.equal(invalid.status, 409);
      result = await first(route + '/revise', { quantity: 12, needed: 12 });
      assert.equal(result.status, 200);
      assert.equal(result.data.stock.find(({ id }) => id === stock.id).available, 18);
      assert.equal(result.data.requests.find(({ id }) => id === request.id).reserved, 12);
      assert.equal(result.data.requests.find(({ id }) => id === request.id).delivered, 0);
      assert.equal(result.data.requests.find(({ id }) => id === request.id).needed, 12);
      result = await second(route + '/deliver', { volunteer: volunteers[winner] });
      assert.equal(result.status, 200);
      assert.equal(result.data.requests.find(({ id }) => id === request.id).delivered, 12);
      assert.equal(result.data.requests.find(({ id }) => id === request.id).reserved, 0);
    });
    await context.test('the delivered state survives a restart', async (drive) => {
      const api = await startServer(drive, database);
      const { data } = await api('/api/state');
      assert.equal(data.requests.find(({ shelter }) => shelter === 'Test shelter').delivered, 12);
      assert.equal(data.stock.find(({ location }) => location === 'Test desk').available, 18);
    });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('scheduler compares trips, reserves bundles, and lets a volunteer add items', async (context) => {
  const api = await startServer(context, ':memory:');
  const demo = await api('/api/demo/scheduler', {});
  assert.equal(demo.status, 200);
  assert.equal(demo.data.pickups[0].completes_request, true);
  assert.equal(demo.data.pickups[0].easy_to_carry, false);
  const { shelter, times } = demo.data.schedulerDemo;
  assert.equal((await api('/api/requests', { shelter, item: 'Scarves', needed: 2, due_date: '2026-02-30' })).status, 400);

  const preview = await api('/api/plans/preview', { shelter, times });
  assert.equal(preview.status, 200);
  const plan = preview.data;
  assert.equal(plan.covered, 16);
  assert.deepEqual(plan.nearest, { trips: 2, minutes: 27 });
  assert.equal(plan.minutes, 20);
  assert.equal(plan.trips[0].location, delhi.depot);
  assert.deepEqual(plan.trips[0].lines.map(({ quantity }) => quantity), [5, 7, 4]);
  assert.deepEqual(plan.shortages, []);
  assert.equal((await api('/api/state')).data.pickups.length, demo.data.pickups.length);

  const longerTimes = times.map((entry) => [delhi.depot, delhi.saket, delhi.crPark].includes(entry.location)
    ? { ...entry, minutes: 30 } : entry);
  const alternative = await api('/api/plans/preview', { shelter, times: longerTimes });
  assert.equal(alternative.data.minutes, 27);
  assert.equal(alternative.data.trips.length, 2);

  const newRequest = await api('/api/requests', { shelter, items: [{ item: 'Scarves', needed: 2 }] });
  const scarves = newRequest.data.requests.find(({ item }) => item === 'Scarves');
  const outdated = await api('/api/plans/confirm', { shelter, times, token: plan.token });
  assert.equal(outdated.status, 409);
  const updatedPlan = (await api('/api/plans/preview', { shelter, times })).data;
  assert.deepEqual(updatedPlan.shortages, [{ item: 'Scarves', quantity: 2 }]);
  const scheduled = await api('/api/plans/confirm', { shelter, times, token: updatedPlan.token });
  assert.equal(scheduled.status, 200);
  const bundle = scheduled.data.pickups.find((pickup) => pickup.shelter === shelter);
  assert.equal(bundle.items.length, 3);
  assert.equal(bundle.completes_request, false);
  assert.equal(bundle.needed_today, true);
  assert.equal(bundle.weight_grams, 3780);
  assert.equal(bundle.easy_to_carry, true);
  assert.equal(scheduled.data.requests.find(({ id }) => id === scarves.id).reserved, 0);

  const route = '/api/pickups/' + bundle.id;
  assert.deepEqual(bundle.routeOptions.map(({ location }) => location), [delhi.saket, delhi.crPark]);
  assert.ok(bundle.routeOptions.every((option) => option.weight_grams === 3780 && option.easy_to_carry));
  const choices = [delhi.saket, delhi.crPark];
  const volunteers = ['Asha', 'Kabir'];
  const claims = await Promise.all(choices.map((location, index) =>
    api(route + '/claim', { location, volunteer: volunteers[index] })));
  assert.deepEqual(claims.map(({ status }) => status).sort(), [200, 409]);
  const winner = claims.findIndex(({ status }) => status === 200);
  const claimed = claims[winner].data;
  assert.equal(claimed.pickups.find(({ id }) => id === bundle.id).location, choices[winner]);
  assert.ok(claimed.stock.filter(({ location }) => location === choices[winner]).every(({ available }) => available === 0));
  assert.ok(claimed.stock.filter(({ location }) => location === delhi.depot).every(({ total, available }) => available === total));
  const received = await api('/api/stock', { location: choices[winner], item: 'Scarves', total: 2 });
  const stock = received.data.stock.find(({ item }) => item === 'Scarves');
  const payload = { volunteer: volunteers[winner], stock_id: stock.id, request_id: scarves.id, quantity: 2 };
  const results = await Promise.all([api(route + '/add-item', payload), api(route + '/add-item', payload)]);
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
  const updated = results.find(({ status }) => status === 200).data.pickups.find(({ id }) => id === bundle.id);
  assert.equal(updated.completes_request, true);
  assert.equal(updated.weight_grams, null);
  assert.equal(updated.easy_to_carry, false);
  const delivered = await api(route + '/deliver', { volunteer: volunteers[winner] });
  assert.equal(delivered.status, 200);
  assert.deepEqual(delivered.data.requests.filter((request) => request.shelter === shelter)
    .map(({ delivered, reserved }) => [delivered, reserved]), [[5, 0], [7, 0], [4, 0], [2, 0]]);
});

test('sized stock stays distinct in manual pickups, planning, alternatives and delivery', async context => {
  const api = await startServer(context, ':memory:');
  const shelter = 'Size test shelter';
  const stock = (location, size, total) => api('/api/stock', { location, item: 'Jackets', size, total });
  assert.equal((await stock('Near', 'wrong', 9)).status, 400);
  await stock('Near', 'Adult', 1);
  await stock('Near', '', 10);
  await stock('Far', 'children', 2);
  await stock('Far', 'Adult', 3);
  const { data } = await api('/api/requests', { shelter, items: [
    { item: 'Jackets', size: 'Children', needed: 3 },
    { item: 'Jackets', size: 'Adult', needed: 2 },
  ] });
  const childRequest = data.requests.find(row => row.size === 'Children');
  const wrong = data.stock.find(row => row.size === 'Adult');
  assert.equal((await api('/api/pickups', {
    stock_id: wrong.id, request_id: childRequest.id, quantity: 1, travel_minutes: 4
  })).status, 400);
  const times = [{location:'Near', minutes:1}, {location:'Far', minutes:12}];
  const plan = (await api('/api/plans/preview', {shelter,times})).data;
  assert.equal(plan.covered, 4);
  assert.equal(plan.trips[0].location, 'Far');
  assert.deepEqual(plan.shortages, [{item:'Jackets', size:'Children', quantity:1}]);
  const confirmed = await api('/api/plans/confirm', {shelter,times,token:plan.token});
  const job = confirmed.data.pickups.find(p => p.shelter === shelter);
  assert.deepEqual(job.items.map(line => line.size), ['Children','Adult']);
  assert.ok(!job.routeOptions.some(o=>o.location==='Near'));
  const path = '/api/pickups/'+job.id;
  const volunteer = 'Sam';
  assert.equal((await api(path+'/claim',{volunteer})).status,200);
  const adultStock = data.stock.find(row=>row.size==='Adult'&&row.location==='Far');
  assert.equal((await api(path+'/add-item',{volunteer,stock_id:adultStock.id,request_id:childRequest.id,quantity:1})).status,400);
  const done = await api(path+'/deliver',{volunteer});
  assert.equal(done.data.requests.find(r=>r.id===childRequest.id).delivered,2);
  assert.equal(done.data.stock.find(row=>row.id===adultStock.id).available,1);
});
