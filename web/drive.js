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
  coords = null;
  data = null;
  tab = 'available';
  area = 'Saket';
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
    let result = await api(action, payload);
    if (action === 'logout') {
      signOut();
      return;
    }
    if (result.token) {
      token = result.token;
      sessionStorage.setItem('driveToken', token);
      result = await api('board');
    }
    data = result;
    if (action === 'advance' && payload.counts) {
      const job = data.jobs.find((j) => j.id === payload.id);
      if (!job) {
        tab = 'available';
        message = 'No items collected. Demand reopened. Check available routes for another source.';
      } else if (job.replacement)
        message = 'Shortage recorded. Your next stop has replacements. Open your trip to add them.';
      else if (job.shortages?.length && job.option)
        message = 'Shortage recorded. Review the optional stop for available supplies.';
    }
    dialog.close();
    dialog.replaceChildren();
    render();
    say(message);
    if (message) confirmMotion($('#notice'));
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
function welcome() {
  heading('Delhi winter drive', 'Coordinate supplies, plan a pickup or volunteer for a delivery.');
  $('#tabs').innerHTML = '';
  board.innerHTML = `<div class="loginGrid"><section><h2>Sign in</h2>
    <form id="login">${credentials()}<button class="action">Sign in</button></form>
    ${button('Create an account', 'register')}</section>
    <section class="demo"><h2>Explore the sample drive</h2>
    <p>Try the same delivery from three perspectives. Sample centres operate around the clock and have fictional phone numbers.</p>
    <h3>Volunteer</h3>${button('Volunteer as Dev', 'demo', 'volunteer')} ${button('Volunteer as Tara', 'demo', 'second')}
    <h3>Collection centre</h3>${button('Saket', 'demo', 'saket')} ${button('Malviya Nagar', 'demo', 'malviya')} ${button('Lajpat Nagar', 'demo', 'lajpat')}
    <h3>Donation centre</h3>${button('Green Park', 'demo', 'green')} ${button('Kalkaji', 'demo', 'kalkaji')}
    </section></div>`;
  $('#login').onsubmit = (e) => {
    e.preventDefault();
    run('login', Object.fromEntries(new FormData(e.target)));
  };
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
      field('Contact person', 'person', u.person) +
      '<div class="pair">' +
      field('Mobile', 'phone', u.phone, 'tel') +
      field('Alternate mobile', 'alternate', u.alternate, 'tel') +
      '</div>' +
      '<small>Both numbers will be visible to volunteers before claiming. Use centre-approved numbers only.</small>';
  return (
    location +
    '<div class="pair">' +
    field('Opens (IST)', 'opens', u.opens || '08:00', 'time') +
    field('Closes (IST)', 'closes', u.closes || '20:00', 'time') +
    '</div>' +
    (u.demo ? check('Open all day', 'allDay', u.allDay) : '') +
    check('Allow 10 minutes for delayed handoffs on existing trips', 'grace', u.grace)
  );
}
function mobile(u = {}) {
  return (
    field('Mobile', 'phone', u.phone, 'tel') +
    '<label>Alternate mobile (optional)<input name="alternate" type="tel" value="' +
    esc(u.alternate) +
    '"></label><small>Only centres on your assigned trip see these numbers during the handoff.</small>'
  );
}
function register() {
  form(
    'Join the drive',
    `<label>Account type<select name="role" id="role"><option value="volunteer">Volunteer</option>
    <option value="collection">Collection centre</option><option value="shelter">Donation centre</option></select></label>
    ${field('Your name or centre name', 'name')}${credentials(true)}<small>Use at least ten characters. Registered accounts share a separate drive from sample accounts.</small>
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
  return `<div class="row"><div><b>${esc(j.volunteer)}</b>${j.phone ? '<small>' + tel(j.phone) + (j.alternate ? '<br>Alt ' + tel(j.alternate) : '') + '</small>' : ''}</div>
 <div>${lines(j.lines) || 'Nothing collected'}${j.shortages.length ? '<small>Short at pickup — ' + lines(j.shortages) + '</small>' : ''}</div>
 <div>${stamp}${!supply() && j.status === 'awaiting' ? button('Review receipt', 'receive', j.id) : ''}</div></div>`;
}
function centreBoard() {
  const u = data.user;
  heading(u.name, (supply() ? 'Collection centre' : 'Donation centre') + ' / ' + hours(u));
  board.innerHTML = `<div class="bar"><h2>${supply() ? 'Stock available' : 'Requested supplies'}</h2>
    <div>${button('Hours and contacts', 'profile')} ${button(supply() ? 'Add stock' : 'Request items', 'add')}</div></div>
    ${
      data.rows
        .map(
          (
            r,
          ) => `<div class="row"><div><b>${lineText(r)}</b> ${r.priority ? '<em>High priority</em>' : ''}${deadline(r)}</div>
    <span>${supply() ? r.available + ' available' : r.needed + ' needed / ' + r.reserved + ' reserved / ' + r.delivered + ' received'}</span>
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
  $('#tabs').innerHTML =
    (volunteer
      ? `<button aria-pressed="${tab === 'available'}" data-do="available">Find pickups</button>
    <button aria-pressed="${tab === 'mine'}" data-do="mine">My pickups (${data.jobs.filter((j) => j.status === 'claimed').length})</button>`
      : '') +
    (volunteer && !data.user.demo ? button('My contact', 'mobile') : '') +
    button('Refresh', 'refresh') +
    button('Sign out', 'logout');
  if (volunteer) volunteerBoard();
  else centreBoard();
}

const centre = (id) => data.centres.find((c) => c.id === id);
function title(r) {
  return esc(centre(r.from).name) + ' <span class="threadMark">→</span> ' + esc(centre(r.to).name);
}
function journey() {
  const places = [
    'Connaught Place',
    'Green Park',
    'IIT Delhi',
    'Kalkaji',
    'Hauz Khas',
    'Lajpat Nagar',
    'Saket',
  ];
  form(
    'Deliver on my way',
    `<p>From ${coords ? 'your device location' : area}. Compare your regular journey with a pickup and handoff along the way.</p>
 <label>Where are you going?<select name="end"><option value="">No onward destination</option>${places.map((p) => '<option ' + (plan.end === p ? 'selected' : '') + '>' + p + '</option>').join('')}</select></label>
 <label>Travel by<select name="mode"><option value="motor">Car or scooter</option><option value="cycle">Bicycle</option><option value="walk">Walking</option></select></label>
 <div id="budget">${field('Extra minutes I can spare', 'budget', plan.budget ?? 20, 'number', 'min="0" max="180"')}</div>
 <small>Estimates include waiting and handoffs. Select no destination to see all pickups.</small>`,
    async (v) => {
      const prev = plan;
      plan = { ...v, budget: Number(v.budget) };
      if (!(await run('board'))) plan = prev;
    },
    'Find matching trips',
  );
  const end = $('[name=end]');
  $('[name=mode]').value = plan.mode || 'motor';
  end.onchange = () => ($('#budget').hidden = !end.value);
  end.onchange();
}
function volunteerBoard() {
  const mine = tab === 'mine';
  const active = data.jobs.find((j) => j.status === 'claimed');
  const rows = mine ? data.jobs.filter((r) => r.status === 'claimed') : data.offers;
  heading(
    mine ? 'My pickups' : 'Deliver winter supplies',
    escName() + ' / ' + (coords ? 'Using your location' : 'Starting from ' + area),
  );
  const controls = `<div class="locations">${['Saket', 'Hauz Khas', 'Lajpat Nagar'].map((a) => button(a, 'area', a)).join(' ')}
    ${mine ? '' : button(plan.end ? 'Edit journey' : 'Deliver on my way', 'journey')}${button(coords ? 'Update GPS' : 'Use my location', 'gps')}</div>`;
  board.innerHTML = `<div class="bar"><h2>${mine ? 'Your itinerary' : 'Available routes'}</h2>${controls}</div>
    ${!mine && plan.end ? `<div class="journey">Going to <b>${esc(plan.end)}</b> with up to ${plan.budget} extra minutes. ${button('Clear journey', 'clear')}</div>` : ''}
    ${active && !mine ? '<div class="journey">Finish or release your current trip before claiming another. ' + button('View my pickup', 'mine') + '</div>' : ''}
    ${active?.overdue ? '<p class="error">Still heading to pickup? Contact the centre if delayed, or release the trip if you can’t go.</p>' : ''}
    ${
      mine
        ? data.jobs
            .filter((j) => j.status === 'awaiting')
            .map(
              (j) =>
                '<div class="row"><b>' +
                title(j) +
                '</b><span>' +
                lines(j.lines) +
                '</span><span>Waiting for centre confirmation</span></div>',
            )
            .join('')
        : ''
    }
    <p class="sub">Delhi time. Estimates include handling and any wait. ${coords ? 'Location is shared with this server for estimates and isn’t saved. Choose an area to stop using GPS.' : 'Location is optional and used to estimate the first leg.'}</p>
    ${
      rows
        .map(
          (r, i) => `<button class="routeRow" data-do="route" data-id="${i}">
      <span><b>${title(r)}</b><span>${lines(r.lines)}</span>${r.replacement ? '<strong>Replacement stock available at your next stop</strong>' : ''}
      ${r.journey?.end ? `<strong>+${r.journey.added + (r.via ? r.minutes - r.directMinutes : 0)} min on your way to ${esc(r.journey.end)}</strong>` : ''}
      ${r.shortages?.length ? '<span>Short at pickup — ' + lines(r.shortages) + '</span>' : ''}
      ${r.late ? '<em>Deadline at risk. Call the centre.</em>' : ''}
      ${mine ? `<strong>Next stop: ${esc(centre(r.stops[r.step].id).name)}</strong>` : ''}
      ${r.via ? `<span>Via ${esc(centre(r.via).name)}</span>` : r.option ? `<span class="addition">Optional stop at ${esc(centre(r.option.via).name)} (+${r.option.extra} min)</span>` : ''}</span>
      <span><b>${r.remaining ?? r.minutes} min</b><small>${mine ? (r.callFirst ? 'Check hours' : 'Estimated left') : 'Estimated trip'}</small></span>
      <span class="action">${mine ? 'Continue' : 'View trip'}</span></button>`,
        )
        .join('') ||
      (mine
        ? '<p>No active trips.</p>' + button('Find pickups', 'available')
        : '<p>No trips fit these hours, deadlines and journey limits. Try changing your starting point or journey.</p>')
    }
    ${
      mine
        ? '<h2 class="upcomingTitle">Completed</h2>' +
          data.jobs
            .filter((r) => r.status === 'delivered')
            .map(
              (r) =>
                `<div class="row"><b>${title(r)}</b><span>${lines(r.lines)}</span>${r.replacement ? '<strong>Replacement stock available at your next stop</strong>' : ''}<span>Delivered</span></div>`,
            )
            .join('')
        : ''
    }`;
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
      return `<li class="${i < step ? 'past' : ''}"><div class="stopHead"><b>${esc(c.name)}</b><strong>${i < step ? 'Collected' : stop.arrival || 'Check hours'}</strong></div>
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
        ? `<section class="detour"><h3>Can you make one more stop?</h3>
      <p>${esc(centre(option.via).name)} has ${lines(option.lines)} for the same shelter.</p>
      ${option.saved > 0 ? `<small>About ${option.saved} volunteer minutes saved compared with two trips starting here.</small>` : ''}
      <label class="tick"><input type="checkbox" id="extra"> Include this stop (+${option.extra} min)</label>
      <div id="extraContact">${contacts(centre(option.via))}</div></section>`
        : ''
    }
    ${r.replacement ? `<section class="detour"><h3>Your next stop has replacement stock</h3><p>${lines(r.replacement.lines)} available at ${esc(centre(r.via).name)}.</p>${button('Add replacements', 'replace', r.id)}</section>` : ''}
    <ol id="stops"></ol>
    ${
      owned && !delivering
        ? `<section id="counts"><h3>How many did you collect?</h3><small>Reduce the count if supplies are missing. We’ll reopen unmet demand and check other centres.</small>${r.lines
            .filter((l) => l.site === r.stops[r.step].id)
            .map((l) => field(lineText(l), 'count', l.quantity, 'number', 'min="0" max="' + l.quantity + '"'))
            .join('')}</section>`
        : ''
    }
    <div id="commit"></div>`,
  );
  function update() {
    const include = $('#extra')?.checked;
    if ($('#counts')) $('#counts').hidden = !!include;
    if (r.journey?.end) {
      const total = r.minutes + r.journey.onward + (include ? option.extra : 0);
      $('#onward').textContent =
        r.journey.end +
        ' in ' +
        total +
        ' min including the delivery, compared with ' +
        r.journey.normal +
        ' min direct. The last leg takes ' +
        r.journey.onward +
        ' min.';
    }
    if (option) $('#extraContact').hidden = include;
    const stops = include ? [...r.stops.slice(0, r.step || 0), ...option.stops] : r.stops;
    $('#estimate').textContent =
      (r.remaining ?? r.minutes) +
      (include ? option.extra : 0) +
      (owned && r.remaining ? ' min remaining / ' : ' min estimated total / ') +
      stops.length +
      ' stops / Delhi time';
    $('#stops').innerHTML = itinerary(stops, include ? [...r.lines, ...option.lines] : r.lines, r.step || 0);
    if (!owned) {
      if (data.jobs.some((j) => j.status === 'claimed')) {
        $('#commit').innerHTML = button('Continue current trip', 'mine');
        return;
      }
      $('#commit').innerHTML =
        '<button class="action">Claim ' + (include ? 'with extra stop' : 'direct trip') + '</button>';
      $('#commit button').onclick = async () => {
        const ok = await run('claim', {
          from: r.from,
          to: r.to,
          signature: r.signature,
          minutes: r.minutes,
          ...(include ? extra : {}),
        });
        if (ok) {
          const receipt = $('#notice');
          receipt.textContent = centre(r.from).name + ' pickup claimed. ';
          const link = document.createElement('button');
          link.textContent = 'View my pickups →';
          link.className = 'jump';
          link.onclick = () => navigate('mine');
          receipt.append(link);
          receipt.focus();
        }
      };
      return;
    }
    if (include) {
      $('#commit').innerHTML = '<button class="action">Add stop to my route</button>';
      $('#commit button').onclick = () =>
        run('detour', { ...identity, ...extra }, 'Stop added. Review your updated itinerary.');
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
        delivering
          ? 'Handoff recorded. Waiting for the centre to confirm receipt.'
          : 'Collection saved. Any missing items are open for matching again.',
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
      run(
        'replace',
        { id, step: 1, signature: data.jobs.find((j) => j.id === id).replacement.signature },
        'Replacements reserved. Check your updated collection list.',
      ),
    register,
    journey,
    clear: () => {
      plan = {};
      run('board');
    },
    mobile: () => form('My contact', mobile(data.user), (values) => run('profile', values, 'Contact saved.')),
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
        const b = $('[data-do=refresh]');
        b.textContent = 'Synced';
        b.classList.add('synced');
        b.setAttribute('aria-live', 'polite');
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => {
          b.textContent = 'Refresh';
          b.classList.remove('synced');
        }, 2500);
      }
    },
    profile: () =>
      form('Centre details', details(data.user), (values) => run('profile', values, 'Centre updated.')),
    add: () => editLine(),
    edit: () => editLine(data.rows.find((r) => r.id === id)),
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
