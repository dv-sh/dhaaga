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
  const response = await fetch((window.BLANKET_RUN_API_BASE || '') + '/api/drive', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({ action, area, plan, ...(coords ? { coords } : {}), ...body }),
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && token) signOut();
    throw Object.assign(Error(result.error || 'Could not update the drive.'), {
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
    if (
      result.user?.preferences &&
      ((!data && !Object.keys(plan).length && !coords) || action === 'profile')
    ) {
      const pref = result.user.preferences;
      if (!coords && !plan.end) {
        area = pref.home;
        plan = { mode: pref.mode, budget: pref.budget };
        result = await api('board');
      }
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
        message = 'Nothing collected. Request reopened.';
      } else if (job.replacement) message = 'Replacements available at your next stop';
      else if (job.shortages?.length && job.option) message = 'Shortage recorded. Extra stop available.';
    }
    dialog.close();
    dialog.replaceChildren();
    render();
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
    check('Allow 10 minutes for delayed handoffs on existing trips', 'grace', u.grace)
  );
}
function mobile(u = {}, centreAccount = false) {
  const alternate = centreAccount
    ? field('Alternate mobile', 'alternate', u.alternate, 'tel')
    : `<label>Alternate mobile (optional)<input name="alternate" type="tel" value="${esc(u.alternate)}"></label>`;
  const hint = u.demo
    ? 'Sample numbers are visible to other demo users.'
    : centreAccount
      ? 'Volunteers can see both numbers before claiming.'
      : 'Only centres on your assigned trip see these numbers during the handoff.';
  return `<div class="pair">${field('Mobile', 'phone', u.phone, 'tel')}${alternate}</div><small>${hint}</small>`;
}
function register() {
  form(
    'Join the drive',
    `<label>Account type<select name="role" id="role"><option value="volunteer">Volunteer</option>
    <option value="collection">Collection centre</option><option value="shelter">Donation centre</option></select></label>
    ${field('Your name or centre name', 'name')}${credentials(true)}<small>Password minimum 10 characters.</small>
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
  const qty = supply()
    ? 'Available now, excluding reserved items'
    : 'Total needed, including items already received';
  form(
    supply() ? 'Update collection stock' : 'Shelter needs',
    item +
      field(
        qty,
        'quantity',
        supply() ? row?.available : row?.needed,
        'number',
        `min="${row ? 0 : 1}" max="100000"`,
      ) +
      (supply()
        ? ''
        : check('High priority', 'priority', row?.priority) +
          `<label>Deliver by (optional, Delhi time)<input type="datetime-local" name="deadline" value="${esc(row?.deadline)}"></label><small>Extend an expired deadline to reopen matching.</small>`),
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
        'Drive updated.',
      ),
  );
  if (!row)
    $('#item').onchange = (e) => {
      $('#age').hidden = e.target.value === 'Blankets';
      $('#age select').disabled = $('#age').hidden;
    };
}
function deadline(l) {
  return l.deadline ? '<small>Due ' + esc(l.deadline.replace('T', ' at ')) + ' IST</small>' : '';
}
function lineText(l) {
  return esc(l.item) + (l.size ? ' (' + esc(l.size) + ')' : '');
}
const lines = (items) =>
  items
    .map(
      (l) => l.quantity + ' × ' + lineText(l) + (l.priority ? ' <em>High priority</em>' : '') + deadline(l),
    )
    .join(', ');
const hours = (c) => (c.allDay ? 'Open all day' : c.opens + '–' + c.closes + ' IST');
function centreTrip(j) {
  const tel = (n) => (data.user.demo ? esc(n) : '<a href="tel:+91' + esc(n) + '">+91 ' + esc(n) + '</a>');
  const verified = j.status === 'delivered';
  const stamp =
    j.status === 'short'
      ? 'No items collected'
      : verified
        ? 'Confirmed ' + new Date(j.receivedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        : j.collected
          ? 'Collected'
          : j.status === 'awaiting'
            ? 'Awaiting your confirmation'
            : j.stop.arrival
              ? 'ETA ' + j.stop.arrival + ' IST'
              : 'Call to confirm ETA';
  return `<div class="row" data-record="${esc(j.id)}"><div><b>${esc(j.volunteer)}</b>${j.phone ? '<small>' + tel(j.phone) + (j.alternate ? '<br>Alt ' + tel(j.alternate) : '') + '</small>' : ''}</div>
 <div>${lines(j.lines) || 'Nothing collected'}${j.shortages.length ? '<small>Short at pickup — ' + lines(j.shortages) + '</small>' : ''}</div>
 <div>${stamp}${!supply() && j.status === 'awaiting' ? button('Review receipt', 'receive', j.id) : ''}</div></div>`;
}
function centreBoard() {
  const u = data.user;
  heading(u.name, (supply() ? 'Collection centre' : 'Donation centre') + ' / ' + hours(u));
  board.innerHTML = `<div class="bar"><h2>${supply() ? 'Stock available' : 'Requested supplies'}</h2>
    <div>${button(supply() ? 'Add stock' : 'Request items', 'add')}</div></div>
    ${
      data.rows
        .map(
          (
            r,
          ) => `<div class="row inventory" data-record="${esc(r.id)}"><div><b>${lineText(r)}</b> ${r.priority ? '<em>High priority</em>' : ''}${deadline(r)}</div>
    <div>${supply() ? r.available + ' available' : `<span class="weaveMeter" aria-hidden="true"><i style="width:${(100 * r.delivered) / (r.needed || 1)}%"></i><i style="width:${(100 * r.reserved) / (r.needed || 1)}%"></i></span><small>${r.delivered} of ${r.needed} received / ${r.reserved} reserved</small>`}</div>
    ${button('Edit', 'edit', r.id)}</div>`,
        )
        .join('') || '<p>Add your first item to start matching deliveries.</p>'
    }
    <h2 class="upcomingTitle">${supply() ? 'Scheduled collections' : 'Incoming deliveries'}</h2>
    ${
      data.jobs
        .filter((j) => j.status !== 'delivered')
        .map(centreTrip)
        .join('') || '<p>No volunteers assigned yet.</p>'
    }
    ${
      data.jobs.some((j) => j.status === 'delivered')
        ? '<h2 class="upcomingTitle">Confirmed receipts</h2>' +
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
 <label>Where are you going?<select name="end"><option value="">No onward destination</option>${places.map((p) => '<option ' + (plan.end === p ? 'selected' : '') + '>' + p + '</option>').join('')}</select></label>
 <label>Travel by<select name="mode"><option value="motor">Car or scooter</option><option value="cycle">Bicycle</option><option value="walk">Walking</option></select></label>
 <div id="budget">${field('Extra minutes I can spare', 'budget', plan.budget ?? 20, 'number', 'min="0" max="180"')}</div>
 <small>Includes waiting and handoffs.</small>`,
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
    escName() + ' / ' + (coords ? 'Using your location' : 'Starting from ' + area),
  );
  const controls =
    mine || active
      ? ''
      : `<div class="locations">${button(coords ? 'Update GPS' : 'Use GPS', 'gps')}${button(plan.end ? 'Edit journey' : 'Deliver on my way', 'journey')}</div>`;
  board.innerHTML = `<div class="bar"><h2>${mine ? 'Your itinerary' : active ? 'Delivery progress' : 'Available routes'}</h2>${controls}</div>
   ${
     mine || active
       ? ''
       : `<div class="settings">${icon('pin')}<select id="start" aria-label="Starting area">${coords ? '<option selected disabled>GPS location</option>' : ''}${places.map((a) => '<option ' + (!coords && area === a ? 'selected' : '') + '>' + a + '</option>').join('')}</select>
   ${plan.end ? `<span>→ ${esc(plan.end)} / +${plan.budget} min max</span><button data-do="clear">Clear</button>` : ''}
   ${!data.user.demo ? `<button class="change" data-do="switchDrive">${data.user.sample ? 'Sample drive' : 'Registered drive'} / Switch</button>` : ''}</div>`
   }
   ${active ? tripTicket(active) : ''}
    ${!mine && data.jobs.some((j) => j.status === 'awaiting') ? `<button class="handoffNote" data-do="mine">${icon('check')} Handoff reported <span>Awaiting receipt</span></button>` : ''}
    ${active?.overdue ? '<p class="error">Still heading to pickup? Contact the centre if delayed, or release the trip if you can’t go.</p>' : ''}
    ${
      mine
        ? data.jobs
            .filter((j) => j.status === 'awaiting')
            .map(
              (j) =>
                `<div class="row pending"><span class="receiptSeal">${icon('check')}</span><div><b>Handoff reported</b><small>${title(j)}</small><small>${lines(j.lines)}</small></div><strong>${icon('clock')}Awaiting receipt</strong></div>`,
            )
            .join('')
        : ''
    }
    ${
      active
        ? ''
        : rows
            .map(
              (r, i) => `<button class="routeRow" data-do="route" data-id="${i}">
      <span><b>${title(r)}</b><span>${lines(r.lines)}</span>${r.replacement ? '<strong>Replacement stock available at your next stop</strong>' : ''}
      ${r.journey?.end ? `<strong>+${r.journey.added + (r.via ? r.minutes - r.directMinutes : 0)} min to ${esc(r.journey.end)}</strong>` : ''}
      ${r.shortages?.length ? '<span>Short at pickup — ' + lines(r.shortages) + '</span>' : ''}
      ${r.late ? '<em>Deadline at risk. Call the centre.</em>' : ''}
      ${mine ? `<strong>Next stop: ${esc(centre(r.stops[r.step].id).name)}</strong>` : ''}
      ${r.via ? `<span>Via ${esc(centre(r.via).name)}</span>` : r.option ? `<span class="addition">${icon('branch')} ${esc(centre(r.option.via).name)} / +${r.option.extra} min</span>` : ''}</span>
      <span><b>${r.remaining ?? r.minutes} min</b><small>${mine ? (r.callFirst ? 'Check hours' : 'Estimated left') : 'Estimated trip'}</small></span>
      <span class="action">${mine ? 'Continue' : 'View trip'}</span></button>`,
            )
            .join('') ||
          (mine
            ? data.jobs.some((j) => ['awaiting', 'delivered'].includes(j.status))
              ? ''
              : emptyState('No active pickups', 'Find pickups', 'available')
            : active
              ? ''
              : emptyState('No matching trips', 'Edit journey', 'journey'))
    }
    ${
      mine && data.jobs.some((j) => j.status === 'delivered')
        ? '<h2 class="upcomingTitle">Completed</h2>' +
          data.jobs
            .filter((r) => r.status === 'delivered')
            .map(
              (r) =>
                `<div class="row" data-receipt="${esc(r.id)}"><b>${title(r)}</b><span>${lines(r.lines)}</span><span class="verified">${icon('check')} Delivered</span></div>`,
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
  board
    .querySelectorAll('[data-do=route]')
    .forEach((b) => (b.onclick = () => routeDetails(rows[Number(b.dataset.id)])));
}
function escName() {
  return data.user.name;
}
function contacts(site) {
  const phone = (n) => (site.demo ? esc(n) : `<a href="tel:+91${esc(n)}">+91 ${esc(n)}</a>`);
  return `<details><summary>Contact ${esc(site.person)}</summary><div class="phones">Primary ${phone(site.phone)}<br>Alternate ${phone(site.alternate)}
    ${site.demo ? '<br>Sample numbers only' : ''}</div></details>`;
}
function itinerary(stops, items, step) {
  return stops
    .map((stop, i) => {
      const c = centre(stop.id);
      return `<li class="${i < step ? 'past' : i === step ? 'current' : ''}">${threadMark(i, step, stops.length, true)}<div class="stopHead"><b>${esc(c.name)}</b><strong>${i < step ? 'Collected' : stop.arrival || 'Check hours'}</strong></div>
     <small>${esc(c.address)} / ${hours(c)}</small>
     ${i >= step && stop.slack <= 15 ? '<em>' + (stop.slack < 0 ? 'Call ahead about the delay' : stop.slack + ' min between handoff and closing') + '</em>' : ''}
     <div>${i < step ? 'Collected' : c.role === 'collection' ? 'Collect' : 'Deliver'} ${lines(c.role === 'collection' ? items.filter((l) => l.site === c.id) : items)}</div>
     <small>${stop.ride ? `${stop.ride} min travel${stop.wait ? ' + ' + stop.wait + ' min waiting' : ''} + ${stop.service} min handoff` : 'Call to confirm handoff time'}</small>${contacts(c)}</li>`;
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
    ${r.callFirst ? '<p class="error">A handoff may fall outside opening hours. Call ahead before continuing.</p>' : ''}
    <p id="estimate"></p><p id="onward"></p>
    ${r.late ? '<em>Deadline at risk. Call the centre.</em>' : ''}
    ${
      option
        ? `<section class="detour"><h3>Add a stop?</h3>
      <p>${esc(centre(option.via).name)} has ${lines(option.lines)}.</p>
      ${option.saved > 0 ? `<small>Saves ~${option.saved} min vs two trips from here.</small>` : ''}
      <label class="tick"><input type="checkbox" id="extra"> Include this stop (+${option.extra} min)</label>
      <div id="extraContact">${contacts(centre(option.via))}</div></section>`
        : ''
    }
    ${r.replacement ? `<section class="detour"><h3>Replacement stock</h3><p>${lines(r.replacement.lines)} available at ${esc(centre(r.via).name)}.</p>${loadPicker(r.replacement.lines, 'replacementLoad', 'Replacement load')}${button('Add replacements', 'replace', r.id)}</section>` : ''}
    ${!owned ? loadPicker(r.lines, 'load', 'Your load') : ''}
    ${option ? loadPicker(option.lines, 'extraLoad', 'Extra stop') : ''}
    ${
      owned && !delivering
        ? `<section id="counts"><h3>Quantity collected</h3>${r.lines
            .filter((l) => l.site === r.stops[r.step].id)
            .map((l) => field(lineText(l), 'count', l.quantity, 'number', 'min="0" max="' + l.quantity + '"'))
            .join('')}</section>`
        : ''
    }
    <ol id="stops"></ol><div id="commit"></div>`,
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
      $('#extraContact').hidden = include;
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
      $('#stops').innerHTML = itinerary(stops, items, r.step || 0);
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
        '<button class="action">Claim ' + (include ? 'with extra stop' : 'direct trip') + '</button>';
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
          'Stop added. Review your updated itinerary.',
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
          counts: delivering
            ? undefined
            : Array.from(document.querySelectorAll('#counts input'), (el) =>
                el.value === '' ? -1 : Number(el.value),
              ),
        },
        delivering ? 'Handoff reported' : 'Collection saved',
      );
    if (delivering) {
      $('#commit').innerHTML =
        '<button class="guard slide" aria-label="Slide to report handoff or hold Space"><span class="slideText">Slide to report handoff</span><span class="handle">→</span></button><button class="guard alternate">Or hold to report handoff</button>';
      guardPickup($('.slide'), advance, true);
      guardPickup($('.alternate'), advance);
    } else {
      $('#commit').innerHTML =
        '<button class="action">Confirm collection at ' + esc(centre(r.stops[r.step].id).name) + '</button>';
      $('#commit button').onclick = advance;
    }
    if (r.step === 1 && r.via) {
      $('#commit').insertAdjacentHTML(
        'beforeend',
        '<button class="guard" id="skip">Hold to skip this extra stop</button>',
      );
      guardPickup($('#skip'), () =>
        run('skip', { ...identity, stop: r.via }, 'Extra items released. Continue to the donation centre.'),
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
  const b = event.target.closest('[data-do]');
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
        'Replacements reserved. Check your updated collection list.',
      ),
    register,
    journey,
    clear: () => {
      const pref = data.user.preferences;
      plan = pref ? { mode: pref.mode, budget: pref.budget } : {};
      run('board');
    },
    account: settingsPanel,
    receive: () => {
      const j = data.jobs.find((j) => j.id === id);
      modal(
        'Check the handoff',
        `<p>From ${esc(j.volunteer)}</p><p>${lines(j.lines)}</p><p>Confirm only if every quantity matches. If anything is missing, contact the volunteer first.</p><button class="action" id="received">Confirm receipt</button>`,
      );
      $('#received').onclick = () => run('receive', { id }, 'Receipt confirmed. Inventory updated.');
    },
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
