const roleLabels = { volunteer: 'Volunteer', collection: 'Collection centre', shelter: 'Donation centre' };
async function demoDirectory() {
  modal(
    'Delhi demo accounts',
    `<div class="filters"><input type="search" aria-label="Search accounts" placeholder="Name or area">
 <select aria-label="Account type"><option value="">All roles</option>${Object.entries(roleLabels)
   .map(([role, name]) => '<option value="' + role + '">' + name + '</option>')
   .join('')}</select></div>
 <div id="directory"></div>`,
  );
  const list = $('#directory'),
    query = dialog.querySelector('input'),
    role = dialog.querySelector('select');
  const finish = loadingUI.wait(list, 'directory', 'Loading accounts');
  try {
    const accounts = await api('directory');
    function show() {
      const filtered = accounts.filter(
        (u) =>
          (!role.value || role.value === u.role) &&
          [u.name, u.status].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()),
      );
      list.innerHTML =
        filtered
          .map(
            (u) =>
              `<button type="button" data-do="demo" data-id="${esc(u.id)}"><span>${esc(u.name)}<small>${roleLabels[u.role]}</small></span><small>${esc(u.status)}</small></button>`,
          )
          .join('') || '<p>No matching accounts.</p>';
    }
    query.oninput = role.onchange = show;
    show();
  } catch (error) {
    list.textContent = error.message;
  } finally {
    finish();
  }
}
function routeSummary(r) {
  const first = [...r.lines]
    .sort(urgentFirst)
    .slice(0, 3)
    .map((l) => l.quantity + ' × ' + lineText(l))
    .join(', ');
  const more = r.lines.length > 3 ? ' and ' + (r.lines.length - 3) + ' more' : '';
  const due = r.lines
    .map((l) => l.deadline)
    .filter(Boolean)
    .sort()[0];
  return (
    first +
    more +
    (r.urgent || due
      ? `<span class="routeDue">${r.urgent ? '<em>Urgent</em>' : ''}${deadline({ deadline: due })}</span>`
      : '')
  );
}
function routeList(rows) {
  const root = $('#routes');
  root.innerHTML = `<div class="filters" ${rows.length <= 10 ? 'hidden' : ''}>
 <input type="search" placeholder="Search centres or items" aria-label="Search routes">
 <select aria-label="Route filter"><option value="">All routes</option><option value="urgent">Urgent</option><option value="extra">Optional stop</option><option value="quick">Under 30 min</option></select>
 <small role="status"></small></div><div id="matches"></div>`;
  const query = root.querySelector('input'),
    filter = root.querySelector('select'),
    list = $('#matches');
  const index = rows.map((r, i) => ({
    r,
    i,
    words: [centre(r.from).name, centre(r.to).name, ...r.lines.map((l) => l.item + ' ' + (l.size || ''))]
      .join(' ')
      .toLowerCase(),
  }));
  function show() {
    const terms = query.value.toLowerCase().trim().split(/\s+/);
    const matches = index.filter(
      ({ r, words }) =>
        terms.every((t) => words.includes(t)) &&
        (!filter.value ||
          (filter.value === 'urgent' && r.urgent) ||
          (filter.value === 'extra' && r.option) ||
          (filter.value === 'quick' && r.minutes < 30)),
    );
    root.querySelector('small').textContent = matches.length + ' matching';
    list.innerHTML = matches.length ? '' : '<p>No matches. Try another area or item.</p>';
    let limit = 0;
    function more() {
      list.querySelector('.more')?.remove();
      for (const { r, i } of matches.slice(limit, limit + 10)) {
        list.insertAdjacentHTML(
          'beforeend',
          `<button class="routeRow" data-do="route" data-id="${i}">
       <span><b>${title(r)}</b><span>${routeSummary(r)}</span>
       ${r.journey?.end ? `<strong>+${r.journey.added} min to ${esc(r.journey.end)}</strong>` : ''}
       ${r.option ? `<span class="addition">${icon('branch')} ${esc(centre(r.option.via).name)} / +${r.option.extra} min</span>` : ''}</span>
       <span><b>${r.minutes} min</b><small>Trip time</small></span><span class="action">View trip</span></button>`,
        );
        list.lastElementChild.onclick = () => routeDetails(r);
      }
      limit += 10;
      if (limit < matches.length) {
        list.insertAdjacentHTML(
          'beforeend',
          '<button class="more outline">Show more (' + (matches.length - limit) + ' left)</button>',
        );
        list.lastElementChild.onclick = more;
      }
    }
    more();
  }
  query.oninput = filter.onchange = show;
  show();
}
