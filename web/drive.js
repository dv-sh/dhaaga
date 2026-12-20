const $ = (selector) => document.querySelector(selector);
const dialog = $('dialog'),
  board = $('#board');
const journal = false;
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
let plan = {},
  refreshTimer;
let token = sessionStorage.getItem('driveToken'),
  data,
  area = 'Saket',
  coords = null,
  tab = 'available',
  busy = false;
const phase = () => {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }).format(
      new Date(),
    ),
  );
  document.body.dataset.phase = hour >= 18 || hour < 6 ? 'night' : hour >= 16 ? 'dusk' : 'mist';
};
phase();
function heading(title, description) {
  $('h1').textContent = title;
  $('#hero p').textContent = description;
}
const field = (label, name, value = '', type = 'text', other = '') =>
  `<label>${label}<input name="${name}" type="${type}" required value="${esc(value)}" ${other}></label>`;
const button = (label, action, id = '') =>
  `<button type="button" class="outline" data-do="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
const check = (label, name, value) =>
  `<label class="tick"><input type="checkbox" name="${name}" ${value ? 'checked' : ''}>${label}</label>`;
function say(message, error = false) {
  const target = dialog.open ? $('#issue') : $('#notice');
  target.classList.toggle('error', error);
  target.textContent = message;
  if (message) target.scrollIntoView({ block: 'nearest' });
}
async function api(action, body = {}) {
  const requestToken = token;
  const response = await fetch((window.BLANKET_RUN_API_BASE || '') + '/api/drive', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({ action, area, plan, ...(coords ? { coords } : {}), ...body }),
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && token && token === requestToken) signOut();
    throw Object.assign(Error(result.error || 'Could not save changes. Try again.'), {
      conflict: response.status === 409,
    });
  }
  return result;
}
function signOut() {
  token = null;
  plan = {};
  $('#notice').replaceChildren();
  $('#toast').replaceChildren();
  $('#statusUpdate').replaceChildren();
  coords = null;
  data = null;
  bookingAlerts.clear();
  tab = 'available';
  area = 'Saket';
  previewSample = undefined;
  sessionStorage.removeItem('driveToken');
  dialog.close();
  welcome();
}
async function run(action, payload = {}, message = '') {
  if (busy) return;
  busy = true;
  const active = document.activeElement;
  active?.setAttribute('aria-busy', 'true');
  try {
    if (['login', 'register'].includes(action) && previewSample !== undefined)
      payload.previewSample = previewSample;
    let result = await api(action, payload);
    if (action === 'logout') {
      signOut();
      return;
    }
    if (result.user && result.user.role !== 'volunteer') {
      coords = null;
      plan = {};
      area = 'Saket';
    }
    if (result.token) {
      previewSample = undefined;
      token = result.token;
      sessionStorage.setItem('driveToken', token);
      result = await api('board');
    }
    const confirmed = result.jobs?.find(
      (j) =>
        j.status === 'delivered' &&
        data?.jobs?.some((prev) => prev.id === j.id && prev.status === 'awaiting'),
    );
    data = result;
    $('#toast').replaceChildren();

    if (action === 'advance' && payload.counts) {
      const job = data.jobs.find((j) => j.id === payload.id);
      if (!job) {
        tab = 'available';
        message = 'No items picked up. Others can take this trip.';
      } else if (job.replacement) message = 'Your next stop has the missing items';
      else if (job.shortages?.length && job.option) message = 'Items missing. You can add a stop.';
    }
    dialog.close();
    dialog.replaceChildren();
    render();
    bookingAlerts.update(action);
    say('');
    if (message && !(action === 'advance' && !payload.counts)) flash(message);
    markChange(action, payload);
    if (confirmed && data.user.role === 'volunteer') {
      const receipt = board.querySelector('[data-receipt="' + confirmed.id + '"]');
      receipt?.classList.add('justSaved');
      flash('Delivery confirmed');
    }
    return true;
  } catch (error) {
    say(error.message, true);
    if (dialog.open && error.conflict) {
      $('#issue').insertAdjacentHTML('beforeend', button('Refresh board', 'refresh'));
    }
    return false;
  } finally {
    busy = false;
    active?.removeAttribute('aria-busy');
  }
}
function credentials(create = false) {
  return (
    field('Username', 'username', '', 'text', 'autocomplete="username"') +
    field(
      'Password',
      'password',
      '',
      'password',
      `minlength="10" maxlength="128" autocomplete="${create ? 'new' : 'current'}-password"`,
    )
  );
}
function modal(title, html) {
  dialog.innerHTML = `<div class="bar"><h2 id="destination">${esc(title)}</h2><button type="button" id="close" aria-label="Close">×</button></div>
    <div id="issue" role="alert"></div>${html}`;
  $('#close').onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  stepControls(dialog);
}
function form(title, html, save, label = 'Save') {
  modal(title, `<form id="edit">${html}<button class="action">${label}</button></form>`);
  $('#edit').onsubmit = (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.target));
    e.target.querySelectorAll('[type=checkbox]').forEach((el) => (values[el.name] = el.checked));
    if (values.lat !== undefined) values.coords = [Number(values.lat), Number(values.lon)];
    save(values);
  };
}
function details(u = {}) {
  const location = u.demo
    ? ''
    : field('Street address and entrance', 'address', u.address) +
      '<div class="pair">' +
      field('Latitude', 'lat', u.coords?.[0], 'number', 'step="any" min="-90" max="90"') +
      field('Longitude', 'lon', u.coords?.[1], 'number', 'step="any" min="-180" max="180"') +
      '</div>' +
      button('Use this device’s location', 'locateCentre') +
      field('Contact person', 'person', u.person);
  return (
    location +
    mobile(u, true) +
    '<div class="pair">' +
    field('Opens (IST)', 'opens', u.opens || '08:00', 'time') +
    field('Closes (IST)', 'closes', u.closes || '20:00', 'time') +
    '</div>' +
    (u.demo ? check('Open all day', 'allDay', u.allDay) : '') +
    check('Stay open 10 minutes longer if a volunteer is late', 'grace', u.grace)
  );
}
function mobile(u = {}, centreAccount = false) {
  const alternate = centreAccount
    ? field('Alternate mobile', 'alternate', u.alternate, 'tel')
    : `<label>Alternate mobile (optional)<input name="alternate" type="tel" value="${esc(u.alternate)}"></label>`;
  const hint = u.demo
    ? 'Sample numbers are visible to other demo users.'
    : centreAccount
      ? 'Volunteers can see both numbers before booking a pickup.'
      : 'Only centres on your trip see these numbers until delivery is confirmed.';
  return `<div class="pair">${field('Mobile', 'phone', u.phone, 'tel')}${alternate}</div><small>${hint}</small>`;
}
function register() {
  form(
    'Create an account',
    `<label>Account type<select name="role" id="role"><option value="volunteer">Volunteer</option>
    <option value="collection">Collection centre</option><option value="shelter">Donation centre</option></select></label>
    ${field('Your name or centre name', 'name')}${credentials(true)}<small>Use at least 10 characters for your password.</small>
    <div id="details">${mobile()}</div>`,
    (values) => run('register', values, 'Account created.'),
    'Register',
  );
  $('#role').onchange = (e) =>
    ($('#details').innerHTML = e.target.value === 'volunteer' ? mobile() : details());
}
const supply = () => data.user.role === 'collection';
function editLine(row) {
  const items = ['Jackets', 'Blankets', 'Caps', 'Socks', 'Gloves', 'Scarves', 'Sweaters'];
  const item = row
    ? `<p>${esc(row.item)} ${esc(row.size)}</p>`
    : `<label>Item<select name="item" id="item">${items.map((i) => `<option>${i}</option>`).join('')}</select></label>
    <label id="age">Age group<select name="size"><option>Adult</option><option>Children</option></select></label>`;
  const qty = supply() ? 'Available for new pickups' : 'Total number needed';
  const minimum = !row ? 1 : supply() ? 0 : row.delivered + row.reserved;
  const included =
    row && !supply()
      ? [
          row.delivered && row.delivered + ' already delivered',
          row.reserved && row.reserved + ' booked for delivery',
        ]
          .filter(Boolean)
          .join(' and ')
      : '';
  const help = supply()
    ? row?.waitingPickup
      ? `Keep ${row.waitingPickup} aside for volunteers. Do not count them here.`
      : 'Count only items that a new volunteer can take.'
    : row && minimum
      ? `Minimum ${minimum} (${included}).`
      : 'Enter the full number you need.';
  form(
    supply() ? 'Update stock' : row ? 'Edit request' : 'Request items',
    item +
      field(
        qty,
        'quantity',
        supply() ? row?.available : row?.needed,
        'number',
        `min="${minimum}" max="100000"`,
      ) +
      `<small>${help}</small>` +
      (supply()
        ? ''
        : check('Urgent', 'priority', row?.priority) +
          `<label>Deliver by (optional, Delhi time)<input type="datetime-local" name="deadline" value="${esc(row?.deadline)}"></label><small>After this time, volunteers won’t see new trips for this item.</small>`),
    (values) =>
      run(
        'inventory',
        {
          ...values,
          quantity: Number(values.quantity),
          id: row?.id,
          previous: row?.available,
          version: row?.version || 0,
        },
        supply() ? 'Stock updated' : 'Request updated',
      ),
  );
  if (!row)
    $('#item').onchange = (e) => {
      $('#age').hidden = e.target.value === 'Blankets';
      $('#age select').disabled = $('#age').hidden;
    };
}
function deadline(l, inline = false) {
  if (!l.deadline) return '';
  const time = new Date(l.deadline + '+05:30');
  const label = time.toLocaleString('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return inline
    ? ' <span class="dueInline">(due ' + esc(label) + ' IST)</span>'
    : '<small>Due ' + esc(label) + ' IST</small>';
}
function lineText(l) {
  return esc(l.item) + (l.size ? ' (' + esc(l.size) + ')' : '');
}
const itemCount = (items) => {
  const n = items.reduce((sum, l) => sum + l.quantity, 0);
  return n + (n === 1 ? ' item' : ' items');
};
function itemList(label, items) {
  const groups = new Map();
  for (const l of items) {
    if (!l.quantity) continue;
    const key = JSON.stringify([l.item, l.size || '', !!l.priority, l.deadline || '']);
    const row = groups.get(key);
    if (row) row.quantity += l.quantity;
    else groups.set(key, { ...l });
  }
  if (!groups.size) return `<p class="noItems">${esc(label)} — 0 items</p>`;
  const rows = [...groups.values()].sort(urgentFirst);
  const sized = rows.some((l) => l.size);
  return `<table class="packing">
    <caption><span>${esc(label)}</span><span>${itemCount(rows)}</span></caption>
    <thead><tr><th scope="col">Item</th>${sized ? '<th scope="col">For</th>' : ''}<th scope="col">Quantity</th></tr></thead>
    <tbody>${rows
      .map(
        (l) => `<tr><th scope="row">${esc(l.item)}${l.priority ? ' <em>Urgent</em>' : ''}${deadline(l)}</th>
      ${sized ? '<td>' + (l.size ? esc(l.size) : '—') + '</td>' : ''}<td>${l.quantity}</td></tr>`,
      )
      .join('')}</tbody>
  </table>`;
}
function missingList(j) {
  return j.shortages?.length
    ? `<div class="missingItems">${itemList('Missing at pickup', j.shortages)}</div>`
    : '';
}
function showItems(id) {
  bookingAlerts.dismiss(id);
  const j = data.jobs.find((job) => job.id === id);
  if (!j) return;
  const volunteer = data.user.role === 'volunteer';
  const confirm = !volunteer && !supply() && j.status === 'awaiting';
  const label =
    j.status === 'delivered'
      ? 'Delivered'
      : j.status === 'awaiting' && !supply()
        ? 'Delivered — waiting for confirmation'
        : supply()
          ? j.collected
            ? 'Picked up'
            : 'Ready for pickup'
          : 'Expected delivery';
  modal(
    confirm ? 'Check your delivery' : 'Trip details',
    `<p>${volunteer ? title(j) : 'Volunteer — ' + esc(j.volunteer)}</p>
    ${j.lines.length ? itemList(label, j.lines) : '<p>No items picked up</p>'}
    ${missingList(j)}
    ${confirm ? '<p>Check the quantities above. If anything is missing, call the volunteer.</p><button class="action" id="received">Confirm delivery</button>' : ''}`,
  );
  if (confirm) $('#received').onclick = () => run('receive', { id }, 'Delivery confirmed');
}
function localTime(time) {
  const [h, m] = time.split(':');
  return (Number(h) % 12 || 12) + ':' + m + (Number(h) < 12 ? ' am' : ' pm');
}
const hours = (c) =>
  c.allDay
    ? 'Open 24 hours'
    : localTime(c.opens) + ' – ' + localTime(c.closes) + (c.closes < c.opens ? ' next day' : '');
function stopHours(c, stop, done = false) {
  const soon = !done && !c.allDay && stop?.slack <= 30;
  const warning = soon ? (stop.slack < 0 ? 'May close before you finish. Call first' : 'Closes soon') : '';
  return `<div class="stopHours"><span>${c.allDay ? hours(c) : 'Open ' + hours(c)}</span>${warning ? `<span class="closingSoon">${icon('clock')}${warning}</span>` : ''}</div>`;
}
function centreTrip(j) {
  const tel = (n) => (data.user.demo ? esc(n) : '<a href="tel:+91' + esc(n) + '">+91 ' + esc(n) + '</a>');
  const verified = j.status === 'delivered';
  const stamp =
    j.status === 'short'
      ? 'No items picked up'
      : verified
        ? 'Confirmed ' + new Date(j.receivedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        : j.collected
          ? 'Picked up'
          : j.status === 'awaiting'
            ? 'Please confirm delivery'
            : j.stop.arrival
              ? 'Arriving around ' + localTime(j.stop.arrival)
              : 'Call for arrival time';
  return `<div class="row tripDetails" data-record="${esc(j.id)}"><div><b>${esc(j.volunteer)}</b>${j.phone ? '<small>' + tel(j.phone) + (j.alternate ? '<br>Alt ' + tel(j.alternate) : '') + '</small>' : ''}</div>
 <div>${itemCount(j.lines)}${j.shortages.length ? '<small>Missing at pickup — ' + itemCount(j.shortages) + '</small>' : ''}</div>
 <div>${stamp}</div>${!supply() && j.status === 'awaiting' ? button('Check items', 'receive', j.id) : button('View items', 'items', j.id)}</div>`;
}
function itemProgress(row) {
  if (supply())
    return `${row.available} available${row.waitingPickup ? '<small>' + row.waitingPickup + ' set aside for pickup</small>' : ''}`;
  const remaining = row.needed - row.delivered - row.reserved;
  const counts = [
    [row.waitingPickup, 'waiting for pickup'],
    [row.onTheWay, 'on the way'],
    [row.waitingConfirmation, 'waiting for your confirmation'],
    [remaining, 'still need a volunteer'],
  ]
    .filter(([n]) => n > 0)
    .map(
      ([n, label]) =>
        n + ' ' + (n === 1 && label === 'still need a volunteer' ? 'still needs a volunteer' : label),
    );
  return `<span class="weaveMeter" aria-hidden="true"><i style="width:${(100 * row.delivered) / (row.needed || 1)}%"></i><i style="width:${(100 * row.reserved) / (row.needed || 1)}%"></i></span>
 <span>${row.delivered} of ${row.needed} delivered</span>${counts.length ? '<small>' + counts.join(' / ') + '</small>' : ''}`;
}
function centreBoard() {
  const u = data.user;
  heading(u.name, (supply() ? 'Collection centre' : 'Donation centre') + ' / ' + hours(u));
  board.innerHTML = `<div class="bar"><h2>${supply() ? 'Stock available' : 'Items you need'}</h2>
    <div>${button(supply() ? 'Add stock' : 'Request items', 'add')}</div></div>
    ${
      [...data.rows]
        .sort(urgentFirst)
        .map(
          (
            r,
          ) => `<div class="row inventory" data-record="${esc(r.id)}"><div><b>${lineText(r)}</b> ${r.priority ? '<em>Urgent</em>' : ''}${deadline(r)}</div>
    <div>${itemProgress(r)}</div>
    ${button('Edit', 'edit', r.id)}</div>`,
        )
        .join('') || '<p>No items added yet.</p>'
    }
    <h2 class="upcomingTitle">${supply() ? 'Planned pickups' : 'Incoming deliveries'}</h2>
    ${
      data.jobs
        .filter((j) => j.status !== 'delivered')
        .map(centreTrip)
        .join('') || '<p>No trips yet.</p>'
    }
    ${
      data.jobs.some((j) => j.status === 'delivered')
        ? '<h2 class="upcomingTitle">Past deliveries</h2>' +
          data.jobs
            .filter((j) => j.status === 'delivered')
            .reverse()
            .map(centreTrip)
            .join('')
        : ''
    }`;
}
function render() {
  const volunteer = data.user.role === 'volunteer';
  $('#tabs').innerHTML = volunteer
    ? `<button aria-pressed="${tab === 'available'}" data-do="available">Find pickups</button>
    <button aria-pressed="${tab === 'mine'}" data-do="mine">My pickups (${data.jobs.filter((j) => ['claimed', 'awaiting'].includes(j.status)).length})</button>`
    : '';
  accountTools(data.user);
  if (volunteer) volunteerBoard();
  else centreBoard();
}

const centre = (id) => data.centres.find((c) => c.id === id);
function title(r) {
  return esc(centre(r.from).name) + ' <span class="threadMark">→</span> ' + esc(centre(r.to).name);
}
function journey() {
  form(
    'Deliver on my way',
    `${originField()}
 <label>Where are you going?<select name="end"><option value="">No destination</option>${places.map((p) => '<option ' + (plan.end === p ? 'selected' : '') + '>' + p + '</option>').join('')}</select></label>
 <label>Travel by<select name="mode"><option value="motor">Car or scooter</option><option value="cycle">Bicycle</option><option value="walk">Walking</option></select></label>
 <div id="budget">${field('Extra minutes I can spare', 'budget', plan.budget ?? 20, 'number', 'min="0" max="180"')}</div>
 <small>Includes time to wait, pick up and deliver items.</small>`,
    async (v) => {
      if (!origin.ready()) return;
      const prev = { plan, coords, area };
      coords = origin.position();
      if (!coords) area = v.origin;
      plan = { mode: v.mode, end: v.end, budget: Number(v.budget) };
      if (!(await run('board'))) {
        plan = prev.plan;
        area = prev.area;
        coords = prev.coords;
      }
    },
    'Find matching trips',
  );
  const origin = wireOrigin($('#edit'));
  const end = $('[name=end]');
  $('[name=mode]').value = plan.mode || 'motor';
  end.onchange = () => ($('#budget').hidden = !end.value);
  end.onchange();
}
function volunteerBoard() {
  const mine = tab === 'mine';
  const active = data.jobs.find((j) => j.status === 'claimed');
  const rows = mine ? [] : data.offers;
  heading(
    mine ? 'My pickups' : active ? 'Your pickup' : 'Deliver winter supplies',
    escName() +
      (data.user.demo || data.user.sample ? ' / Demo' : '') +
      ' / ' +
      (coords ? 'Using your location' : 'Starting from ' + area),
  );
  const controls =
    mine || active
      ? ''
      : `<div class="locations">${button(coords ? 'Update location' : 'Use my location', 'gps')}${button(plan.end ? 'Change route' : 'Deliver on my way', 'journey')}</div>`;
  board.innerHTML = `<div class="bar"><h2>${mine ? 'Your stops' : active ? 'Delivery progress' : 'Available routes'}</h2>${controls}</div>
   ${
     mine || active
       ? ''
       : `<div class="settings">${icon('pin')}<select id="start" aria-label="Starting area">${coords ? '<option selected disabled>Current location</option>' : ''}${places.map((a) => '<option ' + (!coords && area === a ? 'selected' : '') + '>' + a + '</option>').join('')}</select>
   ${plan.end ? `<span>→ ${esc(plan.end)} / +${plan.budget} min max</span><button data-do="clear">Clear</button>` : ''}
</div>`
   }
   ${active ? tripTicket(active) : ''}
    ${!mine && data.jobs.some((j) => j.status === 'awaiting') ? `<button class="handoffNote" data-do="mine">${icon('check')} Delivered <span>Waiting for the centre to confirm</span></button>` : ''}
    ${active?.overdue ? '<p class="error">Running late? Call the centre. If you can’t go, cancel the trip.</p>' : ''}
    ${
      mine
        ? data.jobs
            .filter((j) => j.status === 'awaiting')
            .map(
              (j) =>
                `<div class="row pending tripDetails"><span class="receiptSeal">${icon('check')}</span><div><b>Delivered</b><small>${title(j)}</small><small>${itemCount(j.lines)}</small></div><strong>${icon('clock')}Waiting for the centre to confirm</strong>${button('View items', 'items', j.id)}</div>`,
            )
            .join('')
        : ''
    }
    ${active ? '' : mine ? (data.jobs.length ? '' : emptyState('No active pickups', 'Find pickups', 'available')) : rows.length ? '<div id="routes"></div>' : emptyState('No matching trips', 'Change route', 'journey')}
    ${
      mine && data.jobs.some((j) => j.status === 'delivered')
        ? '<h2 class="upcomingTitle">Completed</h2>' +
          data.jobs
            .filter((r) => r.status === 'delivered')
            .sort((a, b) => b.receivedAt - a.receivedAt)
            .map(
              (r) =>
                `<div class="row tripDetails" data-receipt="${esc(r.id)}"><div><b>${title(r)}</b><small>${new Date(r.receivedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</small></div><span>${itemCount(r.lines)}</span><span class="verified">${icon('check')} Delivered</span>${button('View items', 'items', r.id)}</div>`,
            )
            .join('')
        : ''
    }`;
  if ($('#start'))
    $('#start').onchange = (e) => {
      coords = null;
      area = e.target.value;
      run('board');
    };
  if ($('#routes')) routeList(rows);
}
function escName() {
  return data.user.name;
}
function contacts(site) {
  const phone = (n) => (site.demo ? esc(n) : `<a href="tel:+91${esc(n)}">+91 ${esc(n)}</a>`);
  return `<details><summary>Contact ${esc(site.person)}</summary><div class="phones">Primary ${phone(site.phone)}<br>Alternate ${phone(site.alternate)}
    ${site.demo ? '<br>Sample numbers only' : ''}</div></details>`;
}
function itinerary(stops, items, step, callFirst) {
  return stops
    .map((stop, i) => {
      const c = centre(stop.id);
      return `<li class="${i < step ? 'past' : i === step ? 'current' : ''}">${threadMark(i, step, stops.length, true)}<div class="stopHead"><b>${esc(c.name)}</b><strong>${i < step ? 'Picked up' : callFirst || !stop.arrival ? 'Call first' : 'Arrive ' + localTime(stop.arrival)}</strong></div>
     <small>${esc(c.address)}</small>
     ${stopHours(c, callFirst ? null : stop, i < step)}
     ${itemList(i < step ? 'Picked up' : c.role === 'collection' ? 'Pick up here' : 'Deliver here', c.role === 'collection' ? items.filter((l) => l.site === c.id) : items)}
     <small>${stop.ride ? `${stop.ride} min travel${stop.wait ? ' + ' + stop.wait + ' min waiting' : ''} + ${stop.service} min at the centre` : 'Call to check the time'}</small>${contacts(c)}</li>`;
    })
    .join('');
}
function routeDetails(r) {
  const owned = !!r.id;
  const option = r.option;
  const delivering = owned && r.step === r.stops.length - 1;
  const extra = option ? { via: option.via, extraSignature: option.signature, extra: option.extra } : {};
  const identity = { id: r.id, step: r.step };
  modal(
    owned ? 'Your next stop' : 'Review your trip',
    `
    ${r.callFirst ? '<p class="error">A centre may be closed when you arrive. Call first.</p>' : ''}
    <p id="estimate"></p><p id="onward"></p>
    ${r.late ? '<em>You may be late. Call the centre.</em>' : ''}
    ${
      option
        ? `<section class="detour">
      <label class="tick"><input type="checkbox" id="extra"> Add ${esc(centre(option.via).name)} (+${option.extra} min)</label>
      <div id="extraHours">${stopHours(
        centre(option.via),
        option.stops.find((s) => s.id === option.via),
      )}</div>
      <details id="extraPreview"><summary>View ${itemCount(option.lines)} at this stop</summary>
      ${itemList('Extra pickup', option.lines)}
      ${option.saved > 0 ? `<small>Saves about ${option.saved} min compared with two trips.</small>` : ''}
      ${contacts(centre(option.via))}</details></section>`
        : ''
    }
    ${r.replacement ? `<section class="detour"><h3>Missing items available</h3>${itemList(centre(r.via).name, r.replacement.lines)}${loadPicker(r.replacement.lines, 'replacementLoad', 'Extra items')}${button('Add these items', 'replace', r.id)}</section>` : ''}
    ${!owned ? loadPicker(r.lines, 'load', 'Items to carry') : ''}
    ${option ? loadPicker(option.lines, 'extraLoad', 'Extra stop') : ''}
    ${
      owned && !delivering
        ? `<section id="counts"><h3>How many did you pick up?</h3>${quantityFields(
            r.lines.filter((l) => l.site === r.stops[r.step].id),
            'count',
          )}</section>`
        : ''
    }
    <ol id="stops"></ol>${missingList(r)}<div id="commit"></div>`,
  );
  function update() {
    const include = $('#extra')?.checked;
    if ($('#counts')) $('#counts').hidden = !!include;
    if (r.journey?.end) {
      const total = r.minutes + r.journey.onward + (include ? option.extra : 0);
      $('#onward').textContent =
        r.journey.end + ' / ' + total + ' min with delivery / ' + r.journey.normal + ' min direct';
    }
    if (option) {
      $('#extraPreview').hidden = include;
      $('#extraHours').hidden = include;
      $('#extraLoad').hidden = !include;
    }
    const stops = include ? [...r.stops.slice(0, r.step || 0), ...option.stops] : r.stops;
    $('#estimate').textContent =
      (r.remaining ?? r.minutes) +
      (include ? option.extra : 0) +
      (owned && r.remaining ? ' min remaining / ' : ' min estimated total / ') +
      stops.length +
      ' stops / Delhi time';
    const preview = () => {
      const base = owned ? r.lines : chosen(r.lines, 'load');
      const items = include ? [...base, ...chosen(option.lines, 'extraLoad')] : base;
      $('#stops').innerHTML = itinerary(stops, items, r.step || 0, r.callFirst && !include);
      for (const key of ['load', 'extraLoad', 'replacementLoad']) {
        const group = $('#' + key);
        if (group)
          group.querySelector('output').textContent = amounts(key).reduce((a, b) => a + b, 0) + ' items';
      }
    };
    preview();
    dialog.querySelectorAll('.loadPicker input').forEach((el) => (el.oninput = preview));
    if (!owned) {
      $('#commit').innerHTML =
        '<button class="action">Book ' + (include ? 'both pickups' : 'this pickup') + '</button>';
      $('#commit button').onclick = async () => {
        if (!checkLoad('load') || (include && !checkLoad('extraLoad'))) return;
        const ok = await run('claim', {
          load: amounts('load'),
          extraLoad: include ? amounts('extraLoad') : undefined,
          from: r.from,
          to: r.to,
          signature: r.signature,
          minutes: r.minutes,
          ...(include ? extra : {}),
        });
        if (ok) {
          $('.activeTrip .jump')?.focus({ preventScroll: true });
        }
      };
      return;
    }
    if (include) {
      $('#commit').innerHTML = '<button class="action">Add stop to my route</button>';
      $('#commit button').onclick = () =>
        checkLoad('extraLoad') &&
        run(
          'detour',
          { ...identity, ...extra, extraLoad: amounts('extraLoad') },
          'Stop added. Check your route.',
        );
      return;
    }
    const advance = () =>
      run(
        'advance',
        {
          ...identity,
          signature: r.collectionSignature,
          stop: r.stops[r.step].id,
          counts: delivering ? undefined : amounts('counts'),
        },
        delivering ? 'Delivered' : 'Items picked up',
      );
    if (delivering) {
      $('#commit').innerHTML =
        '<button class="guard slide" aria-label="Slide to mark as delivered or hold Space"><span class="slideText">Slide to mark as delivered</span><span class="handle">→</span></button><button class="guard alternate">Or hold to mark as delivered</button>';
      guardPickup($('.slide'), advance, true);
      guardPickup($('.alternate'), advance);
    } else {
      $('#commit').innerHTML =
        '<button class="action">Confirm pickup at ' + esc(centre(r.stops[r.step].id).name) + '</button>';
      $('#commit button').onclick = advance;
    }
    if (r.step === 1 && r.via) {
      $('#commit').insertAdjacentHTML(
        'beforeend',
        '<button class="guard" id="skip">Hold to skip this extra stop</button>',
      );
      guardPickup($('#skip'), () =>
        run('skip', { ...identity, stop: r.via }, 'Stop skipped. Go to the donation centre.'),
      );
    }
    if (!r.step) {
      $('#commit').insertAdjacentHTML(
        'beforeend',
        '<button class="guard" id="release">Hold to cancel</button>',
      );
      guardPickup($('#release'), () =>
        run('release', identity, 'Trip cancelled. All items are available again.'),
      );
    }
  }
  if (option) $('#extra').onchange = update;
  update();
}
function locate(forCentre) {
  const owner = token,
    form = $('#edit');
  if (!navigator.geolocation) return say('Location unavailable. Enter coordinates or choose an area.', true);
  say('Waiting for your device location…');
  navigator.geolocation.getCurrentPosition(
    (position) => {
      if (owner !== token || (forCentre && form !== $('#edit'))) return;
      const { latitude, longitude, accuracy } = position.coords;
      if (forCentre) {
        if (!$('[name=lat]')) return;
        $('[name=lat]').value = latitude;
        $('[name=lon]').value = longitude;
        say('Estimated accuracy ' + Math.round(accuracy) + ' m. Check the centre entrance before saving.');
      } else if (data?.user.role === 'volunteer') {
        coords = [latitude, longitude];
        run('board', {}, 'Using your location, accurate to about ' + Math.round(accuracy) + ' m.');
      }
    },
    () => say('Location unavailable. Pick an area or enter coordinates manually.', true),
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
  );
}
function navigate(next) {
  tab = next;
  run('board');
}
document.addEventListener('click', (event) => {
  const b =
    event.target.closest('[data-do]') ||
    (!event.target.closest('a') &&
      event.target.closest('.tripDetails, .ticket')?.querySelector('button[data-do]'));
  if (!b || busy) return;
  const id = b.dataset.id;
  const actions = {
    replace: () =>
      checkLoad('replacementLoad') &&
      run(
        'replace',
        {
          id,
          step: 1,
          load: amounts('replacementLoad'),
          signature: data.jobs.find((j) => j.id === id).replacement.signature,
        },
        'Items added. Check your pickup list.',
      ),
    register,
    journey,
    clear: () => {
      plan = { mode: plan.mode };
      run('board');
    },
    account: settingsPanel,
    receive: () => showItems(id),
    items: () => showItems(id),
    demo: () => run('demo', { id }),
    logout: () => run('logout'),
    refresh: async () => {
      if (await run('board')) {
        if (!$('#toast').textContent) flash('Refreshed');
        $('#syncSlot button')?.focus({ preventScroll: true });
      }
    },
    login: loginModal,
    simulate: benchmark,
    directory: demoDirectory,
    switchDrive: () => run('switchDrive', { sample: !data.user.sample }),

    add: () => editLine(),
    edit: () => editLine(data.rows.find((r) => r.id === id)),
    resume: async () => {
      if (await run('board')) {
        const job = data.jobs.find((j) => j.status === 'claimed');
        if (job) routeDetails(job);
      }
    },
    mine: () => navigate('mine'),
    available: () => navigate('available'),
    gps: () => locate(false),
    locateCentre: () => locate(true),
    area: () => {
      coords = null;
      area = id;
      run('board');
    },
  };
  actions[b.dataset.do]?.();
});
window.addEventListener('DOMContentLoaded', () => {
  if (token) run('board');
  else welcome();
  setInterval(() => {
    if (
      !busy &&
      data &&
      !dialog.open &&
      data.jobs.some(
        (j) => j.status === 'claimed' && !j.step && Date.now() - j.claimedAt >= 600000 && !j.overdue,
      )
    )
      run('board');
    phase();
    drawScene(document.body.dataset.phase);
  }, 60000);
});
