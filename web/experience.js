const places = [
  'Saket',
  'Hauz Khas',
  'Lajpat Nagar',
  'Green Park',
  'Kalkaji',
  'Connaught Place',
  'IIT Delhi',
];
let previewSample;
function icon(type) {
  const paths = {
    bell: 'M5 10a7 7 0 1 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7 M10 21q2 2 4 0',
    quiet: 'M3 3l18 18 M8 5a7 7 0 0 1 11 5v4 M5 9c0 6-2 6-2 8h14 M10 21q2 2 4 0',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
    sync: 'M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5 M4 13a8 8 0 0 0 14 5l3-3m0 5v-5h-5',
    out: 'M10 4H4v16h6 M10 12h11m-5-5 5 5-5 5',
    user: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
    down: 'M6 9l6 6 6-6',
    gps: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 1v4m0 14v4M1 12h4m14 0h4 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    house: 'M3 11l9-8 9 8M5 10v11h14V10M10 21v-7h4v7',

    pin: 'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0z M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    check: 'M4 12l5 5L20 6',
    branch: 'M6 21V3m0 13c0-7 12-3 12-10V3m-3 3 3-3 3 3',
    box: 'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M8 4.5l9 5',
  };
  return (
    '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[type] +
    '"/></svg>'
  );
}
function flash(message) {
  const el = $('#toast');
  clearTimeout(refreshTimer);
  el.replaceChildren();
  el.insertAdjacentHTML('beforeend', icon('check'));
  el.append(document.createTextNode(message));
  refreshTimer = setTimeout(() => el.replaceChildren(), message.length > 30 ? 4200 : 1900);
}
function emptyState(title, label, action) {
  return '<div class="nothing">' + icon('box') + '<b>' + title + '</b>' + button(label, action) + '</div>';
}
function loginModal() {
  form('Sign in', credentials(), (v) => run('login', v), 'Sign in');
  dialog.insertAdjacentHTML('beforeend', button('Create an account', 'register'));
}
function welcome() {
  accountTools(null);
  heading('Deliver on your way', 'Delhi winter drive');
  $('#tabs').innerHTML = button('Sign in', 'login') + button('Create an account', 'register');
  const options = (selected) =>
    places.map((p) => '<option ' + (selected === p ? 'selected' : '') + '>' + p + '</option>').join('');
  board.innerHTML = `<section class="searchSection">
 <form id="guest">
 ${originField()}
 <label>Going to<select name="end">${options(plan.end || 'Connaught Place')}</select></label>
 <label>Travel by<select name="mode"><option value="motor">Car or scooter</option><option value="cycle">Bicycle</option><option value="walk">Walking</option></select></label>
 <label>Extra minutes<input type="number" required name="budget" min="0" max="180" value="${plan.budget ?? 20}"></label>
 <button class="action">Find pickups</button></form>
 <div class="resultsLine"><div id="found" role="status">Check your route before signing up.</div></div></section>
 <section class="try"><div class="demoHeading"><h2>Try the Delhi demo</h2>${button('Browse all accounts', 'directory')}</div>
 <div><b>Volunteer</b>${button('Volunteer as Dev', 'demo', 'volunteer')}${button('Volunteer as Tara', 'demo', 'second')}</div>
 <div><b>Collection centre</b>${button('Saket', 'demo', 'saket')}${button('Malviya Nagar', 'demo', 'malviya')}${button('Lajpat Nagar', 'demo', 'lajpat')}</div>
 <div><b>Donation centre</b>${button('Green Park', 'demo', 'green')}${button('Kalkaji', 'demo', 'kalkaji')}</div></section>`;
  const guest = $('#guest'),
    found = $('#found');
  const origin = wireOrigin(guest);
  guest.elements.mode.value = plan.mode || 'motor';
  let version = 0;
  guest.oninput = () => {
    version++;
    previewSample = undefined;
    plan = {};
    area = 'Saket';
    coords = null;
    found.textContent = 'Check your route before signing up.';
  };
  guest.onsubmit = async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(guest)),
      id = ++version;
    if (!origin.ready()) return;
    area = v.origin === 'device' ? area : v.origin;
    coords = origin.position();
    plan = { end: v.end, mode: v.mode, budget: Number(v.budget) };
    found.textContent = 'Checking routes…';
    try {
      const res = await api('preview');
      if (version !== id || !guest.isConnected || token) return;
      previewSample = res.sample;
      const trip = res.sample ? 'demo trip' : 'trip';
      const time = res.minutes === 1 ? '1 minute' : res.minutes + ' minutes';
      const extra =
        res.minutes > 0
          ? (res.count === 1 ? 'This trip' : 'The quickest trip') + ' adds about ' + time + '.'
          : res.count === 1
            ? 'No extra time needed.'
            : 'The quickest trip adds no extra time.';
      const more = Math.min(10, 180 - plan.budget);
      found.innerHTML = res.count
        ? `${icon('check')}<div><b>${res.count} ${trip}${res.count === 1 ? '' : 's'} found</b><small>${extra}</small></div><button class="action" data-do="register">Sign up to view</button>${button('Sign in', 'login')}`
        : `${icon('box')}<div><b>No ${trip}s found</b><small>Try a different route.</small></div>${more ? `<button class="outline" id="widen">Allow ${more} more ${more === 1 ? 'minute' : 'minutes'}</button>` : ''}`;
      if ($('#widen'))
        $('#widen').onclick = () => {
          guest.elements.budget.value = plan.budget + more;
          guest.requestSubmit();
        };
    } catch (error) {
      if (id === version) found.textContent = error.message;
    }
  };
}
function urgentFirst(a, b) {
  return Number(!!b.priority) - Number(!!a.priority);
}
function quantityFields(lines, name) {
  return lines
    .map((line, index) => ({ ...line, index }))
    .sort(urgentFirst)
    .map((l) => {
      const urgent = l.priority ? ' <em>Urgent</em>' : '';
      const available = name === 'count' ? '' : ' <small>' + l.quantity + ' available</small>';
      return (
        '<div class="quantityRow">' +
        field(
          '<span>' + lineText(l) + urgent + '</span>' + available,
          name,
          l.quantity,
          'number',
          `min="0" max="${l.quantity}" data-index="${l.index}"`,
        ) +
        '</div>'
      );
    })
    .join('');
}
function amounts(id) {
  // The server expects the original offer order, even when urgent items appear first.
  const values = [];
  for (const el of document.querySelectorAll('#' + id + ' input')) {
    values[el.dataset.index] = el.value === '' ? -1 : Number(el.value);
  }
  return values;
}
function checkLoad(id) {
  const group = $('#' + id);
  const fields = [...group.querySelectorAll('input')];
  const invalid = fields.find((el) => !el.checkValidity());
  if (!invalid && fields.some((el) => el.valueAsNumber > 0)) return true;
  group.open = true;
  const target = invalid || fields[0];
  target.focus();
  if (!invalid) target.setCustomValidity('Choose at least one item at this stop.');
  target.reportValidity();
  target.setCustomValidity('');
  return false;
}
function chosen(lines, id) {
  const values = amounts(id);
  return lines.map((l, i) => ({ ...l, quantity: values[i] })).filter((l) => l.quantity > 0);
}
function loadPicker(lines, id, label) {
  return `<details class="loadPicker" id="${id}"><summary>${label} <output></output><span>Change quantities</span></summary>
 ${quantityFields(lines, id)}
 <small>Others can take the items you leave.</small></details>`;
}
function stepControls(container) {
  for (const input of container.querySelectorAll('input[type=number]')) {
    if (!['count', 'quantity', 'load', 'extraLoad', 'replacementLoad'].includes(input.name)) continue;
    const label = input.closest('label');
    const group = document.createElement('div');
    group.className = 'stepper';
    label.after(group);
    const title = label.textContent;
    input.id = 'amount-' + container.querySelectorAll('.stepper').length;
    label.htmlFor = input.id;
    input.setAttribute('aria-label', title);
    const min = Number(input.min),
      max = Number(input.max);
    const add = (name, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.setAttribute('aria-label', title + ' ' + name);
      b.onclick = () => {
        input.value = Math.min(max, Math.max(min, fn(Number(input.value) || 0)));
        input.dispatchEvent(new Event('input', { bubbles: true }));
      };
      group.append(b);
    };
    add('−', (n) => n - 1);
    group.append(input);
    add('+', (n) => n + 1);
  }
}
function benchmark() {
  modal(
    'Compare routes',
    `<form id="bench"><label>Volunteers<select name="waves"><option value="10">50</option><option value="20">100</option><option selected value="40">200</option><option value="80">400</option></select></label>
 ${field('Test number', 'seed', 42, 'number', 'min="1" max="999999"')}<button class="action">Run test</button></form>
 <div id="metrics" aria-live="polite"></div>
 <details><summary>How it works</summary><p>We give each group of five volunteers the same eight sets of items. Each person can take one trip. Use the same test number to repeat a test.</p>
 <p>Nearest picks the closest pickup. Dhaaga picks the first suggested trip and adds an extra stop if possible. Group planning checks all five volunteers together. It puts urgent items first, then tries to deliver more items in less time.</p>
 <p>We assume everyone finishes their trip. Each urgent request left over counts as a missed deadline. This test uses sample data only.</p></details>`,
  );
  const form = $('#bench'),
    out = $('#metrics');
  form.onsubmit = async (e) => {
    e.preventDefault();
    form.querySelector('button').disabled = true;
    out.textContent = 'Comparing routes…';
    try {
      const v = Object.fromEntries(new FormData(form));
      const r = await api('simulate', { seed: Number(v.seed), waves: Number(v.waves) });
      const row = (name, key) =>
        '<tr><th>' +
        name +
        '</th>' +
        r.rows.map((s) => '<td>' + s[key].toLocaleString('en-IN') + '</td>').join('') +
        '</tr>';
      out.innerHTML = `<p>Sample Delhi trips / ${r.requests} requests / ${r.demand} items</p>
     <h3>Urgent items delivered on time</h3>
     ${r.rows.map((s) => `<div class="graph"><b>${s.name === 'Batch optimizer' ? 'Group plan' : s.name}</b><div><i style="width:${(100 * s.urgent) / r.urgent}%"></i></div><span>${s.urgent} / ${r.urgent}</span></div>`).join('')}
     <table><thead><tr><th>Results</th><th>Nearest</th><th>Dhaaga</th><th>Group plan</th></tr></thead><tbody>
     ${row('Items delivered', 'units')}${row('Items still needed', 'unmet')}${row('Deadlines missed', 'missed')}${row('Trips', 'trips')}${row('Extra stops', 'detours')}${row('Minutes to delivery', 'minutes')}${row('Extra minutes', 'extra')}</tbody></table>`;
    } catch (error) {
      out.textContent = error.message;
    } finally {
      form.querySelector('button').disabled = false;
    }
  };
  form.requestSubmit();
}
