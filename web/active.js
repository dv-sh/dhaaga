// Keep the current task on the page. The booking dialog only previews unclaimed trips.
let stopGuard;
function garment(item) {
  const paths = {
    Jackets:
      'M13 6l-6 3-4 16 5 2 3-10v13h16V17l3 10 5-2-4-16-6-3-2-3h-8z M13 6l6 5 6-5 M19 11v19 M12 24l4-3 M22 21l4 3',
    Sweaters:
      'M13 6l-6 3-4 16 5 2 3-10v13h16V17l3 10 5-2-4-16-6-3Q19 14 13 6Z M11 27h16 M12 17l4 3 3-3 4 3 3-3',
    Socks: 'M10 5h12v12l7 5a5 5 0 0 1-6 8l-10-6q-3-2-3-6z M10 10h12 M10 17q7 0 7 9 M24 30l5-7',
    Caps: 'M6 22q0-16 13-16t13 16 M5 22h28v7H5z M16 6a3 3 0 1 1 6 0 M15 21q0-11 4-14q4 4 4 14 M10 25v4m6-4v4m6-4v4m6-4v4',
    Blankets:
      'M6 8h22a5 5 0 0 1 5 5v14H9a5 5 0 0 1-5-5V11q0-3 2-3z M33 19H9a4 4 0 0 0 0 8 M10 23h20 M12 8v11m5-11v11',
    Scarves: 'M12 5h10v22H12z M22 9l10 14-7 5-3-5 M12 10h10 M12 23h10 M14 27v4m3-4v4m3-4v4',
    Gloves: 'M10 27V10q2-4 4 0V6q2-4 4 0v4-6q2-3 4 0v7-4q3-3 4 1v10l3-3q5-2 2 4l-6 8z M10 27v4h15v-4',
  };
  return paths[item]
    ? `<svg class="garment" viewBox="0 0 38 36" aria-hidden="true"><path d="${paths[item]}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>`
    : icon('box');
}
function carryList(items) {
  return groupedItems(items)
    .map(
      (l) => `<div class="bagLine">${garment(l.item)}
 <div><b>${esc(l.item)}</b> ${l.size ? '<span>' + esc(l.size) + '</span>' : ''} ${l.priority ? '<em>Urgent</em>' : ''}${deadline(l)}</div>
 <strong>× ${l.quantity}</strong></div>`,
    )
    .join('');
}
function showActiveTrip(job) {
  const { step, stops, lines, option, replacement } = job;
  const stop = stops[step],
    final = step === stops.length - 1;
  const identity = { id: job.id, step };
  const local = final ? lines : lines.filter((l) => l.site === stop.id);
  const arrival = (s) => (job.callFirst || !s.arrival ? 'Call first' : localTime(s.arrival));
  heading(
    final ? 'Final delivery' : step ? 'Next pickup' : 'Your pickup',
    'Stop ' +
      (step + 1) +
      ' of ' +
      stops.length +
      (job.callFirst ? '' : ' / Estimated arrival ' + arrival(stop)),
  );
  const route = stops
    .map((s, i) => {
      const site = centre(s.id),
        past = i < step,
        current = i === step;
      const items = site.role === 'collection' ? lines.filter((l) => l.site === s.id) : lines;
      const info = `<div class="stopAddress">${esc(site.address)}</div>
     ${stopHours(site, job.callFirst ? null : s, past)}${current ? '' : contacts(site)}`;
      const label = past
        ? items.length
          ? 'Picked up'
          : 'No pickup'
        : site.role === 'collection'
          ? 'Pickup'
          : 'Delivery';
      const name = `<div class="legStatus">${label} ${past ? '' : '<span>' + arrival(s) + '</span>'}</div><b>${esc(site.name)}</b>`;
      return `<li ${current ? 'aria-current="step"' : ''}>
    ${threadMark(i, step, stops.length, true)}
    ${
      current
        ? `<div id="currentCentre" tabindex="-1">${name}</div>${info}`
        : `<details class="otherStop"><summary>${name}<small>${itemCount(items)}</small></summary>
      ${past ? '' : info}${carryList(items)}</details>`
    }
   </li>`;
    })
    .join('');
  const extra = option || replacement;
  const extraSite = extra && centre(option?.via || job.via);
  const picker = option ? 'extraLoad' : 'replacementLoad';
  const detour = extra
    ? `<details class="optionalPickup"><summary>${icon('branch')}<div>
 <b>${option ? 'Extra pickup' : 'Missing items available'}${option ? ' &nbsp; +' + option.extra + ' min' : ''}</b>
 <small>${esc(extraSite.name)} / ${itemCount(extra.lines)}</small></div></summary>
 ${
   option
     ? stopHours(
         extraSite,
         option.stops.find((s) => s.id === option.via),
       ) + contacts(extraSite)
     : ''
 }
 ${carryList(extra.lines)}
 ${loadPicker(extra.lines, picker, 'Items to take')}
 <button class="outline" id="acceptExtra">${option ? 'Add stop' : 'Add items'}</button></details>`
    : '';
  const canSkip = step === 1 && job.via && !final;
  board.innerHTML = `<section id="currentTrip" aria-label="Current trip">
 <div class="routeSide"><div class="routeHeading"><h2>Your route</h2>${job.remaining ? '<span>' + icon('clock') + job.remaining + ' min left</span>' : ''}</div>
 <ol class="stopThread">${route}</ol>
 ${detour}</div>
 <div class="tripWork">
 <div class="routeHeading"><h2 id="bagTotal">${itemCount(local)} to ${final ? 'deliver' : 'pick up'}</h2>
 ${final ? '' : '<button class="adjust" aria-expanded="false" aria-controls="counts">Edit quantity</button>'}</div>
 <div id="bag">${carryList(local)}</div>
 ${final ? '' : `<div id="counts" hidden>${quantityFields(local, 'count')}</div>`}
 ${job.shortages?.length ? `<details class="shortNote"><summary>Missing at pickup — ${itemCount(job.shortages)}</summary>${carryList(job.shortages)}</details>` : ''}
 <div class="stopContact">${contacts(centre(stop.id), job.late ? 'Call before leaving' : job.overdue ? 'Running late?' : '')}</div>
 <div class="stopActions">
 <button type="button" class="action" id="advance">${final ? 'Mark delivered' : 'Confirm pickup'}</button>
 ${step === 0 ? '<button class="guard" id="release">Hold to cancel</button>' : canSkip ? '<button class="guard" id="skip">Hold to skip</button>' : ''}
 </div></div>
 </section>`;
  stepControls(board);
  if (!final) {
    const edit = $('.adjust'),
      counts = $('#counts'),
      bag = $('#bag');
    edit.onclick = () => {
      const opening = counts.hidden;
      if (!opening && [...counts.querySelectorAll('input')].some((el) => !el.reportValidity())) return;
      counts.hidden = !opening;
      bag.hidden = opening;
      edit.textContent = opening ? 'Done' : 'Edit quantity';
      edit.setAttribute('aria-expanded', String(opening));
      if (!opening) bag.innerHTML = carryList(chosen(local, 'counts')) || '<p>No items picked up</p>';
    };
    counts.oninput = () => ($('#bagTotal').textContent = itemCount(chosen(local, 'counts')) + ' to pick up');
  }
  $('#advance').onclick = () => {
    if (!final && [...$('#counts').querySelectorAll('input')].some((el) => !el.reportValidity())) return;
    run(
      'advance',
      {
        ...identity,
        signature: job.collectionSignature,
        stop: stop.id,
        counts: final ? undefined : amounts('counts'),
      },
      final ? 'Marked delivered' : 'Items picked up',
    );
  };
  if (!step || canSkip) {
    stopGuard = guardPickup($('#release') || $('#skip'), () =>
      canSkip
        ? run('skip', { ...identity, stop: stop.id }, 'Stop skipped')
        : run('release', identity, 'Trip cancelled'),
    );
  }
  if (extra) {
    const refresh = () => ($('#' + picker + ' output').textContent = itemCount(chosen(extra.lines, picker)));
    refresh();
    $('#' + picker).oninput = refresh;
    $('#acceptExtra').onclick = () => {
      if (!checkLoad(picker)) return;
      if (option)
        run(
          'detour',
          {
            ...identity,
            via: option.via,
            extra: option.extra,
            extraSignature: option.signature,
            extraLoad: amounts(picker),
          },
          'Stop added',
        );
      else
        run(
          'replace',
          { ...identity, load: amounts(picker), signature: replacement.signature },
          'Items added',
        );
    };
  }
}

