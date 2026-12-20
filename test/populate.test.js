const test = require('node:test');
const assert = require('node:assert/strict');
const { initialDrive, driveRequest } = require('../app/drive');
const { populate } = require('../app/populate');
test('Delhi fixtures preserve existing data and reconcile stock, claims and receipts', async () => {
  const s = initialDrive();
  s.users.push({ id: 'private', role: 'volunteer', demo: false, name: 'Private' });
  const before = structuredClone(s);
  assert.equal(populate(s), true);
  for (const key of ['stock', 'requests', 'users'])
    assert.deepEqual(s[key].slice(0, before[key].length), before[key]);
  const once = structuredClone(s);
  assert.equal(populate(s), false);
  assert.deepEqual(s, once);
  const accounts = await driveRequest({ read: () => s }, { action: 'directory' });
  assert.equal(accounts.length, 77);
  assert.ok(accounts.every((u) => u.demo && !u.phone && !u.username));
  const claimed = s.jobs.filter((j) => j.status === 'claimed');
  assert.equal(new Set(claimed.map((j) => j.volunteer)).size, claimed.length);
  assert.ok(s.jobs.length > 100);
  const lines = s.jobs.flatMap((j) => j.lines.map((l) => ({ ...l, status: j.status })));
  const sum = (rows) => rows.reduce((n, r) => n + r.quantity, 0);
  for (const stock of s.stock) {
    assert.ok(stock.available >= 0);
    assert.equal(stock.total - stock.available, sum(lines.filter((l) => l.stock_id === stock.id)));
  }
  for (const r of s.requests) {
    const used = lines.filter((l) => l.request_id === r.id);
    assert.equal(r.delivered, sum(used.filter((l) => l.status === 'delivered')));
    assert.equal(r.reserved, sum(used.filter((l) => l.status !== 'delivered')));
    assert.ok(r.reserved + r.delivered <= r.needed);
  }
});
