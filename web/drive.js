const $ = (selector) => document.querySelector(selector);
const dialog = $('dialog'),
  board = $('#board');
const journal = false;
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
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
    body: JSON.stringify({ action, area, ...(coords ? { coords } : {}), ...body }),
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
function register() {
  form(
    'Join the drive',
    `<label>Account type<select name="role" id="role"><option value="volunteer">Volunteer</option>
    <option value="collection">Collection centre</option><option value="shelter">Donation centre</option></select></label>
    ${field('Your name or centre name', 'name')}${credentials(true)}<small>Use at least ten characters. Registered accounts share a separate drive from sample accounts.</small>
    <div id="details"></div>`,
    (values) => run('register', values, 'Account created.'),
    'Register',
  );
  $('#role').onchange = (e) => ($('#details').innerHTML = e.target.value === 'volunteer' ? '' : details());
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
      (supply() ? '' : check('High priority', 'priority', row?.priority)),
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
function lineText(l) {
  return esc(l.item) + (l.size ? ' (' + esc(l.size) + ')' : '');
}
const lines = (items) =>
  items
    .map((l) => l.quantity + ' × ' + lineText(l) + (l.priority ? ' <em>High priority</em>' : ''))
    .join(', ');
const hours = (c) => (c.allDay ? 'Open all day' : c.opens + '–' + c.closes + ' IST');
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
          ) => `<div class="row"><div><b>${lineText(r)}</b> ${r.priority ? '<em>High priority</em>' : ''}</div>
    <span>${supply() ? r.available + ' available' : r.needed + ' needed / ' + r.reserved + ' reserved / ' + r.delivered + ' received'}</span>
    ${button('Edit', 'edit', r.id)}</div>`,
        )
        .join('') || '<p>Add your first item to start matching deliveries.</p>'
    }
    <h2 class="upcomingTitle">${supply() ? 'Scheduled collections' : 'Incoming deliveries'}</h2>
    ${data.jobs.map((j) => `<div class="row"><b>${esc(j.volunteer)}</b><span>${lines(j.lines)}</span><span>${j.collected ? 'Collected' : 'Expected ' + (j.stop.arrival || 'after coordination')}</span></div>`).join('') || '<p>No volunteers assigned yet.</p>'}`;
}
function render() {
  const volunteer = data.user.role === 'volunteer';
  $('#tabs').innerHTML =
    (volunteer
      ? `<button aria-pressed="${tab === 'available'}" data-do="available">Find pickups</button>
    <button aria-pressed="${tab === 'mine'}" data-do="mine">My pickups (${data.jobs.filter((j) => j.status === 'claimed').length})</button>`
      : '') +
    button('Refresh', 'refresh') +
    button('Sign out', 'logout');
  if (volunteer) volunteerBoard();
  else centreBoard();
}

const centre = (id) => data.centres.find((c) => c.id === id);
function title(r) {
  return esc(centre(r.from).name) + ' <span class="threadMark">→</span> ' + esc(centre(r.to).name);
}
function volunteerBoard() {
  const mine = tab === 'mine';
  const rows = mine ? data.jobs.filter((r) => r.status === 'claimed') : data.offers;
  heading(
    mine ? 'My pickups' : 'Deliver winter supplies',
    escName() + ' / ' + (coords ? 'Using your location' : 'Starting from ' + area),
  );
  const controls = `<div class="locations">${['Saket', 'Hauz Khas', 'Lajpat Nagar'].map((a) => button(a, 'area', a)).join(' ')}
    ${button(coords ? 'Update GPS' : 'Use my location', 'gps')}</div>`;
  board.innerHTML = `<div class="bar"><h2>${mine ? 'Your itinerary' : 'Available routes'}</h2>${controls}</div>
    <p class="sub">Delhi time. Estimates include handling and any wait. ${coords ? 'Location is shared with this server for estimates and isn’t saved. Choose an area to stop using GPS.' : 'Location is optional and used to estimate the first leg.'}</p>
    ${
      rows
        .map(
          (r, i) => `<button class="routeRow" data-do="route" data-id="${i}">
      <span><b>${title(r)}</b><span>${lines(r.lines)}</span>
      ${mine ? `<strong>Next stop: ${esc(centre(r.stops[r.step].id).name)}</strong>` : ''}
      ${r.via ? `<span>Via ${esc(centre(r.via).name)}</span>` : r.option ? `<span class="addition">Optional stop at ${esc(centre(r.option.via).name)} (+${r.option.extra} min)</span>` : ''}</span>
      <span><b>${r.remaining ?? r.minutes} min</b><small>${mine ? (r.callFirst ? 'Check hours' : 'Estimated left') : 'Estimated trip'}</small></span>
      <span class="action">${mine ? 'Continue' : 'View trip'}</span></button>`,
        )
        .join('') ||
      (mine
        ? '<p>No active trips.</p>' + button('Find pickups', 'available')
        : '<p>No matching route fits the current opening hours and available stock. Try refreshing later.</p>')
    }
    ${
      mine
        ? '<h2 class="upcomingTitle">Completed</h2>' +
          data.jobs
            .filter((r) => r.status === 'delivered')
            .map(
              (r) =>
                `<div class="row"><b>${title(r)}</b><span>${lines(r.lines)}</span><span>Delivered</span></div>`,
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
    <p id="estimate"></p>
    ${
      option
        ? `<section class="detour"><h3>Can you make one more stop?</h3>
      <p>${esc(centre(option.via).name)} has ${lines(option.lines)} for the same shelter.</p>
      ${option.saved > 0 ? `<small>About ${option.saved} volunteer minutes saved compared with two trips starting here.</small>` : ''}
      <label class="tick"><input type="checkbox" id="extra"> Include this stop (+${option.extra} min)</label>
      <div id="extraContact">${contacts(centre(option.via))}</div></section>`
        : ''
    }
    <ol id="stops"></ol>
    <div id="commit"></div>`,
  );
  function update() {
    const include = $('#extra')?.checked;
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
        { ...identity, stop: r.stops[r.step].id },
        delivering ? 'Delivery recorded. Thank you!' : 'Collection recorded. Your next stop is ready.',
      );
    if (delivering) {
      $('#commit').innerHTML =
        '<button class="guard slide" aria-label="Slide to deliver or hold Space"><span class="slideText">Slide to deliver</span><span class="handle">→</span></button><button class="guard alternate">Or hold to deliver</button>';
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
    register,
    demo: () => run('demo', { id }),
    logout: () => run('logout'),
    refresh: () => run('board', {}, 'Updated.'),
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
    phase();
    drawScene(document.body.dataset.phase);
  }, 60000);
});
