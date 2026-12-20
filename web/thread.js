// Shared account controls and route artwork for the drive.
function accountTools(user) {
  const slot = $('#account');
  slot.hidden = !user;
  $('#syncSlot').innerHTML = user
    ? `<button data-do="refresh" aria-label="Refresh" title="Refresh">${icon('sync')}</button>`
    : '';
  if (!user) {
    slot.replaceChildren();
    return;
  }
  const role = { collection: 'Collection centre', shelter: 'Donation centre', volunteer: 'Volunteer' }[
    user.role
  ];
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join('')
    .toUpperCase();
  slot.innerHTML = `<details><summary aria-label="Account menu" title="${esc(user.name)}"><span class="monogram">${esc(initials)}</span><span>${esc(user.name.split(' ')[0])}</span>${icon('down')}</summary>
 <div class="popup"><b>${esc(user.name)}</b><small>${role}${user.demo ? ' / Demo' : ''}</small>
 <button data-do="account">${icon('user')} Account settings</button>
 ${user.role === 'volunteer' && !user.demo ? `<button data-do="switchDrive">${icon('branch')} ${user.sample ? 'Show local trips' : 'Try demo trips'}</button>` : ''}
 <button data-do="logout">${icon('out')} Sign out</button></div></details>`;
}
document.addEventListener('click', (e) => {
  const open = $('#account details[open]');
  if (open && (!open.contains(e.target) || e.target.closest('button'))) open.open = false;
});
document.addEventListener('keydown', (e) => {
  const open = $('#account details[open]');
  if (open && e.key === 'Escape') {
    open.open = false;
    open.querySelector('summary').focus();
  }
});
document.addEventListener('focusin', (e) => {
  const open = $('#account details[open]');
  if (open && !open.contains(e.target)) open.open = false;
});
function settingsPanel() {
  const u = data.user,
    v = u.role === 'volunteer',
    pref = u.preferences || {};
  const name = field(v ? 'Display name' : 'Centre name', 'name', u.name, 'text', 'maxlength="80"');
  const defaults = `<h3>Usual journey</h3><label>Starting area<select name="home">${placeOptions(pref.home || area)}</select></label>
 <div class="pair"><label>Travel by<select name="mode"><option value="motor">Car or scooter</option><option value="cycle">Bicycle</option><option value="walk">Walking</option></select></label>
 ${field('Extra minutes', 'budget', pref.budget ?? 20, 'number', 'min="0" max="180"')}</div>`;
  form(
    'Account settings',
    `<small>${u.demo ? 'Shared demo / Use made-up numbers only' : esc(u.username)}</small>${name}${v ? mobile(u) + defaults : details(u)}`,
    (values) => {
      if (v) values.budget = Number(values.budget);
      run('profile', values, 'Settings saved');
    },
    'Save changes',
  );
  if (v) $('#edit [name=mode]').value = pref.mode || 'motor';
}
function placeOptions(selected) {
  return places
    .map((p) => '<option ' + (p === selected ? 'selected' : '') + '>' + esc(p) + '</option>')
    .join('');
}
function originField() {
  return `<div class="originPicker"><div><label for="origin">From</label><button type="button" class="detect">${icon('gps')} Detect</button></div>
 <select id="origin" name="origin"><option value="device" ${coords ? 'selected' : 'hidden'}>Current location</option>${placeOptions(coords ? '' : area)}</select><small role="status"></small></div>`;
}
// Keep a detected position scoped to this search until the user submits it.
function wireOrigin(form) {
  const select = form.elements.origin,
    btn = form.querySelector('.detect'),
    note = form.querySelector('.originPicker small');
  let position = coords,
    request = 0,
    pending = false;
  const submit = form.querySelector('button.action');
  function waiting(value) {
    pending = value;
    btn.disabled = value;
    submit.disabled = value;
  }
  function reset() {
    request++;
    waiting(false);
    position = null;
    select.options[0].hidden = true;
    note.textContent = '';
  }
  select.onchange = () => {
    if (select.value !== 'device') reset();
  };
  btn.onclick = () => {
    const id = ++request;
    const valid = () => id === request && form.isConnected && (!form.closest('dialog') || dialog.open);
    const fail = () => {
      if (!valid()) return;
      reset();
      select.value = area;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      note.textContent = 'Location unavailable. Choose an area.';
      select.focus();
    };
    if (!navigator.geolocation) return fail();
    waiting(true);
    note.textContent = 'Locating…';
    navigator.geolocation.getCurrentPosition(
      ({ coords: loc }) => {
        if (!valid()) return;
        waiting(false);
        position = [loc.latitude, loc.longitude];
        select.options[0].hidden = false;
        select.value = 'device';
        select.dispatchEvent(new Event('input', { bubbles: true }));
        note.textContent = 'Current location / ±' + Math.round(loc.accuracy) + ' m';
      },
      fail,
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };
  return { ready: () => !pending, position: () => (select.value === 'device' ? position : null) };
}

function threadMark(i, step, count, vertical = false) {
  const end = i === count - 1,
    done = i < step;
  const path = vertical
    ? 'M20 0C20 34 7 30 18 46C33 62 36 32 20 43C8 52 24 69 20 100'
    : 'M0 24C20 23 29 38 46 24C58 10 43 5 43 19C43 35 76 15 100 24';
  const yarn = end
    ? ''
    : `<svg aria-hidden="true" class="yarn" viewBox="${vertical ? '0 0 40 100' : '0 0 100 48'}" preserveAspectRatio="none" fill="none"><path class="strand" pathLength="1" d="${path}"/><path class="twist" d="${path}"/></svg>`;
  return `${yarn}<span class="knot ${done ? 'tied' : i === step ? 'now' : ''}" aria-hidden="true">${done ? icon('check') : end ? icon('house') : i + 1}</span>`;
}
function tripTicket(job) {
  const count = job.stops.length;
  return `<section class="ticket" aria-label="Active trip"><div class="activeTrip">${icon('check')}
 <div><b>${job.step ? 'On the way' : 'Pickup booked'}</b>
 <div class="manifest">${job.lines.map((l) => l.quantity + ' × ' + lineText(l)).join(', ')}</div></div>
 <button class="jump" data-do="resume">View pickup</button></div>
 <ol class="spool">${job.stops
   .map(
     (
       s,
       i,
     ) => `<li style="--order:${i}" ${i === job.step ? 'aria-current="step"' : ''}>${threadMark(i, job.step, count)}
 <small>${i < job.step ? 'Collected' : i === job.step ? 'Next stop' : i === count - 1 ? 'Deliver' : 'Collect'}${i < job.step ? '' : ' / ' + (s.arrival || 'Call ahead')}</small>
 <b>${esc(centre(s.id).name)}</b></li>`,
   )
   .join('')}</ol>
 ${job.shortages?.length ? '<p>Missing at pickup — ' + lines(job.shortages) + '</p>' : ''}
 ${job.replacement ? '<p>Your next stop has the missing items</p>' : job.option ? '<p>Optional stop at ' + esc(centre(job.option.via).name) + ' / +' + job.option.extra + ' min</p>' : ''}
 ${job.callFirst || job.late ? '<p class="error">You may be late. Call the centre.</p>' : ''}</section>`;
}
function markChange(action, payload) {
  const target = {
    claim: '.ticket',
    advance: payload.counts ? '.ticket' : '.pending,.handoffNote',
    detour: '.ticket',
    replace: '.ticket',
    skip: '.ticket',
    receive: '.row:last-child',
    inventory: '.row',
    release: '.nothing,.routeRow',
  }[action];
  if (!target) return;
  const node =
    (payload.id &&
      ['receive', 'inventory'].includes(action) &&
      [...board.querySelectorAll('[data-record]')].find((el) => el.dataset.record === payload.id)) ||
    (action === 'inventory' ? [...board.querySelectorAll('.inventory')].at(-1) : $(target));
  if (!node) return;
  node.classList.add('justSaved');
  if (['claim', 'advance', 'detour', 'skip', 'replace'].includes(action)) {
    $('#notice').textContent = '';
    $('#statusUpdate').textContent =
      action === 'claim'
        ? 'Pickup booked'
        : action === 'advance' && !payload.counts
          ? 'Items dropped off'
          : 'Trip updated';
  }
  setTimeout(() => node.classList.remove('justSaved'), 1600);
}
