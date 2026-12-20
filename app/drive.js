const { demoHours } = require('./demo-hours');
const { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const { promisify } = require('node:util');
const derive = promisify(scrypt);
const { applyAction, WorkflowError } = require('./workflow');
const { destinations, speeds, fits, areas, offers, delhiNow, timeline, detour } = require('./routing');
const hash = (value) => createHash('sha256').update(value).digest('hex');
function check(ok, message, status = 400) {
  if (!ok) throw new WorkflowError(status, message);
}
function text(value) {
  check(
    typeof value === 'string' && value.trim() && value.length <= 80,
    'Enter all required names and addresses.',
  );
  return value.trim();
}
function coordinates(value) {
  check(
    Array.isArray(value) &&
      value.length === 2 &&
      value.every(Number.isFinite) &&
      Math.abs(value[0]) <= 90 &&
      Math.abs(value[1]) <= 180,
    'Check latitude and longitude.',
  );
  return value;
}
function phones(input, optional = false, demo = false) {
  const phone = (n) => {
    const digits = String(n)
      .replace(/[ ()-]/g, '')
      .replace(/^(\+91|91)(?=\d{10}$)/, '');
    if (demo && /^000000\d{4}$/.test(digits)) return digits;
    check(/^[6-9]\d{9}$/.test(digits), 'Enter a 10-digit Indian mobile number.');
    return digits;
  };
  const primary = phone(input.phone),
    alternate = optional && !input.alternate ? '' : phone(input.alternate);
  check(primary !== alternate, 'The alternate number must be different.');
  return { phone: primary, alternate };
}
function contact(input) {
  const { phone: primary, alternate } = phones(input);
  const valid = (t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  check(
    valid(input.opens) && valid(input.closes) && input.opens !== input.closes,
    'Set different opening and closing times.',
  );
  return {
    person: text(input.person),
    phone: primary,
    alternate,
    address: text(input.address),
    coords: coordinates(input.coords),
    opens: input.opens,
    closes: input.closes,
    grace: input.grace === true,
  };
}
function initialDrive() {
  const state = { users: [], sessions: [], stock: [], requests: [], jobs: [] };
  const places = [
    ['saket', 'collection', 'Saket Collection Centre', 'Asha', 'Gate 2, Saket', 28.5245, 77.2066],
    [
      'malviya',
      'collection',
      'Malviya Nagar Desk',
      'Kabir',
      'Market entrance, Malviya Nagar',
      28.534,
      77.208,
    ],
    ['green', 'shelter', 'Green Park Night Shelter', 'Meera', 'Main gate, Green Park', 28.558, 77.207],
    [
      'lajpat',
      'collection',
      'Lajpat Nagar Depot',
      'Nikhil',
      'Central Market, Lajpat Nagar',
      28.5677,
      77.2433,
    ],
    ['kalkaji', 'shelter', 'Kalkaji Night Shelter', 'Zoya', 'Block E, Kalkaji', 28.539, 77.259],
  ];
  for (const [id, role, name, person, address, lat, lon] of places) {
    state.users.push({
      id,
      role,
      name,
      person,
      address,
      coords: [lat, lon],
      ...demoHours(id),
      demo: true,
      phone: '00000000' + String(state.users.length * 2 + 1).padStart(2, '0'),
      alternate: '00000000' + String(state.users.length * 2 + 2).padStart(2, '0'),
    });
  }
  state.users.push(
    {
      id: 'volunteer',
      name: 'Dev',
      role: 'volunteer',
      demo: true,
      phone: '0000000011',
      alternate: '0000000012',
    },
    { id: 'second', name: 'Tara', role: 'volunteer', demo: true, phone: '0000000013' },
  );
  for (const [location, shelter, item, size, total, priority] of [
    ['saket', 'green', 'Jackets', 'Adult', 5, true],
    ['malviya', 'green', 'Caps', 'Children', 4, false],
    ['lajpat', 'kalkaji', 'Blankets', '', 6, false],
    ['malviya', 'green', 'Socks', 'Children', 7, false],
  ]) {
    applyAction(state, '/api/stock', { location, item, size, total });
    applyAction(state, '/api/requests', { shelter, item, size, needed: total, priority });
  }
  return state;
}

const publicUser = ({ id, name, role, demo }) => ({ id, name, role, demo });
const centre = (u) => ({
  ...publicUser(u),
  person: u.person,
  phone: u.phone,
  alternate: u.alternate,
  address: u.address,
  coords: u.coords,
  opens: u.opens,
  closes: u.closes,
  allDay: u.allDay,
  grace: u.grace,
});
const lineSignature = (lines) => hash(JSON.stringify(lines));
function identify(state, token) {
  const session = state.sessions.find((s) => s.key === hash(token || '') && s.until > Date.now());
  check(session, 'Please sign in again.', 401);
  return state.users.find((u) => u.id === session.id);
}

async function authenticate(store, action, input) {
  const token = randomBytes(32).toString('hex');
  let account;
  if (action === 'demo') {
    account = (await store.read()).users.find((u) => u.demo && u.id === input.id);
    check(account, 'Choose a demo account.');
  } else {
    const username = text(input.username).toLowerCase();
    check(/^[a-z0-9_.-]{3,40}$/.test(username), 'Use 3–40 letters, numbers, dots, dashes or underscores.');
    check(
      typeof input.password === 'string' && input.password.length >= 10 && input.password.length <= 128,
      'Use a password between 10 and 128 characters.',
    );
    const previous =
      action === 'login' ? (await store.read()).users.find((u) => u.username === username) : null;
    const salt = previous?.salt || randomBytes(16).toString('hex');
    const key = await derive(input.password, salt, 64, { N: 32768, r: 8, p: 2, maxmem: 64 * 1024 * 1024 });
    if (action === 'login') {
      check(
        previous && timingSafeEqual(key, Buffer.from(previous.secret, 'hex')),
        'Incorrect username or password.',
        401,
      );
      account = previous;
    } else {
      check(['volunteer', 'collection', 'shelter'].includes(input.role), 'Choose a valid role.');
      account = {
        id: randomUUID(),
        role: input.role,
        name: text(input.name),
        username,
        salt,
        secret: key.toString('hex'),
        demo: false,
        ...(input.role === 'volunteer' ? phones(input, true) : contact(input)),
      };
    }
  }
  await store.update((state) => {
    if (action === 'register') {
      check(!state.users.some((u) => u.username === account.username), 'Username unavailable.', 409);
      state.users.push(account);
    }
    if (
      account.role === 'volunteer' &&
      !account.demo &&
      typeof input.previewSample === 'boolean' &&
      !state.jobs.some((j) => j.volunteer === account.id && ['claimed', 'awaiting'].includes(j.status))
    ) {
      state.users.find((u) => u.id === account.id).sample = input.previewSample;
    }
    state.sessions = state.sessions.filter((s) => s.until > Date.now());
    state.sessions.push({ key: hash(token), id: account.id, until: Date.now() + 8 * 3600000 });
  });
  return { token, user: publicUser(account) };
}

function adjust(state, user, input) {
  const supply = user.role === 'collection';
  const records = supply ? state.stock : state.requests;
  const owner = supply ? 'location' : 'shelter';
  const deadline = input.deadline || '';
  if (!supply && deadline)
    check(
      typeof deadline === 'string' &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(deadline) &&
        Number.isFinite(Date.parse(deadline + '+05:30')),
      'Choose a valid deadline in Delhi time.',
    );
  if (input.id) {
    const row = records.find((r) => r.id === input.id && r[owner] === user.id);
    check(row, 'You can only edit items at your centre.', 403);
    check((row.version || 0) === input.version, 'Someone updated this item. Refresh before editing.', 409);
    const n = input.quantity;
    check(Number.isInteger(n) && n >= 0 && n <= 100000, 'Enter a whole number from 0 to 100000.');
    if (supply) {
      check(
        row.available === input.previous,
        'The available quantity changed. Refresh and check it again.',
        409,
      );
      row.total += n - row.available;
      row.available = n;
    } else {
      check(
        n >= row.delivered + row.reserved,
        `The minimum is ${row.delivered + row.reserved}. This includes completed deliveries and trips already booked.`,
        409,
      );
      row.needed = n;
      row.priority = input.priority === true;
      row.deadline = deadline;
      for (const j of state.jobs.filter((j) => j.status === 'claimed'))
        for (const l of j.lines.filter((l) => l.request_id === row.id))
          Object.assign(l, { deadline, priority: row.priority });
    }
    row.version = (row.version || 0) + 1;
  } else {
    check(typeof input.item === 'string', 'Choose an item.');
    const item = input.item.trim().replace(/\s+/g, ' ');
    check(
      !records.some(
        (r) =>
          r[owner] === user.id &&
          r.item.toLowerCase() === item.toLowerCase() &&
          (r.size || '').toLowerCase() === String(input.size || '').toLowerCase(),
      ),
      'This item already exists. Edit its quantity instead.',
      409,
    );
    applyAction(state, supply ? '/api/stock' : '/api/requests', {
      [owner]: user.id,
      item,
      size: input.size,
      [supply ? 'total' : 'needed']: input.quantity,
      priority: input.priority,
    });
    if (!supply) records.at(-1).deadline = deadline;
  }
}

function context(state, user, input) {
  const sample = !!(user.demo || user.sample);
  const sites = state.users.filter((u) => u.role !== 'volunteer' && !!u.demo === sample);
  const origin = input.coords
    ? coordinates(input.coords)
    : areas[Object.hasOwn(areas, input.area) ? input.area : 'Saket'];
  const { end = '', budget = 20, mode = 'motor' } = input.plan || {};
  check(
    (!end || Object.hasOwn(destinations, end)) &&
      Object.hasOwn(speeds, mode) &&
      Number.isInteger(budget) &&
      budget >= 0 &&
      budget <= 180,
    'Check destination, mode and minutes.',
  );
  return { sites, origin, now: delhiNow(), plan: { end, budget, mode } };
}
// A shortage can be replaced at a stop already on the itinerary without adding a leg.
function replacement(state, job, ctx) {
  if (job.replaced || !job.shortages?.length || !job.via || job.step !== 1 || job.status !== 'claimed')
    return null;
  const [first, second, dest] = job.stops.map((stop) => ctx.sites.find((c) => c.id === stop.id));
  const path = timeline(first.coords, [second, dest], ctx.now, false, job.journey?.mode);
  if (!path) return null;
  const lines = [];
  for (const missing of job.shortages) {
    const req = state.requests.find((r) => r.id === missing.request_id);
    const stock = state.stock.find(
      (s) => s.location === job.via && s.item.toLowerCase() === req.item.toLowerCase() && s.size === req.size,
    );
    if (!stock) continue;
    const quantity = Math.min(missing.quantity, req.needed - req.reserved - req.delivered, stock.available);
    if (quantity > 0 && fits([req], path.minutes))
      lines.push({
        ...missing,
        quantity,
        site: job.via,
        stock_id: stock.id,
        deadline: req.deadline,
        priority: req.priority,
      });
  }
  return lines.length ? { lines } : null;
}
function optionalStop(state, job, ctx) {
  if (job.skipped || job.via || job.status !== 'claimed') return null;
  const first = ctx.sites.find((s) => s.id === job.from);
  const dest = ctx.sites.find((s) => s.id === job.to);
  return detour(
    state,
    ctx.sites.filter((s) => s.role === 'collection'),
    job.step ? first.coords : ctx.origin,
    first,
    dest,
    [],
    ctx.now,
    job.step > 0,
    job.journey,
    job.lines,
  );
}
function decorate(route) {
  if (!route) return null;
  const { option, ...info } = route;
  return { ...info, signature: lineSignature(route.lines), ...(option ? { option: decorate(option) } : {}) };
}
function reserve(state, lines, sign) {
  for (const l of lines) {
    const stock = state.stock.find((s) => s.id === l.stock_id);
    const request = state.requests.find((r) => r.id === l.request_id);
    stock.available -= sign * l.quantity;
    request.reserved += sign * l.quantity;
    check(
      stock.available >= 0 && request.reserved >= 0 && request.reserved + request.delivered <= request.needed,
      'The items for this trip changed. Refresh to see available trips.',
      409,
    );
  }
}
function selectLoad(lines, counts) {
  if (counts === undefined) return lines;
  check(Array.isArray(counts) && counts.length === lines.length, 'Check your load.');
  const chosen = lines
    .map((line, i) => {
      const quantity = counts[i];
      check(
        Number.isInteger(quantity) && quantity >= 0 && quantity <= line.quantity,
        'Choose a quantity within the available stock.',
      );
      return { ...line, quantity };
    })
    .filter((l) => l.quantity > 0);
  check(chosen.length, 'Take at least one item per stop.');
  return chosen;
}
function acceptExtra(state, job, option, input) {
  check(
    option &&
      input.via === option.via &&
      input.extraSignature === lineSignature(option.lines) &&
      input.extra === option.extra,
    'The extra stop changed. Check your route again.',
    409,
  );
  const selection = selectLoad(option.lines, input.extraLoad);
  reserve(state, selection, 1);
  job.directMinutes = job.minutes;
  job.lines.push(...selection);
  job.via = option.via;
  job.stops = [...job.stops.slice(0, job.step), ...option.stops];
  job.minutes += option.extra;
}

function mutate(state, user, action, input) {
  // Demo profiles may keep their fictional numbers while editing just one field.
  if (action === 'profile' && user.demo && ('phone' in input || 'alternate' in input)) {
    Object.assign(user, phones({ ...driver(user), ...input }, user.role === 'volunteer', true));
  }
  if (action === 'profile' && input.name !== undefined) user.name = text(input.name);

  if (user.role !== 'volunteer') {
    if (action === 'receive') {
      const j = state.jobs.find((j) => j.id === input.id && j.to === user.id && j.status === 'awaiting');
      check(j, 'Only the centre expecting this delivery can confirm it.', 409);
      for (const l of j.lines) {
        const req = state.requests.find((r) => r.id === l.request_id);
        req.reserved -= l.quantity;
        req.delivered += l.quantity;
      }
      j.status = 'delivered';
      j.receivedAt = Date.now();
      return;
    }
    if (action === 'inventory') return adjust(state, user, input);
    if (action === 'profile') {
      if (user.demo) {
        check(
          /^([01]\d|2[0-3]):[0-5]\d$/.test(input.opens) && /^([01]\d|2[0-3]):[0-5]\d$/.test(input.closes),
          'Check the hours.',
        );
        Object.assign(user, {
          opens: input.opens,
          closes: input.closes,
          allDay: input.allDay === true,
          grace: input.grace === true,
        });
        check(user.allDay || user.opens !== user.closes, 'Set different opening and closing times.');
      } else Object.assign(user, contact(input));
      return;
    }
    throw new WorkflowError(403, 'Only volunteers can manage trips.');
  }
  const ctx = context(state, user, input);
  if (action === 'switchDrive' && !user.demo) {
    check(
      !state.jobs.some((j) => j.volunteer === user.id && ['claimed', 'awaiting'].includes(j.status)),
      'Finish your trip and wait for the centre to confirm delivery before switching.',
      409,
    );
    user.sample = input.sample === true;
    return;
  }
  if (action === 'profile') {
    if (!user.demo) Object.assign(user, phones(input, true));
    if (input.home !== undefined) {
      check(
        Object.hasOwn(areas, input.home) &&
          Object.hasOwn(speeds, input.mode) &&
          Number.isInteger(input.budget) &&
          input.budget >= 0 &&
          input.budget <= 180,
        'Choose a starting area, travel mode and up to 180 minutes.',
      );
      user.preferences = { home: input.home, mode: input.mode, budget: input.budget };
    }
    return;
  }
  if (action === 'claim') {
    check(user.demo || user.phone, 'Add your mobile number before claiming.');
    check(
      !state.jobs.some((j) => j.volunteer === user.id && j.status === 'claimed'),
      'Finish or cancel your current trip first.',
      409,
    );
    const route = offers(state, ctx.sites, ctx.origin, ctx.now, ctx.plan).find(
      (r) => r.from === input.from && r.to === input.to,
    );
    check(
      route && input.signature === lineSignature(route.lines) && route.minutes === input.minutes,
      'This trip is no longer available as shown. Refresh and compare again.',
      409,
    );
    const { option, ...base } = route;
    const job = {
      ...base,
      id: randomUUID(),
      volunteer: user.id,
      status: 'claimed',
      step: 0,
      claimedAt: Date.now(),
    };
    job.lines = selectLoad(job.lines, input.load);
    job.anonymous = !!user.sample;
    reserve(state, job.lines, 1);
    if (input.via) acceptExtra(state, job, option, input);
    delete job.units;
    delete job.urgent;
    state.jobs.push(job);
    return;
  }
  const job = state.jobs.find((j) => j.id === input.id && j.volunteer === user.id);
  check(
    job && job.status === 'claimed' && job.step === input.step,
    'This route has changed. Refresh your pickups.',
    409,
  );
  if (action === 'replace') {
    const available = replacement(state, job, ctx);
    check(
      available && lineSignature(available.lines) === input.signature,
      'Replacement stock changed. Refresh your trip.',
      409,
    );
    const replacements = selectLoad(available.lines, input.load);
    reserve(state, replacements, 1);
    job.replaced = true;
    for (const line of replacements) {
      const previous = job.lines.find(
        (l) => l.stock_id === line.stock_id && l.request_id === line.request_id,
      );
      if (previous) previous.quantity += line.quantity;
      else job.lines.push(line);
    }
    return;
  }
  if (action === 'detour') return acceptExtra(state, job, optionalStop(state, job, ctx), input);
  if (action === 'skip') {
    check(
      job.via && job.step === 1 && job.via === input.stop,
      'Only an uncollected second stop can be skipped.',
      409,
    );
    reserve(
      state,
      job.lines.filter((l) => l.site === job.via),
      -1,
    );
    job.skipped = job.via;
    job.skippedAt = Date.now();
    job.skippedLines = job.lines.filter((l) => l.site === job.via);
    job.lines = job.lines.filter((l) => l.site !== job.via);
    if (!job.lines.length) {
      job.status = 'short';
      return;
    }
    delete job.via;
    const first = ctx.sites.find((s) => s.id === job.from);
    const dest = ctx.sites.find((s) => s.id === job.to);
    const rest = timeline(first.coords, [dest], ctx.now, true, job.journey?.mode);
    job.stops = [job.stops[0], rest?.stops[0] || { id: dest.id }];
    job.minutes = job.directMinutes;
    return;
  }
  if (action === 'release') {
    check(!job.step, 'You already collected supplies. Contact the centre.', 409);
    reserve(state, job.lines, -1);
    job.cancelledAt = Date.now();
    job.status = 'released';
    return;
  }
  check(
    action === 'advance' && job.stops[job.step].id === input.stop,
    'Confirm the next stop in order.',
    409,
  );
  if (job.step === job.stops.length - 1) {
    job.status = 'awaiting';
    job.handoffAt = Date.now();
    return;
  }
  const items = job.lines.filter((l) => l.site === input.stop);
  check(
    !input.signature || input.signature === lineSignature(items),
    'This collection changed. Recheck the quantities.',
    409,
  );
  if (input.counts !== undefined) {
    check(Array.isArray(input.counts) && input.counts.length === items.length, 'Check all item counts.');
    items.forEach((l, i) => {
      const count = input.counts[i];
      check(
        Number.isInteger(count) && count >= 0 && count <= l.quantity,
        'Enter how many you picked up, up to the number you agreed to take.',
      );
      const missing = l.quantity - count;
      if (!missing) return;
      (job.shortages ??= []).push({ ...l, quantity: missing });
      state.stock.find((s) => s.id === l.stock_id).total -= missing;
      state.requests.find((r) => r.id === l.request_id).reserved -= missing;
      l.quantity = count;
    });
    job.lines = job.lines.filter((l) => l.quantity);
  }
  job.stops[job.step].pickedAt = Date.now();
  job.step++;
  if (!job.lines.length) {
    job.status = 'short';
    return;
  }
  const here = ctx.sites.find((c) => c.id === input.stop);
  const remaining = job.stops.slice(job.step).map((stop) => ctx.sites.find((c) => c.id === stop.id));
  const rest = timeline(here.coords, remaining, ctx.now, true, job.journey?.mode);
  job.stops = [...job.stops.slice(0, job.step), ...(rest?.stops || remaining.map((c) => ({ id: c.id })))];
}
function driver(u) {
  return {
    phone: u.phone || (u.demo ? (u.id === 'second' ? '0000000013' : '0000000011') : ''),
    alternate: u.alternate,
  };
}
// Count each item at its own stop. On a two-stop trip the first bag may
// already be travelling while the second is waiting at the collection desk.
function centreRows(state, user, supply) {
  const rows = (supply ? state.stock : state.requests)
    .filter((row) => row[supply ? 'location' : 'shelter'] === user.id)
    .map((row) => ({ ...row, waitingPickup: 0, onTheWay: 0, waitingConfirmation: 0 }));
  const lookup = new Map(rows.map((r) => [r.id, r]));
  for (const job of state.jobs) {
    if (!['claimed', 'awaiting'].includes(job.status)) continue;
    const collected = new Set(job.stops.slice(0, job.step).map((s) => s.id));
    for (const line of job.lines) {
      const row = lookup.get(supply ? line.stock_id : line.request_id);
      if (!row) continue;
      if (job.status === 'awaiting') row.waitingConfirmation += line.quantity;
      else if (collected.has(line.site)) row.onTheWay += line.quantity;
      else row.waitingPickup += line.quantity;
    }
  }
  return rows;
}
// History is scoped to the viewer. It never includes telephone numbers or addresses.
function historyFor(state, user, sites) {
  const volunteer = user.role === 'volunteer',
    collection = user.role === 'collection';
  const names = new Map(state.users.map((u) => [u.id, u.name]));
  const hasSite = new Set(sites?.map((s) => s.id));
  const result = [];
  for (const j of state.jobs) {
    const skipped = collection && j.skipped === user.id;
    const index = j.stops.findIndex((s) => s.id === user.id);
    if (volunteer ? j.volunteer !== user.id || !hasSite.has(j.to) : index < 0 && !skipped) continue;
    if (j.status === 'claimed' && !(collection && (skipped || index < j.step))) continue;
    if (j.status === 'awaiting' && user.role === 'shelter') continue;
    const status = skipped
      ? 'skipped'
      : collection && ['claimed', 'awaiting'].includes(j.status)
        ? 'picked'
        : j.status;
    const visible = (l) => !collection || l.site === user.id;
    const lines = (skipped ? j.skippedLines || [] : j.lines).filter(visible);
    const events = [];
    const add = (label, time) => {
      if (time) events.push({ label, time });
    };
    add('Booked', j.claimedAt);
    for (const stop of j.stops) {
      if (collection && stop.id !== user.id) continue;
      if (stop.pickedAt)
        add(
          (j.lines.some((l) => l.site === stop.id) ? 'Picked up at ' : 'No items at ') + names.get(stop.id),
          stop.pickedAt,
        );
    }
    if (j.skipped && (skipped || !collection)) add('Skipped ' + names.get(j.skipped), j.skippedAt);
    if (!skipped) {
      add('Cancelled', j.cancelledAt);
      add('Delivered', j.handoffAt);
      add('Confirmed', j.receivedAt);
    }
    const route = collection ? [user.name, names.get(j.to)] : j.stops.map((s) => names.get(s.id));
    result.push({
      id: j.id,
      status,
      route,
      events,
      lines,
      shortages: (j.shortages || []).filter(visible),
      volunteer: j.anonymous ? 'Sample volunteer' : names.get(j.volunteer),
    });
  }
  return result;
}

function board(state, user, input) {
  const own = state.jobs.filter((j) => j.volunteer === user.id && !['released', 'short'].includes(j.status));
  if (user.role !== 'volunteer') {
    const supply = user.role === 'collection';
    return {
      user: { ...centre(user), username: user.username },
      rows: centreRows(state, user, supply),
      history: historyFor(state, user),
      jobs: state.jobs
        .filter(
          (j) =>
            (['claimed', 'awaiting', 'short'].includes(j.status) || (j.status === 'delivered' && !supply)) &&
            j.stops.some((s) => s.id === user.id),
        )
        .map((j) => ({
          id: j.id,
          status: j.status,
          receivedAt: j.receivedAt,
          ...(j.anonymous || ['short', 'delivered'].includes(j.status)
            ? {}
            : driver(state.users.find((u) => u.id === j.volunteer))),
          shortages: (j.shortages || []).filter((l) => !supply || l.site === user.id),
          volunteer: j.anonymous ? 'Sample volunteer' : state.users.find((u) => u.id === j.volunteer).name,
          lines: j.lines.filter((l) => !supply || l.site === user.id),
          stop: j.stops.find((s) => s.id === user.id),
          collected: j.stops.findIndex((s) => s.id === user.id) < j.step,
        })),
    };
  }
  const ctx = context(state, user, input);
  const options = offers(state, ctx.sites, ctx.origin, ctx.now, ctx.plan).map(decorate);
  const jobs = own
    .filter((j) => ctx.sites.some((s) => s.id === j.to))
    .map((j) => {
      if (j.status !== 'claimed') return j;
      const site = (stop) => ctx.sites.find((c) => c.id === stop.id);
      const start = j.step ? site(j.stops[j.step - 1]).coords : ctx.origin;
      const rest = timeline(start, j.stops.slice(j.step).map(site), ctx.now, true, j.journey?.mode);
      return {
        ...j,
        collectionSignature: lineSignature(j.lines.filter((l) => l.site === j.stops[j.step].id)),
        replacement: decorate(replacement(state, j, ctx)),
        option: decorate(optionalStop(state, j, ctx)),
        overdue: !j.step && Date.now() - j.claimedAt >= 10 * 60000,
        late: rest && !fits(j.lines, rest.minutes),
        callFirst: !rest,
        remaining: rest?.minutes,
        stops: rest ? [...j.stops.slice(0, j.step), ...rest.stops] : j.stops,
      };
    });
  const visible = new Set();
  for (const r of [...options, ...jobs.filter((j) => j.status === 'claimed')]) {
    for (const stop of r.stops) visible.add(stop.id);
    if (r.option) visible.add(r.option.via);
  }
  return {
    user: {
      ...publicUser(user),
      ...driver(user),
      preferences: user.preferences,
      username: user.username,
      sample: !!user.sample,
    },
    offers: options,
    history: historyFor(state, user, ctx.sites),
    jobs,
    centres: ctx.sites
      .filter((c) => visible.has(c.id) || jobs.some((j) => j.from === c.id || j.to === c.id))
      .map((c) => (visible.has(c.id) ? centre(c) : publicUser(c))),
  };
}

async function driveRequest(store, input, token) {
  const action = input.action;
  if (action === 'directory') {
    const state = await store.read();
    return state.users
      .filter((u) => u.demo)
      .map((u) => {
        const trip = state.jobs.find((j) => j.status === 'claimed' && j.volunteer === u.id);
        const pending = state.jobs.some(
          (j) => j.status === 'awaiting' && (j.volunteer === u.id || j.to === u.id),
        );
        const status = trip
          ? trip.step
            ? 'On the way'
            : 'Claimed'
          : pending
            ? 'Waiting for confirmation'
            : '';
        return { ...publicUser(u), status };
      });
  }
  if (action === 'preview') {
    const state = await store.read();
    const sample =
      input.sample === true ||
      (input.sample !== false && !state.users.some((u) => !u.demo && u.role === 'shelter'));
    const ctx = context(state, { demo: sample }, input);
    const routes = offers(state, ctx.sites, ctx.origin, ctx.now, ctx.plan);
    // Only fictional sites have public names. Approximate real stops by a nearby area.
    const labels = new Map(
      ctx.sites.map((site) => {
        const [lat, lon] = site.coords;
        const distance = ([, point]) => Math.hypot(point[0] - lat, (point[1] - lon) * 0.88);
        return [
          site.id,
          sample
            ? site.name
            : 'Near ' + Object.entries(areas).sort((a, b) => distance(a) - distance(b))[0][0],
        ];
      }),
    );
    const trips = routes.slice(0, 3).map((r) => ({
      from: labels.get(r.from),
      to: labels.get(r.to),
      items: r.units,
      minutes: r.minutes,
      added: r.journey.added,
    }));
    return {
      trips,
      sample,
      count: routes.length,
      minutes: routes.length ? Math.min(...routes.map((r) => r.journey.added)) : null,
    };
  }
  if (action === 'simulate') return require('./simulation').simulate(input.seed, input.waves);
  if (['login', 'register', 'demo'].includes(action)) return authenticate(store, action, input);
  if (action === 'board') {
    const state = await store.read();
    return board(state, identify(state, token), input);
  }
  if (input.plan || input.coords) context({ users: [] }, {}, input);
  const state = await store.update((current) => {
    const user = identify(current, token);
    if (action === 'logout') current.sessions = current.sessions.filter((s) => s.key !== hash(token));
    else mutate(current, user, action, input);
  });
  return action === 'logout' ? {} : board(state, identify(state, token), input);
}
module.exports = { initialDrive, driveRequest };
