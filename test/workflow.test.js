const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');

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
      result = await first('/api/pickups', { stock_id: stock.id, request_id: request.id, quantity: 20 });
      assert.equal(result.status, 200);
      const pickup = result.data.pickups.find(({ stock_id }) => stock_id === stock.id);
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