const historyLabels = {
  delivered: 'Confirmed',
  awaiting: 'Awaiting confirmation',
  short: 'No items picked up',
  released: 'Cancelled',
  picked: 'Picked up',
  skipped: 'Stop skipped',
};
const dayFormat = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});
const timeFormat = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Kolkata',
});
const eventTime = (j) => j.events.at(-1)?.time;
const historyRoute = (j) => j.route.map(esc).join(' <span class="threadMark">→</span> ');
function showTripHistory() {
  heading('Trip history', data.user.name);
  const trips = [...(data.history || [])].sort((a, b) => (eventTime(b) || 0) - (eventTime(a) || 0));
  const filter = $('#pastFilter')?.value || '';
  const query = $('#pastSearch')?.value || '';
  if (!trips.length) {
    board.innerHTML = emptyState(
      'No past trips',
      data.user.role === 'volunteer' ? 'Back to trips' : 'Dashboard',
      'available',
    );
    return;
  }
  board.innerHTML = `<div class="filters historyFilters">
 <input type="search" id="pastSearch" aria-label="Search trip history" placeholder="Search trips or items">
 <select id="pastFilter" aria-label="Trip status"><option value="">All trips</option>
 ${[...new Set(trips.map((j) => j.status))].map((s) => `<option value="${s}">${historyLabels[s]}</option>`).join('')}</select></div>
 <div id="pastTrips"></div>`;
  const search = $('#pastSearch'),
    status = $('#pastFilter');
  search.value = query;
  if (trips.some((j) => j.status === filter)) status.value = filter;
  function list() {
    let date = '',
      html = '';
    for (const j of trips) {
      if (status.value && j.status !== status.value) continue;
      const time = eventTime(j),
        day = time ? dayFormat.format(time) : 'Date unavailable';
      const terms = [
        day,
        j.volunteer,
        ...j.route,
        ...[...j.lines, ...j.shortages].map((l) => l.item + ' ' + (l.size || '')),
      ]
        .join(' ')
        .toLowerCase();
      if (!terms.includes(search.value.toLowerCase().trim())) continue;
      if (date !== day) {
        date = day;
        html += `<h2 class="dayHeading">${day}</h2>`;
      }
      html += `<div class="row tripDetails logEntry" data-receipt="${esc(j.id)}">
       <time>${time ? timeFormat.format(time) : ''}</time>
       <div><b>${historyRoute(j)}</b><small>${data.user.role === 'volunteer' ? '' : esc(j.volunteer) + ' / '}${itemCount(j.lines)}${j.shortages.length ? ' / Missing at pickup — ' + itemCount(j.shortages) : ''}</small></div>
       <span class="historyState">${j.status === 'delivered' ? icon('check') : j.status === 'awaiting' ? icon('clock') : ''}${historyLabels[j.status]}</span>
       ${button('Details', 'history', j.id)}</div>`;
    }
    $('#pastTrips').innerHTML = html || '<p>No matching trips</p>';
  }
  search.oninput = status.onchange = list;
  list();
}
function historyDetails(id) {
  const j = data.history.find((row) => row.id === id);
  if (!j) return;
  const label = ['skipped', 'released'].includes(j.status)
    ? 'Originally booked'
    : supply()
      ? 'Picked up'
      : 'Delivered';
  const days = new Set(j.events.map((e) => dayFormat.format(e.time)));
  modal(
    historyLabels[j.status],
    `<p><b>${historyRoute(j)}</b></p>
 ${data.user.role === 'volunteer' ? '' : '<p>Volunteer — ' + esc(j.volunteer) + '</p>'}
 ${days.size === 1 ? '<h3>' + [...days][0] + '</h3>' : ''}
 <dl class="tripEvents">${j.events.map((e) => `<div><dt>${esc(e.label)}</dt><dd>${days.size > 1 ? dayFormat.format(e.time) + ' at ' : ''}${timeFormat.format(e.time)}</dd></div>`).join('')}</dl>
 ${j.lines.length ? itemList(label, j.lines) : ''}${missingList(j)}`,
  );
}
