const { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const { promisify } = require('node:util');
const derive = promisify(scrypt);
const { applyAction, WorkflowError } = require('./workflow');
const { areas, offers, delhiNow, timeline, detour } = require('./routing');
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
function contact(input) {
  const phone = (n) => {
    const digits = String(n)
      .replace(/[ ()-]/g, '')
      .replace(/^(\+91|91)(?=\d{10}$)/, '');
    check(/^[6-9]\d{9}$/.test(digits), 'Use two different 10-digit Indian mobile numbers.');
    return digits;
  };
  const primary = phone(input.phone),
    alternate = phone(input.alternate);
  check(primary !== alternate, 'The alternate number must be different.');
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
      allDay: true,
      demo: true,
      phone: '00000000' + String(state.users.length * 2 + 1).padStart(2, '0'),
      alternate: '00000000' + String(state.users.length * 2 + 2).padStart(2, '0'),
    });
  }
  state.users.push(
    { id: 'volunteer', name: 'Dev', role: 'volunteer', demo: true },
    { id: 'second', name: 'Tara', role: 'volunteer', demo: true },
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
        ...(input.role === 'volunteer' ? {} : contact(input)),
      };
    }
  }
  await store.update((state) => {
    if (action === 'register') {
      check(!state.users.some((u) => u.username === account.username), 'Username unavailable.', 409);
      state.users.push(account);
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
  if (input.id) {
    const row = records.find((r) => r.id === input.id && r[owner] === user.id);
    check(row, 'This line does not belong to your centre.', 403);
    check((row.version || 0) === input.version, 'This line changed. Refresh before editing.', 409);
    const n = input.quantity;
    check(Number.isInteger(n) && n >= 0 && n <= 100000, 'Enter a whole number from 0 to 100000.');
    if (supply) {
      check(
        row.available === input.previous,
        'A reservation changed the available stock. Refresh first.',
        409,
      );
      row.total += n - row.available;
      row.available = n;
    } else {
      check(n >= row.delivered + row.reserved, 'Keep enough for completed and reserved deliveries.', 409);
      row.needed = n;
      row.priority = input.priority === true;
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
  }
}

function context(state, user, input) {
  const sites = state.users.filter((u) => u.role !== 'volunteer' && u.demo === user.demo);
  const origin = input.coords
    ? coordinates(input.coords)
    : areas[Object.hasOwn(areas, input.area) ? input.area : 'Saket'];
  return { sites, origin, now: delhiNow() };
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
      'This bundle changed. Refresh to see available trips.',
      409,
    );
  }
}
function acceptExtra(state, job, option, input) {
  check(
    option &&
      input.via === option.via &&
      input.extraSignature === lineSignature(option.lines) &&
      input.extra === option.extra,
    'This detour has changed. Review the route again.',
    409,
  );
  reserve(state, option.lines, 1);
  job.directMinutes = job.minutes;
  job.lines.push(...option.lines);
  job.via = option.via;
  job.stops = [...job.stops.slice(0, job.step), ...option.stops];
  job.minutes += option.extra;
}

function mutate(state, user, action, input) {
  if (user.role !== 'volunteer') {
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
  if (action === 'claim') {
    const route = offers(state, ctx.sites, ctx.origin, ctx.now).find(
      (r) => r.from === input.from && r.to === input.to,
    );
    check(
      route && input.signature === lineSignature(route.lines) && route.minutes === input.minutes,
      'This trip is no longer available as shown. Refresh and compare again.',
      409,
    );
    const { option, ...base } = route;
    const job = { ...base, id: randomUUID(), volunteer: user.id, status: 'claimed', step: 0 };
    reserve(state, job.lines, 1);
    if (input.via) acceptExtra(state, job, option, input);
    state.jobs.push(job);
    return;
  }
  const job = state.jobs.find((j) => j.id === input.id && j.volunteer === user.id);
  check(
    job && job.status === 'claimed' && job.step === input.step,
    'This route has changed. Refresh your pickups.',
    409,
  );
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
    job.lines = job.lines.filter((l) => l.site !== job.via);
    job.skipped = job.via;
    delete job.via;
    const first = ctx.sites.find((s) => s.id === job.from);
    const dest = ctx.sites.find((s) => s.id === job.to);
    const rest = timeline(first.coords, [dest], ctx.now, true);
    job.stops = [job.stops[0], rest?.stops[0] || { id: dest.id }];
    job.minutes = job.directMinutes;
    return;
  }
  if (action === 'release') {
    check(!job.step, 'You already collected supplies. Contact the centre.', 409);
    reserve(state, job.lines, -1);
    job.status = 'released';
    return;
  }
  check(
    action === 'advance' && job.stops[job.step].id === input.stop,
    'Confirm the next stop in order.',
    409,
  );
  job.step++;
  if (job.step === job.stops.length) {
    for (const line of job.lines) {
      const request = state.requests.find((r) => r.id === line.request_id);
      request.reserved -= line.quantity;
      request.delivered += line.quantity;
    }
    job.status = 'delivered';
  }
}

function board(state, user, input) {
  const own = state.jobs.filter((j) => j.volunteer === user.id && j.status !== 'released');
  if (user.role !== 'volunteer') {
    const supply = user.role === 'collection';
    return {
      user: centre(user),
      rows: (supply ? state.stock : state.requests).filter(
        (r) => r[supply ? 'location' : 'shelter'] === user.id,
      ),
      jobs: state.jobs
        .filter((j) => j.status === 'claimed' && j.stops.some((s) => s.id === user.id))
        .map((j) => ({
          id: j.id,
          volunteer: state.users.find((u) => u.id === j.volunteer).name,
          lines: j.lines.filter((l) => !supply || l.site === user.id),
          stop: j.stops.find((s) => s.id === user.id),
          collected: j.stops.findIndex((s) => s.id === user.id) < j.step,
        })),
    };
  }
  const ctx = context(state, user, input);
  const options = offers(state, ctx.sites, ctx.origin, ctx.now).map(decorate);
  const jobs = own.map((j) => {
    if (j.status === 'delivered') return j;
    const site = (stop) => ctx.sites.find((c) => c.id === stop.id);
    const start = j.step ? site(j.stops[j.step - 1]).coords : ctx.origin;
    const rest = timeline(start, j.stops.slice(j.step).map(site), ctx.now, true);
    return {
      ...j,
      option: decorate(optionalStop(state, j, ctx)),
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
    user: publicUser(user),
    offers: options,
    jobs,
    centres: ctx.sites
      .filter((c) => visible.has(c.id) || jobs.some((j) => j.from === c.id || j.to === c.id))
      .map((c) => (visible.has(c.id) ? centre(c) : publicUser(c))),
  };
}

async function driveRequest(store, input, token) {
  const action = input.action;
  if (['login', 'register', 'demo'].includes(action)) return authenticate(store, action, input);
  if (action === 'board') {
    const state = await store.read();
    return board(state, identify(state, token), input);
  }
  const state = await store.update((current) => {
    const user = identify(current, token);
    if (action === 'logout') current.sessions = current.sessions.filter((s) => s.key !== hash(token));
    else mutate(current, user, action, input);
  });
  return action === 'logout' ? {} : board(state, identify(state, token), input);
}
module.exports = { initialDrive, driveRequest };
